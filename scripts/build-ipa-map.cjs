// 生成 scripts/ipa-map.json：为 26 个字母例词 + 8 类常用单词（共 369 个不重复词条）提供美式音标（IPA）
// 用法：npm i --no-save cmu-pronouncing-dictionary && node scripts/build-ipa-map.cjs [--print]
// 数据来源：卡内基梅隆大学 CMU Pronouncing Dictionary（cmu-pronouncing-dictionary，BSD 风格许可），
//           本地把 ARPA 音素转成美式 IPA，并按「每词只保留一个主重音」的教学规则整理；
//           极少数词典缺失 / 词性不符的词用下方 OVERRIDES 人工补齐。
// 结果已提交到 scripts/ipa-map.json，build-foundations.mjs 直接读取；运行时（电视）不联网、不调用本脚本。
const path = require('path');
const __dir = __dirname;
const fs = require('fs');
const d = require('cmu-pronouncing-dictionary').dictionary;
const F = JSON.parse(fs.readFileSync(path.join(__dir, '..', 'data', 'foundations.json'), 'utf8'));
const VOWELS = new Set(['AA','AE','AH','AO','AW','AY','EH','ER','EY','IH','IY','OW','OY','UH','UW']);
const V = { AA:'ɑ', AE:'æ', AO:'ɔ', AW:'aʊ', AY:'aɪ', EH:'ɛ', EY:'eɪ', IH:'ɪ', IY:'i', OW:'oʊ', OY:'ɔɪ', UH:'ʊ', UW:'u' };
const C = { B:'b', CH:'tʃ', D:'d', DH:'ð', F:'f', G:'ɡ', HH:'h', JH:'dʒ', K:'k', L:'l', M:'m', N:'n', NG:'ŋ', P:'p', R:'r', S:'s', SH:'ʃ', T:'t', TH:'θ', V:'v', W:'w', Y:'j', Z:'z', ZH:'ʒ' };
const ONSETS = new Set(['p','b','t','d','k','ɡ','f','v','θ','ð','s','z','ʃ','ʒ','h','tʃ','dʒ','m','n','l','r','w','j',
  'pl','pr','pj','bl','br','bj','tr','tw','tj','dr','dw','dj','kl','kr','kw','kj','ɡl','ɡr','ɡw','ɡj','fl','fr','fj','vj','θr','θw','ʃr','sl','sm','sn','sp','st','sk','sw','sf','spl','spr','str','skr','skw','spj','stj','skj','mj','nj','lj','rj','hj','hw']);
/* 词典缺失、词性不符或需要教学化处理的词（美式通用发音） */
const OVERRIDES = {
  'moped': 'ˈmoʊpɛd',
  'persimmon': 'pɚˈsɪmən',
  'lychee': 'ˈlitʃi',
  'durian': 'ˈdʊriən',
  'starfruit': 'ˈstɑrfrut',
  'pomelo': 'ˈpɑməloʊ',
  'jackfruit': 'ˈdʒækfrut',
  'nectarine': 'ˌnɛktəˈrin',
  'rickshaw': 'ˈrɪkʃɔ',
  'ropeway': 'ˈroʊpweɪ',
  'UFO': 'ˌju ɛf ˈoʊ',
  'orange': 'ˈɔrɪndʒ',
  'yo-yo': 'ˈjoʊjoʊ',
  'chestnut': 'ˈtʃɛsnʌt',
  'croissant': 'krəˈsɑnt',
};

/* 单个词典词条（ARPA 音素）→ 美式 IPA。
   重音规则（适合零基础学习者，每个词只保留一个主重音 ˈ）：
   - 一个词里出现多个主重音（如 CMU 把 thirteen 标成 TH ER1 T IY1 N）：最后一个为主重音，前面降为次重音 ˌ；
   - 主重音之后的次重音不显示（thirty /ˈθɝdi/、strawberry /ˈstrɔbɛri/），避免多音节词满屏 ˈˌ 干扰；
   - 主重音之前的次重音保留（如 fourteen /ˌfɔrˈtin/、kangaroo /ˌkæŋɡəˈru/、engineer /ˌɛndʒəˈnɪr/）；
   - 没有主重音的极少数词保留第一个次重音。 */
function arpaToIpa(arpa) {
  const toks = arpa.trim().split(/\s+/);
  const out = [];
  const marks = []; // { pos, level: 1 | 2 }
  let onsetStart = 0;
  const placeMark = (st) => {
    const cons = out.slice(onsetStart);
    let k = 0;
    for (let len = Math.min(cons.length, 3); len >= 1; len--) {
      if (ONSETS.has(cons.slice(-len).join(''))) { k = len; break; }
    }
    const markPos = out.length - k;
    if (st === '1') marks.push({ pos: markPos, level: 1 });
    else if (st === '2') marks.push({ pos: markPos, level: 2 });
  };
  for (let i = 0; i < toks.length; i++) {
    const m = toks[i].match(/^([A-Z]+)([012])?$/);
    if (!m) throw new Error('bad token ' + toks[i]);
    const [, ph, st] = m;
    if (VOWELS.has(ph)) {
      const nextIsVowel = i + 1 < toks.length && VOWELS.has(toks[i + 1].match(/^([A-Z]+)/)[1]);
      if (ph === 'ER' && nextIsVowel) {
        // 元音前的 r 化元音：发 /ə/（或重读 /ɝ/），r 归到下一个音节作声母
        const vowel = st === '1' ? 'ɝ' : (st === '2' ? 'ɝ' : 'ə');
        placeMark(st);
        out.push(vowel, 'r');
        onsetStart = out.length - 1;
        continue;
      }
      let sym;
      if (ph === 'ER') sym = st === '1' ? 'ɝ' : (st === '2' ? 'ɝ' : 'ɚ');
      else if (ph === 'AH') sym = st === '0' ? 'ə' : 'ʌ';
      else sym = V[ph];
      placeMark(st);
      out.push(sym);
      onsetStart = out.length;
    } else {
      out.push(C[ph]);
    }
  }
  // 归并重音标记：重音前的次重音保留（如 ˌkæŋɡəˈru），重音后的次重音去掉（如 ˈθɝdi、ˈstrɔbɛri）
  const primaries = marks.filter(mk => mk.level === 1);
  let keep;
  if (primaries.length > 0) {
    const firstPrimaryPos = primaries[0].pos;
    keep = [
      ...marks.filter(mk => mk.level === 2 && mk.pos < firstPrimaryPos).map(mk => ({ pos: mk.pos, ch: 'ˌ' })),
      ...primaries.map((mk, idx) => ({ pos: mk.pos, ch: idx === primaries.length - 1 ? 'ˈ' : 'ˌ' })),
    ];
  } else {
    const first = marks[0];
    keep = first ? [{ pos: first.pos, ch: 'ˌ' }] : [];
  }
  keep.sort((a, b) => b.pos - a.pos);
  for (const mk of keep) out.splice(mk.pos, 0, mk.ch);
  return out.join('');
}

function lookup(tok) {
  return d[tok] || null;
}

/* 整词 → IPA：先查人工覆盖表；再按空格、连字符拆成单词逐个查词典，词与词之间保留各自的 ˈ（便于孩子一个词一个词读） */
function ipaOf(word) {
  if (OVERRIDES[word]) return OVERRIDES[word];
  const w = word.toLowerCase();
  if (OVERRIDES[w]) return OVERRIDES[w];
  const toks = w.split(/[\s-]+/).filter(Boolean);
  return toks.map(tok => {
    const r = lookup(tok);
    if (!r) throw new Error('no ipa for ' + word + ' token ' + tok);
    return arpaToIpa(r);
  }).join(' ');
}

const all = [...new Set([...F.letters.map(l => l.word), ...F.categories.flatMap(c => c.words.map(w => w.en))])];
const map = {};
for (const w of all) map[w] = ipaOf(w);
fs.writeFileSync(path.join(__dir, 'ipa-map.json'), JSON.stringify(map, null, 2) + '\n');

if (process.argv.includes('--print')) {
  for (const l of F.letters) console.log('L', l.id, l.word, `/${map[l.word]}/`);
  for (const c of F.categories) {
    console.log('=== ' + c.id + ' ' + c.zh);
    console.log(c.words.map(w => `${w.en} /${map[w.en]}/`).join(' | '));
  }
}
