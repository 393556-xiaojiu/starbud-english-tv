#!/usr/bin/env node
/* 为电视大屏的大图表情生成本地 SVG 素材（Twemoji，CC-BY 4.0）
 * 背景：小米电视 Android 9 的系统 WebView 66 用彩色位图字体渲染表情时，字号超过 128px 会整块空白
 *      （实测 128px 正常、136px 起不显示）。应用里字母例词图（196px）、单词卡（138px）、
 *      故事看图选一选（140px）、听一听·选图片（170px）都超过该上限，因此改为 <img> 引用本地 SVG。
 * 用法：node scripts/build-emoji-assets.mjs    （需要联网，仅重新下载素材时运行；运行时完全离线）
 * 产物：icons/emoji/<codepoints>.svg、data/emoji-map.js；并同步更新 precache.json 与 build-foundations 的基础文件清单
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_DIR = path.join(ROOT, 'icons', 'emoji');
const MAP_FILE = path.join(ROOT, 'data', 'emoji-map.js');
const CDN = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/';

const found = JSON.parse(readFileSync(path.join(ROOT, 'data', 'foundations.json'), 'utf8'));
const lessons = JSON.parse(readFileSync(path.join(ROOT, 'data', 'lessons.json'), 'utf8'));

const emojis = new Set();
for (const l of found.letters) emojis.add(l.emoji);
for (const c of found.categories) {
  emojis.add(c.emoji);
  for (const w of c.words) emojis.add(w.emoji);
}
const walk = (o) => {
  if (Array.isArray(o)) o.forEach(walk);
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if ((k === 'image' || k === 'emoji') && typeof v === 'string' && v) emojis.add(v);
      else walk(v);
    }
  }
};
walk(lessons);

const toFile = (e, keepFe0f) => {
  const cps = [...e].map((c) => c.codePointAt(0));
  const filtered = keepFe0f ? cps : cps.filter((c) => c !== 0xfe0f);
  return filtered.map((c) => c.toString(16)).join('-');
};

mkdirSync(OUT_DIR, { recursive: true });
const map = {};
const missing = [];
let downloaded = 0;
let cached = 0;
for (const e of [...emojis].sort()) {
  /* 自定义图标（系统表情没有对应图案的词）：由 build-custom-emoji.mjs 生成在 icons/emoji/x-*.svg */
  if (e.startsWith('x:')) {
    const custom = `x-${e.slice(2)}.svg`;
    if (existsSync(path.join(OUT_DIR, custom))) { map[e] = custom; cached++; continue; }
    missing.push(e);
    continue;
  }
  /* v3.7.0 实物照片（水果 50 + 身体 50）：v3.11.3 起改为透明底 PNG（icons/emoji/p-*.png，320×320，离线生成，不联网下载） */
  if (e.startsWith('p:')) {
    const photo = `p-${e.slice(2)}.png`;
    if (existsSync(path.join(OUT_DIR, photo))) { map[e] = photo; cached++; continue; }
    missing.push(e);
    continue;
  }
  const candidates = [toFile(e, false), toFile(e, true)];
  let ok = false;
  for (const name of candidates) {
    const file = `${name}.svg`;
    const dest = path.join(OUT_DIR, file);
    if (existsSync(dest)) { map[e] = file; cached++; ok = true; break; }
    try {
      const res = await fetch(CDN + file, { signal: AbortSignal.timeout(20000) });
      if (res.ok) {
        const svg = await res.text();
        if (svg.includes('<svg')) { writeFileSync(dest, svg); map[e] = file; downloaded++; ok = true; break; }
      }
    } catch (err) { /* try next candidate */ }
  }
  if (!ok) missing.push(e);
}

const js = '/* 自动生成（scripts/build-emoji-assets.mjs）：大图表情 → 本地 Twemoji SVG 文件名 */\n' +
  'window.STARBUD_EMOJI = ' + JSON.stringify(map, null, 1) + ';\n';
writeFileSync(MAP_FILE, js);

/* 同步 precache.json：保留已有条目，去掉旧的 icons/emoji/ 项后追加当前素材 */
const precacheFile = path.join(ROOT, 'precache.json');
const old = JSON.parse(readFileSync(precacheFile, 'utf8'));
const assetFiles = readdirSync(OUT_DIR).filter((f) => /\.(svg|png)$/.test(f)).sort();
const base = old.filter((u) => !u.startsWith('./icons/emoji/') && u !== './data/emoji-map.js');
if (!base.includes('./data/emoji-map.js')) base.push('./data/emoji-map.js');
const next = [...base, ...assetFiles.map((f) => `./icons/emoji/${f}`)];
writeFileSync(precacheFile, JSON.stringify(next, null, 2) + '\n');

console.log(JSON.stringify({ emojis: emojis.size, mapped: Object.keys(map).length, downloaded, cached, svgFiles: assetFiles.filter((f) => f.endsWith('.svg')).length, pngFiles: assetFiles.filter((f) => f.endsWith('.png')).length, missing, precacheEntries: next.length }));
if (missing.length) process.exitCode = 1;
