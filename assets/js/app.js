(function () {
  'use strict';

  /* ========================================================================
     1. STORAGE & INDEXEDDB OFFLINE PERSISTENCE
     ======================================================================== */
  const LS_PREFS = 'ebook_reader_prefs_v1';
  const LS_PROGRESS = 'ebook_reader_progress_v1';
  const LS_BOOKMARKS = 'ebook_reader_bookmarks_v1';
  const LS_NOTES = 'ebook_reader_notes_v1';
  const LS_READ_PAGES = 'ebook_reader_read_pages_v1';

  const DB_NAME = 'EbookHtmlLibraryDB';
  const DB_VERSION = 1;
  const STORE_BOOKS = 'books';

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB không được hỗ trợ'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_BOOKS)) {
          db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGetAllBooks() {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_BOOKS, 'readonly');
        const req = tx.objectStore(STORE_BOOKS).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function dbSaveBook(book) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).put(book);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function dbDeleteBook(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BOOKS, 'readwrite');
      tx.objectStore(STORE_BOOKS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function loadJsonLS(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJsonLS(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors
    }
  }

  /* ========================================================================
     2. APPLICATION STATE
     ======================================================================== */
  const state = {
    book: deepClone(window.DEFAULT_EBOOK),
    savedBooks: [],
    currentIndex: 0, // 0 = Cover, 1 = TOC, >= 2 = book.pages[idx - 2]
    viewMode: 'single', // 'single' | 'spread'
    scaleMode: 'fit', // 'fit' | 'fill'
    theme: 'dark', // 'dark' | 'warm' | 'light'
    soundEnabled: true,
    tocOpen: false,
    tocFilter: 'all', // 'all' | 'bookmarked'
    searchQuery: '',
    isFlipping: false,
    bookmarks: loadJsonLS(LS_BOOKMARKS, {}),
    notes: loadJsonLS(LS_NOTES, {}),
    readPages: loadJsonLS(LS_READ_PAGES, {}),
    progress: loadJsonLS(LS_PROGRESS, {}),
    draftBook: null,
    dragIndex: null,
    blobUrls: []
  };

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadPrefs() {
    const prefs = loadJsonLS(LS_PREFS, {});
    if (prefs.viewMode === 'spread' || prefs.viewMode === 'single') state.viewMode = prefs.viewMode;
    if (prefs.scaleMode === 'fit' || prefs.scaleMode === 'fill') state.scaleMode = prefs.scaleMode;
    if (['dark', 'warm', 'light'].includes(prefs.theme)) state.theme = prefs.theme;
    if (typeof prefs.soundEnabled === 'boolean') state.soundEnabled = prefs.soundEnabled;
    if (typeof prefs.tocOpen === 'boolean') state.tocOpen = prefs.tocOpen;
    state.activeBookId = prefs.activeBookId || 'default-vatly12';
  }

  function savePrefs() {
    saveJsonLS(LS_PREFS, {
      viewMode: state.viewMode,
      scaleMode: state.scaleMode,
      theme: state.theme,
      soundEnabled: state.soundEnabled,
      tocOpen: state.tocOpen,
      activeBookId: state.book.id
    });
  }

  /* ========================================================================
     3. DOM REFERENCES
     ======================================================================== */
  const el = {
    html: document.documentElement,
    topbarTitle: document.getElementById('topbar-book-title'),
    topbarSub: document.getElementById('topbar-book-sub'),
    statusPill: document.getElementById('status-pill'),
    statusText: document.getElementById('status-text'),

    btnToc: document.getElementById('btn-toc'),
    btnBookshelf: document.getElementById('btn-bookshelf'),
    bookshelfCount: document.getElementById('bookshelf-count'),
    btnCover: document.getElementById('btn-cover'),
    btnViewMode: document.getElementById('btn-view-mode'),
    viewModeLabel: document.getElementById('view-mode-label'),
    btnScaleMode: document.getElementById('btn-scale-mode'),
    scaleModeLabel: document.getElementById('scale-mode-label'),
    btnTheme: document.getElementById('btn-theme'),
    themeLabel: document.getElementById('theme-label'),
    btnBookmark: document.getElementById('btn-bookmark'),
    btnNotes: document.getElementById('btn-notes'),
    btnSound: document.getElementById('btn-sound'),
    btnStudio: document.getElementById('btn-studio'),
    btnFullscreen: document.getElementById('btn-fullscreen'),

    tocDrawer: document.getElementById('toc-drawer'),
    tocProgressBadge: document.getElementById('toc-progress-badge'),
    tocSearch: document.getElementById('toc-search'),
    tocList: document.getElementById('toc-list'),

    bookStage: document.getElementById('book-stage'),
    bookViewport: document.getElementById('book-viewport'),
    slotLeft: document.getElementById('slot-left'),
    slotRight: document.getElementById('slot-right'),
    stackLeft: document.getElementById('paper-stack-left'),
    stackRight: document.getElementById('paper-stack-right'),

    edgeLeft: document.getElementById('edge-left'),
    edgeRight: document.getElementById('edge-right'),
    flipOverlay: document.getElementById('flip-overlay'),
    flipShadow: document.getElementById('flip-shadow'),
    flipLeaf: document.getElementById('flip-leaf'),
    flipFaceFront: document.getElementById('flip-face-front'),
    flipFaceBack: document.getElementById('flip-face-back'),

    btnPrevSide: document.getElementById('btn-prev-side'),
    btnNextSide: document.getElementById('btn-next-side'),
    btnPrevBottom: document.getElementById('btn-prev-bottom'),
    btnNextBottom: document.getElementById('btn-next-bottom'),
    pageIndicator: document.getElementById('page-indicator'),
    pageScrubber: document.getElementById('page-scrubber'),
    currentLessonLabel: document.getElementById('current-lesson-label'),
    btnOpenExternal: document.getElementById('btn-open-external'),

    notesDrawer: document.getElementById('notes-drawer'),
    btnCloseNotes: document.getElementById('btn-close-notes'),
    notesPageLabel: document.getElementById('notes-page-label'),
    notesTextarea: document.getElementById('notes-textarea'),
    btnClearNote: document.getElementById('btn-clear-note'),

    studioModal: document.getElementById('studio-modal'),
    btnCloseStudio: document.getElementById('btn-close-studio'),
    studioDropzone: document.getElementById('studio-dropzone'),
    btnPickFiles: document.getElementById('btn-pick-files'),
    btnPickFolder: document.getElementById('btn-pick-folder'),
    btnAppendFiles: document.getElementById('btn-append-files'),
    inputFiles: document.getElementById('input-files'),
    inputFolder: document.getElementById('input-folder'),
    btnImportJson: document.getElementById('btn-import-json'),
    btnExportJson: document.getElementById('btn-export-json'),
    inputJson: document.getElementById('input-json'),
    btnExportHtml: document.getElementById('btn-export-html'),
    btnNewEmptyBook: document.getElementById('btn-new-empty-book'),
    savedBooksList: document.getElementById('saved-books-list'),

    editBookTitle: document.getElementById('edit-book-title'),
    editBookAuthor: document.getElementById('edit-book-author'),
    editBookSubtitle: document.getElementById('edit-book-subtitle'),
    editCoverTheme: document.getElementById('edit-cover-theme'),
    btnAddChapter: document.getElementById('btn-add-chapter'),
    btnNaturalSort: document.getElementById('btn-natural-sort'),
    btnSaveBook: document.getElementById('btn-save-book'),
    chaptersPills: document.getElementById('chapters-pills'),
    organizerList: document.getElementById('organizer-list'),
    orgPageCount: document.getElementById('org-page-count'),

    shelfModal: document.getElementById('shelf-modal'),
    shelfGrid: document.getElementById('shelf-grid'),
    btnCloseShelf: document.getElementById('btn-close-shelf'),
    btnShelfToStudio: document.getElementById('btn-shelf-to-studio'),

    toast: document.getElementById('toast')
  };

  /* ========================================================================
     4. UTILITIES (NATURAL SORT, HTML PARSING, SOUND, TOAST)
     ======================================================================== */
  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function naturalCompare(a, b) {
    const ax = String(a || '').split(/(\d+)/);
    const bx = String(b || '').split(/(\d+)/);
    const len = Math.max(ax.length, bx.length);
    for (let i = 0; i < len; i++) {
      const partA = ax[i] || '';
      const partB = bx[i] || '';
      const numA = /^\d+$/.test(partA);
      const numB = /^\d+$/.test(partB);
      if (numA && numB) {
        const diff = parseInt(partA, 10) - parseInt(partB, 10);
        if (diff !== 0) return diff;
      } else {
        const cmp = partA.localeCompare(partB, 'vi', { sensitivity: 'base' });
        if (cmp !== 0) return cmp;
      }
    }
    return 0;
  }

  function extractTitleFromHtml(htmlText, fallbackName) {
    const titleMatch = htmlText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) {
      const clean = titleMatch[1].replace(/\s+/g, ' ').trim();
      if (clean && clean.length > 3 && !/^Vật\s*L[ií]\s*12\s*[-•]\s*Mô Phỏng Thí Nghiệm$/i.test(clean)) {
        return decodeHtmlEntities(clean);
      }
    }
    const h2Match = htmlText.match(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i);
    if (h2Match) {
      const stripped = h2Match[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (stripped) return decodeHtmlEntities(stripped);
    }
    return fallbackName.replace(/\.(html|htm)$/i, '').replace(/[_-]+/g, ' ').trim();
  }

  function decodeHtmlEntities(str) {
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
  }

  function slugify(str) {
    return String(str || 'ebook')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'ebook';
  }

  // Web Audio synthesized paper flip sound (zero external audio file required)
  let audioCtx = null;
  function playFlipSound() {
    if (!state.soundEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const duration = 0.14;
      const sampleRate = audioCtx.sampleRate;
      const bufferSize = Math.floor(sampleRate * duration);
      const buffer = audioCtx.createBuffer(1, bufferSize, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        const env = Math.sin((i / bufferSize) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.22;
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, audioCtx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2800, audioCtx.currentTime + duration);
      filter.Q.value = 1.1;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.4, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start();
    } catch {
      // Ignore Web Audio blocks before gesture
    }
  }

  /* ========================================================================
     5. OFFLINE CDN REWRITER FOR IMPORTED HTML PAGES
     ======================================================================== */
  function patchHtmlForOffline(htmlText) {
    // On http/https, Service Worker sw.js already intercepts CDNs and serves local vendor offline.
    // On file:// when online, leave CDNs working (even if standalone file was moved).
    // On file:// when offline (and not standalone without vendor folder), rewrite CDNs to local assets/vendor.
    const isFile = window.location.protocol === 'file:';
    if (!isFile || navigator.onLine || window.IS_STANDALONE_EXPORT) {
      return htmlText;
    }

    const baseHref = new URL('./', window.location.href).href;
    let out = htmlText;

    const replacements = [
      [/https:\/\/cdn\.tailwindcss\.com[^\s"']*/gi, baseHref + 'assets/vendor/tailwindcss.js'],
      [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/gi, baseHref + 'assets/vendor/three/three.min.js'],
      [/https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.128\.0\/examples\/js\/controls\/OrbitControls\.js/gi, baseHref + 'assets/vendor/three/OrbitControls.js'],
      [/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@0\.16\.9\/dist\/katex\.min\.js/gi, baseHref + 'assets/vendor/katex/katex.min.js'],
      [/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@0\.16\.9\/dist\/contrib\/auto-render\.min\.js/gi, baseHref + 'assets/vendor/katex/auto-render.min.js'],
      [/https:\/\/cdn\.jsdelivr\.net\/npm\/katex@0\.16\.9\/dist\/katex\.min\.css/gi, baseHref + 'assets/vendor/katex/katex.min.css'],
      [/https:\/\/cdn\.jsdelivr\.net\/npm\/mathjax@3\/es5\/tex-svg\.js/gi, baseHref + 'assets/vendor/mathjax/tex-svg.js'],
      [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/tone\/14\.8\.49\/Tone\.js/gi, baseHref + 'assets/vendor/Tone.js'],
      [/https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/6\.4\.0\/css\/all\.min\.css/gi, baseHref + 'assets/vendor/fontawesome/css/all.min.css']
    ];

    for (const [pattern, target] of replacements) {
      out = out.replace(pattern, target);
    }

    // Remove Google Fonts external link tags when offline to prevent timeout stalls
    if (!navigator.onLine) {
      out = out.replace(/<link[^>]+href=["']https:\/\/fonts\.(googleapis|gstatic)\.com[^"']*["'][^>]*>/gi, '');
    }

    return out;
  }

  /* ========================================================================
     6. BOOK & PAGE METADATA HELPERS
     ======================================================================== */
  function getTotalLogicalPages() {
    // Page 0: Cover, Page 1: TOC, Page 2..N+1: HTML lessons
    return 2 + (state.book.pages ? state.book.pages.length : 0);
  }

  function getPageDescriptor(index) {
    if (index <= 0) {
      return { kind: 'cover', index: 0, title: state.book.title, chapterTitle: 'Trang bìa' };
    }
    if (index === 1) {
      return { kind: 'toc', index: 1, title: 'Mục lục tương tác', chapterTitle: 'Mục lục' };
    }
    const pageIdx = index - 2;
    const p = state.book.pages[pageIdx];
    if (!p) {
      return { kind: 'end', index, title: 'Trang cuối sách', chapterTitle: 'Kết thúc' };
    }
    const ch = (state.book.chapters || []).find((c) => c.id === p.chapterId);
    return {
      kind: 'html',
      index,
      lessonNumber: pageIdx + 1,
      page: p,
      title: p.title,
      chapterTitle: ch ? ch.title : 'Nội dung chính',
      accent: ch ? ch.accent : '#f59e0b'
    };
  }

  function getPageKey(index) {
    const desc = getPageDescriptor(index);
    if (desc.kind === 'html') return `${state.book.id}::${desc.page.id}`;
    return `${state.book.id}::${desc.kind}`;
  }

  /* ========================================================================
     7. RENDERING COVER, TOC, & SCALED HTML IFRAMES
     ======================================================================== */
  function clearSlot(slotEl) {
    slotEl.innerHTML = '';
  }

  function revokeTempBlobUrls() {
    while (state.blobUrls.length) {
      URL.revokeObjectURL(state.blobUrls.pop());
    }
  }

  function renderSlot(slotEl, index) {
    clearSlot(slotEl);
    const total = getTotalLogicalPages();

    if (index < 0 || index >= total) {
      slotEl.innerHTML = renderBackCoverHtml();
      bindNativeSlotActions(slotEl);
      return;
    }

    const desc = getPageDescriptor(index);
    if (desc.kind === 'cover') {
      slotEl.innerHTML = renderCoverHtml();
      bindNativeSlotActions(slotEl);
      return;
    }

    if (desc.kind === 'toc') {
      slotEl.innerHTML = renderTocPageHtml();
      bindNativeSlotActions(slotEl);
      return;
    }

    // HTML Simulation / Document page
    const wrap = document.createElement('div');
    wrap.className = 'sim-frame-wrap';

    const iframe = document.createElement('iframe');
    iframe.className = 'sim-iframe';
    iframe.setAttribute('loading', 'eager');
    iframe.setAttribute('title', desc.title);

    if (desc.page.htmlContent) {
      const patched = patchHtmlForOffline(desc.page.htmlContent);
      const blob = new Blob([patched], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      state.blobUrls.push(blobUrl);
      iframe.src = blobUrl;
    } else if (desc.page.src) {
      iframe.src = desc.page.src;
    }

    wrap.appendChild(iframe);
    slotEl.appendChild(wrap);
    applyIframeScale(wrap, iframe);
    requestAnimationFrame(() => applyIframeScale(wrap, iframe));
  }

  function applyIframeScale(wrap, iframe) {
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (!w || !h) return;

    const minDesktopWidth = state.viewMode === 'spread' ? 1160 : 1080;

    if (state.scaleMode === 'fit' && w < minDesktopWidth) {
      const scale = w / minDesktopWidth;
      const virtualH = Math.ceil(h / scale);
      iframe.style.width = minDesktopWidth + 'px';
      iframe.style.height = virtualH + 'px';
      iframe.style.transform = `scale(${scale})`;
    } else {
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.transform = 'none';
    }
  }

  function rescaleVisibleIframes() {
    document.querySelectorAll('.sim-frame-wrap').forEach((wrap) => {
      const iframe = wrap.querySelector('.sim-iframe');
      if (iframe) applyIframeScale(wrap, iframe);
    });
  }

  function renderCoverHtml() {
    const b = state.book;
    const themeCls =
      b.coverTheme === 'ocean' ? 'theme-ocean' :
      b.coverTheme === 'violet' ? 'theme-violet' :
      b.coverTheme === 'emerald' ? 'theme-emerald' : '';

    const lastIdx = state.progress[b.id] || 0;
    const hasResume = lastIdx >= 2 && lastIdx < getTotalLogicalPages();
    const resumeDesc = hasResume ? getPageDescriptor(lastIdx) : null;
    const totalBooksCount = getAllLibraryBooks().length;

    return `
      <div class="native-page cover-page ${themeCls}">
        <div class="cover-frame">
          <div class="cover-badge">EBOOK TƯƠNG TÁC • ONLINE &amp; OFFLINE</div>
          <svg class="cover-crest" viewBox="0 0 110 120" fill="none">
            <path d="M55 4 C77 4 93 13 96 24 L102 27 L102 78 C102 95 76 109 55 117 C34 109 8 95 8 78 L8 27 L14 24 C17 13 33 4 55 4 Z" fill="#172736" stroke="#fbbf24" stroke-width="3.2"/>
            <path d="M16 28 L13 30 L13 77 C13 91 37 104 55 111 C73 104 97 91 97 77 L97 30 L94 28" stroke="#fde68a" stroke-width="1.2" opacity="0.7"/>
            <circle cx="55" cy="56" r="5.5" fill="#fbbf24"/>
            <ellipse cx="55" cy="56" rx="24" ry="9" stroke="#fbbf24" stroke-width="1.8" transform="rotate(30 55 56)"/>
            <ellipse cx="55" cy="56" rx="24" ry="9" stroke="#fbbf24" stroke-width="1.8" transform="rotate(-30 55 56)"/>
            <ellipse cx="55" cy="56" rx="24" ry="9" stroke="#fde68a" stroke-width="1.5" transform="rotate(90 55 56)"/>
            <text x="55" y="96" text-anchor="middle" fill="#fde68a" font-size="8.2" font-weight="800" letter-spacing="0.6">SÁCH ĐIỆN TỬ</text>
          </svg>

          <h1 class="cover-title">${escapeHtml(b.title)}</h1>
          <p class="cover-subtitle">${escapeHtml(b.subtitle || 'Tổng hợp các trang HTML tương tác được sắp xếp thành sách lật trang.')}</p>

          <div class="cover-stats">
            <span class="cover-stat-pill">${(b.chapters || []).length} Chương</span>
            <span class="cover-stat-pill">${(b.pages || []).length} Bài thí nghiệm / Trang</span>
            <span class="cover-stat-pill">${escapeHtml(b.author || 'Ebook HTML')}</span>
          </div>

          <div class="cover-actions">
            <button type="button" class="cover-cta" data-action="open-toc">
              Mở Sách &amp; Xem Mục Lục →
            </button>
            ${hasResume ? `
              <button type="button" class="cover-cta-secondary" data-action="resume-reading" data-target="${lastIdx}">
                Đọc tiếp: Bài ${resumeDesc.lessonNumber}
              </button>
            ` : ''}
            ${totalBooksCount > 1 ? `
              <button type="button" class="cover-cta-secondary" data-action="open-shelf">
                Kệ Sách (${totalBooksCount} cuốn)
              </button>
            ` : ''}
            <button type="button" class="cover-cta-secondary" data-action="open-studio">
              Nhập / Sắp Xếp HTML
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderTocPageHtml() {
    const chapters = state.book.chapters || [];
    const pages = state.book.pages || [];

    const cardsHtml = chapters.map((ch) => {
      const chPages = pages
        .map((p, i) => ({ page: p, logicalIndex: i + 2, lessonNo: i + 1 }))
        .filter((item) => item.page.chapterId === ch.id);

      const rows = chPages.map((item) => {
        const key = `${state.book.id}::${item.page.id}`;
        const isRead = !!state.readPages[key];
        const isBookmarked = !!state.bookmarks[key];
        return `
          <button type="button" class="toc-link-row" data-jump="${item.logicalIndex}">
            <span style="font-family:var(--font-mono); font-size:11.5px; color:var(--accent); font-weight:700; min-width:26px;">
              ${String(item.lessonNo).padStart(2, '0')}
            </span>
            <span style="flex:1;">${escapeHtml(item.page.title)}</span>
            ${isBookmarked ? '<span title="Đã đánh dấu">★</span>' : ''}
            ${isRead ? '<span style="color:#22c55e; font-weight:700;" title="Đã xem">✓</span>' : ''}
          </button>
        `;
      }).join('');

      return `
        <div class="toc-card">
          <div class="toc-card-head">
            <span class="toc-card-title">${escapeHtml(ch.title)}</span>
            <span style="font-size:11px; color:var(--text-muted); font-weight:700;">${chPages.length} bài</span>
          </div>
          ${ch.description ? `<p class="toc-card-desc">${escapeHtml(ch.description)}</p>` : ''}
          <div class="toc-card-list">${rows || '<span style="font-size:12px;color:var(--text-muted);">Chưa có trang nào</span>'}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="native-page toc-book-page">
        <div class="toc-book-header">
          <div>
            <div style="font-size:11.5px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:var(--accent);">
              ${escapeHtml(state.book.title)}
            </div>
            <h2 class="toc-book-heading">Mục Lục Sách</h2>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="icon-btn primary" data-jump="2">Bắt đầu Bài 01 →</button>
          </div>
        </div>
        <div class="toc-chapters-grid">${cardsHtml}</div>
      </div>
    `;
  }

  function renderBackCoverHtml() {
    return `
      <div class="native-page cover-page">
        <div class="cover-frame" style="max-width:520px;">
          <div class="cover-badge">KẾT THÚC SÁCH</div>
          <h2 class="cover-title" style="font-size:26px; margin-top:16px;">${escapeHtml(state.book.title)}</h2>
          <p class="cover-subtitle">Bạn đã hoàn thành đến trang cuối của cuốn sách này.</p>
          <div class="cover-actions">
            <button type="button" class="cover-cta" data-jump="0">Quay về Bìa Sách</button>
            <button type="button" class="cover-cta-secondary" data-jump="1">Mở Mục Lục</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindNativeSlotActions(slotEl) {
    slotEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = parseInt(btn.getAttribute('data-jump'), 10);
        flipToIndex(target);
      });
    });
    const tocBtn = slotEl.querySelector('[data-action="open-toc"]');
    if (tocBtn) tocBtn.addEventListener('click', () => flipToIndex(1));

    const resumeBtn = slotEl.querySelector('[data-action="resume-reading"]');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        flipToIndex(parseInt(resumeBtn.getAttribute('data-target'), 10));
      });
    }

    const studioBtn = slotEl.querySelector('[data-action="open-studio"]');
    if (studioBtn) studioBtn.addEventListener('click', openStudioModal);

    const shelfBtn = slotEl.querySelector('[data-action="open-shelf"]');
    if (shelfBtn) shelfBtn.addEventListener('click', openShelfModal);
  }

  /* ========================================================================
     8. BOOK VIEWPORT & 3D PAGE-FLIP ENGINE
     ======================================================================== */
  function normalizeIndexForMode(idx) {
    const total = getTotalLogicalPages();
    let clamped = Math.max(0, Math.min(idx, total - 1));
    if (state.viewMode === 'spread') {
      clamped = clamped - (clamped % 2);
    }
    return clamped;
  }

  function renderCurrentSpread() {
    revokeTempBlobUrls();
    const total = getTotalLogicalPages();
    state.currentIndex = normalizeIndexForMode(state.currentIndex);

    if (state.viewMode === 'spread') {
      el.bookViewport.classList.remove('mode-single');
      el.bookViewport.classList.add('mode-spread');
      renderSlot(el.slotLeft, state.currentIndex);
      renderSlot(el.slotRight, state.currentIndex + 1);
    } else {
      el.bookViewport.classList.remove('mode-spread');
      el.bookViewport.classList.add('mode-single');
      renderSlot(el.slotLeft, state.currentIndex);
      clearSlot(el.slotRight);
    }

    // Mark read & save progress
    markPageAsRead(state.currentIndex);
    if (state.viewMode === 'spread' && state.currentIndex + 1 < total) {
      markPageAsRead(state.currentIndex + 1);
    }
    state.progress[state.book.id] = state.currentIndex;
    saveJsonLS(LS_PROGRESS, state.progress);

    updateNavigationChrome();
    renderTocDrawer();
    syncNotesDrawerContent();
  }

  function markPageAsRead(idx) {
    if (idx < 2 || idx >= getTotalLogicalPages()) return;
    const key = getPageKey(idx);
    if (!state.readPages[key]) {
      state.readPages[key] = true;
      saveJsonLS(LS_READ_PAGES, state.readPages);
    }
  }

  function updateNavigationChrome() {
    const total = getTotalLogicalPages();
    const step = state.viewMode === 'spread' ? 2 : 1;
    const idx = state.currentIndex;

    const canPrev = idx > 0;
    const canNext = idx + step < total;

    el.btnPrevSide.disabled = !canPrev;
    el.btnPrevBottom.disabled = !canPrev;
    el.btnNextSide.disabled = !canNext;
    el.btnNextBottom.disabled = !canNext;

    el.edgeLeft.style.display = canPrev ? 'flex' : 'none';
    el.edgeRight.style.display = canNext ? 'flex' : 'none';

    // Paper stack visual thickness proportional to book progress
    const ratio = total > 1 ? idx / (total - 1) : 0;
    const leftPx = Math.round(3 + ratio * 14);
    const rightPx = Math.round(3 + (1 - ratio) * 14);
    el.stackLeft.style.setProperty('--stack-left', leftPx + 'px');
    el.stackRight.style.setProperty('--stack-right', rightPx + 'px');

    // Bottom scrubber & labels
    el.pageScrubber.max = Math.max(0, total - 1);
    el.pageScrubber.value = idx;

    const desc = getPageDescriptor(idx);
    if (idx === 0) {
      el.pageIndicator.textContent = `Bìa • 1/${total}`;
      el.currentLessonLabel.textContent = state.book.title;
    } else if (idx === 1) {
      el.pageIndicator.textContent = `Mục lục • 2/${total}`;
      el.currentLessonLabel.textContent = 'Mục lục tương tác';
    } else if (state.viewMode === 'spread' && idx + 1 < total) {
      const descR = getPageDescriptor(idx + 1);
      el.pageIndicator.textContent = `Bài ${desc.lessonNumber}–${descR.lessonNumber} • ${idx + 1}/${total}`;
      el.currentLessonLabel.textContent = `${desc.title}  |  ${descR.title}`;
    } else {
      el.pageIndicator.textContent = `Bài ${desc.lessonNumber} • ${idx + 1}/${total}`;
      el.currentLessonLabel.textContent = `${desc.chapterTitle} — ${desc.title}`;
    }

    // Bookmark & Notes active highlight
    const key = getPageKey(idx);
    el.btnBookmark.classList.toggle('active', !!state.bookmarks[key]);
    el.btnNotes.classList.toggle('active', !!(state.notes[key] && state.notes[key].trim()));

    // Open in new tab only available for external src files
    const hasSrc = desc.kind === 'html' && (desc.page.src || desc.page.htmlContent);
    el.btnOpenExternal.disabled = !hasSrc;
  }

  function populateFlipFaces(fromIdx, toIdx, dir) {
    const fromDesc = getPageDescriptor(fromIdx);
    const toDesc = getPageDescriptor(toIdx);

    const makeFaceHtml = (desc, labelPrefix) => `
      <div class="flip-sheen"></div>
      <div>
        <div class="flip-face-kicker">${escapeHtml(desc.chapterTitle || state.book.title)}</div>
        <h3 class="flip-face-title">${escapeHtml(desc.title)}</h3>
        <div class="flip-face-sub">${labelPrefix}</div>
        <div class="flip-face-lines">
          <span style="width:92%"></span>
          <span style="width:78%"></span>
          <span style="width:86%"></span>
          <span style="width:64%"></span>
        </div>
      </div>
      <div class="flip-face-footer">
        <span>${escapeHtml(state.book.title)}</span>
        <span>Trang ${desc.index + 1} / ${getTotalLogicalPages()}</span>
      </div>
    `;

    if (dir === 'next') {
      el.flipFaceFront.innerHTML = makeFaceHtml(fromDesc, 'Đang lật sang trang kế tiếp...');
      el.flipFaceBack.innerHTML = makeFaceHtml(toDesc, 'Đang mở nội dung...');
    } else {
      el.flipFaceFront.innerHTML = makeFaceHtml(toDesc, 'Đang mở nội dung...');
      el.flipFaceBack.innerHTML = makeFaceHtml(fromDesc, 'Đang lật về trang trước...');
    }
  }

  function flipToIndex(rawTargetIndex, instant = false) {
    const target = normalizeIndexForMode(rawTargetIndex);
    if (target === state.currentIndex) return;

    if (instant || state.isFlipping) {
      state.currentIndex = target;
      renderCurrentSpread();
      return;
    }

    const dir = target > state.currentIndex ? 'next' : 'prev';
    const fromIdx = state.currentIndex;

    state.isFlipping = true;
    playFlipSound();

    el.flipOverlay.className = `flip-overlay-stage active ${state.viewMode} dir-${dir}`;
    populateFlipFaces(fromIdx, target, dir);

    const startDeg = dir === 'next' ? 0 : -180;
    const endDeg = dir === 'next' ? -180 : 0;

    el.flipLeaf.style.transition = 'none';
    el.flipLeaf.style.transform = `rotateY(${startDeg}deg)`;
    el.flipShadow.style.background = 'rgba(0,0,0,0.22)';

    // Render destination behind the turning leaf so simulation preloads cleanly
    state.currentIndex = target;
    renderCurrentSpread();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.flipLeaf.style.transition = 'transform 0.56s cubic-bezier(0.22, 1, 0.36, 1)';
        el.flipLeaf.style.transform = `rotateY(${endDeg}deg)`;
        el.flipShadow.style.background = 'rgba(0,0,0,0)';
      });
    });

    setTimeout(() => {
      el.flipOverlay.classList.remove('active');
      el.flipLeaf.style.transition = 'none';
      state.isFlipping = false;
    }, 580);
  }

  function stepPage(deltaSign) {
    const step = state.viewMode === 'spread' ? 2 : 1;
    flipToIndex(state.currentIndex + deltaSign * step);
  }

  /* ========================================================================
     9. INTERACTIVE CORNER / EDGE DRAG-TO-PEEL
     ======================================================================== */
  function setupEdgeDrag(zoneEl, dir) {
    let dragging = false;
    let startX = 0;
    let moved = false;
    let currentProgress = 0;

    zoneEl.addEventListener('pointerdown', (e) => {
      if (state.isFlipping) return;
      const step = state.viewMode === 'spread' ? 2 : 1;
      const target = dir === 'next' ? state.currentIndex + step : state.currentIndex - step;
      const total = getTotalLogicalPages();
      if (target < 0 || target >= total) return;

      dragging = true;
      moved = false;
      startX = e.clientX;
      currentProgress = 0;
      zoneEl.setPointerCapture(e.pointerId);

      el.flipOverlay.className = `flip-overlay-stage active ${state.viewMode} dir-${dir}`;
      populateFlipFaces(state.currentIndex, normalizeIndexForMode(target), dir);
      el.flipLeaf.style.transition = 'none';
      const baseDeg = dir === 'next' ? 0 : -180;
      el.flipLeaf.style.transform = `rotateY(${baseDeg}deg)`;
    });

    zoneEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) moved = true;

      const span = Math.max(220, el.bookViewport.clientWidth * 0.55);
      if (dir === 'next') {
        currentProgress = Math.max(0, Math.min(1, -dx / span));
        const deg = -180 * currentProgress;
        el.flipLeaf.style.transform = `rotateY(${deg}deg)`;
      } else {
        currentProgress = Math.max(0, Math.min(1, dx / span));
        const deg = -180 + 180 * currentProgress;
        el.flipLeaf.style.transform = `rotateY(${deg}deg)`;
      }
      const shadowAlpha = Math.sin(currentProgress * Math.PI) * 0.36;
      el.flipShadow.style.background = `rgba(0,0,0,${shadowAlpha.toFixed(3)})`;
    });

    const finishDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      try {
        zoneEl.releasePointerCapture(e.pointerId);
      } catch {}

      const step = state.viewMode === 'spread' ? 2 : 1;
      const target = normalizeIndexForMode(dir === 'next' ? state.currentIndex + step : state.currentIndex - step);

      // Click without drag OR dragged past 22% completes the turn
      if (!moved || currentProgress >= 0.22) {
        if (!moved) {
          el.flipOverlay.classList.remove('active');
          stepPage(dir === 'next' ? 1 : -1);
          return;
        }
        state.isFlipping = true;
        playFlipSound();
        state.currentIndex = target;
        renderCurrentSpread();

        const endDeg = dir === 'next' ? -180 : 0;
        el.flipLeaf.style.transition = 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)';
        el.flipLeaf.style.transform = `rotateY(${endDeg}deg)`;
        el.flipShadow.style.background = 'rgba(0,0,0,0)';
        setTimeout(() => {
          el.flipOverlay.classList.remove('active');
          state.isFlipping = false;
        }, 380);
      } else {
        // Spring back
        const cancelDeg = dir === 'next' ? 0 : -180;
        el.flipLeaf.style.transition = 'transform 0.25s ease-out';
        el.flipLeaf.style.transform = `rotateY(${cancelDeg}deg)`;
        el.flipShadow.style.background = 'rgba(0,0,0,0)';
        setTimeout(() => {
          el.flipOverlay.classList.remove('active');
        }, 260);
      }
    };

    zoneEl.addEventListener('pointerup', finishDrag);
    zoneEl.addEventListener('pointercancel', finishDrag);
  }

  /* ========================================================================
     10. TABLE OF CONTENTS DRAWER & BOOKMARKS & NOTES
     ======================================================================== */
  function renderTocDrawer() {
    const pages = state.book.pages || [];
    const chapters = state.book.chapters || [];
    const query = state.searchQuery.trim().toLowerCase();

    // Update overall read percentage
    let readCount = 0;
    pages.forEach((p) => {
      if (state.readPages[`${state.book.id}::${p.id}`]) readCount++;
    });
    const pct = pages.length ? Math.round((readCount / pages.length) * 100) : 0;
    el.tocProgressBadge.textContent = `${readCount}/${pages.length} (${pct}%)`;

    let html = `
      <div style="display:flex; gap:6px; margin-bottom:10px;">
        <button type="button" class="toc-page-item ${state.currentIndex === 0 ? 'active' : ''}" data-toc-jump="0" style="flex:1; justify-content:center; border:1px solid var(--panel-border);">
          Bìa sách
        </button>
        <button type="button" class="toc-page-item ${state.currentIndex === 1 ? 'active' : ''}" data-toc-jump="1" style="flex:1; justify-content:center; border:1px solid var(--panel-border);">
          Mục lục lớn
        </button>
      </div>
    `;

    chapters.forEach((ch) => {
      const chItems = pages
        .map((p, idx) => ({ page: p, lessonNo: idx + 1, logicalIdx: idx + 2 }))
        .filter((item) => item.page.chapterId === ch.id)
        .filter((item) => {
          const key = `${state.book.id}::${item.page.id}`;
          if (state.tocFilter === 'bookmarked' && !state.bookmarks[key]) return false;
          if (!query) return true;
          return (
            item.page.title.toLowerCase().includes(query) ||
            ch.title.toLowerCase().includes(query) ||
            String(item.lessonNo) === query
          );
        });

      if (chItems.length === 0 && (query || state.tocFilter === 'bookmarked')) return;

      html += `
        <div class="toc-chapter">
          <div class="toc-chapter-btn">
            <span style="display:flex; align-items:center; gap:8px;">
              <span class="toc-chapter-dot" style="background:${ch.accent || '#f59e0b'}"></span>
              <span>${escapeHtml(ch.title)}</span>
            </span>
            <span style="font-size:11px; color:var(--text-muted);">${chItems.length}</span>
          </div>
          <div class="toc-chapter-pages">
            ${chItems.map((item) => {
              const key = `${state.book.id}::${item.page.id}`;
              const isActive =
                state.currentIndex === item.logicalIdx ||
                (state.viewMode === 'spread' && state.currentIndex + 1 === item.logicalIdx);
              const hasMark = !!state.bookmarks[key];
              const isRead = !!state.readPages[key];
              const hasNote = !!(state.notes[key] && state.notes[key].trim());
              return `
                <button type="button" class="toc-page-item ${isActive ? 'active' : ''}" data-toc-jump="${item.logicalIdx}">
                  <span class="toc-page-num">${String(item.lessonNo).padStart(2, '0')}</span>
                  <span class="toc-page-title">${escapeHtml(item.page.title)}</span>
                  <span class="toc-badges">
                    ${hasNote ? '<span title="Có ghi chú" style="font-size:11px;">✎</span>' : ''}
                    ${hasMark ? '<span title="Đã đánh dấu" style="color:#fbbf24;">★</span>' : ''}
                    ${isRead ? '<span title="Đã xem" style="color:#22c55e;">✓</span>' : ''}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    });

    el.tocList.innerHTML = html;
    el.tocList.querySelectorAll('[data-toc-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = parseInt(btn.getAttribute('data-toc-jump'), 10);
        flipToIndex(target);
        if (window.innerWidth <= 1024) {
          setTocOpen(false);
        }
      });
    });
  }

  function setTocOpen(open) {
    state.tocOpen = open;
    el.tocDrawer.classList.toggle('collapsed', !open);
    el.btnToc.classList.toggle('active', open);
    savePrefs();
    setTimeout(rescaleVisibleIframes, 310);
  }

  function toggleBookmark() {
    const key = getPageKey(state.currentIndex);
    if (state.bookmarks[key]) {
      delete state.bookmarks[key];
      showToast('Đã bỏ đánh dấu trang');
    } else {
      state.bookmarks[key] = true;
      showToast('Đã đánh dấu trang này ★');
    }
    saveJsonLS(LS_BOOKMARKS, state.bookmarks);
    updateNavigationChrome();
    renderTocDrawer();
  }

  function syncNotesDrawerContent() {
    const desc = getPageDescriptor(state.currentIndex);
    const key = getPageKey(state.currentIndex);
    el.notesPageLabel.textContent = desc.kind === 'html'
      ? `Bài ${desc.lessonNumber}: ${desc.title}`
      : desc.title;
    el.notesTextarea.value = state.notes[key] || '';
  }

  /* ========================================================================
     11. VIEW MODE, SCALE, THEME, FULLSCREEN & ONLINE STATUS
     ======================================================================== */
  function applyTheme(theme) {
    state.theme = theme;
    el.html.setAttribute('data-theme', theme);
    const labels = { dark: 'Tối', warm: 'Giấy ấm', light: 'Sáng' };
    el.themeLabel.textContent = labels[theme] || 'Tối';
    savePrefs();
  }

  function cycleTheme() {
    const order = ['dark', 'warm', 'light'];
    const next = order[(order.indexOf(state.theme) + 1) % order.length];
    applyTheme(next);
  }

  function applyViewMode(mode) {
    state.viewMode = mode;
    el.viewModeLabel.textContent = mode === 'spread' ? '2 Trang' : '1 Trang';
    el.btnViewMode.classList.toggle('active', mode === 'spread');
    savePrefs();
    renderCurrentSpread();
  }

  function applyScaleMode(mode) {
    state.scaleMode = mode;
    el.scaleModeLabel.textContent = mode === 'fit' ? 'Tự khớp' : 'Đầy khung';
    savePrefs();
    rescaleVisibleIframes();
  }

  function updateOnlineStatusUI() {
    const isFile = window.location.protocol === 'file:';
    el.statusPill.classList.remove('offline', 'local-file');
    if (isFile) {
      el.statusPill.classList.add('local-file');
      el.statusText.textContent = navigator.onLine ? 'File Cục Bộ (Online)' : 'File Cục Bộ (Offline)';
    } else if (!navigator.onLine) {
      el.statusPill.classList.add('offline');
      el.statusText.textContent = 'Offline • Sẵn sàng';
    } else {
      el.statusText.textContent = 'Online • PWA Cache';
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && /^https?:/.test(window.location.protocol)) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {
          // Silent fail if blocked
        });
    }
  }

  /* ========================================================================
     12. BOOKSHELF & BOOK STUDIO: IMPORT HTML, ORGANIZE, SAVE, EXPORT
     ======================================================================== */
  function getBuiltInBooks() {
    if (Array.isArray(window.DEFAULT_EBOOKS) && window.DEFAULT_EBOOKS.length) {
      return window.DEFAULT_EBOOKS.map((b) => deepClone(b));
    }
    if (window.DEFAULT_EBOOK) {
      return [deepClone(window.DEFAULT_EBOOK)];
    }
    return [];
  }

  function getAllLibraryBooks() {
    const builtIns = getBuiltInBooks();
    const builtInIds = new Set(builtIns.map((b) => b.id));
    const customs = state.savedBooks
      .filter((b) => !builtInIds.has(b.id))
      .map((b) => deepClone(b));
    return [...builtIns, ...customs];
  }

  function updateBookshelfBadge() {
    if (el.bookshelfCount) {
      el.bookshelfCount.textContent = getAllLibraryBooks().length;
    }
  }

  function openShelfModal() {
    renderShelfModal();
    el.shelfModal.classList.add('open');
  }

  function closeShelfModal() {
    el.shelfModal.classList.remove('open');
  }

  function renderShelfModal() {
    const allBooks = getAllLibraryBooks();
    el.shelfGrid.innerHTML = allBooks.map((bk) => {
      const isActive = bk.id === state.book.id;
      const pagesCount = (bk.pages || []).length;
      const chCount = (bk.chapters || []).length;
      return `
        <button type="button" class="shelf-book-card ${isActive ? 'active' : ''}" data-cover="${escapeHtml(bk.coverTheme || 'amber-navy')}" data-shelf-book="${escapeHtml(bk.id)}">
          <div>
            <div class="shelf-book-spine" style="margin-bottom:12px;"></div>
            <div style="font-size:10.5px; font-weight:800; letter-spacing:0.06em; text-transform:uppercase; color:var(--accent-light); margin-bottom:4px;">
              ${bk.isDefault ? 'Thư mục dự án' : 'Đã lưu Offline'} ${isActive ? '• Đang mở' : ''}
            </div>
            <div style="font-size:15px; font-weight:800; line-height:1.35; margin-bottom:6px;">
              ${escapeHtml(bk.title)}
            </div>
            <div style="font-size:12px; color:var(--text-muted); line-height:1.45;">
              ${escapeHtml(bk.subtitle || '')}
            </div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid var(--panel-border); font-size:11.5px; color:var(--text-muted); font-weight:600;">
            <span>${chCount} chương • ${pagesCount} trang</span>
            <span style="color:var(--accent);">Mở đọc →</span>
          </div>
        </button>
      `;
    }).join('');

    el.shelfGrid.querySelectorAll('[data-shelf-book]').forEach((card) => {
      card.addEventListener('click', () => {
        const id = card.getAttribute('data-shelf-book');
        const found = getAllLibraryBooks().find((b) => b.id === id);
        if (found) {
          switchActiveBook(found);
          closeShelfModal();
          showToast('Đã chuyển sang sách: ' + found.title);
        }
      });
    });
  }

  function openStudioModal() {
    state.draftBook = deepClone(state.book);
    renderStudioUI();
    el.studioModal.classList.add('open');
  }

  function closeStudioModal() {
    el.studioModal.classList.remove('open');
  }

  function renderStudioUI() {
    const d = state.draftBook;
    el.editBookTitle.value = d.title || '';
    el.editBookAuthor.value = d.author || '';
    el.editBookSubtitle.value = d.subtitle || '';
    el.editCoverTheme.value = d.coverTheme || 'amber-navy';
    el.orgPageCount.textContent = d.pages.length;

    // Render Saved Books Library (Built-in folders + IndexedDB custom books)
    const allBooks = getAllLibraryBooks();
    el.savedBooksList.innerHTML = allBooks.map((bk) => {
      const isActive = bk.id === state.book.id;
      return `
        <div class="saved-book-card ${isActive ? 'active' : ''}">
          <div style="min-width:0; flex:1;">
            <div style="font-size:12.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
              ${escapeHtml(bk.title)}
            </div>
            <div style="font-size:11px; color:var(--text-muted);">
              ${(bk.pages || []).length} trang • ${bk.isDefault ? 'Sách mặc định' : 'Đã lưu Offline'}
            </div>
          </div>
          <div style="display:flex; gap:5px; flex-shrink:0;">
            <button type="button" class="org-mini-btn" data-load-book="${escapeHtml(bk.id)}">Mở</button>
            ${!bk.isDefault ? `<button type="button" class="org-mini-btn danger" data-del-book="${escapeHtml(bk.id)}">Xóa</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    el.savedBooksList.querySelectorAll('[data-load-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-load-book');
        const found = getAllLibraryBooks().find((x) => x.id === id);
        if (found) {
          switchActiveBook(deepClone(found));
          state.draftBook = deepClone(found);
          renderStudioUI();
          showToast('Đã mở sách: ' + found.title);
        }
      });
    });

    el.savedBooksList.querySelectorAll('[data-del-book]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-del-book');
        await dbDeleteBook(id);
        state.savedBooks = state.savedBooks.filter((x) => x.id !== id);
        if (state.book.id === id) {
          const fallback = getBuiltInBooks()[0] || deepClone(window.DEFAULT_EBOOK);
          switchActiveBook(fallback);
        }
        updateBookshelfBadge();
        renderStudioUI();
        showToast('Đã xóa sách khỏi thư viện');
      });
    });

    // Chapters pills
    el.chaptersPills.innerHTML = (d.chapters || []).map((ch, idx) => `
      <div style="display:inline-flex; align-items:center; gap:5px; padding:4px 8px; border-radius:8px; border:1px solid var(--panel-border); background:var(--panel-bg); font-size:11.5px;">
        <span style="width:8px; height:8px; border-radius:50%; background:${ch.accent || '#f59e0b'}"></span>
        <span>${escapeHtml(ch.title)}</span>
        <button type="button" class="org-mini-btn" data-rename-ch="${idx}" title="Đổi tên chương">✎</button>
        ${d.chapters.length > 1 ? `<button type="button" class="org-mini-btn danger" data-del-ch="${idx}" title="Xóa chương">×</button>` : ''}
      </div>
    `).join('');

    el.chaptersPills.querySelectorAll('[data-rename-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-rename-ch'), 10);
        const nextName = prompt('Nhập tên chương mới:', d.chapters[i].title);
        if (nextName && nextName.trim()) {
          d.chapters[i].title = nextName.trim();
          renderStudioUI();
        }
      });
    });

    el.chaptersPills.querySelectorAll('[data-del-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-del-ch'), 10);
        const removedId = d.chapters[i].id;
        d.chapters.splice(i, 1);
        const fallbackId = d.chapters[0].id;
        d.pages.forEach((p) => {
          if (p.chapterId === removedId) p.chapterId = fallbackId;
        });
        renderStudioUI();
      });
    });

    // Pages Organizer List with Drag & Drop
    el.organizerList.innerHTML = d.pages.map((p, idx) => {
      const chOpts = d.chapters.map((ch) =>
        `<option value="${escapeHtml(ch.id)}" ${p.chapterId === ch.id ? 'selected' : ''}>${escapeHtml(ch.title)}</option>`
      ).join('');

      return `
        <div class="org-row" draggable="true" data-org-idx="${idx}">
          <span class="org-row-num">${String(idx + 1).padStart(2, '0')}</span>
          <div class="org-row-title">
            <input type="text" class="text-input" style="padding:4px 8px; font-size:12.5px;" value="${escapeHtml(p.title)}" data-edit-page-title="${idx}" />
          </div>
          <select class="select-input" style="width:155px; padding:4px 6px; font-size:11.5px;" data-edit-page-ch="${idx}">
            ${chOpts}
          </select>
          <button type="button" class="org-mini-btn" data-move-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Lên">↑</button>
          <button type="button" class="org-mini-btn" data-move-down="${idx}" ${idx === d.pages.length - 1 ? 'disabled' : ''} title="Xuống">↓</button>
          <button type="button" class="org-mini-btn danger" data-remove-page="${idx}" title="Xóa trang">✕</button>
        </div>
      `;
    }).join('');

    // Wire organizer row events
    el.organizerList.querySelectorAll('[data-edit-page-title]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = parseInt(inp.getAttribute('data-edit-page-title'), 10);
        d.pages[i].title = inp.value;
      });
    });
    el.organizerList.querySelectorAll('[data-edit-page-ch]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const i = parseInt(sel.getAttribute('data-edit-page-ch'), 10);
        d.pages[i].chapterId = sel.value;
      });
    });
    el.organizerList.querySelectorAll('[data-move-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-move-up'), 10);
        if (i > 0) {
          [d.pages[i - 1], d.pages[i]] = [d.pages[i], d.pages[i - 1]];
          renderStudioUI();
        }
      });
    });
    el.organizerList.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-move-down'), 10);
        if (i < d.pages.length - 1) {
          [d.pages[i + 1], d.pages[i]] = [d.pages[i], d.pages[i + 1]];
          renderStudioUI();
        }
      });
    });
    el.organizerList.querySelectorAll('[data-remove-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-remove-page'), 10);
        d.pages.splice(i, 1);
        renderStudioUI();
      });
    });

    // HTML5 Drag-and-Drop Reorder
    el.organizerList.querySelectorAll('.org-row').forEach((row) => {
      row.addEventListener('dragstart', (e) => {
        state.dragIndex = parseInt(row.getAttribute('data-org-idx'), 10);
        row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        state.dragIndex = null;
      });
      row.addEventListener('dragover', (e) => {
        e.preventDefault();
      });
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const targetIdx = parseInt(row.getAttribute('data-org-idx'), 10);
        if (state.dragIndex !== null && state.dragIndex !== targetIdx) {
          const [moved] = d.pages.splice(state.dragIndex, 1);
          d.pages.splice(targetIdx, 0, moved);
          renderStudioUI();
        }
      });
    });
  }

  async function importHtmlFileList(fileList, appendMode = false) {
    const htmlFiles = Array.from(fileList).filter((f) => /\.(html|htm)$/i.test(f.name));
    if (!htmlFiles.length) {
      showToast('Không tìm thấy file .html hoặc .htm nào');
      return;
    }

    // Sort naturally by relative path or filename
    htmlFiles.sort((a, b) => naturalCompare(a.webkitRelativePath || a.name, b.webkitRelativePath || b.name));

    const accents = ['#f59e0b', '#38bdf8', '#a78bfa', '#34d399', '#fb7185'];
    let targetBook;

    if (appendMode && state.draftBook) {
      targetBook = state.draftBook;
    } else {
      const rootFolder = htmlFiles[0].webkitRelativePath
        ? htmlFiles[0].webkitRelativePath.split('/')[0]
        : 'Sách Ebook HTML Mới';
      targetBook = {
        id: 'book-' + Date.now(),
        isDefault: false,
        title: rootFolder.replace(/[_-]+/g, ' '),
        subtitle: `Tạo từ ${htmlFiles.length} file HTML cục bộ`,
        author: 'Thư viện cá nhân',
        coverTheme: 'amber-navy',
        chapters: [],
        pages: []
      };
    }

    const chapterMap = new Map();
    targetBook.chapters.forEach((c) => chapterMap.set(c.title.toLowerCase(), c));

    const getOrCreateChapter = (chName) => {
      const key = chName.toLowerCase();
      if (chapterMap.has(key)) return chapterMap.get(key);
      const ch = {
        id: 'ch-' + (targetBook.chapters.length + 1) + '-' + Math.random().toString(36).slice(2, 6),
        title: chName,
        description: '',
        accent: accents[targetBook.chapters.length % accents.length]
      };
      targetBook.chapters.push(ch);
      chapterMap.set(key, ch);
      return ch;
    };

    for (let i = 0; i < htmlFiles.length; i++) {
      const file = htmlFiles[i];
      const text = await file.text();
      const rel = file.webkitRelativePath || file.name;
      const parts = rel.split('/');
      // Determine chapter from subfolder if present
      let chName = targetBook.chapters[0] ? targetBook.chapters[0].title : 'Chương 1: Nội dung chính';
      if (parts.length >= 3) {
        chName = formatChapterFolderName(parts[parts.length - 2]);
      } else if (parts.length === 2 && appendMode === false) {
        chName = 'Chương 1: Nội dung chính';
      }
      const ch = getOrCreateChapter(chName);
      const title = extractTitleFromHtml(text, file.name);
      targetBook.pages.push({
        id: 'pg-' + Date.now() + '-' + i,
        chapterId: ch.id,
        title,
        fileName: rel,
        htmlContent: text
      });
    }

    state.draftBook = targetBook;
    renderStudioUI();
    showToast(`Đã nhập ${htmlFiles.length} file HTML thành công!`);
  }

  function formatChapterFolderName(folder) {
    if (/^chuong\s*(\d+)$/i.test(folder)) {
      const num = folder.match(/(\d+)/)[1];
      return `Chương ${num}`;
    }
    return folder.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }

  async function saveDraftAndActivate() {
    const d = state.draftBook;
    d.title = el.editBookTitle.value.trim() || 'Sách Ebook HTML';
    d.author = el.editBookAuthor.value.trim() || 'Tác giả';
    d.subtitle = el.editBookSubtitle.value.trim();
    d.coverTheme = el.editCoverTheme.value;

    if (d.isDefault) {
      // Save edits of default book as a new custom copy so original remains safe
      d.id = 'book-' + Date.now();
      d.isDefault = false;
    }

    try {
      await dbSaveBook(d);
      const idx = state.savedBooks.findIndex((x) => x.id === d.id);
      if (idx >= 0) state.savedBooks[idx] = deepClone(d);
      else state.savedBooks.push(deepClone(d));

      switchActiveBook(deepClone(d));
      closeStudioModal();
      showToast('Đã lưu & mở sách "' + d.title + '"!');
    } catch (err) {
      showToast('Lỗi khi lưu sách vào bộ nhớ: ' + err.message);
    }
  }

  function switchActiveBook(bookObj) {
    state.book = bookObj;
    el.topbarTitle.textContent = bookObj.title;
    el.topbarSub.textContent = `${(bookObj.pages || []).length} trang HTML`;
    state.currentIndex = 0;
    updateBookshelfBadge();
    savePrefs();
    renderCurrentSpread();
  }

  async function exportStandaloneHtmlBook() {
    const d = state.draftBook || state.book;
    showToast('Đang đóng gói các trang HTML thành 1 file Ebook độc lập...');

    const packedBook = deepClone(d);
    packedBook.isDefault = false;

    const vendorToCdn = [
      ['../assets/vendor/tailwindcss.js', 'https://cdn.tailwindcss.com'],
      ['../assets/vendor/three/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'],
      ['../assets/vendor/three/OrbitControls.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'],
      ['../assets/vendor/katex/auto-render.min.js', 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/contrib/auto-render.min.js'],
      ['../assets/vendor/katex/katex.min.js', 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.js'],
      ['../assets/vendor/katex/katex.min.css', 'https://cdn.jsdelivr.net/npm/katex@0.16.9/dist/katex.min.css'],
      ['../assets/vendor/mathjax/tex-svg.js', 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg.js'],
      ['../assets/vendor/Tone.js', 'https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js'],
      ['../assets/vendor/fontawesome/css/all.min.css', 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css']
    ];

    for (let i = 0; i < packedBook.pages.length; i++) {
      const pg = packedBook.pages[i];
      if (!pg.htmlContent && pg.src) {
        try {
          const resp = await fetch(pg.src);
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          pg.htmlContent = await resp.text();
          delete pg.src;
        } catch {
          showToast('Cần chạy qua server (Mo_Ebook_Offline.bat) hoặc nhập thư mục HTML để đóng gói tất cả file.');
          return;
        }
      }
      if (pg.htmlContent) {
        for (const [localPath, cdnUrl] of vendorToCdn) {
          if (pg.htmlContent.includes(localPath)) {
            pg.htmlContent = pg.htmlContent.split(localPath).join(cdnUrl);
          }
        }
      }
    }

    // Grab current app CSS & JS to build a completely self-contained single-file flipbook
    let cssText = '';
    let jsText = '';
    try {
      cssText = await (await fetch('./assets/css/app.css')).text();
      jsText = await (await fetch('./assets/js/app.js')).text();
    } catch {
      showToast('Không thể đọc tài nguyên app trên giao thức file://. Hãy chạy qua Mo_Ebook_Offline.bat!');
      return;
    }

    const safeBookJson = JSON.stringify(packedBook).replace(/<\/script>/gi, '<\\/script>');
    const cloneRoot = document.documentElement.cloneNode(true);
    ['#slot-left', '#slot-right', '#toc-list', '#saved-books-list', '#organizer-list', '#chapters-pills'].forEach((sel) => {
      const node = cloneRoot.querySelector(sel);
      if (node) node.innerHTML = '';
    });
    const studioNode = cloneRoot.querySelector('#studio-modal');
    if (studioNode) studioNode.classList.remove('open');
    const notesNode = cloneRoot.querySelector('#notes-drawer');
    if (notesNode) notesNode.classList.remove('open');

    const docHtml = cloneRoot.outerHTML
      .replace(/<link[^>]+href=["']\.\/assets\/css\/app\.css["'][^>]*>/i, `<style>\n${cssText}\n</style>`)
      .replace(/<link[^>]+href=["']\.\/manifest\.webmanifest["'][^>]*>/i, '')
      .replace(/<script[^>]+src=["']\.\/books\/default-book\.js["'][^>]*><\/script>/i, `<script>window.IS_STANDALONE_EXPORT = true; window.DEFAULT_EBOOK = ${safeBookJson};<\/script>`)
      .replace(/<script[^>]+src=["']\.\/assets\/js\/app\.js["'][^>]*><\/script>/i, `<script>\n${jsText.replace(/<\/script>/gi, '<\\/script>')}\n<\/script>`);

    const blob = new Blob(['<!DOCTYPE html>\n' + docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(packedBook.title)}_ebook_offline.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file Ebook độc lập thành công!');
  }

  /* ========================================================================
     13. EVENT LISTENERS & INITIALIZATION
     ======================================================================== */
  function bindEvents() {
    el.btnToc.addEventListener('click', () => setTocOpen(!state.tocOpen));
    el.btnCover.addEventListener('click', () => flipToIndex(0));

    el.btnViewMode.addEventListener('click', () => {
      applyViewMode(state.viewMode === 'single' ? 'spread' : 'single');
    });
    el.btnScaleMode.addEventListener('click', () => {
      applyScaleMode(state.scaleMode === 'fit' ? 'fill' : 'fit');
    });
    el.btnTheme.addEventListener('click', cycleTheme);
    el.btnBookmark.addEventListener('click', toggleBookmark);

    el.btnSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      el.btnSound.classList.toggle('active', state.soundEnabled);
      savePrefs();
      showToast(state.soundEnabled ? 'Đã bật âm thanh lật trang' : 'Đã tắt âm thanh lật trang');
    });

    el.btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    el.statusPill.addEventListener('click', () => {
      if (window.location.protocol === 'file:') {
        showToast('Mẹo: Chạy file Mo_Ebook_Offline.bat để kích hoạt bộ nhớ đệm PWA 100% không cần mạng!');
      } else {
        showToast(navigator.onLine ? 'Đang kết nối mạng • Đã lưu bộ nhớ Offline PWA' : 'Đang chạy ở chế độ Offline từ bộ nhớ đệm PWA');
      }
    });

    // Navigation buttons & scrubber
    el.btnPrevSide.addEventListener('click', () => stepPage(-1));
    el.btnNextSide.addEventListener('click', () => stepPage(1));
    el.btnPrevBottom.addEventListener('click', () => stepPage(-1));
    el.btnNextBottom.addEventListener('click', () => stepPage(1));

    el.pageScrubber.addEventListener('input', () => {
      const target = parseInt(el.pageScrubber.value, 10);
      flipToIndex(target, true);
    });

    el.btnOpenExternal.addEventListener('click', () => {
      const desc = getPageDescriptor(state.currentIndex);
      if (desc.kind !== 'html') return;
      if (desc.page.src) {
        window.open(desc.page.src, '_blank');
      } else if (desc.page.htmlContent) {
        const blob = new Blob([patchHtmlForOffline(desc.page.htmlContent)], { type: 'text/html;charset=utf-8' });
        window.open(URL.createObjectURL(blob), '_blank');
      }
    });

    // Edge drag-to-flip
    setupEdgeDrag(el.edgeLeft, 'prev');
    setupEdgeDrag(el.edgeRight, 'next');

    // TOC search & filter
    el.tocSearch.addEventListener('input', () => {
      state.searchQuery = el.tocSearch.value;
      renderTocDrawer();
    });
    document.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.filter-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        state.tocFilter = chip.getAttribute('data-filter');
        renderTocDrawer();
      });
    });

    // Notes drawer
    el.btnNotes.addEventListener('click', () => {
      el.notesDrawer.classList.toggle('open');
      syncNotesDrawerContent();
    });
    el.btnCloseNotes.addEventListener('click', () => el.notesDrawer.classList.remove('open'));
    el.notesTextarea.addEventListener('input', () => {
      const key = getPageKey(state.currentIndex);
      state.notes[key] = el.notesTextarea.value;
      saveJsonLS(LS_NOTES, state.notes);
      updateNavigationChrome();
      renderTocDrawer();
    });
    el.btnClearNote.addEventListener('click', () => {
      const key = getPageKey(state.currentIndex);
      delete state.notes[key];
      el.notesTextarea.value = '';
      saveJsonLS(LS_NOTES, state.notes);
      updateNavigationChrome();
      renderTocDrawer();
    });

    // Studio modal & Bookshelf modal
    el.btnBookshelf.addEventListener('click', openShelfModal);
    el.btnCloseShelf.addEventListener('click', closeShelfModal);
    el.btnShelfToStudio.addEventListener('click', () => {
      closeShelfModal();
      openStudioModal();
    });
    el.shelfModal.addEventListener('click', (e) => {
      if (e.target === el.shelfModal) closeShelfModal();
    });

    el.btnStudio.addEventListener('click', openStudioModal);
    el.btnCloseStudio.addEventListener('click', closeStudioModal);
    el.studioModal.addEventListener('click', (e) => {
      if (e.target === el.studioModal) closeStudioModal();
    });

    let appendNextImport = false;
    el.btnPickFiles.addEventListener('click', () => {
      appendNextImport = false;
      el.inputFiles.click();
    });
    el.btnPickFolder.addEventListener('click', () => {
      appendNextImport = false;
      el.inputFolder.click();
    });
    el.btnAppendFiles.addEventListener('click', () => {
      appendNextImport = true;
      el.inputFiles.click();
    });

    el.inputFiles.addEventListener('change', (e) => {
      if (e.target.files.length) importHtmlFileList(e.target.files, appendNextImport);
      e.target.value = '';
    });
    el.inputFolder.addEventListener('change', (e) => {
      if (e.target.files.length) importHtmlFileList(e.target.files, false);
      e.target.value = '';
    });

    // Drag & Drop files onto Studio Dropzone
    el.studioDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.studioDropzone.classList.add('dragover');
    });
    el.studioDropzone.addEventListener('dragleave', () => {
      el.studioDropzone.classList.remove('dragover');
    });
    el.studioDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      el.studioDropzone.classList.remove('dragover');
      if (e.dataTransfer.files.length) {
        importHtmlFileList(e.dataTransfer.files, false);
      }
    });

    el.btnAddChapter.addEventListener('click', () => {
      const name = prompt('Nhập tên chương mới:', `Chương ${(state.draftBook.chapters || []).length + 1}`);
      if (name && name.trim()) {
        state.draftBook.chapters.push({
          id: 'ch-' + Date.now(),
          title: name.trim(),
          description: '',
          accent: '#38bdf8'
        });
        renderStudioUI();
      }
    });

    el.btnNaturalSort.addEventListener('click', () => {
      state.draftBook.pages.sort((a, b) => naturalCompare(a.fileName || a.title, b.fileName || b.title));
      renderStudioUI();
      showToast('Đã sắp xếp lại trang theo thứ tự số tự nhiên');
    });

    el.btnSaveBook.addEventListener('click', saveDraftAndActivate);
    el.btnExportHtml.addEventListener('click', exportStandaloneHtmlBook);

    el.btnNewEmptyBook.addEventListener('click', () => {
      state.draftBook = {
        id: 'book-' + Date.now(),
        isDefault: false,
        title: 'Cuốn Sách HTML Mới',
        subtitle: 'Tự sắp xếp từ các file HTML',
        author: 'Tôi',
        coverTheme: 'ocean',
        chapters: [{ id: 'ch-1', title: 'Chương 1: Mở đầu', description: '', accent: '#38bdf8' }],
        pages: []
      };
      renderStudioUI();
    });

    el.btnExportJson.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state.draftBook, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(state.draftBook.title)}.ebook.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    el.btnImportJson.addEventListener('click', () => el.inputJson.click());
    el.inputJson.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const obj = JSON.parse(await file.text());
        if (obj && Array.isArray(obj.pages)) {
          obj.id = obj.id && obj.id !== 'default-vatly12' ? obj.id : 'book-' + Date.now();
          obj.isDefault = false;
          state.draftBook = obj;
          renderStudioUI();
          showToast('Đã nhập cấu hình sách JSON!');
        }
      } catch {
        showToast('File JSON không hợp lệ');
      }
      e.target.value = '';
    });

    // Keyboard shortcuts (ignored when typing inside inputs/textareas)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        stepPage(1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        stepPage(-1);
      } else if (e.key === 'Home') {
        flipToIndex(0);
      } else if (e.key === 'End') {
        flipToIndex(getTotalLogicalPages() - 1);
      } else if (e.key.toLowerCase() === 'm') {
        setTocOpen(!state.tocOpen);
      } else if (e.key.toLowerCase() === 'v') {
        applyViewMode(state.viewMode === 'single' ? 'spread' : 'single');
      } else if (e.key.toLowerCase() === 'b') {
        toggleBookmark();
      } else if (e.key.toLowerCase() === 'n') {
        el.notesDrawer.classList.toggle('open');
        syncNotesDrawerContent();
      } else if (e.key.toLowerCase() === 'f') {
        el.btnFullscreen.click();
      }
    });

    window.addEventListener('resize', rescaleVisibleIframes);
    window.addEventListener('online', updateOnlineStatusUI);
    window.addEventListener('offline', updateOnlineStatusUI);
  }

  async function init() {
    loadPrefs();
    applyTheme(state.theme);
    el.btnSound.classList.toggle('active', state.soundEnabled);
    el.viewModeLabel.textContent = state.viewMode === 'spread' ? '2 Trang' : '1 Trang';
    el.btnViewMode.classList.toggle('active', state.viewMode === 'spread');
    el.scaleModeLabel.textContent = state.scaleMode === 'fit' ? 'Tự khớp' : 'Đầy khung';

    state.savedBooks = await dbGetAllBooks();
    const allAvailable = getAllLibraryBooks();
    if (state.activeBookId) {
      const matched = allAvailable.find((b) => b.id === state.activeBookId);
      if (matched) state.book = deepClone(matched);
    }

    el.topbarTitle.textContent = state.book.title;
    el.topbarSub.textContent = `${(state.book.pages || []).length} trang HTML`;
    updateBookshelfBadge();

    bindEvents();
    setTocOpen(state.tocOpen);
    updateOnlineStatusUI();
    registerServiceWorker();

    // Start at cover (with quick Resume button on cover if they read before)
    state.currentIndex = 0;
    renderCurrentSpread();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
