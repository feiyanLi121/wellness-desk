/* 双人自律养生学习工作台 —— PWA Service Worker
 * 缓存核心静态资源，实现离线打卡；云端同步接口(/api/state)始终走网络不缓存。
 */
const CACHE = 'dw-pwa-v11';
const ASSETS = ['./index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  // 云端同步接口（server.js）走网络，保证双人共享实时性，不缓存
  if (u.pathname.endsWith('/api/state') || u.pathname.endsWith('/api/')) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req)
        .then((resp) => {
          const cp = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, cp));
          return resp;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
