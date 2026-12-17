#!/usr/bin/env python3
"""
Quét tự động tất cả thư mục sách & file HTML trong dự án:
1. Nhận diện sách chính từ các thư mục `chuong*` ở thư mục gốc.
2. Nhận diện thêm mỗi thư mục sách mới ở gốc (VD: `VatLy11`, `VatLy10`, ...) chứa file `.html`/`.htm`.
3. Tự động chuyển link CDN sang đường dẫn cục bộ `assets/vendor/...` đúng theo độ sâu thư mục
   để mở trực tiếp `index.html` (`file://`) hay `Mo_Ebook_Offline.bat` đều chạy 100% Offline.
4. Cập nhật `books/default-book.js` (kệ sách nhiều cuốn) và `sw.js` (danh sách cache PWA).
"""

import html as html_lib
import json
import os
import re
import time
import urllib.parse

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXCLUDED_ROOT_DIRS = {
    'assets', 'books', 'scripts', '.git', '.vscode', '.idea', 'node_modules', '__pycache__'
}

DEFAULT_BOOK_META = {
    'id': 'default-vatly12',
    'title': 'Vật Lí 12 — Sách Mô Phỏng Thí Nghiệm',
    'subtitle': 'Bộ thí nghiệm tương tác trực quan 2D & 3D theo chương trình GDPT mới',
    'author': 'Bộ Sưu Tập Mô Phỏng Vật Lí 12',
    'edition': 'Phiên bản Tương tác • Online & Offline',
    'coverTheme': 'amber-navy',
    'chapters': {
        'chuong1': {
            'title': 'Chương 1: Vật Lí Nhiệt',
            'description': 'Cấu trúc chất, nội năng, định luật I nhiệt động lực học và các quá trình chuyển thể.',
            'accent': '#f59e0b'
        },
        'chuong2': {
            'title': 'Chương 2: Vật Lí Chất Khí',
            'description': 'Chuyển động Brown, mô hình khí lí tưởng và các định luật Boyle, Charles, đẳng tích.',
            'accent': '#38bdf8'
        },
        'chuong3': {
            'title': 'Chương 3: Từ Trường & Cảm Ứng Điện Từ',
            'description': 'Tương tác từ, lực từ, cảm ứng điện từ, máy phát điện, máy biến áp và sóng điện từ.',
            'accent': '#a78bfa'
        }
    }
}

CHAPTER_ACCENTS = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#f97316']
COVER_THEMES = ['amber-navy', 'ocean', 'violet', 'emerald']

VENDOR_TARGETS = [
    ('https://cdn.tailwindcss.com', 'assets/vendor/tailwindcss.js'),
    ('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'assets/vendor/three/three.min.js'),
    ('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js', 'assets/vendor/three/OrbitControls.js'),
    ('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js', 'assets/vendor/katex/auto-render.min.js'),
    ('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js', 'assets/vendor/katex/katex.min.js'),
    ('https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css', 'assets/vendor/katex/katex.min.css'),
    ('https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js', 'assets/vendor/mathjax/tex-svg.js'),
    ('https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js', 'assets/vendor/Tone.js'),
    ('https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css', 'assets/vendor/fontawesome/css/all.min.css'),
]


def natural_key(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', str(s))]


def slugify(s):
    s = re.sub(r'[^a-zA-Z0-9]+', '-', s).strip('-').lower()
    return s or 'book'


def format_chapter_name(folder_name):
    m = re.match(r'^chuong[\s_-]*(\d+)$', folder_name, re.I)
    if m:
        return f'Chương {int(m.group(1))}'
    m2 = re.match(r'^chapter[\s_-]*(\d+)$', folder_name, re.I)
    if m2:
        return f'Chương {int(m2.group(1))}'
    cleaned = re.sub(r'[_-]+', ' ', folder_name).strip()
    return cleaned[:1].upper() + cleaned[1:] if cleaned else 'Chương 1'


def format_book_title(folder_name):
    cleaned = re.sub(r'[_-]+', ' ', folder_name).strip()
    if re.match(r'^vat\s*ly\s*(\d+)$', cleaned, re.I):
        num = re.search(r'(\d+)', cleaned).group(1)
        return f'Vật Lí {num} — Sách Mô Phỏng'
    return cleaned


def extract_title(html_text, filename):
    generic_re = re.compile(
        r'^(Vật\s*L[ií]\s*\d+\s*[-•]\s*Mô Phỏng Thí Nghiệm|Document|Untitled)$',
        re.I
    )
    t_match = re.search(r'<title[^>]*>([\s\S]*?)</title>', html_text, re.I)
    if t_match:
        t = html_lib.unescape(re.sub(r'\s+', ' ', t_match.group(1)).strip())
        if t and not generic_re.match(t):
            return t

    for tag in ('h2', 'h1'):
        h_match = re.search(rf'<{tag}[^>]*>([\s\S]*?)</{tag}>', html_text, re.I)
        if h_match:
            stripped = re.sub(r'<[^>]+>', '', h_match.group(1))
            stripped = html_lib.unescape(re.sub(r'\s+', ' ', stripped).strip())
            if stripped:
                return stripped

    base = os.path.splitext(os.path.basename(filename))[0]
    return re.sub(r'[_-]+', ' ', base).strip()


def patch_html_offline(file_abs_path):
    with open(file_abs_path, 'r', encoding='utf-8') as f:
        txt = f.read()

    file_dir = os.path.dirname(file_abs_path)
    new_txt = txt
    changed = False

    for cdn_url, vendor_rel in VENDOR_TARGETS:
        if cdn_url in new_txt:
            target_abs = os.path.join(ROOT_DIR, vendor_rel.replace('/', os.sep))
            rel_path = os.path.relpath(target_abs, file_dir).replace(os.sep, '/')
            new_txt = new_txt.replace(cdn_url, rel_path)
            changed = True

    if changed:
        with open(file_abs_path, 'w', encoding='utf-8', newline='') as f:
            f.write(new_txt)

    return new_txt, changed


def collect_html_files(folder_abs):
    found = []
    for root, dirs, files in os.walk(folder_abs):
        dirs[:] = sorted([d for d in dirs if not d.startswith('.')], key=natural_key)
        for fn in sorted(files, key=natural_key):
            if fn.lower().endswith(('.html', '.htm')):
                found.append(os.path.join(root, fn))
    return found


def build_default_vatly12_book(chuong_dirs):
    chapters = []
    pages = []
    seen_rel = []

    for idx, ch_dir in enumerate(sorted(chuong_dirs, key=natural_key)):
        ch_abs = os.path.join(ROOT_DIR, ch_dir)
        html_files = collect_html_files(ch_abs)
        if not html_files:
            continue

        meta_ch = DEFAULT_BOOK_META['chapters'].get(ch_dir.lower(), {})
        ch_id = ch_dir.lower()
        chapters.append({
            'id': ch_id,
            'title': meta_ch.get('title', format_chapter_name(ch_dir)),
            'description': meta_ch.get('description', ''),
            'accent': meta_ch.get('accent', CHAPTER_ACCENTS[idx % len(CHAPTER_ACCENTS)])
        })

        for f_idx, f_abs in enumerate(html_files, start=1):
            rel = os.path.relpath(f_abs, ROOT_DIR).replace(os.sep, '/')
            txt, _ = patch_html_offline(f_abs)
            title = extract_title(txt, f_abs)
            pages.append({
                'id': f'{ch_id}-{f_idx:02d}',
                'chapterId': ch_id,
                'title': title,
                'src': rel
            })
            seen_rel.append(rel)

    book = {
        'id': DEFAULT_BOOK_META['id'],
        'isDefault': True,
        'title': DEFAULT_BOOK_META['title'],
        'subtitle': DEFAULT_BOOK_META['subtitle'],
        'author': DEFAULT_BOOK_META['author'],
        'edition': DEFAULT_BOOK_META['edition'],
        'coverTheme': DEFAULT_BOOK_META['coverTheme'],
        'chapters': chapters,
        'pages': pages
    }
    return book, seen_rel


def build_extra_folder_book(folder_name, book_idx):
    folder_abs = os.path.join(ROOT_DIR, folder_name)
    html_files = collect_html_files(folder_abs)
    if not html_files:
        return None, []

    # Cho phép tuỳ biến metadata qua file book.json trong thư mục sách (nếu có)
    custom_meta = {}
    book_json_path = os.path.join(folder_abs, 'book.json')
    if os.path.isfile(book_json_path):
        try:
            with open(book_json_path, 'r', encoding='utf-8') as jf:
                custom_meta = json.load(jf)
        except Exception:
            custom_meta = {}

    book_id = custom_meta.get('id') or f'book-{slugify(folder_name)}'
    chapters_map = {}
    chapters = []
    pages = []
    seen_rel = []

    def get_or_create_chapter(sub_key):
        if sub_key in chapters_map:
            return chapters_map[sub_key]
        ch_meta = (custom_meta.get('chapters') or {}).get(sub_key, {})
        ch_id = f'{book_id}-ch{len(chapters) + 1}'
        ch_obj = {
            'id': ch_id,
            'title': ch_meta.get('title') or (
                'Chương 1: Nội dung chính' if sub_key == '__root__' else format_chapter_name(sub_key)
            ),
            'description': ch_meta.get('description', ''),
            'accent': ch_meta.get('accent') or CHAPTER_ACCENTS[len(chapters) % len(CHAPTER_ACCENTS)]
        }
        chapters_map[sub_key] = ch_obj
        chapters.append(ch_obj)
        return ch_obj

    # Gom và sắp xếp tự nhiên theo đường dẫn tương đối bên trong thư mục sách
    rel_inside = sorted(
        [(os.path.relpath(f, folder_abs).replace(os.sep, '/'), f) for f in html_files],
        key=lambda item: natural_key(item[0])
    )

    for p_idx, (inside_rel, f_abs) in enumerate(rel_inside, start=1):
        parts = inside_rel.split('/')
        sub_key = parts[0] if len(parts) > 1 else '__root__'
        ch_obj = get_or_create_chapter(sub_key)

        rel_from_root = os.path.relpath(f_abs, ROOT_DIR).replace(os.sep, '/')
        txt, _ = patch_html_offline(f_abs)
        title = extract_title(txt, f_abs)
        pages.append({
            'id': f'{book_id}-p{p_idx:03d}',
            'chapterId': ch_obj['id'],
            'title': title,
            'src': rel_from_root
        })
        seen_rel.append(rel_from_root)

    book = {
        'id': book_id,
        'isDefault': True,
        'title': custom_meta.get('title') or format_book_title(folder_name),
        'subtitle': custom_meta.get('subtitle') or f'Thư mục {folder_name} • {len(pages)} bài mô phỏng / trang HTML',
        'author': custom_meta.get('author') or 'Thư viện Ebook HTML',
        'edition': custom_meta.get('edition') or 'Tự động cập nhật • Online & Offline',
        'coverTheme': custom_meta.get('coverTheme') or COVER_THEMES[book_idx % len(COVER_THEMES)],
        'chapters': chapters,
        'pages': pages
    }
    return book, seen_rel


def write_books_js(books):
    out_path = os.path.join(ROOT_DIR, 'books', 'default-book.js')
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    payload = json.dumps(books, ensure_ascii=False, indent=2)
    content = (
        '/**\n'
        ' * Danh sách các cuốn Ebook mặc định được quét tự động bởi scripts/update_books.py.\n'
        ' * Hỗ trợ cả mở trực tiếp file:// và máy chủ HTTP / PWA Offline.\n'
        ' */\n'
        f'window.DEFAULT_EBOOKS = {payload};\n'
        'window.DEFAULT_EBOOK = window.DEFAULT_EBOOKS[0] || {\n'
        '  id: "default-empty",\n'
        '  isDefault: true,\n'
        '  title: "Thư viện Ebook HTML",\n'
        '  subtitle: "Chưa có trang HTML nào",\n'
        '  author: "Ebook HTML",\n'
        '  coverTheme: "amber-navy",\n'
        '  chapters: [{ id: "ch1", title: "Chương 1", description: "", accent: "#f59e0b" }],\n'
        '  pages: []\n'
        '};\n'
    )
    with open(out_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(content)


def update_service_worker(all_lesson_rels):
    sw_path = os.path.join(ROOT_DIR, 'sw.js')
    if not os.path.isfile(sw_path):
        return

    with open(sw_path, 'r', encoding='utf-8') as f:
        sw_txt = f.read()

    encoded_lines = [
        f"  './{urllib.parse.quote(rel, safe='/')}'"
        for rel in all_lesson_rels
    ]
    new_array = "const LESSON_PAGES = [\n" + ",\n".join(encoded_lines) + "\n];"

    # Thay thế block LESSON_PAGES
    pattern = re.compile(r'const LESSON_PAGES\s*=\s*\[[\s\S]*?\];')
    if pattern.search(sw_txt):
        sw_txt = pattern.sub(new_array, sw_txt, count=1)

    # Cập nhật CACHE_VERSION để trình duyệt nhận bản mới
    ver_stamp = time.strftime('%Y%m%d-%H%M%S')
    sw_txt = re.sub(
        r"const CACHE_VERSION\s*=\s*'[^']+';",
        f"const CACHE_VERSION = 'ebook-html-{ver_stamp}';",
        sw_txt,
        count=1
    )

    with open(sw_path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(sw_txt)


def main():
    entries = sorted(os.listdir(ROOT_DIR), key=natural_key)
    chuong_dirs = []
    extra_book_dirs = []

    for name in entries:
        full = os.path.join(ROOT_DIR, name)
        if not os.path.isdir(full) or name.startswith('.'):
            continue
        if name.lower() in EXCLUDED_ROOT_DIRS:
            continue
        if re.match(r'^chuong\d+$', name, re.I):
            chuong_dirs.append(name)
        else:
            extra_book_dirs.append(name)

    books = []
    all_rels = []

    if chuong_dirs:
        b1, rels1 = build_default_vatly12_book(chuong_dirs)
        if b1['pages']:
            books.append(b1)
            all_rels.extend(rels1)

    for idx, folder in enumerate(extra_book_dirs, start=1):
        b_extra, rels_extra = build_extra_folder_book(folder, idx)
        if b_extra and b_extra['pages']:
            books.append(b_extra)
            all_rels.extend(rels_extra)

    write_books_js(books)
    update_service_worker(all_rels)

    print(f'Da quet va cap nhat {len(books)} cuon sach ({len(all_rels)} trang HTML):')
    for b in books:
        print(f"  - {b['title']}: {len(b['chapters'])} chuong, {len(b['pages'])} trang")


if __name__ == '__main__':
    main()
