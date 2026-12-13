// Service worker Temanii — offline-first
const VERSION = 'temanii-v4.0.1';
const SHELL = [
  './',
  'assets/css/app.css',
  'assets/fonts/plus-jakarta-sans-latin-400-normal.woff2',
  'assets/fonts/plus-jakarta-sans-latin-500-normal.woff2',
  'assets/fonts/plus-jakarta-sans-latin-600-normal.woff2',
  'assets/fonts/plus-jakarta-sans-latin-700-normal.woff2',
  'assets/fonts/plus-jakarta-sans-latin-800-normal.woff2',
  'assets/icons/apple-touch-icon.png',
  'assets/icons/favicon-32.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-512.png',
  'assets/icons/sprite.svg',
  'assets/js/a11y.js',
  'assets/js/admin.js',
  'assets/js/ai.js',
  'assets/js/api.js',
  'assets/js/app.js',
  'assets/js/auth.js',
  'assets/js/config.js',
  'assets/js/content.js',
  'assets/js/core.js',
  'assets/js/courses.js',
  'assets/js/crypto.js',
  'assets/js/db.js',
  'assets/js/gamify.js',
  'assets/js/nakes.js',
  'assets/js/player.js',
  'assets/js/popup.js',
  'assets/js/privacy.js',
  'assets/js/rules.js',
  'assets/js/store.js',
  'assets/js/tour.js',
  'assets/js/ui.js',
  'assets/js/util.js',
  'assets/js/views-a11y.js',
  'assets/js/views-health.js',
  'assets/js/views-home.js',
  'assets/js/views-learn.js',
  'index.html',
  'manifest.webmanifest'
];
const MODULES = 'temanii-content';
const RUNTIME = 'temanii-runtime';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![VERSION, MODULES, RUNTIME].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // API Apps Script tidak pernah di-cache
  if (url.hostname.endsWith('script.google.com') || url.hostname.endsWith('googleusercontent.com')) return;

  // Konten modul belajar (JSON): cache-first, simpan saat pertama dibuka
  if (url.origin === location.origin && url.pathname.includes('/content/')) {
    e.respondWith(caches.open(MODULES).then(async (c) => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req); if (res.ok) c.put(req, res.clone()); return res;
    }));
    return;
  }
  // Navigasi: jaringan dulu, jatuh ke index.html saat offline
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('index.html')));
    return;
  }
  // Aset aplikasi: cache-first lalu perbarui di latar
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone())); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // CDN (font/ikon modul, gambar Cloudinary): stale-while-revalidate
  if (/(fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|res\.cloudinary\.com|cdnjs\.cloudflare\.com)$/.test(url.hostname)) {
    e.respondWith(caches.open(RUNTIME).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((list) => {
    for (const c of list) if ('focus' in c) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
