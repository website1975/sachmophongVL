const CACHE_VERSION = 'ebook-html-20261230-064859';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/app.js',
  './assets/icons/book-icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './books/default-book.js',
  './assets/vendor/tailwindcss.js',
  './assets/vendor/Tone.js',
  './assets/vendor/three/three.min.js',
  './assets/vendor/three/OrbitControls.js',
  './assets/vendor/katex/katex.min.css',
  './assets/vendor/katex/katex.min.js',
  './assets/vendor/katex/auto-render.min.js',
  './assets/vendor/mathjax/tex-svg.js',
  './assets/vendor/fontawesome/css/all.min.css'
];

const VENDOR_FONTS = [
  './assets/vendor/fontawesome/webfonts/fa-brands-400.woff2',
  './assets/vendor/fontawesome/webfonts/fa-regular-400.woff2',
  './assets/vendor/fontawesome/webfonts/fa-solid-900.woff2',
  './assets/vendor/fontawesome/webfonts/fa-v4compatibility.woff2',
  './assets/vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2',
  './assets/vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2',
  './assets/vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Script-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  './assets/vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2'
];

const LESSON_PAGES = [
  './chuong1/01_cautructhe.html',
  './chuong1/02_chuyenthe.html',
  './chuong1/03_Tocdobayhoi.html',
  './chuong1/04_vongtuanhoan.html',
  './chuong1/05_noinagthanhconang.html',
  './chuong1/06_conang_noinang.html',
  './chuong1/07_docodottrong.html',
  './chuong1/08_truyennhiet_muoi.html',
  './chuong1/08_truyennhietnang.html',
  './chuong1/09_thangnhietdo.html',
  './chuong1/10_do%20nhiet%20nong%20chay%20rieng.html',
  './chuong1/11_donhietdungrieng.html',
  './chuong1/12_nhiethoahoirieng.html',
  './chuong1/051_noinagthanhconang.html',
  './chuong2/1_chuyendonghatkhoi.html',
  './chuong2/2_mophongdlboyle.html',
  './chuong2/3_bongtrongkhikem.html',
  './chuong2/4_botkhi.html',
  './chuong2/5_rotnuocvaobinh.html',
  './chuong2/6_TNlboyle.html',
  './chuong2/7_mophongcharles.html',
  './chuong2/8_bombanhxe.html',
  './chuong2/9_quatrinhdangtich.html',
  './chuong3/1_tuongtactu.html',
  './chuong3/2_tutruongdangmach.html',
  './chuong3/3_canluctu.html',
  './chuong3/4_camungtu.html',
  './chuong3/5_mayphatkhungquay.html',
  './chuong3/6_mayphatkhungquay_1.html',
  './chuong3/7_micro.html',
  './chuong3/8_xyclotron.html',
  './chuong3/9_khoiphoke.html',
  './chuong3/10_pickupdien.html',
  './chuong3/11_phanhtu.html',
  './chuong3/12_maybienap.html',
  './chuong3/13_Loa.html',
  './chuong3/14_songdientu.html',
  './chuong3/15_pindinamo.html',
  './chuong3/16_nam-cham-roi-ong-dong.html',
  './chuong4/1_thinghiemrederpho.html',
  './chuong4/2_cautaohatnhan.html',
  './chuong4/3_phanunghatnhan.html',
  './chuong4/4_l%C6%B0chatnhan.html',
  './chuong4/5_lophanungphanhach.html',
  './chuong4/6_phanunghatnha.html',
  './chuong4/7_buongsuong.html',
  './chuong4/8_tiaphongxa.html',
  './chuong4/9_nhamayhatnhan.html',
  './vatly10/chuong2/1_phanbietdodoivaquangduong.html',
  './vatly10/chuong2/2_phanbietrocdovavantoc.html',
  './vatly10/chuong2/3_dotocdotrungbinh.html',
  './vatly10/chuong2/4_chuyendongdeudothi.html',
  './vatly10/chuong2/5_biendoideu.html',
  './vatly10/chuong2/6_chuyendongroitudo.html',
  './vatly10/chuong2/7_dogiatocroitudo.html',
  './vatly10/chuong2/8_nemngang.html',
  './vatly10/chuong2/9_nemxien.html',
  './vatly10/chuong3/1_mangnghienggalile.html',
  './vatly10/chuong3/1_vachamquantinh.html',
  './vatly10/chuong3/1_voyager.html',
  './vatly10/chuong3/2_dinhluat2.html',
  './vatly10/chuong3/2_dinhluat2niuton.html',
  './vatly10/chuong3/2_quantinh_khoiluong.html',
  './vatly10/chuong3/3_dinhluat3.html',
  './vatly10/chuong3/4_trongluong_cantrongluong.html',
  './vatly10/chuong3/5_lucmasattruot3d.html',
  './vatly10/chuong3/5_Lucmasattruot.html',
  './vatly10/chuong3/6_lucnang1.html',
  './vatly10/chuong3/7_khinhkhicau.html',
  './vatly10/chuong4/1_chuyenhoanangluong.html',
  './vatly10/chuong4/2_cong.html',
  './vatly10/chuong4/2_cong_1.html',
  './vatly10/chuong4/3_Dongnangthenang.html'
];

// Ánh xạ CDN bên ngoài sang bản cục bộ để chạy 100% Offline
function mapExternalUrlToLocal(urlStr) {
  if (urlStr.startsWith('https://cdn.tailwindcss.com')) {
    return './assets/vendor/tailwindcss.js';
  }
  if (urlStr.includes('three.js/r128/three.min.js')) {
    return './assets/vendor/three/three.min.js';
  }
  if (urlStr.includes('three@0.128.0/examples/js/controls/OrbitControls.js')) {
    return './assets/vendor/three/OrbitControls.js';
  }
  if (urlStr.includes('katex@0.16.9/dist/katex.min.js')) {
    return './assets/vendor/katex/katex.min.js';
  }
  if (urlStr.includes('katex@0.16.9/dist/contrib/auto-render.min.js')) {
    return './assets/vendor/katex/auto-render.min.js';
  }
  if (urlStr.includes('katex@0.16.9/dist/katex.min.css')) {
    return './assets/vendor/katex/katex.min.css';
  }
  const katexFontMatch = urlStr.match(/katex@0\.16\.9\/dist\/fonts\/([^?#]+)/);
  if (katexFontMatch) {
    return './assets/vendor/katex/fonts/' + katexFontMatch[1];
  }
  if (urlStr.includes('mathjax@3/es5/tex-svg.js')) {
    return './assets/vendor/mathjax/tex-svg.js';
  }
  if (urlStr.includes('tone/14.8.49/Tone.js')) {
    return './assets/vendor/Tone.js';
  }
  if (urlStr.includes('font-awesome/6.4.0/css/all.min.css')) {
    return './assets/vendor/fontawesome/css/all.min.css';
  }
  const faFontMatch = urlStr.match(/font-awesome\/6\.4\.0\/webfonts\/([^?#]+)/);
  if (faFontMatch) {
    return './assets/vendor/fontawesome/webfonts/' + faFontMatch[1];
  }
  return null;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const allUrls = [...CORE_ASSETS, ...VENDOR_FONTS, ...LESSON_PAGES];
      await Promise.allSettled(
        allUrls.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => null)
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = req.url;

  // 1. Kiểm tra nếu là CDN đã có bản sao cục bộ
  const localVendorPath = mapExternalUrlToLocal(url);
  if (localVendorPath) {
    event.respondWith(
      caches.match(localVendorPath).then((cached) => {
        if (cached) return cached;
        return fetch(localVendorPath).catch(() => fetch(req));
      })
    );
    return;
  }

  // 2. Google Fonts: Online thì tải, Offline thì trả CSS rỗng để không treo trang
  if (url.startsWith('https://fonts.googleapis.com') || url.startsWith('https://fonts.gstatic.com')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_VERSION).then((c) => c.put(req, clone)).catch(() => {});
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            if (url.startsWith('https://fonts.googleapis.com')) {
              return new Response('/* offline font fallback */', {
                headers: { 'Content-Type': 'text/css; charset=utf-8' }
              });
            }
            return new Response('', { status: 204 });
          })
        )
    );
    return;
  }

  // 3. Tài nguyên cùng nguồn (Same-origin)
  const reqUrl = new URL(url);
  if (reqUrl.origin === self.location.origin) {
    const pathname = reqUrl.pathname;
    const isShellOrCatalog =
      req.mode === 'navigate' ||
      pathname.endsWith('/') ||
      pathname.endsWith('/index.html') ||
      pathname.endsWith('/books/default-book.js') ||
      pathname.endsWith('/assets/js/app.js') ||
      pathname.endsWith('/assets/css/app.css') ||
      pathname.endsWith('/manifest.webmanifest');

    if (isShellOrCatalog) {
      // Network-First: khi có mạng luôn lấy mục lục & app mới nhất (VD: sau khi push lên GitHub), mất mạng mới dùng cache
      event.respondWith(
        fetch(new Request(req, { cache: 'no-cache' }))
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req, { ignoreSearch: true }))
      );
      return;
    }

    // Các bài học HTML & vendor cục bộ: Cache-first kết hợp cập nhật nền (Stale-While-Revalidate)
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const clone = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, clone)).catch(() => {});
            }
            return res;
          })
          .catch(() => null);

        return cached || networkPromise;
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
