/* 枚举固定题库会念到的全部朗读文本（v3.12.0 整句语音）
 * 用法：node scripts/math-voice/enumerate.mjs
 * 做什么：
 *   1) 在 Node 的 vm 里加载网页同一套脚本（01-core / 01b-math-text / 03-svg-catalog / 06-logic-tools / 07-question-bank），
 *      调用网页同一个 mathBankFor(id) 重建 10 个游戏的固定题库（≥50 道不重复题 / 游戏）；
 *   2) 按 04 / 05 / 08 / 09 的朗读调用规则，枚举题库里每道题会念到的原文：
 *        题面 q.speak；答错提示「没关系，再想一想。」+ (q.hintSpeak ?? q.hint)；
 *        答对结果 q.resultSpeak ?? q.explainSpeak ?? q.explain（夸奖句 5 条单独整句，不拼接）；
 *        凑十法：a加b等于几 / 数数 a+filled / 凑成十，b分成need和rem，10加rem等于几 / 答错提示 / a加b等于answer。；
 *        固定台词（PRAISES 5 条 + 宠物 / 打卡 / 闯关成功等 17 条，见 FIXED_LINES）；
 *   3) 用 01b-math-text.js 的 normalizeMathText 把数字转成中文读法（10 → 十、2个 → 两个），作为查表键；
 *   4) 写出：
 *        scripts/math-voice/voice-manifest.json    —— 每条整句：键、文件名、来源、字数（合成 / 校验脚本读它）
 *        math/assets/js/02b-voice-whole.js         —— 网页查表 VOICE_WHOLE：键 → ./assets/voice/whole/w<哈希>.mp3
 *   5) 自检：覆盖率 100%（所有原文规范化后都能落到唯一键）、无残留阿拉伯数字、两次重建题库完全一致。
 * 注意：改了 07-question-bank.js 的出题内容或任何 speak(...) 调用后要重跑本脚本 → synth.py → verify.mjs。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MATH_JS = path.join(ROOT, 'math', 'assets', 'js');
const MANIFEST_FILE = path.join(HERE, 'voice-manifest.json');
const MAP_JS_FILE = path.join(MATH_JS, '02b-voice-whole.js');
const VOICE_SUBDIR = 'assets/voice/whole';
const VOICE_URL_PREFIX = './assets/voice/whole/';

/* 与 04-home-framework.js PRAISES 一致（答对夸奖，单独整句；e2e 会核对网页里的 PRAISES 都在表里） */
const PRAISES = ['真棒！', '太厉害了！', '答对啦，你真聪明！', '好样的！', '就是这样，继续加油！'];

/* 非题目类的固定播报（04-home-framework.js / 09-pet-star.js 里的 speak(...) / catSay(...) / speakParts([...]) 原句） */
const FIXED_LINES = [
  // 04-home-framework.js finishGame
  '闯关成功！小九真棒！',
  // 09-pet-star.js maybeCelebrate / doCheckin
  '哇，我长大啦，变成大星星啦！',
  '我升级啦！谢谢你陪我长大！',
  '新衣服解锁啦，快给我穿上看看！',
  '打卡成功！今天也进步了一点点！',
  '连续打卡，你太厉害啦！',
  // 09-pet-star.js catSay + CAT_LINES_TAP
  '你是我最好的朋友！',
  '这件衣服还没解锁，升级就能穿啦！',
  '穿上新衣服，我漂亮吗？',
  '摸摸我，好舒服呀！',
  '摸摸头，今天也要开心哦！',
  '和我一起加油吧！',
  '每天进步一点点！',
  '你好呀，今天也要加油哦！',
  '小鱼干不够啦，做题就能赚到哦！',
  '小鱼干真好吃，谢谢你！',
  '毛线球最好玩啦！'
];

function loadRuntime() {
  const el = () => ({
    innerHTML: '', textContent: '', style: {}, dataset: {}, className: '', value: '', disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return el(); }, querySelectorAll() { return []; }, appendChild() {}, remove() {}, focus() {}
  });
  const ctx = {
    console, Math, Date, JSON, Array, Object, String, Number, RegExp, parseInt, parseFloat, isNaN,
    localStorage: { getItem() { return null; }, setItem() {} },
    document: {
      getElementById() { return el(); }, querySelector() { return el(); }, querySelectorAll() { return []; },
      addEventListener() {}, createElement() { return el(); }, body: el(), documentElement: el()
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['01-core.js', '01b-math-text.js', '03-svg-catalog.js', '06-logic-tools.js', '07-question-bank.js']) {
    vm.runInContext(fs.readFileSync(path.join(MATH_JS, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

function fnv1a32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* 按网页代码路径列出某个游戏题库里每道题会念到的原文 */
function rawTextsOf(id, q) {
  if (id === 'couten') {
    const a = q.a, b = q.b, need = 10 - a, rem = b - need, ans = a + b;
    const out = [
      a + '加' + b + '等于几',                                           // 05-game-couten.js coutenRound setPrompt
      '凑成十，' + b + '分成' + need + '和' + rem + '，10加' + rem + '等于几', // completeDrag
      '没关系，再想一想。想一想，10加' + rem + '等于几',                     // chooseAnswer 答错
      a + '加' + b + '等于' + ans + '。'                                   // chooseAnswer 答对：夸奖（单独）+ 结果
    ];
    for (let f = 1; f < need; f++) out.push(String(a + f));               // placeBall：speak(String(a + filled))
    return out;
  }
  return [
    q.speak,                                                              // 08-game-render.js renderQuestion setPrompt
    '没关系，再想一想。' + (q.hintSpeak !== undefined ? q.hintSpeak : q.hint), // 答错（answerQuestion / frog / classify）
    q.resultSpeak !== undefined ? q.resultSpeak
      : (q.explainSpeak !== undefined ? q.explainSpeak : q.explain)       // 答对结果（markCorrect）
  ];
}

function collect(ctx) {
  const gameIds = ctx.GAMES.map((g) => g.id);
  const entriesByKey = new Map();   // normalizedKey -> { key, raws:Set, games:Set, fixed:boolean }
  const perGame = [];
  let zeroDigits = 0, leftover = 0, nonString = 0, totalRaw = 0;

  function addRaw(raw, source) {
    totalRaw++;
    if (typeof raw !== 'string') { nonString++; return; }
    if (/\d/.test(raw)) zeroDigits++;
    const key = ctx.normalizeMathText(raw);
    if (/\d/.test(key)) leftover++;
    let e = entriesByKey.get(key);
    if (!e) { e = { key, raws: new Set(), games: new Set() }; entriesByKey.set(key, e); }
    e.raws.add(raw);
    e.games.add(source);
  }

  for (const id of gameIds) {
    const bank = ctx.mathBankFor(id);
    const gStat = { id, keys: bank.keys, papers: bank.papers, slots: bank.pools.map((p) => p.length), questions: 0, texts: 0 };
    const localKeys = new Set();
    for (const pool of bank.pools) {
      for (const q of pool) {
        gStat.questions++;
        for (const raw of rawTextsOf(id, q)) {
          addRaw(raw, id);
          localKeys.add(ctx.normalizeMathText(raw));
        }
      }
    }
    gStat.texts = localKeys.size;
    perGame.push(gStat);
  }
  for (const t of PRAISES) addRaw(t, 'praise');
  for (const t of FIXED_LINES) addRaw(t, 'fixed');

  const keys = [...entriesByKey.keys()].sort();
  return { gameIds, keys, entriesByKey, perGame, totalRaw, zeroDigits, leftover, nonString };
}

function main() {
  const ctx = loadRuntime();
  const c1 = collect(ctx);
  // 第二次用全新上下文重建，核对题库确定性（网页端与脚本端必须一致）
  const ctx2 = loadRuntime();
  const c2 = collect(ctx2);
  const deterministic = c1.keys.length === c2.keys.length && c1.keys.every((k, i) => k === c2.keys[i])
    && JSON.stringify(c1.perGame) === JSON.stringify(c2.perGame);

  const problems = [];
  if (!deterministic) problems.push('题库两次重建不一致（非确定性）');
  if (c1.leftover > 0) problems.push('规范化后仍有阿拉伯数字：' + c1.leftover + ' 条');
  if (c1.nonString > 0) problems.push('有非字符串朗读文本：' + c1.nonString + ' 条');
  for (const g of c1.perGame) {
    if (g.keys < ctx.MATH_BANK_MIN) problems.push(g.id + ' 固定题库只有 ' + g.keys + ' 道（要求 ≥ ' + ctx.MATH_BANK_MIN + '）');
    if (g.slots.some((n) => n < 1)) problems.push(g.id + ' 有题位空池：' + JSON.stringify(g.slots));
  }

  // 文件名：w + 内容哈希（键的 FNV-1a 32 位十六进制），冲突加序号；键集合不变则文件名稳定，可断点续跑
  const used = new Map();
  const entries = c1.keys.map((key) => {
    const base = 'w' + fnv1a32(key).toString(16).padStart(8, '0');
    let id = base, n = 1;
    while (used.has(id)) { n++; id = base + '_' + n; }
    used.set(id, key);
    const e = c1.entriesByKey.get(key);
    return {
      id,
      key,
      file: VOICE_SUBDIR + '/' + id + '.mp3',
      chars: key.length,
      sources: [...e.games].sort(),
      raws: [...e.raws].sort().slice(0, 6)
    };
  });

  const chars = entries.reduce((a, e) => a + e.chars, 0);
  const maxLenEntry = entries.reduce((a, e) => (e.chars > a.chars ? e : a), entries[0]);
  const manifest = {
    version: 'math-voice-v1',
    voice: 'zh-CN-XiaoxiaoNeural',
    rate: '-5%',
    bankVersion: ctx.MATH_BANK_VER,
    count: entries.length,
    chars,
    games: c1.perGame,
    entries
  };

  // 写映射表 JS（网页 VOICE_WHOLE）
  const lines = [];
  lines.push('/* ============================================================');
  lines.push('   02b-voice-whole.js —— 数学整句预生成语音映射表（自动生成，勿手改）');
  lines.push('   生成：node scripts/math-voice/enumerate.mjs  合成：python3 scripts/math-voice/synth.py');
  lines.push('   音色 zh-CN-XiaoxiaoNeural（女声老师版），语速 -5%，24kHz 单声道 mp3');
  lines.push('   键 = normalizeMathText(朗读原文)（数字读中文：10→十、2个→两个），值 = 相对 math/index.html 的 mp3 路径');
  lines.push('   共 ' + entries.length + ' 条 / ' + chars + ' 字；speak() 先用本表查整句，查不到才回退 02-voice.js 的旧分词拼接');
  lines.push('   ============================================================ */');
  lines.push('var VOICE_WHOLE = {');
  entries.forEach((e, i) => {
    lines.push('  ' + JSON.stringify(e.key) + ': ' + JSON.stringify(VOICE_URL_PREFIX + e.id + '.mp3') + (i < entries.length - 1 ? ',' : ''));
  });
  lines.push('};');
  lines.push('');

  const report = {
    games: c1.perGame.length,
    entries: entries.length,
    chars,
    rawDistinctApprox: c1.totalRaw,
    maxLen: maxLenEntry.chars,
    maxLenText: maxLenEntry.key,
    withDigitsBeforeNorm: c1.zeroDigits,
    leftoverDigits: c1.leftover,
    deterministic,
    estBytesAt1500PerChar: Math.round(chars * 1500),
    estBytesAt1616PerChar: Math.round(chars * 1616)
  };

  console.log(JSON.stringify(report, null, 1));
  console.log('per game:', JSON.stringify(c1.perGame.map((g) => ({ id: g.id, q: g.questions, keys: g.keys, texts: g.texts, slots: g.slots.join('/') }))));

  if (problems.length) {
    console.error('ENUMERATE FAILED:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 1) + '\n');
  fs.writeFileSync(MAP_JS_FILE, lines.join('\n'));
  console.log('wrote', path.relative(ROOT, MANIFEST_FILE), 'and', path.relative(ROOT, MAP_JS_FILE));
}

main();
