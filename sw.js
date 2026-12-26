/* 小九英语（原星芽英语 TV）—— 离线 Service Worker
 * 策略：安装时预缓存 precache.json 中列出的全部本地资源（同源、相对路径），
 * 之后同源 GET 请求缓存优先、网络回退；页面导航离线时回退到 index.html。
 * 不请求任何第三方域名，不做任何遥测或上报。
 */
const CACHE_PREFIX = 'starbud-en-tv-';
const SW_VERSION = 'v3.5.0-2026-12-27';
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;
const PRECACHE_URLS = './precache.json';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch(PRECACHE_URLS, { cache: 'no-store' });
      if (!res.ok) throw new Error('precache.json 读取失败: ' + res.status);
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) throw new Error('precache.json 内容为空');
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(list.map((u) => new URL(u, self.registration.scope).href));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 只接管同源请求；任何第三方请求直接放行，不缓存、不转发。
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const index = await cache.match(new URL('./index.html', self.registration.scope).href);
        if (index) return index;
        try {
          return await fetch(req);
        } catch (err) {
          return new Response('离线且未找到缓存页面', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === 'basic') {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
