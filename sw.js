/* 社会医学一遍过 PWA Service Worker
 * 策略：
 *  - 页面导航：网络优先，失败回退缓存 index.html（离线可打开应用壳）
 *  - 静态资源（manifest / 图标）：缓存优先并后台更新
 *  - 云函数 API 等跨域请求：不拦截，始终走网络（学习内容需登录鉴权，不做离线缓存）
 */
const VERSION = 'shyx-pwa-2027-01-02-1';
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('./index.html', SCOPE).href;
const CORE = [
  INDEX_URL,
  new URL('./manifest.webmanifest', SCOPE).href,
  new URL('./icons/icon-192.png', SCOPE).href,
  new URL('./icons/icon-512.png', SCOPE).href,
  new URL('./icons/apple-touch-icon.png', SCOPE).href
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(VERSION).then(function(cache) {
      return cache.addAll(CORE);
    }).then(function() { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.map(function(k) {
        if (k !== VERSION && k.indexOf('shyx-pwa-') === 0) return caches.delete(k);
      }));
    }).then(function() { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function(event) {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function(resp) {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(VERSION).then(function(cache) { cache.put(INDEX_URL, copy); });
        }
        return resp;
      }).catch(function() {
        return caches.match(INDEX_URL).then(function(r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  const isStatic = url.pathname.indexOf('/icons/') >= 0 ||
    url.pathname.endsWith('/manifest.webmanifest') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/');
  if (!isStatic) return;

  event.respondWith(
    caches.match(req).then(function(cached) {
      const net = fetch(req).then(function(resp) {
        if (resp && resp.status === 200) {
          const copy = resp.clone();
          caches.open(VERSION).then(function(cache) { cache.put(req, copy); });
        }
        return resp;
      }).catch(function() { return cached; });
      return cached || net;
    })
  );
});