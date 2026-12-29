/* 验收脚本（v3.12.0 整句语音）
 * 用法：node scripts/math-voice/verify.mjs
 * 做什么：
 *   1) 在 Node vm 里重建 10 个游戏固定题库，按 04/05/08/09 的朗读规则重新枚举全部朗读原文，
 *      normalizeMathText 规范化后在网页映射表 VOICE_WHOLE（02b-voice-whole.js）里逐条查表：
 *      → 覆盖率必须 100%（一条都不漏），残留阿拉伯数字必须 0；
 *   2) 映射表与 manifest 一致（条数、键、文件名），值路径对应的 mp3 文件必须真实存在：
 *      ≥1000 B、ID3 或 MPEG 帧头合法、不是 0 字节；
 *   3) 目录里不能有多余 / 残缺文件（.part 等），映射表也不能指向不存在的文件；
 *   4) 统计总包体积（mp3 总字节、平均每字字节、按游戏分布、估算总时长）；
 *   5) 核对 02-voice.js 的整句查表 / 回退符号仍在、PRAISES 5 条全部在表内、规范化抽查例正确。
 * 结果写到 scripts/math-voice/verify-report.json；任何一条不过 → 退出码 1。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const MATH_JS = path.join(ROOT, 'math', 'assets', 'js');
const MATH_DIR = path.join(ROOT, 'math');
const MANIFEST_FILE = path.join(HERE, 'voice-manifest.json');
const MAP_JS_FILE = path.join(MATH_JS, '02b-voice-whole.js');
const REPORT_FILE = path.join(HERE, 'verify-report.json');
const VOICE_DIR = path.join(MATH_DIR, 'assets', 'voice', 'whole');

const PRAISES = ['真棒！', '太厉害了！', '答对啦，你真聪明！', '好样的！', '就是这样，继续加油！'];
const FIXED_LINES = [
  '闯关成功！小九真棒！',
  '哇，我长大啦，变成大星星啦！',
  '我升级啦！谢谢你陪我长大！',
  '新衣服解锁啦，快给我穿上看看！',
  '打卡成功！今天也进步了一点点！',
  '连续打卡，你太厉害啦！',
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
  for (const f of ['01-core.js', '01b-math-text.js', '03-svg-catalog.js', '06-logic-tools.js', '07-question-bank.js', '02b-voice-whole.js']) {
    vm.runInContext(fs.readFileSync(path.join(MATH_JS, f), 'utf8'), ctx, { filename: f });
  }
  return ctx;
}

function rawTextsOf(id, q) {
  if (id === 'couten') {
    const a = q.a, b = q.b, need = 10 - a, rem = b - need, ans = a + b;
    const out = [
      a + '加' + b + '等于几',
      '凑成十，' + b + '分成' + need + '和' + rem + '，10加' + rem + '等于几',
      '没关系，再想一想。想一想，10加' + rem + '等于几',
      a + '加' + b + '等于' + ans + '。'
    ];
    for (let f = 1; f < need; f++) out.push(String(a + f));
    return out;
  }
  return [
    q.speak,
    '没关系，再想一想。' + (q.hintSpeak !== undefined ? q.hintSpeak : q.hint),
    q.resultSpeak !== undefined ? q.resultSpeak
      : (q.explainSpeak !== undefined ? q.explainSpeak : q.explain)
  ];
}

function mp3Info(buf) {
  if (!buf || buf.length < 1000) return { ok: false, why: 'too small' };
  let off = 0, id3 = 0, id3Ok = false;
  if (buf.slice(0, 3).toString('latin1') === 'ID3') {
    id3Ok = true;
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    id3 = 10 + size;
    off = Math.min(id3 + 32, buf.length - 4);
  }
  let frameOk = false, bitrates = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] };
  let kbps = 0, hz = 0;
  for (let i = off; i < Math.min(buf.length - 4, off + 4096); i++) {
    if (buf[i] !== 0xff) continue;
    const b1 = buf[i + 1], b2 = buf[i + 2];
    if ((b1 & 0xe0) !== 0xe0) continue;
    const verBits = (b1 >> 3) & 0x03;      // 2 = MPEG2, 0 = MPEG2.5
    const layer = (b1 >> 1) & 0x03;        // 1 = Layer III
    const brIdx = (b2 >> 4) & 0x0f;
    const srIdx = (b2 >> 2) & 0x03;
    if (layer !== 1 || brIdx === 0 || brIdx === 15) continue;
    const srBase = [44100, 48000, 32000];
    if (srIdx === 3) continue;
    const div = verBits === 2 ? 2 : 4;
    const sr = srBase[srIdx] / div;
    const table = verBits === 2
      ? [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
      : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
    if (!table[brIdx]) continue;
    frameOk = true; kbps = table[brIdx]; hz = sr;
    break;
  }
  if (!id3Ok && !frameOk) return { ok: false, why: 'no mp3 header' };
  const audioBytes = Math.max(0, buf.length - (id3Ok ? id3 : 0));
  const sec = kbps ? (audioBytes * 8) / (kbps * 1000) : 0;
  return { ok: true, id3: id3Ok, frame: frameOk, kbps, hz, sec };
}

function main() {
  const problems = [];
  const ctx = loadRuntime();
  const WHOLE = ctx.VOICE_WHOLE || {};
  const keys = Object.keys(WHOLE);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));

  // ---- 1. 覆盖率：重建题库重新枚举 ----
  const seenKeys = new Map();  // key -> sources
  let totalRaw = 0, leftover = 0, nonString = 0, missingField = 0;
  const perGame = [];
  for (const g of ctx.GAMES) {
    const id = g.id;
    const bank = ctx.mathBankFor(id);
    const gKeys = new Set();
    let qCount = 0;
    for (const pool of bank.pools) {
      for (const q of pool) {
        qCount++;
        if (id !== 'couten') {
          if (typeof q.speak !== 'string') missingField++;
          if (typeof q.explain !== 'string' && typeof q.explainSpeak !== 'string' && typeof q.resultSpeak !== 'string') missingField++;
        }
        for (const raw of rawTextsOf(id, q)) {
          totalRaw++;
          if (typeof raw !== 'string') { nonString++; continue; }
          const key = ctx.normalizeMathText(raw);
          if (/\d/.test(key)) leftover++;
          if (!seenKeys.has(key)) seenKeys.set(key, new Set());
          seenKeys.get(key).add(id);
          gKeys.add(key);
        }
      }
    }
    if (bank.keys < ctx.MATH_BANK_MIN) problems.push(`${id} 题库只有 ${bank.keys} 道（要求 ≥ ${ctx.MATH_BANK_MIN}）`);
    perGame.push({ id, keys: bank.keys, questions: qCount, texts: gKeys.size, slots: bank.pools.map((p) => p.length).join('/') });
  }
  for (const t of PRAISES.concat(FIXED_LINES)) {
    totalRaw++;
    const key = ctx.normalizeMathText(t);
    if (/\d/.test(key)) leftover++;
    if (!seenKeys.has(key)) seenKeys.set(key, new Set());
    seenKeys.get(key).add(PRAISES.indexOf(t) >= 0 ? 'praise' : 'fixed');
  }
  if (nonString > 0) problems.push(`有非字符串朗读文本 ${nonString} 条`);
  if (leftover > 0) problems.push(`规范化后仍含阿拉伯数字 ${leftover} 条`);
  if (missingField > 0) problems.push(`题库题目缺少 speak/explain 字段 ${missingField} 处`);

  let hit = 0, miss = 0;
  const missing = [];
  for (const [key, srcs] of seenKeys) {
    const url = WHOLE[key];
    if (url) hit++;
    else { miss++; if (missing.length < 20) missing.push({ key, sources: [...srcs].sort() }); }
  }
  if (miss > 0) problems.push(`整句表漏掉 ${miss} 条（例：${JSON.stringify(missing.slice(0, 3))}）`);

  // 反向：映射表里每一条是否都由枚举得到（多余条目告警，不算失败但记录）
  const extraKeys = keys.filter((k) => !seenKeys.has(k));

  // 覆盖率 = 枚举到的文本（按规范化后的键）中有整句录音的比例
  const coverage = seenKeys.size ? +(hit / seenKeys.size).toFixed(4) : 0;
  if (coverage !== 1) problems.push(`覆盖率 ${(coverage * 100).toFixed(2)}%（要求 100%）`);

  // ---- 2. 映射表 vs manifest ----
  if (manifest.version !== 'math-voice-v1') problems.push('manifest.version 不是 math-voice-v1');
  if (manifest.voice !== 'zh-CN-XiaoxiaoNeural') problems.push('manifest.voice 不是 zh-CN-XiaoxiaoNeural');
  if (manifest.rate !== '-5%') problems.push('manifest.rate 不是 -5%');
  if (manifest.count !== manifest.entries.length) problems.push('manifest.count 与 entries 长度不一致');
  if (keys.length !== manifest.entries.length) problems.push(`VOICE_WHOLE 条数 ${keys.length} ≠ manifest ${manifest.entries.length}`);
  const mByKey = new Map(manifest.entries.map((e) => [e.key, e]));
  for (const k of keys) {
    const e = mByKey.get(k);
    if (!e) { problems.push('manifest 缺少键：' + k.slice(0, 24)); continue; }
    if (WHOLE[k] !== './assets/voice/whole/' + e.id + '.mp3') problems.push('路径不一致：' + k.slice(0, 24));
  }
  for (const e of manifest.entries) {
    if (!WHOLE[e.key]) problems.push('VOICE_WHOLE 缺少 manifest 键：' + e.key.slice(0, 24));
    if (/\d/.test(e.key)) problems.push('键里含阿拉伯数字：' + e.key.slice(0, 24));
    if (e.chars !== e.key.length) problems.push('chars 不符：' + e.id);
  }

  // ---- 3. 文件检查 ----
  const dirFiles = fs.readdirSync(VOICE_DIR);
  const expectedFiles = new Set(manifest.entries.map((e) => e.id + '.mp3'));
  const extras = dirFiles.filter((f) => !expectedFiles.has(f));
  if (extras.length) problems.push('voice/whole 目录有多余文件：' + extras.slice(0, 5).join(', '));
  let totalBytes = 0, totalSec = 0, badFiles = 0, kbpsSet = {}, hzSet = {};
  const perGameBytes = {};
  for (const g of perGame) perGameBytes[g.id] = { files: 0, bytes: 0 };
  for (const e of manifest.entries) {
    const fp = path.join(VOICE_DIR, e.id + '.mp3');
    if (!fs.existsSync(fp)) { problems.push('缺文件：' + e.id + '.mp3'); badFiles++; continue; }
    const buf = fs.readFileSync(fp);
    const info = mp3Info(buf);
    if (!info.ok) { problems.push(`文件非法：${e.id}.mp3（${info.why}, ${buf.length} B）`); badFiles++; continue; }
    totalBytes += buf.length;
    totalSec += info.sec || 0;
    if (info.kbps) kbpsSet[info.kbps] = (kbpsSet[info.kbps] || 0) + 1;
    if (info.hz) hzSet[info.hz] = (hzSet[info.hz] || 0) + 1;
    for (const s of e.sources) if (perGameBytes[s]) { perGameBytes[s].files++; perGameBytes[s].bytes += buf.length; }
  }
  if (manifest.count - badFiles !== keys.length) problems.push('有效文件数与映射条数不一致');

  // ---- 4. 网页侧符号与规范化抽查 ----
  const voiceSrc = fs.readFileSync(path.join(MATH_JS, '02-voice.js'), 'utf8');
  for (const sym of ['function wholeVoiceSrc', 'function voiceUnitsFor', 'VOICE_WHOLE[key]', 'normalizeMathText', 'function speakParts', 'function tokenizeVoice', 'VOICE_GAP_BASE = 60']) {
    if (!voiceSrc.includes(sym)) problems.push('02-voice.js 缺少符号：' + sym);
  }
  const indexHtml = fs.readFileSync(path.join(MATH_DIR, 'index.html'), 'utf8');
  const i01b = indexHtml.indexOf('01b-math-text.js'), i02 = indexHtml.indexOf('02-voice.js'), i02b = indexHtml.indexOf('02b-voice-whole.js');
  if (!(i01b > 0 && i02 > i01b && i02b > i02)) problems.push('index.html 脚本顺序不对（应 01b → 02 → 02b）');
  for (const p of PRAISES) {
    if (!WHOLE[p]) problems.push('夸奖句不在整句表：' + p);
  }
  const normChecks = [
    ['10加5等于几', '十加五等于几'],
    ['1个苹果和2个橘子一样重', '一个苹果和两个橘子一样重'],
    ['18大于0。', '十八大于零。'],
    ['10加6等于16。', '十加六等于十六。'],
    ['9加7等于几', '九加七等于几'],
    ['凑成十，7分成3和4，10加4等于几', '凑成十，七分成三和四，十加四等于几'],
    ['20', '二十'],
    ['100', '一百'],
    ['42个', '四十二个']
  ];
  for (const [raw, want] of normChecks) {
    const got = ctx.normalizeMathText(raw);
    if (got !== want) problems.push(`规范化异常：${raw} → ${got}（期望 ${want}）`);
  }

  // ---- 5. 体积 ----
  const du = (dir) => {
    let bytes = 0, files = 0;
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        if (ent.name.startsWith('.')) continue;
        const p = path.join(d, ent.name);
        if (ent.isDirectory()) walk(p);
        else { bytes += fs.statSync(p).size; files++; }
      }
    };
    walk(dir);
    return { bytes, files };
  };
  const mathDu = du(MATH_DIR);
  const repoDu = du(ROOT);
  const mapJsBytes = fs.statSync(MAP_JS_FILE).size;
  const manifestBytes = fs.statSync(MANIFEST_FILE).size;

  const report = {
    ok: problems.length === 0,
    generatedAt: new Date().toISOString(),
    coverage: coverage * 100 + '%',
    coverageDetail: { distinctTexts: seenKeys.size, mapped: hit, missed: miss, rawTotal: totalRaw, leftoverDigits: leftover },
    whole: {
      entries: keys.length, chars: manifest.chars,
      totalBytes, totalMB: +(totalBytes / 1048576).toFixed(2),
      bytesPerChar: +(totalBytes / manifest.chars).toFixed(1),
      estTotalSeconds: Math.round(totalSec), estTotalMinutes: +(totalSec / 60).toFixed(1),
      bitratesKbps: kbpsSet, sampleRates: hzSet,
      mapJsBytes, manifestBytes, extraInMap: extraKeys.length
    },
    games: perGame.map((g) => ({ ...g, files: perGameBytes[g.id].files, bytes: perGameBytes[g.id].bytes, KB: Math.round(perGameBytes[g.id].bytes / 1024) })),
    sizes: {
      mathDirBytes: mathDu.bytes, mathDirFiles: mathDu.files, mathDirMB: +(mathDu.bytes / 1048576).toFixed(1),
      repoBytes: repoDu.bytes, repoFiles: repoDu.files, repoMB: +(repoDu.bytes / 1048576).toFixed(1)
    },
    missing: missing,
    problems
  };
  fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1) + '\n');

  console.log('== 整句语音验收 v3.12.0 ==');
  console.log(`覆盖率       : ${report.coverage}（不同文本 ${seenKeys.size} 条，命中 ${hit}，漏 ${miss}；枚举原始文本 ${totalRaw} 条）`);
  console.log(`整句条数     : ${keys.length}（manifest ${manifest.entries.length}）/ ${manifest.chars} 字`);
  console.log(`整句总字节   : ${(totalBytes / 1048576).toFixed(2)} MB（${totalBytes} B），平均 ${(totalBytes / manifest.chars).toFixed(1)} B/字，约 ${(totalSec / 60).toFixed(1)} 分钟`);
  console.log(`编码分布     : kbps=${JSON.stringify(kbpsSet)} hz=${JSON.stringify(hzSet)}`);
  console.log(`math/ 目录   : ${report.sizes.mathDirMB} MB（${mathDu.files} 文件，含旧 489 条 + 新 783 条）`);
  console.log(`整仓库       : ${report.sizes.repoMB} MB（${repoDu.files} 文件）`);
  console.log('各游戏       :');
  for (const g of report.games) console.log(`  ${g.id.padEnd(12)} 题 ${String(g.questions).padStart(3)}  键 ${String(g.keys).padStart(2)}  题位 ${g.slots}  文本 ${String(g.texts).padStart(3)}  整句 ${String(g.files).padStart(3)}  ${g.KB} KB`);
  if (extraKeys.length) console.log(`提示：表内多出枚举未见的键 ${extraKeys.length} 条`);
  if (problems.length) {
    console.error('VERIFY FAILED:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
  console.log('VERIFY PASSED: 覆盖率 100%，全部文件合法，映射表与 manifest 一致。');
}

main();
