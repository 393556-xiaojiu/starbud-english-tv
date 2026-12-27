/* 把数学乐园（math/ 子目录）的全部离线资源合并进 precache.json
 * 用法：node scripts/build-math-precache.mjs
 * 说明：本脚本要在 build-foundations.mjs / build-emoji-assets.mjs / build-answer-audio.mjs 之后最后执行
 *      （那些脚本会重写 precache.json）。每次都先去掉旧的 ./math/ 条目再按当前文件重新追加，可重复执行。
 * 排除：*.md 说明文档、.DS_Store 等隐藏文件。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MATH = path.join(ROOT, 'math');
const precacheFile = path.join(ROOT, 'precache.json');

if (!fs.existsSync(MATH)) {
  console.error('math/ 目录不存在，先复制数学乐园文件再运行');
  process.exit(1);
}

function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) out.push(...walk(full));
    else if (!/\.(md|DS_Store)$/i.test(name)) out.push(full);
  }
  return out;
}

const mathFiles = walk(MATH).map((f) => './math/' + path.relative(MATH, f).split(path.sep).join('/'));
// index.html 排最前，便于排查
mathFiles.sort((a, b) => (a === './math/index.html' ? -1 : b === './math/index.html' ? 1 : a.localeCompare(b)));

const old = JSON.parse(fs.readFileSync(precacheFile, 'utf8'));
const base = old.filter((u) => !u.startsWith('./math/'));
const next = [...base, ...mathFiles];
fs.writeFileSync(precacheFile, JSON.stringify(next, null, 2) + '\n');

const count = (re) => mathFiles.filter((u) => re.test(u)).length;
console.log(JSON.stringify({
  mathFiles: mathFiles.length,
  mathMp3: count(/\.mp3$/i),
  mathVideo: count(/\.mp4$/i),
  mathWebp: count(/\.webp$/i),
  base: base.length,
  total: next.length,
}));
