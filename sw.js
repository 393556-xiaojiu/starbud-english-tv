/* 小九英语启蒙（原星芽英语 TV）—— 离线 Service Worker
 * 策略：安装时预缓存 precache.json 中列出的全部本地资源（同源、相对路径），
 * 之后同源 GET 请求缓存优先、网络回退；页面导航离线时回退到 index.html。
 * v3.5.1 性能优化（电视旧内核打开分类 / 翻页时 SVG 图标要等很久才显示）：
 *   1) 缓存查找改为精确 URL 匹配（去掉 ignoreSearch——旧版 WebView 的 Cache Storage
 *      在 ignoreSearch 时会逐条遍历全部 1342 项，单张图要排队等 1~3 秒）；
 *   2) 非音频的小文件（页面 / 脚本 / 样式 / 数据 / SVG 图标，合计约 1.5 MB）
 *      命中后常驻 Service Worker 内存，翻页、重进分类不再反复读闪存；
 *   3) 复用同一个 cache 句柄，减少每个请求的异步 open 开销。
 * v3.6.0 内容更新：字母例词与单词卡增加美式音标（IPA，写入 data/foundations.json 的 ipa 字段，
 *   随 app.js / styles.css / foundations.json 一起预缓存）。
 * v3.6.1 字体修复：小米电视 Android 9（WebView 66）系统字体缺少 ɪ ʌ ə ɛ ɔ ˈ ˌ 等音标字形，
 *   改为内嵌 Noto Sans 子集字体 fonts/ipa-regular.woff2 + fonts/ipa-bold.woff2（合计约 14 KB），
 *   只作用于音标元素；音频等其余资源不变，缓存名随版本升级，旧缓存会在新版本激活时自动清理。
 * v3.6.2 更名：应用名由「小九英语」改为「小九英语启蒙」（仅 index.html / manifest / app.js 的品牌文字变化）。
 * v3.7.0 图标升级：水果 50 词与身体 50 词由扁平自绘 SVG 改为实物照片 WebP（icons/emoji/p-fruit-*.webp、
 *   p-body-*.webp，400×400 白底，共 100 张约 1.3 MB）；移除 62 个旧自绘 x-fruit-*.svg / x-body-*.svg 与
 *   29 个不再使用的 Twemoji SVG，预缓存 1353 项（13 基础 + 2 字体 + 319 SVG + 100 照片 + 919 音频）。
 *   缓存名随版本升级，旧缓存会在新版本激活时自动清理。
 * v3.8.0 体验升级：句子故事答对后新增慢速英文朗读（audio/qa_*.mp3，36 条答案语音）；答对时角落礼花筒
 *   喝彩动画（icons/emoji/1f389.svg）；听读页整篇 / 单句朗读放慢到 0.8 倍（音频文件不变）。
 *   预缓存 1390 项（13 基础 + 2 字体 + 320 SVG + 100 照片 + 955 音频）。缓存名随版本升级。
 * v3.9.0 数学乐园：内置「小九数学乐园」（math/ 子目录，原 Muse 独立版），全新离线可用：
 *   - 首页大厅第 4 张卡片进入 math/index.html，「英语乐园 →」按钮回到首页；
 *   - 新增遥控方向键导航（math/assets/js/11-tv-dpad.js）、语速 1.15→1.0、文案去掉微信字样；
 *   - 预缓存新增 math/ 全部 474 项（445 语音 + 13 脚本 + 2 样式 + 1 页面 + 1 视频 + 12 图片），
 *     合计 1864 项。lib-three.min.js（约 0.9 MB）与 owl-model-data.js（约 1.1 MB）不进内存缓存，避免电视内存吃紧。
 * v3.9.1 小修：首页第 4 站数学乐园图标由 🧮 改为 🔢（小米电视 Android 9 系统字体没有 🧮 字形），其余同 v3.9.0。
 * v3.9.2 适配：math/index.html 视口 meta 由 width=device-width 改为 width=1920（电视 WebView 只有 960 CSS 像素宽，原先被放大 2 倍只露出左上角）。
 * v3.9.3 小修：数学页底部字幕条 pointer-events:none（不再挡住下方选项）+ 答对方向键高亮元素贴底时自动上滚 + 凑十法答案出现后自动滚入视野。
 * v3.10.0 听一听·选图片：选项图下方始终显示中文释义（上面题面答题前仍只显示英文）；index.html 增加 PNG 图标声明（192×192，老内核浏览器兼容）。预缓存仍为 1864 项。
 * v3.10.1 修复：未预缓存的同源页面导航（backup.html / restore.html）先走网络取真实页面，失败（离线）才回退 index.html；
 *   旧逻辑无条件回退 index.html，导致这两个工具页在 SW 接管后永远打不开（只显示应用首页）。缓存名随版本升级，预缓存仍为 1864 项。
 * 不请求任何第三方域名，不做任何遥测或上报。
 */
const CACHE_PREFIX = 'starbud-en-tv-';
const SW_VERSION = 'v3.10.1-2026-12-27';
const CACHE_NAME = CACHE_PREFIX + SW_VERSION;
const PRECACHE_URLS = './precache.json';

let cachePromise = null;
const openCache = () => cachePromise || (cachePromise = caches.open(CACHE_NAME));

// 非音频文件（HTML / JS / CSS / JSON / SVG，约 1.5 MB）命中后常驻内存；
// mp3、mp4 与数学 3D 的两个大脚本（lib-three / owl-model-data）不常驻。
const memCache = new Map();
const isMemFile = (url) => !/\.(mp3|mp4)$/i.test(url) && !/\/(lib-three\.min|owl-model-data)\.js$/i.test(url);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const res = await fetch(PRECACHE_URLS, { cache: 'no-store' });
      if (!res.ok) throw new Error('precache.json 读取失败: ' + res.status);
      const list = await res.json();
      if (!Array.isArray(list) || list.length === 0) throw new Error('precache.json 内容为空');
      const cache = await openCache();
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
        const scope = self.registration.scope;
        // 页面内跳转只用 hash（#/...），不影响请求 URL；命中 precache 的根路径或 index.html
        const mem = memCache.get(req.url);
        if (mem) return mem.clone();
        const cache = await openCache();
        const exact = await cache.match(req);
        if (exact) {
          memCache.set(req.url, exact.clone());
          return exact;
        }
        // 数学乐园（math/ 子目录）离线打开目录地址时回退到 math/index.html
        if (/\/math\/(index\.html)?$/.test(url.pathname)) {
          const mathIndex = await cache.match(new URL('./math/index.html', scope).href);
          if (mathIndex) return mathIndex;
        }
        // v3.10.1：未预缓存的同源页面（如 backup.html / restore.html）先向网络取真实页面；
        // 旧逻辑直接回退 index.html，导致这两个工具页在 SW 接管后永远打不开；离线时仍回退 index.html。
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) return fresh;
        } catch (err) { /* 离线：继续回退 index.html */ }
        const index = (await cache.match(new URL('./index.html', scope).href)) || (await cache.match(scope));
        if (index) return index;
        return new Response('离线且未找到缓存页面', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const hit = memCache.get(req.url);
      if (hit) return hit.clone();

      const cache = await openCache();
      // 精确匹配：precache 与页面引用都是无查询串的完整 URL。
      // 旧内核在 { ignoreSearch: true } 下会遍历全部 1342 条缓存，单张图要等 1~3 秒。
      const cached = await cache.match(req);
      if (cached) {
        if (cached.ok && isMemFile(req.url)) memCache.set(req.url, cached.clone());
        return cached;
      }
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === 'basic') {
          if (isMemFile(req.url)) memCache.set(req.url, fresh.clone());
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (err) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })()
  );
});
