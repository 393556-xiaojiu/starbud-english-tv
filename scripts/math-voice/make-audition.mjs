/* 生成「随机 20 句整句语音试听页」（v3.12.0 验收用）
 * 用法：node scripts/math-voice/make-audition.mjs [输出html路径]
 * 读 voice-manifest.json，从 783 条里随机抽 20 句（尽量覆盖 10 个游戏 + 夸奖 + 固定台词），
 * 另附 5 条夸奖句与 4 条固定台词；把对应 mp3 以 base64 内嵌成单文件 HTML（离线可听）。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MANIFEST_FILE = path.join(HERE, 'voice-manifest.json');
const OUT = process.argv[2] || path.join(ROOT, '..', '..', 'audit', 'xiaoxiao-whole-audition-v3.12.html');
const VOICE_DIR = path.join(ROOT, 'math', 'assets', 'voice', 'whole');

const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
const entries = manifest.entries.filter((e) => {
  const p = path.join(VOICE_DIR, e.id + '.mp3');
  return fs.existsSync(p) && fs.statSync(p).size >= 1000;
});
if (entries.length < manifest.entries.length) {
  console.error(`有 ${manifest.entries.length - entries.length} 条整句 mp3 还没合成，先跑 synth.py`);
  process.exit(1);
}

const GAME_NAMES = {
  couten: '凑十法', split: '分与合', shapes: '图形小侦探', cubes: '搭积木', frog: '数轴小青蛙',
  pattern: '找规律', classify: '分类小管家', queue: '排队推理', balance: '天平代换', logicPattern: '图形推理',
  praise: '夸奖句', fixed: '固定台词'
};

/* 随机抽 20 句：洗牌后先每种来源各取 1 条（10 游戏 + praise + fixed = 12），再随机补足 20 */
const seed = crypto.randomBytes(4).readUInt32BE(0);
function rng(a) {
  a = a >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = rng(seed);
const pool = entries.slice();
for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
const picked = [];
const seen = new Set();
function add(e) { if (!seen.has(e.id)) { seen.add(e.id); picked.push(e); } }
const sources = ['couten', 'split', 'shapes', 'cubes', 'frog', 'pattern', 'classify', 'queue', 'balance', 'logicPattern', 'praise', 'fixed'];
for (const s of sources) {
  const e = pool.find((x) => x.sources.includes(s) && !seen.has(x.id));
  if (e) add(e);
}
for (const e of pool) { if (picked.length >= 20) break; add(e); }
const twenty = picked.slice(0, 20);
/* 另附：5 条夸奖句 + 4 条固定台词 */
const praiseAll = entries.filter((e) => e.sources.includes('praise') && e.sources.length === 1);
const fixedAll = entries.filter((e) => e.sources.includes('fixed') && e.sources.length === 1 &&
  ['闯关成功！小九真棒！', '哇，我长大啦，变成大星星啦！', '你是我最好的朋友！', '毛线球最好玩啦！'].includes(e.key));

function card(idx, e, extra) {
  const fp = path.join(VOICE_DIR, e.id + '.mp3');
  const buf = fs.readFileSync(fp);
  const b64 = buf.toString('base64');
  const tags = e.sources.map((s) => GAME_NAMES[s] || s).join(' / ');
  const dur = ((buf.length * 8) / 48000).toFixed(1);
  return `  <div class="card" data-i="${idx}" data-src="audio/mpeg;base64,${b64}">
    <div class="meta"><span class="no">${idx + 1}</span><span class="tag">${tags}</span><span class="len">${e.chars} 字 · ${(buf.length / 1024).toFixed(1)} KB · 约 ${dur} 秒</span></div>
    <div class="txt">${e.key}</div>
    <div class="sub">${extra || ''}</div>
    <button class="btn" type="button">▶ 播放这一句</button>
  </div>`;
}

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>小九数学乐园 · 整句语音试听（随机 20 句）v3.12.0</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#120D30;color:#fff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;padding:26px 22px 90px}
.wrap{max-width:1000px;margin:0 auto}
h1{font-size:26px;margin:0 0 6px;color:#ffe066}
p.sub{margin:0 0 14px;color:#c9c2ee;font-size:14px;line-height:1.7}
.note{background:#231a55;border-left:4px solid #7c6cff;border-radius:10px;padding:12px 16px;margin:12px 0 18px;font-size:13.5px;color:#d9d3ff;line-height:1.75}
h2{font-size:19px;margin:28px 0 10px;color:#ffe066}
.bar{position:fixed;left:0;right:0;bottom:0;background:#1b1545;border-top:1px solid #3a3170;padding:10px 18px;display:flex;align-items:center;gap:14px;font-size:13px;color:#c9c2ee;z-index:9}
.bar b{color:#9fe8c8;font-weight:600}
.bar .now{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card{background:linear-gradient(180deg,#1f1850,#191344);border:1px solid #3a3170;border-radius:14px;padding:13px 16px;margin-bottom:11px;transition:border-color .15s,background .15s}
.card.playing{border-color:#ffe066;background:linear-gradient(180deg,#2b2363,#1e1750)}
.meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;color:#b7aee6;margin-bottom:7px}
.no{background:#ffe066;color:#2a1b55;font-weight:800;border-radius:50%;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px}
.tag{background:#3a2f80;color:#e0dbff;border-radius:20px;padding:2px 10px;font-weight:600}
.len{margin-left:auto;color:#9a92c9}
.txt{font-size:19px;font-weight:700;line-height:1.55;letter-spacing:.3px}
.sub{font-size:12px;color:#9a92c9;margin-top:4px;min-height:0}
.btn{margin-top:9px;cursor:pointer;border:none;border-radius:10px;padding:8px 15px;font-size:13px;font-weight:700;font-family:inherit;background:#33296f;color:#e6e1ff}
.card.playing .btn{background:#ffe066;color:#2a1b55}
.btn:active{transform:scale(.97)}
</style>
</head>
<body>
<div class="wrap">
  <h1>小九数学乐园 · 整句语音试听（随机 20 句）</h1>
  <p class="sub">v3.12.0 整句预生成 · 音色 <b>zh-CN-XiaoxiaoNeural</b>（女声老师版）· 语速 <b>-5%</b> · 24 kHz 单声道 mp3 · 共 ${manifest.count} 条整句 / ${manifest.chars} 字<br>下面 20 句是从全部 ${manifest.count} 条里随机抽出的（本次洗牌种子 ${seed}），覆盖 10 个游戏 + 夸奖句 + 固定台词；每条都是「一整句一条录音」，中间没有拼接停顿。点按钮试听，听完可对着文字看读法（数字都已转成中文读法：10→十、2个→两个）。</p>
  <div class="note">试听重点：① 整句是否一口气连贯、数字与「加 / 减 / 等于 / 几」之间是否自然（不再一顿一顿）；② 数字读法是否顺口（「十加五等于几」而不是「一零加五」）；③ 长度相近的句子听起来语速是否一致。</div>
  <h2>随机抽 20 句（本次随机）</h2>
${twenty.map((e, i) => card(i, e)).join('\n')}
  <h2>附：5 条夸奖句（答对时单独整句播，再接结果句）</h2>
${praiseAll.map((e, i) => card(20 + i, e)).join('\n')}
  <h2>附：4 条固定台词（闯关成功 / 成长 / 宠物）</h2>
${fixedAll.map((e, i) => card(20 + praiseAll.length + i, e)).join('\n')}
</div>
<div class="bar"><span>正在播放：</span><span class="now" id="now">点任意一张卡片的「播放这一句」</span><span id="st">待播放</span></div>
<audio id="au"></audio>
<script>
(function(){
  var au = document.getElementById('au'), cards = [].slice.call(document.querySelectorAll('.card'));
  var now = document.getElementById('now'), st = document.getElementById('st'), cur = null;
  function clear(){ for (var i = 0; i < cards.length; i++) cards[i].classList.remove('playing'); }
  au.addEventListener('ended', function(){ st.textContent = '播完啦'; });
  au.addEventListener('pause', function(){ if (!au.ended) st.textContent = '已暂停'; });
  au.addEventListener('playing', function(){ st.textContent = '播放中…'; });
  cards.forEach(function(c, idx){
    c.querySelector('.btn').addEventListener('click', function(){
      if (cur === c && !au.paused) { au.pause(); c.classList.remove('playing'); cur = null; return; }
      clear(); c.classList.add('playing'); cur = c;
      au.src = c.getAttribute('data-src');
      now.textContent = (idx + 1) + '. ' + c.querySelector('.txt').textContent;
      st.textContent = '加载中…';
      au.play().catch(function(){ st.textContent = '浏览器阻止了播放，再点一次按钮'; });
    });
  });
})();
</script>
</body>
</html>
`;
fs.writeFileSync(OUT, html);
console.log(JSON.stringify({
  out: OUT, bytes: Buffer.byteLength(html), seed,
  random20: twenty.map((e) => ({ id: e.id, sources: e.sources, chars: e.chars, key: e.key })),
  praise: praiseAll.length, fixed: fixedAll.length
}, null, 1));
