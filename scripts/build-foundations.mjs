// 生成零基础启蒙数据：26 个字母 + 8 类常用单词（48 词）的课程数据与离线发音
// 用法：node scripts/build-foundations.mjs [--force]
// 说明：英文发音由神经网络语音 en-US-AvaNeural、中文释义由 zh-CN-XiaoxiaoNeural 合成（通过 edge-tts，
//       输出 MP3）；语速温和放缓（英文 -4%/-6%，中文 -6%），节奏主要靠句间停顿。每张单词卡按「中文 → 英语」顺序播放。
//       首次使用前安装一次：python3 -m pip install --user "edge-tts>=6.1,<8"（仅生成时需要网络，运行离线）。
//       生成的 data/foundations.json、audio/f_*.mp3、precache.json 会直接写入项目。
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'audio');
const DATA_DIR = path.join(ROOT, 'data');
const FORCE = process.argv.includes('--force');
const VOICE = 'en-US-AvaNeural';
const VOICE_ZH = 'zh-CN-XiaoxiaoNeural';
const RATE_LETTER = '-4%';
const RATE_WORD = '-6%';
const RATE_ZH = '-6%';
const PYTHON = process.env.PYTHON || 'python3';
const CONCURRENCY = 4;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'starbud-tts-'));

/* edge-tts 默认输出 24kHz/48kbps MP3；把包复制到临时目录并改为 96kbps，人声更干净（不影响用户环境） */
function prepareHqEdge() {
  try {
    const pkgPath = execFileSync(PYTHON, ['-c', 'import edge_tts, os; print(os.path.dirname(edge_tts.__file__))'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dst = path.join(TMP, 'pypkg', 'edge_tts');
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.cpSync(pkgPath, dst, { recursive: true });
    const com = path.join(dst, 'communicate.py');
    const src = fs.readFileSync(com, 'utf8');
    if (src.includes('audio-24khz-48kbitrate-mono-mp3')) {
      fs.writeFileSync(com, src.replaceAll('audio-24khz-48kbitrate-mono-mp3', 'audio-24khz-96kbitrate-mono-mp3'));
    }
    return path.join(TMP, 'pypkg');
  } catch {
    return null;
  }
}
const HQ_PYTHONPATH = prepareHqEdge();
console.log(`语音码率：${HQ_PYTHONPATH ? '96kbps（已启用高清副本）' : '48kbps（默认）'}`);

/* 字母名读音用拼读写法交给 TTS，避免把单个字母读成单词 */
const LETTER_SPEECH = {
  a: 'ay', b: 'bee', c: 'see', d: 'dee', e: 'ee', f: 'eff', g: 'jee', h: 'aitch',
  i: 'eye', j: 'jay', k: 'kay', l: 'el', m: 'em', n: 'en', o: 'oh', p: 'pee',
  q: 'cue', r: 'ar', s: 'ess', t: 'tee', u: 'you', v: 'vee', w: 'double you',
  x: 'ex', y: 'why', z: 'zee',
};

/* 字母 → 例词（零基础最常用、最形象的一批词） */
const LETTER_WORDS = [
  ['a', 'apple', '苹果', '🍎', 'sway', '/æ/'],
  ['b', 'ball', '球', '⚽', 'bounce', '/b/'],
  ['c', 'cat', '猫', '🐱', 'wiggle', '/k/'],
  ['d', 'dog', '狗', '🐶', 'wiggle', '/d/'],
  ['e', 'egg', '鸡蛋', '🥚', 'pop', '/e/'],
  ['f', 'fish', '鱼', '🐟', 'wiggle', '/f/'],
  ['g', 'grapes', '葡萄', '🍇', 'swing', '/g/'],
  ['h', 'hat', '帽子', '🎩', 'swing', '/h/'],
  ['i', 'ice cream', '冰淇淋', '🍦', 'sway', '/aɪ/'],
  ['j', 'juice', '果汁', '🧃', 'sway', '/dʒ/'],
  ['k', 'kite', '风筝', '🪁', 'float', '/k/'],
  ['l', 'lion', '狮子', '🦁', 'sway', '/l/'],
  ['m', 'milk', '牛奶', '🥛', 'sway', '/m/'],
  ['n', 'nose', '鼻子', '👃', 'wiggle', '/n/'],
  ['o', 'orange', '橙子', '🍊', 'bounce', '/ɒ/'],
  ['p', 'panda', '熊猫', '🐼', 'sway', '/p/'],
  ['q', 'queen', '女王', '👑', 'pulse', '/kw/'],
  ['r', 'rabbit', '兔子', '🐰', 'bounce', '/r/'],
  ['s', 'sun', '太阳', '☀️', 'spin', '/s/'],
  ['t', 'tree', '大树', '🌳', 'sway', '/t/'],
  ['u', 'umbrella', '雨伞', '☂️', 'swing', '/ʌ/'],
  ['v', 'van', '小货车', '🚐', 'drive', '/v/'],
  ['w', 'watermelon', '西瓜', '🍉', 'sway', '/w/'],
  ['x', 'fox', '狐狸', '🦊', 'wiggle', '/ks/'],
  ['y', 'yo-yo', '溜溜球', '🪀', 'bounce', '/j/'],
  ['z', 'zebra', '斑马', '🦓', 'wiggle', '/z/'],
];

/* 常用单词 8 大类 × 6 词 */
const CATEGORIES = [
  {
    id: 'animals', zh: '动物', en: 'Animals', emoji: '🐶', tint: 0,
    words: [
      ['cat', '猫', '🐱', 'wiggle'],
      ['dog', '狗', '🐶', 'wiggle'],
      ['pig', '猪', '🐷', 'wiggle'],
      ['duck', '鸭子', '🦆', 'sway'],
      ['rabbit', '兔子', '🐰', 'bounce'],
      ['elephant', '大象', '🐘', 'sway'],
    ],
  },
  {
    id: 'fruits', zh: '水果', en: 'Fruits', emoji: '🍎', tint: 1,
    words: [
      ['apple', '苹果', '🍎', 'sway'],
      ['banana', '香蕉', '🍌', 'swing'],
      ['orange', '橙子', '🍊', 'bounce'],
      ['grapes', '葡萄', '🍇', 'swing'],
      ['watermelon', '西瓜', '🍉', 'sway'],
      ['strawberry', '草莓', '🍓', 'pop'],
    ],
  },
  {
    id: 'colors', zh: '颜色', en: 'Colors', emoji: '🎨', tint: 2,
    words: [
      ['red', '红色', '🔴', 'pulse'],
      ['yellow', '黄色', '🟡', 'bounce'],
      ['blue', '蓝色', '🔵', 'float'],
      ['green', '绿色', '🟢', 'sway'],
      ['purple', '紫色', '🟣', 'wiggle'],
      ['pink', '粉色', '🌸', 'pop'],
    ],
  },
  {
    id: 'numbers', zh: '数字', en: 'Numbers', emoji: '🔢', tint: 3,
    words: [
      ['one', '一', '1️⃣', 'pop'],
      ['two', '二', '2️⃣', 'pop'],
      ['three', '三', '3️⃣', 'pop'],
      ['four', '四', '4️⃣', 'pop'],
      ['five', '五', '5️⃣', 'pop'],
      ['six', '六', '6️⃣', 'pop'],
    ],
  },
  {
    id: 'family', zh: '家人', en: 'Family', emoji: '👨‍👩‍👧', tint: 4,
    words: [
      ['mom', '妈妈', '👩', 'pulse'],
      ['dad', '爸爸', '👨', 'sway'],
      ['baby', '宝宝', '👶', 'bounce'],
      ['grandpa', '爷爷', '👴', 'sway'],
      ['grandma', '奶奶', '👵', 'pulse'],
      ['sister', '姐姐', '👧', 'wiggle'],
    ],
  },
  {
    id: 'body', zh: '身体', en: 'Body', emoji: '✋', tint: 5,
    words: [
      ['eye', '眼睛', '👁️', 'pulse'],
      ['ear', '耳朵', '👂', 'wiggle'],
      ['nose', '鼻子', '👃', 'wiggle'],
      ['mouth', '嘴巴', '👄', 'pop'],
      ['hand', '手', '✋', 'swing'],
      ['foot', '脚', '🦶', 'bounce'],
    ],
  },
  {
    id: 'vehicles', zh: '交通', en: 'Vehicles', emoji: '🚗', tint: 6,
    words: [
      ['car', '小汽车', '🚗', 'drive'],
      ['bus', '公交车', '🚌', 'drive'],
      ['bike', '自行车', '🚲', 'drive'],
      ['plane', '飞机', '✈️', 'float'],
      ['train', '火车', '🚂', 'drive'],
      ['boat', '小船', '⛵', 'float'],
    ],
  },
  {
    id: 'food', zh: '食物', en: 'Food', emoji: '🍞', tint: 7,
    words: [
      ['milk', '牛奶', '🥛', 'sway'],
      ['egg', '鸡蛋', '🥚', 'pop'],
      ['bread', '面包', '🍞', 'bounce'],
      ['cake', '蛋糕', '🍰', 'pulse'],
      ['rice', '米饭', '🍚', 'sway'],
      ['water', '水', '💧', 'float'],
    ],
  },
];

const slug = word => word.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const wordAudioFile = word => `f_word_${slug(word)}.mp3`;
const zhAudioFile = word => `f_zh_${slug(word)}.mp3`;
const letterAudioFile = id => `f_letter_${id}.mp3`;

/* 去重收集要合成的音频：key（文件名）→ { text, rate, voice } */
const jobs = new Map();
for (const [id] of LETTER_WORDS) {
  jobs.set(letterAudioFile(id), { text: LETTER_SPEECH[id], rate: RATE_LETTER, voice: VOICE });
}
const addWordJob = (word) => {
  const file = wordAudioFile(word);
  if (!jobs.has(file)) jobs.set(file, { text: word, rate: RATE_WORD, voice: VOICE });
};
const addZhJob = (word, zh) => {
  const file = zhAudioFile(word);
  if (jobs.has(file)) {
    const prev = jobs.get(file).text;
    if (prev !== zh) throw new Error(`中文释义不一致: ${word} -> ${prev} / ${zh}`);
    return;
  }
  jobs.set(file, { text: zh, rate: RATE_ZH, voice: VOICE_ZH });
};
for (const [, word, zh] of LETTER_WORDS) { addWordJob(word); addZhJob(word, zh); }
for (const cat of CATEGORIES) for (const [word, zh] of cat.words) { addWordJob(word); addZhJob(word, zh); }

fs.mkdirSync(AUDIO_DIR, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

/* 调 edge-tts 合成单条 MP3（失败重试 2 次） */
function synth(job, out) {
  return new Promise((resolve, reject) => {
    const args = ['-m', 'edge_tts', '--voice', job.voice, `--rate=${job.rate}`, '--text', job.text, '--write-media', out];
    const env = { ...process.env };
    if (HQ_PYTHONPATH) env.PYTHONPATH = [HQ_PYTHONPATH, env.PYTHONPATH].filter(Boolean).join(path.delimiter);
    const child = spawn(PYTHON, args, { stdio: ['ignore', 'pipe', 'pipe'], env });
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', e => reject(e));
    child.on('close', code => {
      if (code === 0 && fs.existsSync(out) && fs.statSync(out).size > 1200) resolve();
      else reject(new Error(`edge-tts exit=${code} ${err.slice(-300)}`));
    });
  });
}

const todo = [];
let skipped = 0;
for (const [file, job] of jobs) {
  const out = path.join(AUDIO_DIR, file);
  if (!FORCE && fs.existsSync(out) && fs.statSync(out).size > 1200) { skipped += 1; continue; }
  todo.push({ file, job, out });
}

let made = 0;
let failed = 0;
async function worker() {
  while (todo.length) {
    const { file, job, out } = todo.shift();
    const tmpOut = out + '.part';
    let ok = false;
    for (let attempt = 1; attempt <= 2 && !ok; attempt += 1) {
      try {
        await synth(job, tmpOut);
        fs.renameSync(tmpOut, out);
        ok = true;
        made += 1;
      } catch (error) {
        fs.rmSync(tmpOut, { force: true });
        if (attempt === 2) {
          failed += 1;
          console.error(`合成失败: ${file} (${job.text}) -> ${error?.message || error}`);
        } else {
          await new Promise(r => setTimeout(r, 700));
        }
      }
    }
  }
}
if (todo.length) {
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, todo.length) }, () => worker()));
}
fs.rmSync(TMP, { recursive: true, force: true });
/* 旧版 m4a 自编音频不再使用；如目录里还有，请手动移走，避免 precache 重复 */
const legacy = fs.readdirSync(AUDIO_DIR).filter(f => /^f_(letter|word|zh)_.*\.m4a$/.test(f));
if (legacy.length) console.warn(`注意：audio/ 仍有 ${legacy.length} 个旧版 .m4a 自编音频，请移出后再运行本脚本`);
console.log(`音频：新建 ${made}，复用 ${skipped}，失败 ${failed}，共 ${jobs.size} 条`);
if (failed) process.exit(1);

/* 生成 data/foundations.json */
const letters = LETTER_WORDS.map(([id, word, wordZh, emoji, anim, sound]) => {
  const upper = id.toUpperCase();
  let tip = `${upper} 的发音 ${sound}，藏在 ${word}（${wordZh}）里`;
  if (id === 'x') tip = `X 藏在 fox（狐狸）的尾巴上，发 ${sound}`;
  if (id === 'q') tip = `Q 和 u 是好朋友，queen 里发 ${sound}`;
  return {
    id,
    upper,
    lower: id,
    word,
    wordZh,
    emoji,
    anim,
    sound,
    tip,
    letterAudio: letterAudioFile(id),
    wordAudio: wordAudioFile(word),
    zhAudio: zhAudioFile(word),
  };
});

const categories = CATEGORIES.map(cat => ({
  id: cat.id,
  zh: cat.zh,
  en: cat.en,
  emoji: cat.emoji,
  tint: cat.tint,
  words: cat.words.map(([id, zh, emoji, anim]) => ({
    id,
    en: id,
    zh,
    emoji,
    anim,
    audio: wordAudioFile(id),
    zhAudio: zhAudioFile(id),
  })),
}));

const foundations = {
  version: 2,
  source: {
    note: '字母与常用单词内容为本项目自编；英文发音由神经网络语音 en-US-AvaNeural、中文释义由 zh-CN-XiaoxiaoNeural 经 edge-tts 合成（MP3，语速温和放缓），无第三方录音素材',
  },
  letters,
  categories,
};

fs.writeFileSync(path.join(DATA_DIR, 'foundations.json'), JSON.stringify(foundations, null, 2) + '\n');

/* 重建 precache.json：基础文件 + lessons.json + foundations.json + audio 目录全部音频 */
const BASE_FILES = [
  './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './data/lessons.json', './data/foundations.json', './data/emoji-map.js', './data/quiz-zh.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg', './audio/README.md',
  ...fs.readdirSync(path.join(ROOT, 'icons', 'emoji')).filter(f => f.endsWith('.svg')).sort().map(f => `./icons/emoji/${f}`),
];
const audioFiles = fs.readdirSync(AUDIO_DIR).filter(f => /\.(mp3|m4a|aac|ogg)$/i.test(f)).sort();
const precache = [...BASE_FILES, ...audioFiles.map(f => `./audio/${f}`)];
fs.writeFileSync(path.join(ROOT, 'precache.json'), JSON.stringify(precache, null, 2) + '\n');

const wordCount = categories.reduce((sum, c) => sum + c.words.length, 0);
const audioBytes = audioFiles.reduce((sum, f) => sum + fs.statSync(path.join(AUDIO_DIR, f)).size, 0);
console.log(JSON.stringify({ letters: letters.length, categories: categories.length, words: wordCount, audioFiles: audioFiles.length, audioMB: +(audioBytes / 1048576).toFixed(2), precacheEntries: precache.length }));
