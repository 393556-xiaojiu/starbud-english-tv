// 生成零基础启蒙数据：26 个字母 + 8 类常用单词（颜色 12 词，其余 7 类各 50 词，共 362 词）的课程数据与离线发音
// 用法：node scripts/build-foundations.mjs [--force]
// 说明：英文发音由神经网络语音 en-US-AvaNeural、中文释义由 zh-CN-XiaoxiaoNeural 合成（通过 edge-tts，
//       输出 MP3）；语速温和放缓（英文 -4%/-6%，中文 -6%），节奏主要靠句间停顿。每张单词卡按「中文 → 英语」顺序播放。
//       首次使用前安装一次：python3 -m pip install --user "edge-tts>=6.1,<8"（仅生成时需要网络，运行离线）。
//       美式音标（IPA）来自 scripts/ipa-map.json（由 scripts/build-ipa-map.cjs 从 CMU Pronouncing Dictionary 转换），
//       本脚本只读取该 JSON 写入 foundations.json 的 ipa 字段，不联网、不重新生成音标。
//       生成的 data/foundations.json、audio/f_*.mp3、precache.json 会直接写入项目。
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
/* 美式音标映射表（scripts/ipa-map.json）：键为英文单词原样（如 monkey、ice cream、twenty-one），值为不带斜杠的 IPA */
const IPA_MAP = JSON.parse(fs.readFileSync(path.join(__dirname, 'ipa-map.json'), 'utf8'));
const ipaOf = (word) => {
  const ipa = IPA_MAP[word];
  if (!ipa) throw new Error(`scripts/ipa-map.json 缺少音标: ${word}`);
  return ipa;
};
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

/* 常用单词 8 大类：颜色 15 个常用色（v3.4.0 由 6 色扩到 12 色，v3.11.4 再由 12 色扩到 15 色）；动物 / 水果 / 数字 / 人物 / 身体 / 交通 / 食物 各 50 个常用词
 * 说明：标成 "x:xxx" 的 emoji 为系统表情里没有对应图案的词，由 scripts/build-custom-emoji.mjs
 *       生成同风格本地 SVG（icons/emoji/x-*.svg），其余全部使用 Twemoji 15.1。
 *       v3.7.0 起「水果」「身体」两类的 100 个词改用实物照片 "p:<fruit|body>-<slug>"：
 *       对应 icons/emoji/p-*.png（320×320 透明底实物照片，v3.11.3 起由白底 WebP 改为透明 PNG），由 build-emoji-assets.mjs 登记进
 *       data/emoji-map.js，运行时仍由 bigEmoji() 以 <img> 加载，离线预缓存。 */
const NUM_EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const NUM_EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];
const numEn = n => (n < 20 ? NUM_EN_ONES[n] : (n % 10 === 0 ? NUM_EN_TENS[n / 10] : `${NUM_EN_TENS[Math.floor(n / 10)]}-${NUM_EN_ONES[n % 10]}`));
const NUM_ZH_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const numZh = n => (n < 10 ? NUM_ZH_DIGITS[n] : n === 10 ? '十' : n < 20 ? `十${NUM_ZH_DIGITS[n - 10]}` : n % 10 === 0 ? `${NUM_ZH_DIGITS[n / 10]}十` : `${NUM_ZH_DIGITS[Math.floor(n / 10)]}十${NUM_ZH_DIGITS[n % 10]}`);
const numberWords = () => Array.from({ length: 50 }, (_, i) => {
  const n = i + 1;
  const emoji = n <= 9 ? `${n}\uFE0F\u20E3` : n === 10 ? '🔟' : `x:num-${n}`;
  return [numEn(n), numZh(n), emoji, n % 3 === 0 ? 'bounce' : 'pop'];
});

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
      ['lion', '狮子', '🦁', 'sway'],
      ['tiger', '老虎', '🐯', 'wiggle'],
      ['panda', '熊猫', '🐼', 'sway'],
      ['monkey', '猴子', '🐵', 'bounce'],
      ['bear', '熊', '🐻', 'sway'],
      ['fox', '狐狸', '🦊', 'wiggle'],
      ['wolf', '狼', '🐺', 'sway'],
      ['horse', '马', '🐴', 'bounce'],
      ['cow', '奶牛', '🐮', 'sway'],
      ['sheep', '绵羊', '🐑', 'bounce'],
      ['goat', '山羊', '🐐', 'bounce'],
      ['mouse', '老鼠', '🐭', 'wiggle'],
      ['hamster', '仓鼠', '🐹', 'bounce'],
      ['chicken', '鸡', '🐔', 'wiggle'],
      ['rooster', '公鸡', '🐓', 'sway'],
      ['bird', '小鸟', '🐦', 'bounce'],
      ['fish', '鱼', '🐟', 'wiggle'],
      ['frog', '青蛙', '🐸', 'bounce'],
      ['turtle', '乌龟', '🐢', 'sway'],
      ['snake', '蛇', '🐍', 'wiggle'],
      ['crocodile', '鳄鱼', '🐊', 'wiggle'],
      ['whale', '鲸鱼', '🐳', 'float'],
      ['dolphin', '海豚', '🐬', 'bounce'],
      ['shark', '鲨鱼', '🦈', 'sway'],
      ['octopus', '章鱼', '🐙', 'wiggle'],
      ['crab', '螃蟹', '🦀', 'swing'],
      ['bee', '蜜蜂', '🐝', 'float'],
      ['butterfly', '蝴蝶', '🦋', 'float'],
      ['ant', '蚂蚁', '🐜', 'wiggle'],
      ['spider', '蜘蛛', '🕷️', 'wiggle'],
      ['snail', '蜗牛', '🐌', 'sway'],
      ['ladybug', '瓢虫', '🐞', 'wiggle'],
      ['penguin', '企鹅', '🐧', 'sway'],
      ['owl', '猫头鹰', '🦉', 'pulse'],
      ['eagle', '老鹰', '🦅', 'float'],
      ['parrot', '鹦鹉', '🦜', 'bounce'],
      ['giraffe', '长颈鹿', '🦒', 'sway'],
      ['zebra', '斑马', '🦓', 'wiggle'],
      ['deer', '鹿', '🦌', 'bounce'],
      ['camel', '骆驼', '🐪', 'sway'],
      ['kangaroo', '袋鼠', '🦘', 'bounce'],
      ['koala', '考拉', '🐨', 'sway'],
      ['squirrel', '松鼠', '🐿️', 'wiggle'],
      ['hedgehog', '刺猬', '🦔', 'wiggle'],
    ],
  },
  {
    id: 'fruits', zh: '水果', en: 'Fruits', emoji: '🍎', tint: 1,
    words: [
      ['apple', '苹果', 'p:fruit-apple', 'sway'],
      ['banana', '香蕉', 'p:fruit-banana', 'swing'],
      ['orange', '橙子', 'p:fruit-orange', 'bounce'],
      ['grapes', '葡萄', 'p:fruit-grapes', 'swing'],
      ['watermelon', '西瓜', 'p:fruit-watermelon', 'sway'],
      ['strawberry', '草莓', 'p:fruit-strawberry', 'pop'],
      ['lemon', '柠檬', 'p:fruit-lemon', 'pulse'],
      ['peach', '桃子', 'p:fruit-peach', 'bounce'],
      ['pineapple', '菠萝', 'p:fruit-pineapple', 'sway'],
      ['mango', '芒果', 'p:fruit-mango', 'swing'],
      ['cherry', '樱桃', 'p:fruit-cherry', 'bounce'],
      ['kiwi', '猕猴桃', 'p:fruit-kiwi', 'pop'],
      ['coconut', '椰子', 'p:fruit-coconut', 'sway'],
      ['avocado', '牛油果', 'p:fruit-avocado', 'pulse'],
      ['tomato', '西红柿', 'p:fruit-tomato', 'bounce'],
      ['blueberry', '蓝莓', 'p:fruit-blueberry', 'pulse'],
      ['melon', '甜瓜', 'p:fruit-melon', 'sway'],
      ['olive', '橄榄', 'p:fruit-olive', 'pop'],
      ['chestnut', '栗子', 'p:fruit-chestnut', 'bounce'],
      ['peanut', '花生', 'p:fruit-peanut', 'wiggle'],
      ['green apple', '青苹果', 'p:fruit-greenapple', 'sway'],
      ['pear', '梨', 'p:fruit-pear', 'sway'],
      ['plum', '李子', 'p:fruit-plum', 'bounce'],
      ['pomegranate', '石榴', 'p:fruit-pomegranate', 'pulse'],
      ['persimmon', '柿子', 'p:fruit-persimmon', 'bounce'],
      ['fig', '无花果', 'p:fruit-fig', 'pulse'],
      ['papaya', '木瓜', 'p:fruit-papaya', 'sway'],
      ['dragon fruit', '火龙果', 'p:fruit-dragonfruit', 'sway'],
      ['lychee', '荔枝', 'p:fruit-lychee', 'bounce'],
      ['durian', '榴莲', 'p:fruit-durian', 'sway'],
      ['starfruit', '杨桃', 'p:fruit-starfruit', 'swing'],
      ['raspberry', '树莓', 'p:fruit-raspberry', 'bounce'],
      ['blackberry', '黑莓', 'p:fruit-blackberry', 'bounce'],
      ['grapefruit', '西柚', 'p:fruit-grapefruit', 'pulse'],
      ['cantaloupe', '哈密瓜', 'p:fruit-cantaloupe', 'sway'],
      ['pomelo', '柚子', 'p:fruit-pomelo', 'bounce'],
      ['guava', '番石榴', 'p:fruit-guava', 'swing'],
      ['passion fruit', '百香果', 'p:fruit-passionfruit', 'bounce'],
      ['mangosteen', '山竹', 'p:fruit-mangosteen', 'pulse'],
      ['jackfruit', '菠萝蜜', 'p:fruit-jackfruit', 'sway'],
      ['longan', '龙眼', 'p:fruit-longan', 'bounce'],
      ['jujube', '枣', 'p:fruit-jujube', 'pulse'],
      ['loquat', '枇杷', 'p:fruit-loquat', 'bounce'],
      ['wax apple', '莲雾', 'p:fruit-waxapple', 'sway'],
      ['nectarine', '油桃', 'p:fruit-nectarine', 'bounce'],
      ['kumquat', '金桔', 'p:fruit-kumquat', 'pulse'],
      ['mulberry', '桑葚', 'p:fruit-mulberry', 'bounce'],
      ['apricot', '杏子', 'p:fruit-apricot', 'pulse'],
      ['tangerine', '橘子', 'p:fruit-tangerine', 'bounce'],
      ['date', '椰枣', 'p:fruit-date', 'pulse'],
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
      ['orange', '橙色', '🟠', 'float'],
      ['black', '黑色', '⚫', 'sway'],
      ['white', '白色', 'x:color-white', 'pulse'],
      ['brown', '棕色', '🟤', 'bounce'],
      ['gray', '灰色', 'x:color-gray', 'wiggle'],
      ['gold', '金色', 'x:color-gold', 'pop'],
      ['silver', '银色', 'x:color-silver', 'wiggle'],
      ['beige', '米色', 'x:color-beige', 'sway'],
      ['cyan', '青色', 'x:color-cyan', 'float'],
    ],
  },
  {
    id: 'numbers', zh: '数字', en: 'Numbers', emoji: '🔢', tint: 3,
    words: numberWords(),
  },
  {
    id: 'family', zh: '人物', en: 'People', emoji: '👨‍👩‍👧', tint: 4,
    words: [
      ['mom', '妈妈', '👩', 'pulse'],
      ['dad', '爸爸', '👨', 'sway'],
      ['baby', '宝宝', '👶', 'bounce'],
      ['grandpa', '爷爷', '👴', 'sway'],
      ['grandma', '奶奶', '👵', 'pulse'],
      ['sister', '姐姐', '👧', 'wiggle'],
      ['brother', '弟弟', '👦', 'bounce'],
      ['family', '家人', '👪', 'sway'],
      ['bride', '新娘', '👰', 'pulse'],
      ['teacher', '老师', '👩‍🏫', 'sway'],
      ['doctor', '医生', '👨‍⚕️', 'pulse'],
      ['nurse', '护士', '👩‍⚕️', 'pulse'],
      ['police officer', '警察', '👮', 'sway'],
      ['firefighter', '消防员', '👨‍🚒', 'bounce'],
      ['farmer', '农民', '👨‍🌾', 'sway'],
      ['cook', '厨师', '👨‍🍳', 'wiggle'],
      ['pilot', '飞行员', '👨‍✈️', 'float'],
      ['astronaut', '宇航员', '👨‍🚀', 'float'],
      ['scientist', '科学家', '👨‍🔬', 'pulse'],
      ['artist', '画家', '👩‍🎨', 'wiggle'],
      ['singer', '歌手', '👩‍🎤', 'swing'],
      ['judge', '法官', '👨‍⚖️', 'pulse'],
      ['mechanic', '修理工', '👨‍🔧', 'wiggle'],
      ['worker', '工人', '👨‍🏭', 'sway'],
      ['builder', '建筑工人', '👷', 'bounce'],
      ['detective', '侦探', '🕵️', 'wiggle'],
      ['student', '学生', '🧑‍🎓', 'bounce'],
      ['dancer', '舞蹈家', '💃', 'swing'],
      ['prince', '王子', '🤴', 'pulse'],
      ['princess', '公主', '👸', 'sway'],
      ['santa', '圣诞老人', '🎅', 'bounce'],
      ['superhero', '超级英雄', '🦸', 'pulse'],
      ['wizard', '魔法师', '🧙', 'float'],
      ['fairy', '小仙女', '🧚', 'float'],
      ['mermaid', '美人鱼', '🧜', 'sway'],
      ['clown', '小丑', '🤡', 'bounce'],
      ['uncle', '叔叔', 'x:people-uncle', 'sway'],
      ['aunt', '阿姨', 'x:people-aunt', 'pulse'],
      ['cousin', '表哥', 'x:people-cousin', 'bounce'],
      ['son', '儿子', 'x:people-son', 'wiggle'],
      ['daughter', '女儿', 'x:people-daughter', 'bounce'],
      ['friend', '朋友', 'x:people-friend', 'swing'],
      ['neighbor', '邻居', 'x:people-neighbor', 'sway'],
      ['driver', '司机', 'x:people-driver', 'drive'],
      ['dentist', '牙医', 'x:people-dentist', 'pulse'],
      ['engineer', '工程师', 'x:people-engineer', 'wiggle'],
      ['vet', '兽医', 'x:people-vet', 'bounce'],
      ['mail carrier', '邮递员', 'x:people-mailcarrier', 'drive'],
      ['barber', '理发师', 'x:people-barber', 'wiggle'],
      ['cleaner', '清洁工', 'x:people-cleaner', 'swing'],
    ],
  },
  {
    id: 'body', zh: '身体', en: 'Body', emoji: '✋', tint: 5,
    words: [
      ['eye', '眼睛', 'p:body-eye', 'pulse'],
      ['ear', '耳朵', 'p:body-ear', 'wiggle'],
      ['nose', '鼻子', 'p:body-nose', 'wiggle'],
      ['mouth', '嘴巴', 'p:body-mouth', 'pop'],
      ['hand', '手', 'p:body-hand', 'swing'],
      ['foot', '脚', 'p:body-foot', 'bounce'],
      ['leg', '腿', 'p:body-leg', 'sway'],
      ['brain', '大脑', 'p:body-brain', 'pulse'],
      ['tooth', '牙齿', 'p:body-tooth', 'pop'],
      ['tongue', '舌头', 'p:body-tongue', 'wiggle'],
      ['bone', '骨头', 'p:body-bone', 'sway'],
      ['heart', '心脏', 'p:body-heart', 'pulse'],
      ['lung', '肺', 'p:body-lung', 'sway'],
      ['muscle', '肌肉', 'p:body-muscle', 'pulse'],
      ['nail', '指甲', 'p:body-nail', 'wiggle'],
      ['hair', '头发', 'p:body-hair', 'sway'],
      ['blood', '血液', 'p:body-blood', 'float'],
      ['head', '头', 'p:body-head', 'bounce'],
      ['face', '脸', 'p:body-face', 'pulse'],
      ['forehead', '额头', 'p:body-forehead', 'sway'],
      ['eyebrow', '眉毛', 'p:body-eyebrow', 'wiggle'],
      ['eyelash', '睫毛', 'p:body-eyelash', 'wiggle'],
      ['eyelid', '眼皮', 'p:body-eyelid', 'bounce'],
      ['cheek', '脸颊', 'p:body-cheek', 'pulse'],
      ['chin', '下巴', 'p:body-chin', 'bounce'],
      ['lip', '嘴唇', 'p:body-lip', 'pop'],
      ['beard', '胡子', 'p:body-beard', 'wiggle'],
      ['neck', '脖子', 'p:body-neck', 'sway'],
      ['throat', '喉咙', 'p:body-throat', 'wiggle'],
      ['shoulder', '肩膀', 'p:body-shoulder', 'bounce'],
      ['arm', '手臂', 'p:body-arm', 'swing'],
      ['elbow', '手肘', 'p:body-elbow', 'bounce'],
      ['wrist', '手腕', 'p:body-wrist', 'wiggle'],
      ['palm', '手掌', 'p:body-palm', 'swing'],
      ['finger', '手指', 'p:body-finger', 'wiggle'],
      ['thumb', '拇指', 'p:body-thumb', 'bounce'],
      ['fist', '拳头', 'p:body-fist', 'pulse'],
      ['chest', '胸', 'p:body-chest', 'sway'],
      ['belly', '肚子', 'p:body-belly', 'bounce'],
      ['waist', '腰', 'p:body-waist', 'wiggle'],
      ['hip', '胯', 'p:body-hip', 'sway'],
      ['back', '背', 'p:body-back', 'pulse'],
      ['spine', '脊柱', 'p:body-spine', 'wiggle'],
      ['rib', '肋骨', 'p:body-rib', 'sway'],
      ['knee', '膝盖', 'p:body-knee', 'bounce'],
      ['ankle', '脚踝', 'p:body-ankle', 'wiggle'],
      ['heel', '脚后跟', 'p:body-heel', 'bounce'],
      ['toe', '脚趾', 'p:body-toe', 'wiggle'],
      ['skin', '皮肤', 'p:body-skin', 'pulse'],
      ['joint', '关节', 'p:body-joint', 'swing'],
    ],
  },
  {
    id: 'vehicles', zh: '交通', en: 'Vehicles', emoji: '🚗', tint: 6,
    words: [
      ['car', '小汽车', '🚗', 'drive'],
      ['bus', '公交车', '🚌', 'drive'],
      ['bike', '自行车', '🚲', 'drive'],
      ['plane', '飞机', '✈️', 'float'],
      ['train', '火车', '🚆', 'drive'],
      ['boat', '小船', '⛵', 'float'],
      ['taxi', '出租车', '🚕', 'drive'],
      ['jeep', '越野车', '🚙', 'drive'],
      ['coach', '长途客车', '🚍', 'drive'],
      ['race car', '赛车', '🏎️', 'drive'],
      ['police car', '警车', '🚓', 'drive'],
      ['ambulance', '救护车', '🚑', 'drive'],
      ['fire engine', '消防车', '🚒', 'drive'],
      ['van', '小货车', '🚐', 'drive'],
      ['truck', '卡车', '🚚', 'drive'],
      ['big truck', '大卡车', '🚛', 'drive'],
      ['tractor', '拖拉机', '🚜', 'drive'],
      ['rickshaw', '三轮车', '🛺', 'drive'],
      ['scooter', '滑板车', '🛴', 'drive'],
      ['moped', '电动车', '🛵', 'drive'],
      ['motorcycle', '摩托车', '🏍️', 'drive'],
      ['roller skates', '轮滑鞋', '🛼', 'drive'],
      ['skateboard', '滑板', '🛹', 'drive'],
      ['steam train', '蒸汽火车', '🚂', 'drive'],
      ['high-speed train', '高铁', '🚄', 'drive'],
      ['tram', '有轨电车', '🚊', 'drive'],
      ['monorail', '单轨列车', '🚝', 'drive'],
      ['mountain train', '登山火车', '🚞', 'drive'],
      ['subway', '地铁', '🚇', 'drive'],
      ['cable car', '缆车', '🚠', 'float'],
      ['ropeway', '索道', '🚡', 'float'],
      ['helicopter', '直升机', '🚁', 'float'],
      ['rocket', '火箭', '🚀', 'float'],
      ['UFO', '飞碟', '🛸', 'float'],
      ['small plane', '小飞机', '🛩️', 'float'],
      ['satellite', '卫星', '🛰️', 'float'],
      ['ship', '轮船', '🚢', 'float'],
      ['cruise ship', '游轮', '🛳️', 'float'],
      ['speedboat', '快艇', '🚤', 'float'],
      ['motorboat', '汽艇', '🛥️', 'float'],
      ['canoe', '独木舟', '🛶', 'float'],
      ['rowboat', '划艇', '🚣', 'float'],
      ['train station', '火车站', '🚉', 'pulse'],
      ['bus stop', '公交站', '🚏', 'swing'],
      ['fuel pump', '加油站', '⛽', 'pulse'],
      ['traffic light', '红绿灯', '🚦', 'pulse'],
      ['road', '公路', '🛣️', 'sway'],
      ['railway', '铁轨', '🛤️', 'sway'],
      ['bridge', '大桥', '🌉', 'sway'],
      ['anchor', '船锚', '⚓', 'swing'],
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
      ['juice', '果汁', '🧃', 'sway'],
      ['tea', '茶', '🍵', 'pulse'],
      ['coffee', '咖啡', '☕', 'pulse'],
      ['cheese', '奶酪', '🧀', 'bounce'],
      ['butter', '黄油', '🧈', 'sway'],
      ['honey', '蜂蜜', '🍯', 'sway'],
      ['candy', '糖果', '🍬', 'pop'],
      ['chocolate', '巧克力', '🍫', 'swing'],
      ['cookie', '曲奇', '🍪', 'bounce'],
      ['donut', '甜甜圈', '🍩', 'pulse'],
      ['ice cream', '冰淇淋', '🍦', 'pulse'],
      ['pizza', '披萨', '🍕', 'bounce'],
      ['hamburger', '汉堡包', '🍔', 'bounce'],
      ['hot dog', '热狗', '🌭', 'swing'],
      ['french fries', '薯条', '🍟', 'wiggle'],
      ['sandwich', '三明治', '🥪', 'pop'],
      ['taco', '墨西哥卷饼', '🌮', 'swing'],
      ['sushi', '寿司', '🍣', 'pulse'],
      ['noodles', '面条', '🍜', 'sway'],
      ['dumpling', '饺子', '🥟', 'bounce'],
      ['rice ball', '饭团', '🍙', 'bounce'],
      ['bento', '便当', '🍱', 'pulse'],
      ['curry', '咖喱', '🍛', 'sway'],
      ['soup', '汤', '🍲', 'sway'],
      ['salad', '沙拉', '🥗', 'swing'],
      ['popcorn', '爆米花', '🍿', 'pop'],
      ['pancake', '松饼', '🥞', 'bounce'],
      ['waffle', '华夫饼', '🧇', 'wiggle'],
      ['croissant', '牛角包', '🥐', 'swing'],
      ['bagel', '贝果', '🥯', 'bounce'],
      ['pretzel', '碱水结', '🥨', 'wiggle'],
      ['baguette', '法棍', '🥖', 'swing'],
      ['pie', '派', '🥧', 'pulse'],
      ['cupcake', '纸杯蛋糕', '🧁', 'pulse'],
      ['lollipop', '棒棒糖', '🍭', 'pop'],
      ['pudding', '布丁', '🍮', 'wiggle'],
      ['bacon', '培根', '🥓', 'swing'],
      ['steak', '牛排', '🥩', 'pulse'],
      ['chicken leg', '鸡腿', '🍗', 'wiggle'],
      ['meat', '肉', '🍖', 'bounce'],
      ['shrimp', '虾', '🍤', 'bounce'],
      ['soda', '汽水', '🥤', 'pop'],
      ['bubble tea', '珍珠奶茶', '🧋', 'swing'],
      ['salt', '盐', '🧂', 'sway'],
    ],
  },
];

const slug = word => word.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const wordAudioFile = word => `f_word_${slug(word)}.mp3`;
const zhAudioFile = word => `f_zh_${slug(word)}.mp3`;
const letterAudioFile = id => `f_letter_${id}.mp3`;

/* 同形异义词的中文释义单独命名：颜色 orange（橙色）与水果 orange（橙子）、字母 O 的例词 orange（橙子）共用 f_word_orange.mp3，
 * 但中文释义不同，颜色类用 f_zh_orange-color.mp3 单独合成，避免覆盖/串音。键为 "<分类id>:<单词id>"。 */
const ZH_AUDIO_OVERRIDES = {
  'colors:orange': `f_zh_${slug('orange')}-color.mp3`,
};
const zhAudioOf = (catId, id) => ZH_AUDIO_OVERRIDES[`${catId}:${id}`] || zhAudioFile(id);

/* 去重收集要合成的音频：key（文件名）→ { text, rate, voice } */
const jobs = new Map();
for (const [id] of LETTER_WORDS) {
  jobs.set(letterAudioFile(id), { text: LETTER_SPEECH[id], rate: RATE_LETTER, voice: VOICE });
}
const addWordJob = (word) => {
  const file = wordAudioFile(word);
  if (!jobs.has(file)) jobs.set(file, { text: word, rate: RATE_WORD, voice: VOICE });
};
const addZhJob = (word, zh, file = zhAudioFile(word)) => {
  if (jobs.has(file)) {
    const prev = jobs.get(file).text;
    if (prev !== zh) throw new Error(`中文释义不一致: ${word} -> ${prev} / ${zh}`);
    return;
  }
  jobs.set(file, { text: zh, rate: RATE_ZH, voice: VOICE_ZH });
};
for (const [, word, zh] of LETTER_WORDS) { addWordJob(word); addZhJob(word, zh); }
for (const cat of CATEGORIES) for (const [word, zh] of cat.words) { addWordJob(word); addZhJob(word, zh, zhAudioOf(cat.id, word)); }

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
    ipa: ipaOf(word),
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
    ipa: ipaOf(id),
    emoji,
    anim,
    audio: wordAudioFile(id),
    zhAudio: zhAudioOf(cat.id, id),
  })),
}));

const foundations = {
  version: 3,
  source: {
    note: '字母与常用单词内容为本项目自编；英文发音由神经网络语音 en-US-AvaNeural、中文释义由 zh-CN-XiaoxiaoNeural 经 edge-tts 合成（MP3，语速温和放缓），无第三方录音素材；美式音标（IPA）由 CMU Pronouncing Dictionary（cmu-pronouncing-dictionary，BSD 风格许可）在本地转换并人工校对后写入 scripts/ipa-map.json，运行时离线使用、不再联网',
    ipa: 'CMU Pronouncing Dictionary (cmu-pronouncing-dictionary) → scripts/build-ipa-map.cjs → scripts/ipa-map.json（美式 IPA，每词一个主重音）',
  },
  letters,
  categories,
};

fs.writeFileSync(path.join(DATA_DIR, 'foundations.json'), JSON.stringify(foundations, null, 2) + '\n');

/* 重建 precache.json：基础文件 + lessons.json + foundations.json + audio 目录全部音频 */
const BASE_FILES = [
  './', './index.html', './styles.css', './app.js', './annotate.js', './manifest.webmanifest',
  './data/lessons.json', './data/foundations.json', './data/emoji-map.js', './data/quiz-zh.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg', './audio/README.md',
  // v3.6.1：音标内嵌字体（Noto Sans 子集，两个 woff2 合计约 14 KB），不依赖电视系统字体是否含 IPA 字形
  './fonts/ipa-regular.woff2', './fonts/ipa-bold.woff2',
  ...fs.readdirSync(path.join(ROOT, 'icons', 'emoji')).filter(f => /\.(svg|png)$/.test(f)).sort().map(f => `./icons/emoji/${f}`),
];
const audioFiles = fs.readdirSync(AUDIO_DIR).filter(f => /\.(mp3|m4a|aac|ogg)$/i.test(f)).sort();
const precache = [...BASE_FILES, ...audioFiles.map(f => `./audio/${f}`)];
fs.writeFileSync(path.join(ROOT, 'precache.json'), JSON.stringify(precache, null, 2) + '\n');

const wordCount = categories.reduce((sum, c) => sum + c.words.length, 0);
const audioBytes = audioFiles.reduce((sum, f) => sum + fs.statSync(path.join(AUDIO_DIR, f)).size, 0);
const ipaCount = letters.filter(l => l.ipa).length + categories.reduce((sum, c) => sum + c.words.filter(w => w.ipa).length, 0);
console.log(JSON.stringify({ letters: letters.length, categories: categories.length, words: wordCount, ipa: ipaCount, audioFiles: audioFiles.length, audioMB: +(audioBytes / 1048576).toFixed(2), precacheEntries: precache.length }));
