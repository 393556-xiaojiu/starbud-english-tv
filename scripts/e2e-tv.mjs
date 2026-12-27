// 星芽英语 TV v3.3 端到端验证脚本（Playwright + 系统 Chrome，模拟电视遥控器按键）
// v3.3 重点：词库扩容 —— 8 类共 362 词（颜色 12 个常用色，动物 / 水果 / 数字 / 人物 / 身体 / 交通 / 食物各 50 词）；
//         分类页 5 列 × 2 行每页 10 卡 + 翻页（按钮与行尾/行首方向键自动翻页）；小测每轮随机抽 10 题（颜色 12 词也抽 10 题）；
//         系统表情没有的词（数字 11–50、部分水果 / 人物 / 身体部位）改用自绘本地 SVG（x:xxx → icons/emoji/x-*.svg）。
// 覆盖：三站首页、26 字母章节、362 词 + 动画 + 翻页 + 10 题小测 + 自定义图标、旧版句子故事回归、存档兼容/容错、SW 离线、1280×720。
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TV_BASE || 'http://127.0.0.1:8099/';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = path.join(ROOT, 'audit', 'starbud-shots-v3');
fs.mkdirSync(OUT, { recursive: true });
const lessons = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/starbud-english-tv/data/lessons.json'), 'utf8')).lessons;
const lessonById = new Map(lessons.map(l => [l.id, l]));
const found = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/starbud-english-tv/data/foundations.json'), 'utf8'));
const animals = found.categories.find(c => c.id === 'animals');
const KEY = 'starbud-english-tv-v1';

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  :: ' + detail : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  // --disable-audio-output：无头测试环境没有音频输出设备，禁用输出后媒体时钟仍正常推进（仅测试用，不影响真实电视/浏览器）
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'],
});

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  // 记录每次 <audio>.play() 的文件名，用于断言朗读顺序（用 this.src：刚赋值的地址，currentSrc 可能还是上一段音频）
  await context.addInitScript(() => {
    window.__played = [];
    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function patchedPlay() {
      try { window.__played.push((this.src || this.currentSrc || '').split('/').pop()); } catch { /* ignore */ }
      return origPlay.apply(this, arguments);
    };
  });
  const page = await context.newPage();
  const logs = { errors: [], warnings: [], external: [], failed: [] };
  page.on('console', m => { if (m.type() === 'error') logs.errors.push(m.text()); if (m.type() === 'warning') logs.warnings.push(m.text()); });
  page.on('pageerror', e => logs.errors.push('pageerror: ' + e.message));
  page.on('request', r => { const u = r.url(); if (!u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:')) logs.external.push(u); });
  page.on('requestfailed', r => { const u = r.url(); if (u.startsWith(BASE)) logs.failed.push(u + ' ' + (r.failure()?.errorText || '')); });
  return { context, page, logs };
}

const active = page => page.evaluate(() => {
  const a = document.activeElement;
  return a ? { action: a.dataset?.action || null, id: a.dataset?.id || null, cat: a.dataset?.cat || null, idx: a.dataset?.index ?? null, optIdx: a.dataset?.optionIndex ?? null, val: a.dataset?.value ?? null, text: (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 70), outline: getComputedStyle(a).outlineWidth, outlineColor: getComputedStyle(a).outlineColor, shadow: getComputedStyle(a).boxShadow, inScene: Boolean(a.closest('#scene')) } : null;
});

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}

const playerInfo = page => page.evaluate(() => {
  const p = document.getElementById('player');
  return { file: (p.currentSrc || p.src || '').split('/').pop(), paused: p.paused, t: Math.round(p.currentTime * 100) / 100, dur: Math.round((p.duration || 0) * 100) / 100 };
});

const overflowInfo = page => page.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
  innerW: window.innerWidth, innerH: window.innerHeight,
  sceneH: document.getElementById('scene').scrollHeight,
}));

const store = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);

/* ================= 1920×1080 主流程 ================= */
const { context, page, logs } = await newPage({ width: 1920, height: 1080 });
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.lobby-screen', { timeout: 8000 });
await page.waitForFunction(() => document.querySelectorAll('.chapter-card').length === 4, null, { timeout: 5000 });
await sleep(500);

check('首页（v2 大厅）渲染 4 张章节卡（字母 / 单词 / 句子 / 数学）', await page.locator('.chapter-card').count() === 4);
const lobby0 = await page.evaluate(() => ({
  title: document.title,
  desc: document.querySelector('meta[name="description"]')?.content || '',
  ctaAction: document.querySelector('.cta')?.dataset.action, ctaId: document.querySelector('.cta')?.dataset.id,
  ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  cards: Array.from(document.querySelectorAll('.chapter-card')).map(c => ({ action: c.dataset.action, cls: c.className.replace('focusable ', ''), text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 60), desc: c.querySelector('.ch-desc')?.textContent || '', emojiAnim: getComputedStyle(c.querySelector('.ch-emoji')).animationName })),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  sceneH: document.getElementById('scene').scrollHeight, docW: document.documentElement.scrollWidth,
  hero: document.querySelector('.hero-title')?.innerText.replace(/\s+/g, ' ').trim(),
  lead: document.querySelector('.hero-lead')?.textContent || '',
  wordsSub: document.querySelector('.ch-words .ch-en')?.textContent || '',
}));
check('首页主 CTA 推荐“第 1 站 · 字母乐园 · 认识字母 Aa · apple”', lobby0.ctaAction === 'open-letter' && lobby0.ctaId === 'a' && lobby0.ctaText.includes('第 1 站') && lobby0.ctaText.includes('Aa') && lobby0.ctaText.includes('apple') && lobby0.ctaText.includes('苹果'), JSON.stringify({ a: lobby0.ctaAction, id: lobby0.ctaId, t: lobby0.ctaText }));
check('首页主标题为“先认字母，再学单词。”', lobby0.hero.includes('先认字母') && lobby0.hero.includes('再学单词'), lobby0.hero);
check('首页四张章节卡：字母乐园 → 常用单词 → 句子故事 → 数学乐园（第 4 站 · 动脑筋）', lobby0.cards.map(c => c.action).join(',') === 'goto-letters,goto-words,goto-stories,goto-math' && lobby0.cards[0].text.includes('字母乐园') && lobby0.cards[1].text.includes('常用单词') && lobby0.cards[2].text.includes('句子故事') && lobby0.cards[3].text.includes('数学乐园') && lobby0.cards[3].text.includes('第 4 站'), JSON.stringify(lobby0.cards.map(c => c.action)));
check('首页“常用单词”章节卡说明已更新为“先中文后英文 + 听一听选图片”', lobby0.cards[1].desc.includes('先中文后英文') && lobby0.cards[1].desc.includes('听一听选图片'), lobby0.cards[1].desc);
check('章节卡表情带 CSS 动画（animationName != none）', lobby0.cards.every(c => c.emojiAnim && c.emojiAnim !== 'none'), JSON.stringify(lobby0.cards.map(c => c.emojiAnim)));
check('首页统计初始为 0 / 26 字母、0 / 362 单词，章节卡与导语同步为“8 类 · 362 个单词”', lobby0.pills.some(p => p.includes('0') && p.includes('/ 26')) && lobby0.pills.some(p => p.includes('0') && p.includes('/ 362')) && lobby0.wordsSub === '8 类 · 362 个单词' && lobby0.lead.includes('362 个常用单词'), JSON.stringify({ pills: lobby0.pills, sub: lobby0.wordsSub, lead: lobby0.lead }));
check('首页无横向/纵向溢出', lobby0.sceneH <= 1080 && lobby0.docW <= 1920, `sceneH=${lobby0.sceneH} docW=${lobby0.docW}`);
const lobbyActive = await active(page);
check('首页默认焦点在主按钮且不再有黄色焦点框（描边透明、无金色光晕）', lobbyActive.action === 'open-letter' && lobbyActive.id === 'a' && lobbyActive.outline === '6px' && lobbyActive.outlineColor === 'rgba(0, 0, 0, 0)' && !/255, 216, 77/.test(lobbyActive.shadow), JSON.stringify(lobbyActive));
/* ---------- v3.5.0：更名「小九英语」+ 程序图标 / 头像换成孩子照片（icons/icon-192.png / icon-512.png / icon.svg） ---------- */
const rebrand = await page.evaluate(async () => {
  const man = await (await fetch('manifest.webmanifest')).json();
  const idx = await (await fetch('index.html')).text();
  const css = await (await fetch('styles.css')).text();
  const app = await (await fetch('app.js')).text();
  const svg = await (await fetch('icons/icon.svg')).text();
  const load = src => new Promise(res => { const i = new Image(); i.onload = () => res({ src, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ src, w: 0, h: 0 }); i.src = src; });
  const i192 = await load('icons/icon-192.png');
  const i512 = await load('icons/icon-512.png');
  const bm = document.querySelector('.brand-mark');
  const bmi = bm ? bm.querySelector('img') : null;
  return {
    title: document.title,
    desc: document.querySelector('meta[name="description"]')?.content || '',
    brandName: document.querySelector('.brand-text strong')?.textContent,
    brandSub: document.querySelector('.brand-text small')?.textContent,
    markTag: bm && bm.firstElementChild ? bm.firstElementChild.tagName : '',
    markEmoji: bm ? bm.textContent.trim() : '',
    markImg: bmi ? { src: bmi.getAttribute('src'), ok: bmi.complete && bmi.naturalWidth > 0, w: bmi.naturalWidth, round: getComputedStyle(bm).borderRadius, ov: getComputedStyle(bm).overflow, fit: getComputedStyle(bmi).objectFit } : null,
    manName: man.name, manShort: man.short_name, manIcons: (man.icons || []).map(x => x.src + '|' + x.sizes + '|' + x.type),
    i192, i512,
    favicon: document.querySelector('link[rel="icon"]')?.getAttribute('href'),
    apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href'),
    idxName: idx.includes('<title>小九英语启蒙</title>') && idx.includes('<h1>小九英语启蒙</h1>') && idx.includes('小九英语启蒙 · 电视版') && idx.includes('正在准备，马上开始…') && idx.includes('请启用 JavaScript 后再打开小九英语启蒙。'),
    idxBootImg: idx.includes('class="boot-orb" aria-hidden="true"><img src="icons/icon-192.png"'),
    idxOld: idx.includes('星芽'), appOld: app.includes('星芽'), cssOld: css.replace(/\/\*[\s\S]*?\*\//g, '').includes('星芽'),
    appEmojiMark: app.includes('brand-mark\" aria-hidden=\"true\">🌱'),
    cssAvatar: /\.brand-mark img \{[^}]*object-fit:\s*cover/.test(css) && /\.boot-orb img \{[^}]*object-fit:\s*cover/.test(css) && /\.brand-mark \{[^}]*overflow:\s*hidden/.test(css) && /\.boot-orb \{[^}]*overflow:\s*hidden/.test(css),
    svgOk: svg.startsWith('<svg') && svg.includes('viewBox="0 0 512 512"') && svg.includes('aria-label="小九英语启蒙"') && svg.includes('data:image/jpeg;base64,') && svg.includes('rx="112"') && !/https?:\/\//.test(svg.replace(/xmlns="[^"]+"/g, '')),
  };
});
check('更名为「小九英语启蒙」：页面标题、品牌栏（小九英语启蒙 / XIAOJIU ENGLISH · TV）、index.html（标题、启动屏 h1、提示栏「小九英语启蒙 · 电视版」、noscript 文案）与 manifest（name / short_name）全部为新名称，页面 / 样式 / 脚本不再残留“星芽”', rebrand.title === '小九英语启蒙' && rebrand.desc.startsWith('小九英语启蒙') && rebrand.brandName === '小九英语启蒙' && rebrand.brandSub === 'XIAOJIU ENGLISH · TV' && rebrand.manName === '小九英语启蒙' && rebrand.manShort === '小九英语启蒙' && rebrand.idxName === true && rebrand.idxOld === false && rebrand.appOld === false && rebrand.cssOld === false, JSON.stringify({ title: rebrand.title, brandName: rebrand.brandName, brandSub: rebrand.brandSub, manName: rebrand.manName, manShort: rebrand.manShort, idxName: rebrand.idxName, idxOld: rebrand.idxOld, appOld: rebrand.appOld, cssOld: rebrand.cssOld }));
check('程序图标 / 头像换成小九照片：品牌标志与启动屏由 🌱 换成 icons/icon-192.png 圆角裁剪头像（overflow hidden + object-fit cover、无 🌱 残留），favicon=icons/icon.svg、apple-touch-icon=icons/icon-192.png，manifest 三枚图标（192 / 512 / svg）', rebrand.markTag === 'IMG' && rebrand.markEmoji === '' && rebrand.markImg && rebrand.markImg.src === 'icons/icon-192.png' && rebrand.markImg.ok && rebrand.markImg.w === 192 && rebrand.markImg.round === '22px' && rebrand.markImg.ov === 'hidden' && rebrand.markImg.fit === 'cover' && rebrand.idxBootImg === true && rebrand.appEmojiMark === false && rebrand.cssAvatar === true && rebrand.favicon === 'icons/icon.svg' && rebrand.apple === 'icons/icon-192.png' && rebrand.manIcons.join(',') === 'icons/icon-192.png|192x192|image/png,icons/icon-512.png|512x512|image/png,icons/icon.svg|any|image/svg+xml', JSON.stringify({ mark: rebrand.markImg, favicon: rebrand.favicon, apple: rebrand.apple, manIcons: rebrand.manIcons, cssAvatar: rebrand.cssAvatar, idxBootImg: rebrand.idxBootImg }));
check('图标文件可加载且为新头像：icon-192.png 实测 192×192、icon-512.png 实测 512×512，icon.svg 为 512 画布圆角（rx=112）内嵌 JPEG 头像（data:image/jpeg;base64，aria-label=小九英语启蒙，无外链）', rebrand.i192.w === 192 && rebrand.i192.h === 192 && rebrand.i512.w === 512 && rebrand.i512.h === 512 && rebrand.svgOk === true, JSON.stringify({ i192: rebrand.i192, i512: rebrand.i512, svgOk: rebrand.svgOk }));

/* ---------- v3.6.2：应用名改为「小九英语启蒙」（用户：「名字改成小九英语启蒙」） ---------- */
const rename = await page.evaluate(async () => {
  const man = await (await fetch('manifest.webmanifest')).json();
  const idx = await (await fetch('index.html')).text();
  const app = await (await fetch('app.js')).text();
  const svg = await (await fetch('icons/icon.svg')).text();
  const stale = (s) => /小九英语(?!启蒙)/.test(s);
  return {
    title: document.title,
    brand: document.querySelector('.brand-text strong')?.textContent || '',
    brandSub: document.querySelector('.brand-text small')?.textContent || '',
    strongs: app.match(/<strong>小九英语[^<]*<\/strong>/g) || [],
    hint: (idx.match(/class="hint-brand">([^<]*)</) || [])[1] || '',
    boot: (idx.match(/<h1>([^<]*)<\/h1>/) || [])[1] || '',
    noscript: (idx.match(/<noscript>([^<]*)<\/noscript>/) || [])[1] || '',
    desc: (idx.match(/name="description" content="([^"]*)"/) || [])[1] || '',
    manName: man.name, manShort: man.short_name,
    svgAria: (svg.match(/aria-label="([^"]*)"/) || [])[1] || '',
    staleIdx: stale(idx), staleApp: stale(app), staleMan: stale(JSON.stringify(man)), staleSvg: stale(svg),
  };
});
check('v3.6.2 更名为「小九英语启蒙」：页面标题 / 启动屏 h1 / 品牌栏 / 提示栏「小九英语启蒙 · 电视版」/ noscript / meta description / manifest name 与 short_name / icon.svg aria-label 全部为新名称，app.js 两处品牌文字均为「小九英语启蒙」，且页面 / 脚本 / 清单 / 图标不再残留旧名「小九英语」（后面未跟“启蒙”）', rename.title === '小九英语启蒙' && rename.boot === '小九英语启蒙' && rename.brand === '小九英语启蒙' && rename.brandSub === 'XIAOJIU ENGLISH · TV' && rename.hint === '小九英语启蒙 · 电视版' && rename.noscript.includes('小九英语启蒙') && rename.desc.startsWith('小九英语启蒙 —— ') && rename.manName === '小九英语启蒙' && rename.manShort === '小九英语启蒙' && rename.svgAria === '小九英语启蒙' && rename.strongs.length === 2 && rename.strongs.every(x => x === '<strong>小九英语启蒙</strong>') && !rename.staleIdx && !rename.staleApp && !rename.staleMan && !rename.staleSvg, JSON.stringify(rename));

{
  const cssNow = await (await fetch(BASE + 'styles.css')).text();
  const focusYellow = (cssNow.match(/:focus[^{}]*\{[^{}]*(#FFD84D|255,\s*216,\s*77)/g) || []);
  check('样式表已无任何黄色 :focus 焦点框规则（v3.2.1 全站去黄框）', focusYellow.length === 0 && !/:focus/.test(cssNow.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\.focusable:focus\s*\{\s*outline-color:\s*transparent;\s*\}/g, '').replace(/\.focusable:focus \{[^}]*outline-color: transparent[^}]*\}/g, '')), JSON.stringify(focusYellow));
}
await shot(page, '01-lobby-1920');

// 方向键：从主按钮 → 右进入右侧章节卡；三张章节卡横排，用 ←→ 切换；↓ 可进入下方按钮；← 回到主按钮
await page.keyboard.press('ArrowRight');
const right1 = await active(page);
check('方向键→ 从主按钮跳到右侧章节卡（字母乐园）', right1.action === 'goto-letters', JSON.stringify(right1));
await page.keyboard.press('ArrowRight');
const right2 = await active(page);
check('方向键→ 在章节卡间从“字母乐园”移到“常用单词”', right2.action === 'goto-words', JSON.stringify(right2));
await page.keyboard.press('ArrowRight');
const right3 = await active(page);
check('方向键→ 继续移到“句子故事”', right3.action === 'goto-stories', JSON.stringify(right3));
await page.keyboard.press('ArrowRight');
const right4 = await active(page);
check('方向键→ 从“句子故事”继续移到第 4 张卡“数学乐园”', right4.action === 'goto-math', JSON.stringify(right4));
await page.keyboard.press('ArrowLeft');
const left1 = await active(page);
check('方向键← 从第 4 张卡“数学乐园”回到“句子故事”', left1.action === 'goto-stories', JSON.stringify(left1));
await page.keyboard.press('ArrowLeft');
const left2 = await active(page);
check('方向键← 从“句子故事”回到“常用单词”', left2.action === 'goto-words', JSON.stringify(left2));
await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
const backCta = await active(page);
check('方向键← 从章节卡回到主按钮', backCta.action === 'open-letter' && backCta.id === 'a', JSON.stringify(backCta));
await page.keyboard.press('ArrowDown');
const downFromCta = await active(page);
check('方向键↓ 从主按钮仍可在首页内移动（不丢失焦点）', downFromCta !== null && downFromCta.inScene && Boolean(downFromCta.action), JSON.stringify(downFromCta));
await page.locator('.cta').focus();

/* ---------- 字母乐园：进入 A a，自动读字母名 + 例词，图片弹跳 ---------- */
await page.keyboard.press('Enter');
await page.waitForSelector('.letter-screen', { timeout: 5000 });
check('主按钮 Enter 进入字母 A 页 #/letter/a', page.url().endsWith('#/letter/a') && page.url().includes('#/letter/'), page.url());
await sleep(180);
const letterA1 = await page.evaluate(() => {
  const pic = document.querySelector('.le-pic');
  const emoji = document.querySelector('.le-emoji');
  return {
    upper: document.querySelector('.lg-upper')?.textContent, lower: document.querySelector('.lg-lower')?.textContent,
    word: document.querySelector('.le-word')?.textContent, zh: document.querySelector('.le-zh')?.textContent,
    ipa: document.querySelector('.le-ipa')?.textContent || '',
    ipaStyle: (() => { const el = document.querySelector('.le-ipa span') || document.querySelector('.le-ipa'); if (!el) return null; const cs = getComputedStyle(el); return { fs: parseFloat(cs.fontSize), color: cs.color, bg: cs.backgroundColor, nowrap: cs.whiteSpace }; })(),
    ipaPos: (() => { const w = document.querySelector('.le-word')?.getBoundingClientRect(); const p = document.querySelector('.le-ipa')?.getBoundingClientRect(); const z = document.querySelector('.le-zh')?.getBoundingClientRect(); const c = document.querySelector('.letter-card')?.getBoundingClientRect(); if (!w || !p || !z || !c || !p.width) return null; return { between: Math.round(w.bottom) <= Math.round(p.top) + 1 && Math.round(p.bottom) <= Math.round(z.top) + 1, inCard: p.top >= c.top && p.bottom <= c.bottom && p.left >= c.left && p.right <= c.right, belowPic: Math.round(document.querySelector('.le-pic').getBoundingClientRect().bottom) <= Math.round(p.top) + 1, h: Math.round(p.height), w: Math.round(p.width) }; })(),
    emoji: emoji?.textContent, emojiAnim: emoji ? getComputedStyle(emoji).animationName : null,
    emojiImg: (() => { const img = emoji?.querySelector('img.em-img'); return img ? { src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 } : null; })(),
    speaking: document.querySelector('.letter-glyph')?.classList.contains('speaking'),
    strip: document.querySelectorAll('.ls-item').length, stripCurrent: document.querySelector('.ls-item.current')?.textContent,
    seenStrip: document.querySelectorAll('.ls-item.seen').length,
    tip: document.querySelector('.lesson-tip')?.textContent,
    fs: { upper: getComputedStyle(document.querySelector('.lg-upper')).fontSize, emoji: getComputedStyle(emoji).fontSize },
  };
});
const p1 = await playerInfo(page);
check('字母页展示 A a + apple 苹果 + 🍎 + 发音提示 + 朗读顺序提示（A → apple → 苹果）', letterA1.upper === 'A' && letterA1.lower === 'a' && letterA1.word === 'apple' && letterA1.zh === '苹果' && letterA1.emoji === '🍎' && letterA1.tip.includes('/æ/') && letterA1.tip.includes('A → apple → 苹果'), JSON.stringify(letterA1));
check('字母 A 自动播放字母名音频（f_letter_a.mp3）且大字母进入 speaking 状态', p1.file === 'f_letter_a.mp3' && letterA1.speaking === true, JSON.stringify({ p1, speaking: letterA1.speaking }));
check('例词表情带 CSS 动画（anim-sway）', letterA1.emojiAnim === 'animSway', letterA1.emojiAnim);
check('v3.6.0 音标：字母例词 apple 在英文与中文之间显示美式音标 /ˈæpəl/（半透明药丸、字号 ≥ 30px、单行不换行、位于卡片内）', letterA1.ipa === '/ˈæpəl/' && letterA1.ipaPos && letterA1.ipaPos.between && letterA1.ipaPos.belowPic && letterA1.ipaPos.inCard && letterA1.ipaStyle && letterA1.ipaStyle.fs >= 30 && letterA1.ipaStyle.nowrap === 'nowrap', JSON.stringify({ ipa: letterA1.ipa, ipaStyle: letterA1.ipaStyle, ipaPos: letterA1.ipaPos }));
check('例词 apple 的大图用本地 Twemoji SVG 渲染（绕开电视旧内核 >128px 彩色表情空白）', letterA1.emojiImg && letterA1.emojiImg.src === 'icons/emoji/1f34e.svg' && letterA1.emojiImg.ok === true, JSON.stringify(letterA1.emojiImg || null));
check('字母页底部 26 格进度条，当前在 A', letterA1.strip === 26 && letterA1.stripCurrent === 'A', JSON.stringify({ strip: letterA1.strip, cur: letterA1.stripCurrent }));
const letterActive = await active(page);
check('字母页默认焦点在“🔊 听一听”', letterActive.action === 'play-letter' && letterActive.outline === '6px', JSON.stringify(letterActive));
await shot(page, '02-letter-a-1920');

// 音频顺序（v3）：字母名 → 例词 apple（读完图片弹跳）→ 中文意思 苹果
const popOk = await page.waitForSelector('.le-pic.pop', { timeout: 10000 }).then(() => true).catch(() => false);
const seqA = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 12000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
const speakingEnd = await page.waitForFunction(() => !document.querySelector('.letter-glyph')?.classList.contains('speaking'), null, { timeout: 12000 }).then(() => true).catch(() => false);
const aToast = await page.evaluate(() => ({ text: document.getElementById('toast')?.textContent || '', show: document.getElementById('toast')?.classList.contains('show') }));
check('字母页朗读顺序为「字母名 A → 例词 apple → 中文 苹果」，例词读完触发图片弹跳', popOk && seqA.join(',') === 'f_letter_a.mp3,f_word_apple.mp3,f_zh_apple.mp3', JSON.stringify({ popOk, seqA }));
check('三段落全部读完后大字母退出 speaking 状态且无播放失败提示', speakingEnd && !aToast.show, JSON.stringify({ speakingEnd, aToast }));
check('进入字母页即记录 foundations.letters.a.seen = true 并持久化', await page.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.letters?.a?.seen === true && JSON.parse(localStorage.getItem(k)).version === 2, KEY));
const stripAfter = await page.evaluate(() => ({ seen: document.querySelectorAll('.ls-item.seen').length, current: document.querySelectorAll('.ls-item.current').length, pill: document.querySelector('.top-pills .pill')?.textContent }));
check('字母进度条当前停在 A（current），顶部“已认识 1 / 26”', stripAfter.seen === 0 && stripAfter.current === 1 && stripAfter.pill.includes('1') && stripAfter.pill.includes('/ 26'), JSON.stringify(stripAfter));

// 再按“听一听”重播：再次按「字母名 → 例词 → 中文」顺序
await sleep(700);
await page.keyboard.press('Enter');
await sleep(150);
const pReplay = await playerInfo(page);
const replaySpeak = await page.evaluate(() => document.querySelector('.letter-glyph')?.classList.contains('speaking'));
check('“🔊 听一听”按 OK 重新播放字母名', pReplay.file === 'f_letter_a.mp3' && replaySpeak === true, JSON.stringify({ pReplay, replaySpeak }));
const seqReplay = await page.waitForFunction(() => window.__played.length >= 6, null, { timeout: 12000 })
  .then(() => page.evaluate(() => window.__played.slice(3, 6))).catch(() => []);
check('重播仍按「字母名 → 例词 → 中文」顺序完整朗读', seqReplay.join(',') === 'f_letter_a.mp3,f_word_apple.mp3,f_zh_apple.mp3', JSON.stringify(seqReplay));

// 方向键 → 到“下一个字母 Bb” → 进入
await page.keyboard.press('ArrowRight');
const nextFocus = await active(page);
check('字母页方向键→ 移到“下一个字母 Bb”按钮', nextFocus.action === 'open-letter' && nextFocus.id === 'b' && nextFocus.text.includes('Bb'), JSON.stringify(nextFocus));
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('.lg-upper')?.textContent === 'B', null, { timeout: 4000 });
await sleep(150);
const letterB = await page.evaluate(() => ({ upper: document.querySelector('.lg-upper')?.textContent, word: document.querySelector('.le-word')?.textContent, emoji: document.querySelector('.le-emoji')?.textContent, anim: getComputedStyle(document.querySelector('.le-emoji')).animationName, cur: document.querySelector('.ls-item.current')?.textContent }));
check('“下一个字母”进入 B b（ball ⚽ bounce 动画）', page.url().endsWith('#/letter/b') && letterB.upper === 'B' && letterB.word === 'ball' && letterB.emoji === '⚽' && letterB.anim === 'animBounce' && letterB.cur === 'B', JSON.stringify(letterB));
await sleep(300);
await shot(page, '03-letter-b-1920');
check('访问 B 后存档包含 a、b 两个字母', await page.evaluate(k => { const l = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.letters || {}; return l.a?.seen === true && l.b?.seen === true; }, KEY));

// Escape 返回字母表：默认焦点应在第一个未学字母 C
await page.keyboard.press('Escape');
await page.waitForSelector('.letters-screen', { timeout: 4000 });
await sleep(500);
const lettersPage = await page.evaluate(() => ({
  tiles: document.querySelectorAll('.ltile').length, done: document.querySelectorAll('.ltile.done').length,
  pill: document.querySelector('.top-pills .pill')?.textContent,
  footBtn: document.querySelector('.lesson-actions .btn-primary')?.innerText.replace(/\s+/g, ' ').trim(),
  firstTile: document.querySelector('.ltile')?.innerText.replace(/\s+/g, ' ').trim(),
  lastTile: document.querySelector('.ltile:last-child')?.innerText.replace(/\s+/g, ' ').trim(),
  gridCols: getComputedStyle(document.querySelector('.letters-grid')).gridTemplateColumns.split(' ').length,
  sceneH: document.getElementById('scene').scrollHeight,
}));
const lettersActive = await active(page);
check('字母表渲染 26 个字母格（7 列 × 4 行）', lettersPage.tiles === 26 && lettersPage.gridCols === 7, JSON.stringify({ tiles: lettersPage.tiles, cols: lettersPage.gridCols }));
check('字母表已认识 2 个（✓），顶部“已认识 2 / 26”', lettersPage.done === 2 && lettersPage.pill.includes('2') && lettersPage.pill.includes('/ 26'), JSON.stringify({ done: lettersPage.done, pill: lettersPage.pill }));
check('字母表默认焦点在第一个未学字母 C，底栏按钮为“从 Cc 开始”', lettersActive.action === 'open-letter' && lettersActive.id === 'c' && lettersPage.footBtn.includes('从 Cc 开始'), JSON.stringify({ lettersActive, footBtn: lettersPage.footBtn }));
check('字母表 26 格全部在屏内无溢出', lettersPage.sceneH <= 1080, `sceneH=${lettersPage.sceneH}`);
await shot(page, '04-letters-1920');

// Escape 回首页：推荐应前进到 C c，统计 2 / 26
await page.keyboard.press('Escape');
await page.waitForSelector('.lobby-screen', { timeout: 4000 });
await sleep(300);
const lobby1 = await page.evaluate(() => ({
  ctaAction: document.querySelector('.cta')?.dataset.action, ctaId: document.querySelector('.cta')?.dataset.id,
  ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  chLetters: document.querySelector('.ch-letters')?.innerText.replace(/\s+/g, ' ').trim(),
  chLettersBar: document.querySelector('.ch-letters .ch-bar i')?.getAttribute('style'),
}));
check('返回首页后主 CTA 自动前进到“认识字母 Cc · cat”', lobby1.ctaAction === 'open-letter' && lobby1.ctaId === 'c' && lobby1.ctaText.includes('Cc') && lobby1.ctaText.includes('cat'), JSON.stringify(lobby1.ctaText));
check('首页字母统计与章节进度更新（2 / 26）', lobby1.pills.some(p => /2\s*\/\s*26/.test(p)) && lobby1.chLetters.includes('已认识 2 / 26'), JSON.stringify({ pills: lobby1.pills, ch: lobby1.chLetters }));

/* ---------- 第 2 站：常用单词 ---------- */
await page.keyboard.press('ArrowRight');
await page.keyboard.press('ArrowRight');
const toWords = await active(page);
check('首页方向键 →→ 可移到“常用单词”章节卡', toWords.action === 'goto-words', JSON.stringify(toWords));
await page.keyboard.press('Enter');
await page.waitForSelector('.words-screen', { timeout: 4000 });
await sleep(450);
const wordsPage = await page.evaluate(() => ({
  cards: document.querySelectorAll('.cat-card').length,
  names: Array.from(document.querySelectorAll('.cat-card .cc-name')).map(n => n.innerText.replace(/\s+/g, ' ').trim()),
  tints: Array.from(document.querySelectorAll('.cat-card')).map(c => c.className.match(/cat-tint-(\d)/)?.[1]),
  anims: Array.from(document.querySelectorAll('.cat-card .cc-emoji')).map(e => getComputedStyle(e).animationName),
  pill: document.querySelector('.top-pills .pill')?.textContent,
  cols: getComputedStyle(document.querySelector('.cat-grid')).gridTemplateColumns.split(' ').length,
  title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(),
  descs: Array.from(document.querySelectorAll('.cat-card .cc-desc')).map(n => n.textContent.trim()),
  counts: Array.from(document.querySelectorAll('.cat-card .ch-count')).map(n => n.textContent.trim()),
  sceneH: document.getElementById('scene').scrollHeight,
}));
const wordsActive = await active(page);
check('单词书渲染 8 类（4 列 × 2 行）', wordsPage.cards === 8 && wordsPage.cols === 4 && wordsPage.names.length === 8 && wordsPage.names[0].includes('动物') && wordsPage.names[7].includes('食物'), JSON.stringify({ cards: wordsPage.cards, cols: wordsPage.cols, names: wordsPage.names }));
check('单词书标题更新为“先中文后英文 · 8 类 362 词”', wordsPage.title.includes('先中文后英文') && wordsPage.title.includes('8 类 362 词'), wordsPage.title);
check('单词书 7 类各 50 个常用词、颜色类 12 个常用色（v3.4.0 颜色扩到 12）', wordsPage.descs.filter(d => d.includes('50 个常用词 · 先中文后英文')).length === 7 && wordsPage.descs.filter(d => d.includes('12 个常用词 · 先中文后英文')).length === 1 && wordsPage.counts.join(',') === '已听 0 / 50,已听 0 / 50,已听 0 / 12,已听 0 / 50,已听 0 / 50,已听 0 / 50,已听 0 / 50,已听 0 / 50' && wordsPage.pill.replace(/\s+/g, ' ').trim() === '已听 0 / 362', JSON.stringify({ descs: wordsPage.descs, counts: wordsPage.counts, pill: wordsPage.pill }));
check('8 类卡片各有独立配色（cat-tint-0…7）', wordsPage.tints.join(',') === '0,1,2,3,4,5,6,7', wordsPage.tints.join(','));
check('8 类表情全部带 CSS 动画', wordsPage.anims.every(a => a && a !== 'none'), JSON.stringify(wordsPage.anims));
check('单词书默认焦点在第一类“动物”（尚有未听单词）', wordsActive.action === 'open-wordcat' && wordsActive.id === 'animals' && wordsActive.outline === '6px', JSON.stringify(wordsActive));
check('单词书无溢出', wordsPage.sceneH <= 1080, `sceneH=${wordsPage.sceneH}`);
await shot(page, '05-words-1920');

// 进入动物类（50 个单词，每页 10 张卡、5 列 × 2 行、共 5 页）
await page.keyboard.press('Enter');
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
await page.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(450);
const catPage = await page.evaluate(() => ({
  cards: document.querySelectorAll('.word-card').length,
  cols: getComputedStyle(document.querySelector('.word-grid')).gridTemplateColumns.split(' ').length,
  rows: getComputedStyle(document.querySelector('.word-grid')).gridTemplateRows.split(' ').length,
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  ipa: Array.from(document.querySelectorAll('.word-card .word-ipa')).map(e => e.textContent),
  ipaStyle: (() => { const el = document.querySelector('.word-card .word-ipa'); if (!el) return null; const cs = getComputedStyle(el); return { fs: parseFloat(cs.fontSize), color: cs.color, bg: cs.backgroundColor, nowrap: cs.whiteSpace }; })(),
  ipaLayout: Array.from(document.querySelectorAll('.word-card')).map(c => { const en = c.querySelector('.word-en'); const ip = c.querySelector('.word-ipa'); const zh = c.querySelector('.word-zh'); const cr = c.getBoundingClientRect(); if (!en || !ip || !zh) return { id: c.dataset.id, ok: false, reason: 'missing' }; const er = en.getBoundingClientRect(); const ir = ip.getBoundingClientRect(); const zr = zh.getBoundingClientRect(); return { id: c.dataset.id, ok: Math.round(er.bottom) <= Math.round(ir.top) + 1 && Math.round(ir.bottom) <= Math.round(zr.top) + 1 && ir.top >= cr.top && ir.bottom <= cr.bottom && ir.left >= cr.left - 0.5 && ir.right <= cr.right + 0.5 && ip.scrollWidth <= ip.clientWidth + 1 && Math.round(cr.bottom) <= Math.round(c.getBoundingClientRect().bottom), h: Math.round(ir.height), w: Math.round(ir.width) }; }),
  emojiImgs: Array.from(document.querySelectorAll('.word-card .word-emoji img.em-img')).map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
  emojiAnims: Array.from(document.querySelectorAll('.word-card .word-emoji')).map(e => ({ a: getComputedStyle(e).animationName, d: getComputedStyle(e).animationDuration })),
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  quizPill: document.querySelector('.top-pills .pill.ghost')?.textContent,
  quizBtn: document.querySelector('[data-action="start-wordquiz"]')?.innerText.trim(),
  firstState: document.querySelector('.word-card .word-state')?.textContent,
  tip: document.querySelector('.lesson-tip')?.textContent,
  title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(),
  pagerInfo: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  pagerBtns: Array.from(document.querySelectorAll('.pager-btn')).map(b => ({ dir: b.dataset.dir, disabled: b.disabled, text: b.innerText.trim() })),
  sceneH: document.getElementById('scene').scrollHeight,
  emojiFs: getComputedStyle(document.querySelector('.word-emoji')).fontSize,
  enFs: getComputedStyle(document.querySelector('.word-en')).fontSize,
  cardH: Math.round(document.querySelector('.word-card').getBoundingClientRect().height),
  cardW: Math.round(document.querySelector('.word-card').getBoundingClientRect().width),
  pagerH: Math.round(document.querySelector('.word-pager').getBoundingClientRect().height),
}));
const catActive = await active(page);
check('动物分类 50 词分 5 页：第 1 页 10 张单词卡（5 列 × 2 行）：cat dog pig duck rabbit / elephant lion tiger panda monkey', catPage.cards === 10 && catPage.cols === 5 && catPage.rows === 2 && catPage.en.join(',') === 'cat,dog,pig,duck,rabbit,elephant,lion,tiger,panda,monkey', JSON.stringify({ cards: catPage.cards, cols: catPage.cols, rows: catPage.rows, en: catPage.en }));
check('分类页标题“🐶 动物 Animals · 共 50 词”，顶部“已听 0 / 50”与“⭐ 小测 0 / 10”', catPage.title.includes('动物') && catPage.title.includes('共 50 词') && /已听\s*0\s*\/\s*50/.test(catPage.pill) && /小测\s*0\s*\/\s*10/.test(catPage.quizPill), JSON.stringify({ title: catPage.title, pill: catPage.pill, quizPill: catPage.quizPill }));
check('翻页条：第 1 / 5 页 · 第 1–10 个词；第 1 页“◀ 上一页”禁用、“下一页 ▶”可用', catPage.pagerInfo === '第 1 / 5 页 · 第 1–10 个词' && catPage.pagerBtns[0].disabled === true && catPage.pagerBtns[1].disabled === false && catPage.pagerBtns[0].text.includes('上一页') && catPage.pagerBtns[1].text.includes('下一页'), JSON.stringify({ info: catPage.pagerInfo, btns: catPage.pagerBtns }));
check('单词卡大图表情带 CSS 动画（字号 ≥ 100px、英文 ≥ 36px），10 张卡图标均为本地 SVG 且加载成功', catPage.emojiAnims.every(x => x.a && x.a !== 'none') && parseFloat(catPage.emojiFs) >= 100 && parseFloat(catPage.enFs) >= 36 && catPage.emojiImgs.length === 10 && catPage.emojiImgs.every(x => x.ok && /^icons\/emoji\/[^/]+\.svg$/.test(x.src)), JSON.stringify({ anims: catPage.emojiAnims.slice(0, 2), emojiFs: catPage.emojiFs, enFs: catPage.enFs, imgs: catPage.emojiImgs.slice(0, 2) }));
check('分类页默认焦点在第一个未听单词 cat', catActive.action === 'play-word' && catActive.cat === 'animals' && catActive.id === 'cat' && catActive.outline === '6px', JSON.stringify(catActive));
check('v3.6.0 音标：单词卡在英文下方、中文上方显示美式音标 /ˈmʌŋki/ 等 10 个（字号 ≥ 19px 小药丸、单行），10 张卡音标都在卡片内且不遮挡英文/中文', catPage.ipa.join('|') === '/ˈkæt/|/ˈdɔɡ/|/ˈpɪɡ/|/ˈdʌk/|/ˈræbət/|/ˈɛləfənt/|/ˈlaɪən/|/ˈtaɪɡɚ/|/ˈpændə/|/ˈmʌŋki/' && catPage.ipaLayout.length === 10 && catPage.ipaLayout.every(x => x.ok) && catPage.ipaStyle && catPage.ipaStyle.fs >= 19 && catPage.ipaStyle.nowrap === 'nowrap', JSON.stringify({ ipa: catPage.ipa, ipaStyle: catPage.ipaStyle, bad: catPage.ipaLayout.filter(x => !x.ok), sample: catPage.ipaLayout.slice(0, 3) }));
check('动物分类无溢出，底栏有“🧩 听一听 · 选图片”入口，卡片提示“听中文和英文”', catPage.sceneH <= 1080 && catPage.quizBtn.includes('听一听 · 选图片') && catPage.firstState.includes('听中文和英文') && catPage.tip.includes('每页 10 个词') && catPage.tip.includes('可翻页') && catPage.tip.includes('先读中文再读两遍英文'), JSON.stringify({ sceneH: catPage.sceneH, quizBtn: catPage.quizBtn, firstState: catPage.firstState, tip: catPage.tip }));
await shot(page, '06-wordcat-animals-1920');

// 按 OK 听 cat（v3）：中文「猫」→ 英文 cat → 英文 cat；卡片状态显示「正在读：猫 → cat」
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await sleep(160);
const catPlaying = await page.evaluate(() => {
  const card = document.querySelector('.word-card[data-id="cat"]');
  return { playing: card?.classList.contains('is-playing'), state: card?.querySelector('.word-state')?.textContent, animDur: card ? getComputedStyle(card.querySelector('.word-emoji')).animationDuration : null };
});
const pCat = await playerInfo(page);
check('按 OK 先读中文「猫」（f_zh_cat.mp3），卡片显示“正在读：猫 → cat”', pCat.file === 'f_zh_cat.mp3' && catPlaying.playing === true && catPlaying.state.includes('正在读：猫 → cat'), JSON.stringify({ pCat, catPlaying }));
await shot(page, '07-wordcat-playing-1920');
await page.waitForFunction(() => !document.querySelector('.word-card[data-id="cat"]')?.classList.contains('is-playing'), null, { timeout: 15000 });
const seqCat = await page.evaluate(() => window.__played.slice());
check('单词 cat 按「中文 → 英文 → 英文」顺序完整朗读', seqCat.join(',') === 'f_zh_cat.mp3,f_word_cat.mp3,f_word_cat.mp3', JSON.stringify(seqCat));
const catDone = await page.evaluate(() => {
  const card = document.querySelector('.word-card[data-id="cat"]');
  return { seen: card?.classList.contains('seen'), state: card?.querySelector('.word-state')?.textContent, pill: document.querySelector('[data-wc-pill]')?.textContent };
});
check('cat 读完：卡片标记 ✓ 听过了，顶部“已听 1 / 50”', catDone.seen === true && catDone.state.includes('听过了') && /1\s*\/\s*50/.test(catDone.pill), JSON.stringify(catDone));
check('听完第一个词即写入 foundations.words.animals.seen', await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals?.seen || []; return s.length === 1 && s[0] === 'cat'; }, KEY));

// 方向键在 5×2 网格内移动并听 dog / pig / rabbit（rabbit 位于第 1 行行尾）
await page.keyboard.press('ArrowRight');
const atDog = await active(page);
check('方向键 → 从 cat 移到 dog', atDog.id === 'dog', JSON.stringify(atDog));
await page.keyboard.press('Enter');
await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="dog"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 });
await page.keyboard.press('ArrowRight');
const atPig = await active(page);
check('方向键 → 从 dog 移到 pig', atPig.id === 'pig', JSON.stringify(atPig));
await page.keyboard.press('ArrowRight');
const atDuck = await active(page);
check('方向键 → 从 pig 移到 duck', atDuck.id === 'duck', JSON.stringify(atDuck));
await page.keyboard.press('ArrowRight');
const atRabbit = await active(page);
check('方向键 → 从 duck 移到第 1 行行尾 rabbit（未误跳出网格）', atRabbit.action === 'play-word' && atRabbit.id === 'rabbit' && atRabbit.cat === 'animals', JSON.stringify(atRabbit));
await page.keyboard.press('Enter');
await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="rabbit"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 });

// 第 1 页行尾（rabbit）再按 → ：自动翻到第 2 页，焦点落在同一行行首 bear
await page.keyboard.press('ArrowRight');
await page.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(200);
const afterFlipR = await page.evaluate(() => ({
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  prevDisabled: document.querySelector('[data-action="word-page"][data-dir="-1"]')?.disabled,
  nextDisabled: document.querySelector('[data-action="word-page"][data-dir="1"]')?.disabled,
  imgs: Array.from(document.querySelectorAll('.word-card .word-emoji img.em-img')).map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
}));
const flipActiveR = await active(page);
check('第 1 页行尾（rabbit）按 → 自动翻到第 2 页，焦点落在同一行行首 bear', flipActiveR.action === 'play-word' && flipActiveR.id === 'bear' && flipActiveR.cat === 'animals' && afterFlipR.pager === '第 2 / 5 页 · 第 11–20 个词' && afterFlipR.en.join(',') === 'bear,fox,wolf,horse,cow,sheep,goat,mouse,hamster,chicken' && afterFlipR.prevDisabled === false && afterFlipR.nextDisabled === false && afterFlipR.imgs.length === 10 && afterFlipR.imgs.every(x => x.ok), JSON.stringify({ flipActiveR, afterFlipR }));
await shot(page, '08-wordcat-animals-page2-1920');

// 听第 2 页的 bear，再按 ← 翻回第 1 页行尾 rabbit
await page.keyboard.press('Enter');
await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="bear"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 });
const afterBear = await page.evaluate(() => ({ seen: document.querySelectorAll('.word-card.seen').length, pill: document.querySelector('[data-wc-pill]')?.textContent }));
check('第 2 页听完 bear：本页 1 张已听，顶部累计“已听 4 / 50”', afterBear.seen === 1 && /4\s*\/\s*50/.test(afterBear.pill), JSON.stringify(afterBear));
await page.keyboard.press('ArrowLeft');
await sleep(200);
const pagerBack = await page.evaluate(() => document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim());
const flipActiveL = await active(page);
check('第 2 页行首（bear）按 ← 自动翻回第 1 页，焦点落在同一行行尾 rabbit', flipActiveL.action === 'play-word' && flipActiveL.id === 'rabbit' && pagerBack === '第 1 / 5 页 · 第 1–10 个词', JSON.stringify({ flipActiveL, pagerBack }));

// 底部翻页按钮：下一页 → 第 2 页首个未听词 fox；上一页 → 第 1 页首个未听词 duck
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await sleep(200);
const nextBtnState = await page.evaluate(() => ({ pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.id, focusAction: document.activeElement?.dataset?.action }));
check('翻页按钮“下一页 ▶”按 OK：翻到第 2 页并聚焦该页第一个未听单词 fox', nextBtnState.pager === '第 2 / 5 页 · 第 11–20 个词' && nextBtnState.focus === 'fox' && nextBtnState.focusAction === 'play-word', JSON.stringify(nextBtnState));
await page.locator('.word-pager [data-action="word-page"][data-dir="-1"]').focus();
await page.keyboard.press('Enter');
await sleep(200);
const prevBtnState = await page.evaluate(() => ({ pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.id, focusAction: document.activeElement?.dataset?.action }));
check('翻页按钮“◀ 上一页”按 OK：翻回第 1 页并聚焦该页第一个未听单词 pig', prevBtnState.pager === '第 1 / 5 页 · 第 1–10 个词' && prevBtnState.focus === 'pig' && prevBtnState.focusAction === 'play-word', JSON.stringify(prevBtnState));

// 方向键 ↓：第 1 行 pig（第 3 列）→ 第 2 行同列 tiger → 底栏“🧩 听一听 · 选图片”
await page.keyboard.press('ArrowDown');
const downToRow2 = await active(page);
check('方向键↓ 从第 1 行 pig 移到第 2 行同一列 tiger', downToRow2.action === 'play-word' && downToRow2.id === 'tiger', JSON.stringify(downToRow2));
await page.keyboard.press('ArrowDown');
const quizBtnFocus = await active(page);
check('方向键↓ 从单词网格移到底栏“🧩 听一听 · 选图片”', quizBtnFocus.action === 'start-wordquiz' && quizBtnFocus.id === 'animals' && quizBtnFocus.text.includes('听一听 · 选图片'), JSON.stringify(quizBtnFocus));
if (quizBtnFocus.action !== 'start-wordquiz') await page.locator('[data-action="start-wordquiz"]').focus();
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await page.waitForSelector('.quiz-screen', { timeout: 4000 });
await page.waitForSelector('.wq-opt', { timeout: 4000 });
await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 8000 }).catch(() => {});
await page.waitForFunction(() => [...document.querySelectorAll('.wq-opt .wq-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(250);
const wq0 = await page.evaluate(() => {
  const zhEl = document.querySelector('.quiz-q .qq-zh');
  const enEl = document.querySelector('.quiz-q .qq-en');
  return {
    opts: document.querySelectorAll('.wq-opt').length,
    words: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
    zh: zhEl?.textContent || '',
    hasZh: Boolean(zhEl),
    en: enEl?.textContent,
    ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
    qAria: document.querySelector('.quiz-q')?.getAttribute('aria-label'),
    type: document.querySelector('.quiz-type')?.textContent,
    chip: document.querySelector('.quiz-progress .chip')?.textContent,
    sub: document.querySelector('.quiz-qzh')?.textContent,
    dots: document.querySelectorAll('.qp-dot').length,
    count: document.querySelector('.qp-count')?.textContent,
    emojiAnim: Array.from(document.querySelectorAll('.wq-opt .wq-emoji')).map(e => getComputedStyle(e).animationName),
    optAnimCls: document.querySelectorAll('.wq-opt .wq-emoji[class*="anim-"]').length,
    optImgs: Array.from(document.querySelectorAll('.wq-opt .wq-emoji img.em-img')).map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
    replay: document.querySelector('[data-action="wq-replay"]')?.innerText.trim(),
    tip: document.querySelector('.quiz-tip')?.textContent,
    qEnFs: enEl ? parseFloat(getComputedStyle(enEl).fontSize) : 0,
    sceneH: document.getElementById('scene').scrollHeight,
  };
});
const wqActive = await active(page);
const pWq = await playerInfo(page);
const wqSeq0 = await page.evaluate(() => window.__played.slice(0, 2));
const wq0Word = animals.words.find(w => w.en === wq0.en);
const wq0OptsOk = Boolean(wq0Word) && wq0.ids.length === 3 && new Set(wq0.ids).size === 3 && wq0.ids.includes(wq0Word.id) && wq0.ids.every(id => animals.words.some(w => w.id === id));
check('小测改名“👂 听一听 · 选图片”：3 个图片选项、10 个进度点（每轮从 50 词随机抽 10 题）、v3.10.0 起答题前每个选项图下方显示中文释义', wq0.opts === 3 && wq0.dots === 10 && wq0.words.length === 3 && wq0.words.every((w, i) => w && animals.words.find(x => x.id === wq0.ids[i])?.zh === w) && new Set(wq0.words).size === 3 && wq0.type.includes('听一听 · 选图片') && wq0.chip.includes('听一听 · 选图片') && wq0.count.includes('第 1 / 10 题') && wq0OptsOk, JSON.stringify(wq0));
check(`答题前题面只显示大号英文「${wq0.en}」（动物类 50 词之一、选项含正确图与 2 个同类干扰项）、不提前显示中文`, wq0.hasZh === false && Boolean(wq0Word) && wq0.en === wq0Word.en && wq0.qAria.includes(wq0.en) && !wq0.qAria.includes(wq0Word.zh) && wq0.sub.includes('听英文') && !wq0.sub.includes(wq0Word.zh) && wq0.qEnFs >= 60, JSON.stringify({ hasZh: wq0.hasZh, en: wq0.en, zh: wq0Word?.zh, qAria: wq0.qAria, sub: wq0.sub, qEnFs: wq0.qEnFs }));
check(`第 1 题进入后只自动朗读英文 1 次（${wq0Word?.audio}，不读中文）`, Boolean(wq0Word) && wqSeq0.join(',') === wq0Word.audio && !wqSeq0.some(f => f.startsWith('f_zh_')) && (pWq.paused === false || pWq.t > 0 || pWq.dur > 0), JSON.stringify({ wqSeq0, pWq }));
check('选项默认焦点在第 1 个、无黄色焦点框，v3.4.1 起题目里的选项大图保持静止（不加 anim-* 动画、animationName 为 none，省电视内存）且大图 SVG 加载成功', wqActive.action === 'wq-answer' && wqActive.optIdx === '0' && wqActive.outline === '6px' && wqActive.outlineColor === 'rgba(0, 0, 0, 0)' && !/255, 216, 77/.test(wqActive.shadow) && wq0.emojiAnim.length === 3 && wq0.emojiAnim.every(a => a === 'none') && wq0.optAnimCls === 0 && wq0.optImgs.length === 3 && wq0.optImgs.every(x => x.ok && /^icons\/emoji\/[^/]+\.svg$/.test(x.src)), JSON.stringify({ wqActive, anims: wq0.emojiAnim, optAnimCls: wq0.optAnimCls, imgs: wq0.optImgs }));
check('小测无溢出，有“再听一遍（英文）”按钮且底部提示为“听英文选图片”', wq0.sceneH <= 1080 && wq0.replay.includes('再听一遍') && wq0.replay.includes('英文') && !wq0.replay.includes('中文') && wq0.tip.includes('听英文') && !wq0.tip.includes('中文'), JSON.stringify({ sceneH: wq0.sceneH, replay: wq0.replay, tip: wq0.tip }));
await shot(page, '09-wordquiz-1920');

// 再听一遍：仍只朗读英文（不读中文）
await page.evaluate(() => { window.__played.length = 0; });
await page.locator('[data-action="wq-replay"]').focus();
await page.keyboard.press('Enter');
const wqReplaySeq = await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 8000 })
  .then(() => page.evaluate(() => new Promise(r => setTimeout(() => r(window.__played.slice(0, 3)), 500)))).catch(() => []);
check('“🔊 再听一遍（英文）”只重播英文，不播放中文语音', Boolean(wq0Word) && wqReplaySeq.join(',') === wq0Word.audio && !wqReplaySeq.some(f => f.startsWith('f_zh_')), JSON.stringify({ word: wq0Word?.id, wqReplaySeq }));
await page.locator('.wq-opt').first().focus();
await page.evaluate(() => { window.__played.length = 0; });

// 动态答题（每轮 10 题随机抽题）：第 1 题对、第 2 题错、第 3–10 题对 → 9 / 10
const plan = [true, false, true, true, true, true, true, true, true, true];
let quizLog = [];
let quizOptsOk = true;
for (let qi = 0; qi < plan.length; qi += 1) {
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 10 题`), qi, { timeout: 4000 });
  if (qi > 0) await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 8000 }).catch(() => {});
  await sleep(120);
  const st = await page.evaluate(() => ({
    zh: document.querySelector('.quiz-q .qq-zh')?.textContent || '',
    hasZh: Boolean(document.querySelector('.quiz-q .qq-zh')),
    en: document.querySelector('.quiz-q .qq-en')?.textContent,
    ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
    preWords: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
    cur: document.activeElement?.dataset?.optionIndex,
    played: window.__played.slice(0, 2),
  }));
  const word = animals.words.find(w => w.en === st.en);
  const idsValid = Boolean(word) && st.ids.length === 3 && new Set(st.ids).size === 3 && st.ids.includes(word.id) && st.ids.every(id => animals.words.some(w => w.id === id));
  if (!idsValid) quizOptsOk = false;
  const correctIdx = st.ids.findIndex(id => id === word.id);
  const wrongIdx = st.ids.findIndex(id => id !== word.id);
  const targetIdx = plan[qi] ? correctIdx : wrongIdx;
  const curIdx = Number(st.cur);
  const key = targetIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(targetIdx - curIdx); k += 1) await page.keyboard.press(key);
  const moved = await active(page);
  if (qi === 0) check('小测方向键可移动到目标选项', moved.optIdx === String(targetIdx), JSON.stringify({ cur: st.cur, target: targetIdx, moved }));
  check(`第 ${qi + 1} 题作答前题面只显示英文「${word.en}」不露中文释义、选项图下方显示各自中文释义${qi === 0 ? '（第 1 题自动朗读已在前面验证）' : '、只读英文 1 次'}、3 个选项为同类干扰项`, st.hasZh === false && st.zh === '' && st.en === word.en && st.preWords.length === 3 && st.preWords.every((w, i) => w && animals.words.find(x => x.id === st.ids[i])?.zh === w) && idsValid && (qi === 0 || st.played.join(',') === word.audio), JSON.stringify({ hasZh: st.hasZh, en: st.en, ids: st.ids, preWords: st.preWords, played: st.played }));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback', { timeout: 3000 });
  const fb = await page.evaluate(() => ({
    cls: document.querySelector('.feedback').className,
    text: document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim(),
    zh: document.querySelector('.quiz-q .qq-zh')?.textContent || '',
    sub: document.querySelector('.quiz-qzh')?.textContent || '',
    words: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
    optIds: Array.from(document.querySelectorAll('.wq-opt')).map(e => e.dataset.id),
    correctIds: Array.from(document.querySelectorAll('.wq-opt.correct')).map(e => e.dataset.id),
    wrongIds: Array.from(document.querySelectorAll('.wq-opt.wrong')).map(e => e.dataset.id),
    dim: document.querySelectorAll('.wq-opt.dim').length,
    disabled: Array.from(document.querySelectorAll('.wq-opt')).every(b => b.disabled),
    active: document.activeElement?.dataset?.action,
    dots: Array.from(document.querySelectorAll('.qp-dot')).map(d => d.className.replace('qp-dot', '').trim() || '-'),
    emojiSrc: document.querySelector('.feedback .em-pic img.em-img')?.getAttribute('src') || '',
    cheer: document.querySelectorAll('.cheer-layer').length,
    cheerPieces: document.querySelectorAll('.cheer-p').length,
    cheerPoppers: document.querySelectorAll('.cheer-popper').length,
  }));
  quizLog.push({ qi, en: word.en, zh: word.zh, correctIdx, targetIdx, ok: fb.cls.includes(' ok') || /\bok\b/.test(fb.cls) });
  check(`第 ${qi + 1} 题选完后题面显示中文「${word.zh} · ${word.en}」与释义句`, fb.zh === word.zh && fb.sub.includes(word.zh) && fb.sub.includes(word.en), JSON.stringify({ zh: fb.zh, sub: fb.sub }));
  if (plan[qi]) {
    check(`第 ${qi + 1} 题（${word.en}）选对：绿框标出正确项 + 选项显示中文释义 + 反馈“太棒了”`, /\bok\b/.test(fb.cls) && fb.correctIds.length === 1 && fb.correctIds[0] === word.id && fb.dim === 2 && fb.words.length === 3 && fb.words.every((w, i) => w && animals.words.find(x => x.id === fb.optIds[i])?.zh === w) && fb.words.includes(word.zh) && fb.text.includes('太棒了') && fb.text.includes(word.en) && fb.text.includes(word.zh) && /^icons\/emoji\/[^/]+\.svg$/.test(fb.emojiSrc) && fb.disabled, JSON.stringify(fb));
  } else {
    check(`第 ${qi + 1} 题（${word.en}）选错：标出正确项与错选项 + 显示“正确答案是”`, /\bbad\b/.test(fb.cls) && fb.correctIds[0] === word.id && fb.wrongIds.length === 1 && fb.wrongIds[0] !== word.id && fb.dim === 1 && fb.words.length === 3 && fb.words.every((w, i) => w && animals.words.find(x => x.id === fb.optIds[i])?.zh === w) && fb.words.includes(word.zh) && fb.text.includes('正确答案是') && fb.text.includes(word.en) && fb.text.includes(word.zh) && /^icons\/emoji\/[^/]+\.svg$/.test(fb.emojiSrc) && fb.disabled, JSON.stringify(fb));
  }
  check(`第 ${qi + 1} 题反馈后焦点自动到“下一题/看成绩”`, fb.active === 'wq-next', JSON.stringify(fb.active));
  if (qi === 0) check('v3.8.0 单词小测答对：出现喝彩动画（1 个 .cheer-layer、2 个礼花筒、32 片彩纸）', fb.cheer === 1 && fb.cheerPoppers === 2 && fb.cheerPieces === 32, JSON.stringify({ cheer: fb.cheer, poppers: fb.cheerPoppers, pieces: fb.cheerPieces }));
  if (qi === 1) check('v3.8.0 单词小测答错：不触发喝彩动画', fb.cheer === 0 && fb.cheerPieces === 0 && fb.cheerPoppers === 0, JSON.stringify({ cheer: fb.cheer, pieces: fb.cheerPieces }));
  if (qi === 0) {
    const fbImgOk = await page.waitForFunction(() => { const im = document.querySelector('.feedback .em-pic img.em-img'); return Boolean(im && im.complete && im.naturalWidth > 0); }, null, { timeout: 3000 }).then(() => true).catch(() => false);
    check(`反馈里的单词大图用本地 SVG 渲染（${fb.emojiSrc}）`, fbImgOk && /^icons\/emoji\/[^/]+\.svg$/.test(fb.emojiSrc), JSON.stringify({ src: fb.emojiSrc, fbImgOk }));
    await sleep(260);
    await shot(page, '10-wordquiz-ok-1920');
  }
  if (qi === 1) await shot(page, '11-wordquiz-bad-1920');
  await page.evaluate(() => { window.__played.length = 0; });
  await page.keyboard.press('Enter');
}
const quizDistinct = new Set(quizLog.map(q => q.en)).size;
check('一轮小测 10 道题为随机抽出的 10 个不同单词（每轮从 50 词中重抽）', quizLog.length === 10 && quizDistinct === 10 && quizOptsOk, JSON.stringify({ distinct: quizDistinct, words: quizLog.map(q => q.en) }));
await page.waitForSelector('.result-screen', { timeout: 5000 });
await sleep(350);
const wres = await page.evaluate(() => ({
  url: location.hash,
  score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(),
  starsOn: document.querySelectorAll('.result-star.on').length,
  starsAll: document.querySelectorAll('.result-star').length,
  title: document.querySelector('.result-title')?.textContent,
  sub: document.querySelector('.result-sub')?.innerText.replace(/\s+/g, ' ').trim(),
  next: document.querySelector('.result-next')?.textContent,
  active: document.activeElement?.dataset?.action, activeId: document.activeElement?.dataset?.id,
  activeText: document.activeElement?.innerText.replace(/\s+/g, ' ').trim(),
  missing: /undefined|NaN/.test(document.querySelector('.result-card')?.innerText || ''),
  confetti: document.querySelectorAll('.confetti i').length,
}));
check('完成 10 题后跳到单词成绩页 #/wordresult/animals', wres.url === '#/wordresult/animals', wres.url);
check('单词成绩页：答对 9 / 10、点亮 9 颗星（共 10 颗）、新纪录、彩带', wres.score.includes('答对 9 / 10') && wres.score.includes('新纪录') && wres.starsOn === 9 && wres.starsAll === 10 && wres.title.includes('闯关成功') && wres.confetti > 0 && !wres.missing, JSON.stringify(wres));
check('成绩页默认焦点在“下一类：🍎 水果 Fruits →”', wres.active === 'open-wordcat' && wres.activeId === 'fruits' && wres.activeText.includes('下一类') && wres.activeText.includes('水果') && wres.next.includes('水果') && wres.next.includes('共 50 个词'), JSON.stringify({ active: wres.active, id: wres.activeId, t: wres.activeText, next: wres.next }));
check('成绩写入存档（animals: bestStars=9 / attempts=1 / seen=4 / total=10）', await page.evaluate(k => { const a = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals; return a?.bestStars === 9 && a?.attempts === 1 && a?.seen?.length === 4 && a?.total === 10 && ['cat', 'dog', 'rabbit', 'bear'].every(id => a?.seen?.includes(id)); }, KEY));
const wres2 = await page.evaluate(() => {
  const home = document.querySelector('.result-actions [data-action="home"]');
  const nextBtn = document.querySelector('.result-actions [data-action="open-wordcat"][data-autofocus]');
  const card = document.querySelector('.result-card').getBoundingClientRect();
  const a = nextBtn.getBoundingClientRect(); const b = home ? home.getBoundingClientRect() : null;
  return {
    text: home ? home.innerText.replace(/\s+/g, ' ').trim() : '',
    rows: document.querySelectorAll('.result-actions-wq .result-actions-row').length,
    separateRow: Boolean(b && b.top >= a.bottom - 2),
    inView: card.top >= 0 && card.bottom <= innerHeight,
    homeRect: b ? { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom) } : null,
    row2: Array.from(document.querySelectorAll('.result-actions-row')).map(r => Array.from(r.querySelectorAll('button')).map(x => x.innerText.replace(/\s+/g, ' ').trim())),
    card: { top: Math.round(card.top), bottom: Math.round(card.bottom), h: Math.round(card.height) },
  };
});
check('单词成绩页新增「🏠 返回主页」按钮，与“再练一次 / 再听一遍单词”同在第二行，卡片完整在屏内', wres2.text === '🏠 返回主页' && wres2.rows === 2 && wres2.separateRow && wres2.inView && wres2.homeRect.w > 160 && wres2.homeRect.h >= 70 && wres2.row2.length === 2 && wres2.row2[1].length === 3 && wres2.row2[1][0].includes('再练一次') && wres2.row2[1][1].includes('再听一遍单词') && wres2.row2[1][2] === '🏠 返回主页', JSON.stringify(wres2));
await shot(page, '12-wordresult-1920');
// 方向键 ↓：从第一行“下一类”移到第二行按钮
await page.keyboard.press('ArrowDown');
const downWRes = await active(page);
check('成绩页按 ↓ 从“下一类”移到第二行按钮（再练一次 / 再听一遍单词 / 返回主页之一）', ['start-wordquiz', 'open-wordcat', 'home'].includes(downWRes.action) && downWRes.id !== 'fruits', JSON.stringify(downWRes));
// 聚焦“🏠 返回主页”并按 OK → 回到首页大厅，进度保留
await page.locator('.result-actions [data-action="home"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.lobby-screen', { timeout: 4000 });
await sleep(300);
const afterHome = await page.evaluate(() => ({ url: location.hash, pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), cards: document.querySelectorAll('.chapter-card').length }));
check('成绩页按「🏠 返回主页」回到首页大厅 #/home，进度保留（11 颗星、2 / 26 字母、4 / 362 单词）', afterHome.url === '#/home' && afterHome.cards === 4 && afterHome.pills.some(p => /\b11\b/.test(p)) && afterHome.pills.some(p => /2\s*\/\s*26/.test(p)) && afterHome.pills.some(p => /4\s*\/\s*362/.test(p)), JSON.stringify(afterHome));
// 回到成绩页（按存档成绩渲染）再按 OK 进入下一类“水果”
await page.evaluate(() => { location.hash = '#/wordresult/animals'; });
await page.waitForSelector('.result-screen', { timeout: 4000 });
await sleep(350);
const wresBack = await page.evaluate(() => ({ active: document.activeElement?.dataset?.action, activeId: document.activeElement?.dataset?.id, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, homeBtn: Boolean(document.querySelector('.result-actions [data-action="home"]')) }));
check('重新打开成绩页 #/wordresult/animals：按存档显示答对 9 / 10、9 颗亮星，默认焦点仍是“下一类：🍎 水果 Fruits →”，返回主页按钮仍在', wresBack.active === 'open-wordcat' && wresBack.activeId === 'fruits' && wresBack.score.includes('答对 9 / 10') && wresBack.starsOn === 9 && wresBack.homeBtn, JSON.stringify(wresBack));

// 下一类 → 水果分类（50 词，5 页）
await page.keyboard.press('Enter');
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
await sleep(350);
const fruits = await page.evaluate(() => ({
  title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(),
  cards: document.querySelectorAll('.word-card').length,
  first: document.querySelector('.word-card')?.dataset.id,
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
}));
const fruitsActive = await active(page);
check('成绩页按 OK 进入下一类“水果 Fruits”（共 50 词，第 1 页 10 张卡：apple…mango，焦点在 apple）', page.url().endsWith('#/wordcat/fruits') && fruits.title.includes('水果') && fruits.title.includes('共 50 词') && fruits.cards === 10 && fruits.first === 'apple' && fruits.en.join(',') === 'apple,banana,orange,grapes,watermelon,strawberry,lemon,peach,pineapple,mango' && fruits.pager === '第 1 / 5 页 · 第 1–10 个词' && fruitsActive.id === 'apple', JSON.stringify({ fruits, fruitsActive }));
await shot(page, '13-wordcat-fruits-1920');

// 水果翻到第 3 页：pear / plum / durian 等实物照片（p-fruit-*.webp）在应用内正常显示
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await sleep(160);
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(250);
const fruitP3 = await page.evaluate(() => ({
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', hasImg: Boolean(im), ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
  focus: document.activeElement?.dataset?.id,
}));
check('水果第 3 页 10 张卡：全部使用实物照片 WebP（p-fruit-pear / p-fruit-plum / p-fruit-durian 等）且加载成功', fruitP3.pager === '第 3 / 5 页 · 第 21–30 个词' && fruitP3.en.join(',') === 'green apple,pear,plum,pomegranate,persimmon,fig,papaya,dragon fruit,lychee,durian' && fruitP3.focus === 'green apple' && fruitP3.imgs.length === 10 && fruitP3.imgs.every(x => x.hasImg && x.ok && /^icons\/emoji\/p-fruit-[a-z]+\.webp$/.test(x.src)) && fruitP3.imgs.find(x => x.id === 'pear').src === 'icons/emoji/p-fruit-pear.webp' && fruitP3.imgs.find(x => x.id === 'plum').src === 'icons/emoji/p-fruit-plum.webp' && fruitP3.imgs.find(x => x.id === 'durian').src === 'icons/emoji/p-fruit-durian.webp', JSON.stringify(fruitP3));
await shot(page, '13b-wordcat-fruits-page3-1920');

// Escape → 单词书：动物卡显示已听 4 / 50 与小测 9 / 10，仍是推荐分类（还有 46 个词没听）
await page.keyboard.press('Escape');
await page.waitForSelector('.words-screen', { timeout: 4000 });
await sleep(400);
const words2 = await page.evaluate(() => ({
  animals: document.querySelector('.cat-card[data-id="animals"]')?.innerText.replace(/\s+/g, ' ').trim(),
  animalsBar: document.querySelector('.cat-card[data-id="animals"] .ch-bar i')?.getAttribute('style'),
  fruits: document.querySelector('.cat-card[data-id="fruits"]')?.innerText.replace(/\s+/g, ' ').trim(),
  topPill: document.querySelector('.top-pills .pill')?.textContent,
}));
const words2Active = await active(page);
check('返回单词书：动物卡显示“已听 4 / 50”与“⭐ 小测最好 9 / 10”，进度条 8%，顶部“已听 4 / 362”', words2.animals.includes('已听 4 / 50') && words2.animals.includes('⭐ 小测最好 9 / 10') && words2.animalsBar === 'width:8%' && /已听\s*4\s*\/\s*362/.test(words2.topPill), JSON.stringify({ t: words2.animals, bar: words2.animalsBar, pill: words2.topPill }));
check('单词书推荐焦点仍停在“动物”（该分类还有 46 个词没听）', words2Active.action === 'open-wordcat' && words2Active.id === 'animals', JSON.stringify(words2Active));
await shot(page, '14-words-after-quiz-1920');

// Escape → 首页：统计 2 字母 + 9 单词小测 = 11 颗星；字母 2 / 26、单词 4 / 362
await page.keyboard.press('Escape');
await page.waitForSelector('.lobby-screen', { timeout: 4000 });
await sleep(350);
const lobby2 = await page.evaluate(() => ({
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  ctaAction: document.querySelector('.cta')?.dataset.action, ctaId: document.querySelector('.cta')?.dataset.id,
  ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  chWords: document.querySelector('.ch-words')?.innerText.replace(/\s+/g, ' ').trim(),
  chLetters: document.querySelector('.ch-letters')?.innerText.replace(/\s+/g, ' ').trim(),
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('首页统计更新：⭐ 11 颗星（2 字母 + 9 单词小测）、2 / 26 字母、4 / 362 单词', lobby2.pills.some(p => /\b11\b/.test(p) && p.includes('颗星')) && lobby2.pills.some(p => /2\s*\/\s*26/.test(p)) && lobby2.pills.some(p => /4\s*\/\s*362/.test(p)), JSON.stringify(lobby2.pills));
check('首页单词章节卡显示“已听 4 / 362”与小测 ⭐ 9', lobby2.chWords.includes('已听 4 / 362') && lobby2.chWords.includes('小测 ⭐ 9'), lobby2.chWords);
check('首页仍优先推荐未学完的字母 C（先字母，后单词）', lobby2.ctaAction === 'open-letter' && lobby2.ctaId === 'c', JSON.stringify({ a: lobby2.ctaAction, id: lobby2.ctaId }));
await shot(page, '15-lobby-progress-1920');

// 刷新后进度保持
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.lobby-screen');
await sleep(400);
const lobbyReload = await page.evaluate(() => ({ pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), ctaId: document.querySelector('.cta')?.dataset.id }));
check('刷新页面后字母 / 单词 / 星星进度全部保持', lobbyReload.ctaId === 'c' && lobbyReload.pills.some(p => /2\s*\/\s*26/.test(p)) && lobbyReload.pills.some(p => /4\s*\/\s*362/.test(p)) && lobbyReload.pills.some(p => /\b11\b/.test(p)), JSON.stringify(lobbyReload.pills));

/* ---------- 第 3 站：句子故事（v1 流程回归） ---------- */
await page.locator('.chapter-card[data-action="goto-stories"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.home-screen', { timeout: 4000 });
await page.waitForFunction(() => document.querySelectorAll('.lesson-card').length === 20, null, { timeout: 5000 });
await sleep(350);
const stories = await page.evaluate(() => ({ url: location.hash, cards: document.querySelectorAll('.lesson-card').length, ctaId: document.querySelector('.cta')?.dataset.id, back: document.querySelector('.back-btn')?.innerText.trim(), hero: document.querySelector('.hero-title')?.innerText.replace(/\s+/g, ' ').trim() }));
check('第 3 站句子故事保留原 20 课课程地图（带“← 首页”返回按钮）', stories.url === '#/stories' && stories.cards === 20 && stories.ctaId === 'l1_001' && stories.back.includes('首页'), JSON.stringify(stories));
await shot(page, '16-stories-1920');

await page.locator('[data-action="open-lesson"][data-id="l1_001"]').first().focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.lesson-screen', { timeout: 4000 });
await sleep(500);
const lessonActive = await active(page);
check('句子故事第 1 课听读页正常进入，默认焦点在“播放整篇”', page.url().endsWith('#/lesson/l1_001') && lessonActive.action === 'play-all' && await page.locator('.para-card').count() === 4, JSON.stringify(lessonActive));
check('听读页自动播放整篇音频', await page.evaluate(() => { const p = document.getElementById('player'); return !p.paused || p.currentTime > 0 || document.querySelectorAll('.w.active').length > 0; }));
const lessonRate = await page.evaluate(() => { const p = document.getElementById('player'); return { rate: p.playbackRate, def: p.defaultPlaybackRate, tip: document.querySelector('.lesson-tip')?.textContent || '', pill: document.querySelector('.top-pills .pill.ghost')?.textContent || '' }; });
check('v3.8.0 听读页语速放慢：整篇 / 单句朗读 playbackRate=0.8（defaultPlaybackRate 同步 0.8），底栏提示“慢速”，右上角“听一听 · 慢速跟读”', lessonRate.rate === 0.8 && lessonRate.def === 0.8 && lessonRate.tip.includes('慢速') && lessonRate.pill.includes('慢速'), JSON.stringify(lessonRate));
await shot(page, '17-lesson-1920');

// 通过（3 题：对、对、错）→ 成绩页 2/3 → 下一课 l1_002
await page.locator('[data-action="start-quiz"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.quiz-screen', { timeout: 4000 });
check('句子故事练习页正常进入 #/quiz/l1_001', page.url().endsWith('#/quiz/l1_001'), page.url());

/* ---------- v3.2.0：看图选一选改成“中文提问 + 题干大图 + 纯文字选项” ---------- */
await page.waitForFunction(() => document.querySelector('.qp-count')?.textContent.includes('第 1 / 3 题'), null, { timeout: 4000 });
const zq1Auto = await page.waitForFunction(() => window.__played.includes('q_zh_l1_001_q1.mp3'), null, { timeout: 6000 }).then(() => true).catch(() => false);
await sleep(300);
const storyQ1 = await page.evaluate(() => {
  const pic = document.querySelector('.quiz-prompt .quiz-pic img.em-img');
  const opts = Array.from(document.querySelectorAll('.options-grid.text-only .opt-card'));
  const qt = document.querySelector('.quiz-q');
  const scr = document.querySelector('.quiz-screen');
  return {
    prompt: qt?.textContent.trim().replace(/\s+/g, ' ') || '',
    qCount: document.querySelectorAll('.quiz-q').length,
    hasEnSpan: Boolean(qt?.querySelector('.qq-en')),
    type: document.querySelector('.quiz-type')?.textContent.trim() || '',
    picSrc: pic?.getAttribute('src') || '',
    picOk: Boolean(pic && pic.complete && pic.naturalWidth > 0),
    picBox: pic ? Math.round(pic.getBoundingClientRect().width) : 0,
    optCount: opts.length,
    optImgs: document.querySelectorAll('.options-grid.text-only .opt-card img, .options-grid.text-only .opt-card .opt-emoji, .options-grid.text-only .opt-card .em-pic').length,
    optTexts: opts.map(b => b.querySelector('.opt-text')?.textContent.trim()).join(','),
    optTextFs: opts[0] ? Math.round(parseFloat(getComputedStyle(opts[0].querySelector('.opt-text')).fontSize)) : 0,
    replay: document.querySelector('.listen-btn[data-action="replay-question"]')?.innerText.trim() || '',
    focused: document.activeElement?.dataset?.optionIndex || '',
    played: window.__played.slice(),
    overflow: scr ? scr.scrollHeight > 1080 || scr.scrollWidth > 1920 : true,
  };
});
check('看图选一选题干中文化：只问“红色是哪个？”，不再出现英文原题（What color is the apple?）', storyQ1.prompt === '红色是哪个？' && storyQ1.qCount === 1 && !storyQ1.hasEnSpan && !/what color/i.test(storyQ1.prompt) && storyQ1.type.includes('看图选一选'), JSON.stringify({ prompt: storyQ1.prompt, qCount: storyQ1.qCount, type: storyQ1.type }));
check('看图选一选：答对图标（红圆 🔴）移到题干圆底，用本地 Twemoji SVG 渲染', /^icons\/emoji\/1f534\.svg$/.test(storyQ1.picSrc) && storyQ1.picOk && storyQ1.picBox >= 100, JSON.stringify({ picSrc: storyQ1.picSrc, picOk: storyQ1.picOk, picBox: storyQ1.picBox }));
check('看图选一选底部选项卡只留纯文字 Red / Blue / Green，卡片内不含任何图标', storyQ1.optCount === 3 && storyQ1.optImgs === 0 && storyQ1.optTexts === 'Red,Blue,Green' && storyQ1.optTextFs >= 60, JSON.stringify({ optCount: storyQ1.optCount, optImgs: storyQ1.optImgs, optTexts: storyQ1.optTexts, optTextFs: storyQ1.optTextFs }));
check('看图选一选进入即自动播放中文题干语音 q_zh_l1_001_q1.mp3（不播 3 条英文原题音频）', zq1Auto === true && storyQ1.played.includes('q_zh_l1_001_q1.mp3') && !storyQ1.played.some(f => ['836110f7331e6e3b069a.mp3', 'eace068b1741786a8a9f.mp3', '93ff906dda2b373fdb56.mp3'].includes(f)), JSON.stringify({ zq1Auto, played: storyQ1.played }));
check('看图选一选默认焦点在第 1 个文字选项，有“🔊 再听一遍”，1920 版式不溢出', storyQ1.focused === '0' && storyQ1.replay.includes('再听一遍') && !storyQ1.overflow, JSON.stringify({ focused: storyQ1.focused, replay: storyQ1.replay, overflow: storyQ1.overflow }));
await shot(page, '17b-story-quiz-zh-1920');

// “🔊 再听一遍”重播中文题干
await page.evaluate(() => document.querySelector('.listen-btn[data-action="replay-question"]').focus());
await page.keyboard.press('Enter');
const zq1Replay = await page.waitForFunction(() => window.__played.filter(f => f === 'q_zh_l1_001_q1.mp3').length >= 2, null, { timeout: 6000 }).then(() => true).catch(() => false);
check('看图选一选按“🔊 再听一遍”可重播中文题干语音（q_zh_l1_001_q1.mp3 第 2 次）', zq1Replay === true, JSON.stringify(await page.evaluate(() => window.__played.slice())));
await page.locator('[data-option-index="0"]').focus();

const plan001 = [true, true, false];
const seenQZ = [];
for (let qi = 0; qi < plan001.length; qi += 1) {
  const q = lessonById.get('l1_001').quiz[qi];
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 3 题`), qi, { timeout: 4000 });
  if (qi > 0) {
    const n = qi + 1;
    const auto = await page.waitForFunction(i => window.__played.includes(`q_zh_l1_001_q${i}.mp3`), n, { timeout: 6000 }).then(() => true).catch(() => false);
    await page.waitForFunction(() => { const im = document.querySelector('.quiz-prompt .quiz-pic img.em-img'); return Boolean(im && im.complete && im.naturalWidth > 0); }, null, { timeout: 3000 }).catch(() => {});
    const info = await page.evaluate(() => {
      const pic = document.querySelector('.quiz-prompt .quiz-pic img.em-img');
      return {
        prompt: document.querySelector('.quiz-q')?.textContent.trim().replace(/\s+/g, ' ') || '',
        picSrc: pic?.getAttribute('src') || '',
        picOk: Boolean(pic && pic.complete && pic.naturalWidth > 0),
        optImgs: document.querySelectorAll('.options-grid.text-only .opt-card img, .options-grid.text-only .opt-card .opt-emoji').length,
        optTexts: Array.from(document.querySelectorAll('.options-grid.text-only .opt-card .opt-text')).map(e => e.textContent.trim()).join(','),
        focused: document.activeElement?.dataset?.optionIndex || '',
      };
    });
    info.auto = auto;
    seenQZ.push(info);
  }
  const cur = await active(page);
  const curIdx = q.options.findIndex(o => o.value === cur.val);
  const answerIdx = q.options.findIndex(o => o.value === q.answer);
  const wrongIdx = q.options.findIndex(o => o.value !== q.answer);
  const targetIdx = plan001[qi] ? answerIdx : wrongIdx;
  const key = targetIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(targetIdx - curIdx); k += 1) await page.keyboard.press(key);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback', { timeout: 3000 });
  await page.waitForFunction(() => { const im = document.querySelector('.cheer-popper'); return !im || (im.complete && im.naturalWidth > 0); }, null, { timeout: 2000 }).catch(() => {});
  const storyCheer = await page.evaluate(() => ({
    layers: document.querySelectorAll('.cheer-layer').length,
    poppers: document.querySelectorAll('.cheer-popper').length,
    pieces: document.querySelectorAll('.cheer-p').length,
    popperSrcs: Array.from(document.querySelectorAll('.cheer-popper')).map(i => i.getAttribute('src')),
    popperOk: Array.from(document.querySelectorAll('.cheer-popper')).every(i => i.complete && i.naturalWidth > 0),
    played: window.__played.slice(),
    playerFile: (document.getElementById('player').src || '').split('/').pop(),
  }));
  if (qi === 0) {
    check('看图选一选答对反馈正常（ok + 太棒了 + 正确答案：Red）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('ok') && document.querySelector('.feedback').innerText.includes('太棒了') && document.querySelector('.feedback').innerText.includes('正确答案：Red')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
    check('v3.8.0 故事答对后英文朗读：立即播放答案语音 qa_red.mp3（慢速英文读 Red，不播中文），且不打断答对反馈', storyCheer.played.includes('qa_red.mp3') && storyCheer.playerFile === 'qa_red.mp3', JSON.stringify({ played: storyCheer.played, playerFile: storyCheer.playerFile }));
    check('v3.8.0 故事答对喝彩动画：出现 .cheer-layer，左右下角 2 个礼花筒（icons/emoji/1f389.svg 加载成功）+ 32 片彩纸，动画名 cheerBurst / cheerPop', storyCheer.layers === 1 && storyCheer.poppers === 2 && storyCheer.pieces === 32 && storyCheer.popperSrcs.every(s => s === 'icons/emoji/1f389.svg') && storyCheer.popperOk && await page.evaluate(() => { const p = document.querySelector('.cheer-p'); const pop = document.querySelector('.cheer-popper'); return p ? getComputedStyle(p).animationName === 'cheerBurst' && getComputedStyle(pop).animationName === 'cheerPop' : false; }), JSON.stringify(storyCheer));
  }
  if (qi === 1) {
    check('看图选一选第 2 题答对反馈正常（ok + 正确答案：Rabbit）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('ok') && document.querySelector('.feedback').innerText.includes('正确答案：Rabbit')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
    check('v3.8.0 故事第 2 题答对也朗读对应答案语音 qa_rabbit.mp3 并触发喝彩动画', storyCheer.played.includes('qa_rabbit.mp3') && storyCheer.layers === 1 && storyCheer.pieces === 32, JSON.stringify({ played: storyCheer.played, layers: storyCheer.layers }));
  }
  if (qi === 2) {
    check('看图选一选答错反馈显示正确答案（无图标，仅英文单词 Happy）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('bad') && document.querySelector('.feedback').innerText.includes('正确答案是「Happy」')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
    check('v3.8.0 故事答错：不朗读答案语音（未播放 qa_happy.mp3）、不触发喝彩动画', !storyCheer.played.includes('qa_happy.mp3') && storyCheer.layers === 0 && storyCheer.pieces === 0, JSON.stringify({ played: storyCheer.played, layers: storyCheer.layers }));
  }
  if (qi === 0) {
    await shot(page, '17c-story-quiz-zh-feedback-1920');
    await sleep(280);
    await shot(page, '17d-story-cheer-mid-1920');
    const cheerGone = await page.waitForFunction(() => document.querySelectorAll('.cheer-layer').length === 0, null, { timeout: 4000 }).then(() => true).catch(() => false);
    check('v3.8.0 喝彩动画约 2.3 秒后自动移除（DOM 不残留，省电视内存）', cheerGone === true);
  }
  if (qi < plan001.length - 1) await page.evaluate(() => { window.__played.length = 0; });
  await page.keyboard.press('Enter');
}
check('看图选一选第 2 题：“谁发现了苹果？”题干图为 🐰、选项 Rabbit / Cat / Dog 纯文字、自动播 q_zh_l1_001_q2.mp3', Boolean(seenQZ[0]) && seenQZ[0].prompt === '谁发现了苹果？' && seenQZ[0].picSrc === 'icons/emoji/1f430.svg' && seenQZ[0].picOk && seenQZ[0].optImgs === 0 && seenQZ[0].optTexts === 'Rabbit,Cat,Dog' && seenQZ[0].focused === '0' && seenQZ[0].auto === true, JSON.stringify(seenQZ[0]));
check('看图选一选第 3 题：“兔子心情怎么样？”题干图为 😊、选项 Happy / Sad / Angry 纯文字、自动播 q_zh_l1_001_q3.mp3', Boolean(seenQZ[1]) && seenQZ[1].prompt === '兔子心情怎么样？' && seenQZ[1].picSrc === 'icons/emoji/1f60a.svg' && seenQZ[1].picOk && seenQZ[1].optImgs === 0 && seenQZ[1].optTexts === 'Happy,Sad,Angry' && seenQZ[1].focused === '0' && seenQZ[1].auto === true, JSON.stringify(seenQZ[1]));
await page.waitForSelector('.result-screen', { timeout: 5000 });
await sleep(250);
const res1 = await page.evaluate(() => ({ score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, active: document.activeElement?.dataset?.action, activeId: document.activeElement?.dataset?.id }));
check('句子故事成绩页：答对 2 / 3、焦点在“下一课 l1_002”', res1.score.includes('答对 2 / 3') && res1.starsOn === 2 && res1.active === 'open-lesson' && res1.activeId === 'l1_002', JSON.stringify(res1));
check('句子故事进度与字母单词进度共存于同一 v2 存档', await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || '{}'); return s.version === 2 && s.progress?.l1_001?.bestStars === 2 && s.foundations?.letters?.a?.seen === true && s.foundations?.words?.animals?.bestStars === 9; }, KEY));
await shot(page, '18-result-1920');

// 成绩页 Escape → 返回句子故事地图（v2 层级），再 Escape → 首页
await page.keyboard.press('Escape');
await page.waitForSelector('.home-screen', { timeout: 4000 });
check('成绩页按返回键回到句子故事地图 #/stories', page.url().endsWith('#/stories'), page.url());
await page.keyboard.press('Escape');
await page.waitForSelector('.lobby-screen', { timeout: 4000 });
check('句子故事地图按返回键回到首页大厅', page.url().endsWith('#/home'), page.url());

/* ---------- 返回键层级 & 非法路由 ---------- */
await page.evaluate(() => { location.hash = '#/letter/a'; });
await page.waitForSelector('.letter-screen');
await page.keyboard.press('Backspace');
await page.waitForSelector('.letters-screen', { timeout: 4000 });
check('字母页按 Backspace 返回字母表 #/letters', page.url().endsWith('#/letters'), page.url());
await page.keyboard.press('Escape');
await page.waitForSelector('.lobby-screen', { timeout: 4000 });
check('字母表按 Escape 返回首页 #/home', page.url().endsWith('#/home'), page.url());

await page.evaluate(() => { location.hash = '#/wordquiz/animals'; });
await page.waitForSelector('.quiz-screen', { timeout: 4000 });
await page.keyboard.press('Escape');
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
check('听一听 · 选图片按 Escape 返回对应单词分类 #/wordcat/animals', page.url().endsWith('#/wordcat/animals'), page.url());

for (const [hash, expect] of [['#/letter/zzz', '#/letters'], ['#/wordcat/nope', '#/words'], ['#/wordquiz/nope', '#/words'], ['#/lesson/not_exist', '#/stories'], ['#/weird/path', '#/home']]) {
  await page.evaluate(h => { location.hash = h; }, hash);
  await sleep(320);
  check(`非法路由 ${hash} 被重定向到 ${expect}`, page.url().endsWith(expect), page.url());
}

/* ---------- v3.4.0：颜色扩到 12 个常用色（红黄蓝绿紫粉 + 橙黑白棕灰金；2 页 + 10 题小测） ---------- */
const colorsCat = found.categories.find(c => c.id === 'colors');
const fruitsCat = found.categories.find(c => c.id === 'fruits');
const colorEn = colorsCat.words.map(w => w.en).join(',');
const colorZh = colorsCat.words.map(w => w.zh).join(',');
check('词库颜色类扩到 12 个常用色（红黄蓝绿紫粉 + 橙黑白棕灰金），8 类总词数 362', found.categories.length === 8 && colorsCat.words.length === 12 && colorEn === 'red,yellow,blue,green,purple,pink,orange,black,white,brown,gray,gold' && colorZh === '红色,黄色,蓝色,绿色,紫色,粉色,橙色,黑色,白色,棕色,灰色,金色' && found.categories.reduce((sum, c) => sum + c.words.length, 0) === 362, JSON.stringify({ n: colorsCat.words.length, colorEn, colorZh }));
check('颜色 orange（橙色）中文音频单独命名 f_zh_orange-color.mp3，英文 f_word_orange.mp3 与水果 orange（橙子）共用不串音', colorsCat.words.find(w => w.id === 'orange').zhAudio === 'f_zh_orange-color.mp3' && colorsCat.words.find(w => w.id === 'orange').audio === 'f_word_orange.mp3' && colorsCat.words.find(w => w.id === 'orange').zh === '橙色' && fruitsCat.words.find(w => w.id === 'orange').zhAudio === 'f_zh_orange.mp3' && fruitsCat.words.find(w => w.id === 'orange').zh === '橙子', JSON.stringify({ colorOrange: colorsCat.words.find(w => w.id === 'orange'), fruitOrange: fruitsCat.words.find(w => w.id === 'orange') }));

await page.evaluate(() => { location.hash = '#/wordcat/colors'; });
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
await page.waitForFunction(() => document.querySelectorAll('.word-card').length === 10 && [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 6000 }).catch(() => {});
await sleep(350);
const colP1 = await page.evaluate(() => ({
  title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(),
  cards: document.querySelectorAll('.word-card').length,
  cols: getComputedStyle(document.querySelector('.word-grid')).gridTemplateColumns.split(' ').length,
  rows: getComputedStyle(document.querySelector('.word-grid')).gridTemplateRows.split(' ').length,
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  zh: Array.from(document.querySelectorAll('.word-card .word-zh')).map(e => e.textContent),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  prevDisabled: document.querySelector('[data-action="word-page"][data-dir="-1"]')?.disabled,
  nextDisabled: document.querySelector('[data-action="word-page"][data-dir="1"]')?.disabled,
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  quizPill: document.querySelector('.top-pills .pill.ghost')?.textContent,
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
  anims: Array.from(document.querySelectorAll('.word-card .word-emoji')).map(e => getComputedStyle(e).animationName),
  sceneH: document.getElementById('scene').scrollHeight,
}));
const colP1Active = await active(page);
check('颜色分类 12 词分 2 页：第 1 页 10 张卡（5 列 × 2 行：red…brown），标题“共 12 词”、顶栏“已听 0 / 12”“⭐ 小测 0 / 10”、翻页条“第 1 / 2 页 · 第 1–10 个词”（上一页禁用、下一页可用）', colP1.title.includes('颜色') && colP1.title.includes('Colors') && colP1.title.includes('共 12 词') && colP1.cards === 10 && colP1.cols === 5 && colP1.rows === 2 && colP1.en.join(',') === 'red,yellow,blue,green,purple,pink,orange,black,white,brown' && colP1.zh.join(',') === '红色,黄色,蓝色,绿色,紫色,粉色,橙色,黑色,白色,棕色' && colP1.pager === '第 1 / 2 页 · 第 1–10 个词' && colP1.prevDisabled === true && colP1.nextDisabled === false && /已听\s*0\s*\/\s*12/.test(colP1.pill) && /小测\s*0\s*\/\s*10/.test(colP1.quizPill) && colP1.sceneH <= 1080, JSON.stringify({ title: colP1.title, cards: colP1.cards, en: colP1.en, pager: colP1.pager, prev: colP1.prevDisabled, next: colP1.nextDisabled, pill: colP1.pill, quizPill: colP1.quizPill }));
const cImg = id => colP1.imgs.find(x => x.id === id)?.src;
check('颜色第 1 页 10 张卡图标全部加载成功：红黄蓝绿紫粉沿用 Twemoji（1f534/1f7e1/1f535/1f7e2/1f7e3/1f338），新增橙 1f7e0、黑 26ab、白自绘 x-color-white、棕 1f7e4', colP1.imgs.length === 10 && colP1.imgs.every(x => x.ok) && cImg('red') === 'icons/emoji/1f534.svg' && cImg('yellow') === 'icons/emoji/1f7e1.svg' && cImg('blue') === 'icons/emoji/1f535.svg' && cImg('green') === 'icons/emoji/1f7e2.svg' && cImg('purple') === 'icons/emoji/1f7e3.svg' && cImg('pink') === 'icons/emoji/1f338.svg' && cImg('orange') === 'icons/emoji/1f7e0.svg' && cImg('black') === 'icons/emoji/26ab.svg' && cImg('white') === 'icons/emoji/x-color-white.svg' && cImg('brown') === 'icons/emoji/1f7e4.svg' && colP1.anims.every(a => a && a !== 'none'), JSON.stringify(colP1.imgs));
check('颜色第 1 页默认焦点在第一个未听色 red', colP1Active.action === 'play-word' && colP1Active.cat === 'colors' && colP1Active.id === 'red', JSON.stringify(colP1Active));
await shot(page, '25-colors-page1-1920');

// 翻到第 2 页：仅 gray / gold 两张卡（自绘圆点）
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('.word-card').length === 2 && [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 6000 }).catch(() => {});
await sleep(300);
const colP2 = await page.evaluate(() => ({
  cards: document.querySelectorAll('.word-card').length,
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  zh: Array.from(document.querySelectorAll('.word-card .word-zh')).map(e => e.textContent),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  prevDisabled: document.querySelector('[data-action="word-page"][data-dir="-1"]')?.disabled,
  nextDisabled: document.querySelector('[data-action="word-page"][data-dir="1"]')?.disabled,
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
  enFs: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => parseFloat(getComputedStyle(e).fontSize)),
  cardH: Math.round(document.querySelector('.word-card').getBoundingClientRect().height),
  sceneH: document.getElementById('scene').scrollHeight,
}));
const colP2Active = await active(page);
check('翻到颜色第 2 页：仅 2 张卡（gray 灰色 / gold 金色，自绘 x-color-gray.svg、x-color-gold.svg），翻页条“第 2 / 2 页 · 第 11–12 个词”，上一页可用、下一页禁用，焦点在 gray，卡片无溢出', colP2.cards === 2 && colP2.en.join(',') === 'gray,gold' && colP2.zh.join(',') === '灰色,金色' && colP2.pager === '第 2 / 2 页 · 第 11–12 个词' && colP2.prevDisabled === false && colP2.nextDisabled === true && colP2.imgs.length === 2 && colP2.imgs.every(x => x.ok) && colP2.imgs.find(x => x.id === 'gray').src === 'icons/emoji/x-color-gray.svg' && colP2.imgs.find(x => x.id === 'gold').src === 'icons/emoji/x-color-gold.svg' && colP2Active.action === 'play-word' && colP2Active.id === 'gray' && colP2.sceneH <= 1080 && colP2.cardH > 300, JSON.stringify({ colP2, colP2Active }));
await shot(page, '25b-colors-page2-1920');

// 听 gray：f_zh_gray → f_word_gray × 2
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
const grayDone = await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="gray"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const graySeq = await page.evaluate(() => window.__played.slice());
check('第 2 页灰色 gray 按 OK 按「中文 → 英文 → 英文」朗读：f_zh_gray → f_word_gray × 2', grayDone && graySeq.join(',') === 'f_zh_gray.mp3,f_word_gray.mp3,f_word_gray.mp3', JSON.stringify({ grayDone, graySeq }));

// 点「◀ 上一页」回第 1 页，听 orange：中文用专属 f_zh_orange-color.mp3（不串水果的“橙子”）
await page.locator('.word-pager [data-action="word-page"][data-dir="-1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('.word-card').length === 10, null, { timeout: 4000 }).catch(() => {});
await sleep(250);
const colBack = await page.evaluate(() => ({ pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.id, focusAction: document.activeElement?.dataset?.action, pill: document.querySelector('[data-wc-pill]')?.textContent }));
check('从颜色第 2 页点「◀ 上一页」回到第 1 页：翻页条“第 1 / 2 页 · 第 1–10 个词”，焦点自动落在第一个未听色 red，顶部“已听 1 / 12”', colBack.pager === '第 1 / 2 页 · 第 1–10 个词' && colBack.focus === 'red' && colBack.focusAction === 'play-word' && /已听\s*1\s*\/\s*12/.test(colBack.pill), JSON.stringify(colBack));
await page.locator('.word-card[data-id="orange"]').focus();
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await sleep(170);
const orangePlay = await page.evaluate(() => { const c = document.querySelector('.word-card[data-id="orange"]'); return { playing: c?.classList.contains('is-playing'), state: c?.querySelector('.word-state')?.textContent, zh: c?.querySelector('.word-zh')?.textContent, pill: document.querySelector('[data-wc-pill]')?.textContent }; });
const pOrange = await playerInfo(page);
check('橙色 orange 卡片中文为“橙色”，按 OK 先播专属中文释义 f_zh_orange-color.mp3（不是水果的 f_zh_orange.mp3），卡片显示“正在读：橙色 → orange”，顶部“已听 2 / 12”', orangePlay.zh === '橙色' && pOrange.file === 'f_zh_orange-color.mp3' && orangePlay.playing === true && orangePlay.state.includes('正在读：橙色 → orange') && /已听\s*2\s*\/\s*12/.test(orangePlay.pill), JSON.stringify({ orangePlay, pOrange }));
const orangeDone = await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="orange"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const orangeSeq = await page.evaluate(() => window.__played.slice());
check('橙色 orange 完整朗读顺序为 f_zh_orange-color → f_word_orange × 2', orangeDone && orangeSeq.join(',') === 'f_zh_orange-color.mp3,f_word_orange.mp3,f_word_orange.mp3', JSON.stringify({ orangeDone, orangeSeq }));

// 颜色小测：12 词随机抽 10 题，全对 → 10 / 10、10 颗星
await page.locator('[data-action="start-wordquiz"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.quiz-screen', { timeout: 4000 });
await page.waitForSelector('.wq-opt', { timeout: 4000 });
await sleep(300);
const cq0 = await page.evaluate(() => ({
  url: location.hash,
  dots: document.querySelectorAll('.qp-dot').length,
  count: document.querySelector('.qp-count')?.textContent,
  chip: document.querySelector('.quiz-progress .chip')?.textContent,
  opts: document.querySelectorAll('.wq-opt').length,
  en: document.querySelector('.quiz-q .qq-en')?.textContent,
  hasZh: Boolean(document.querySelector('.quiz-q .qq-zh')),
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('颜色小测每轮 10 题（从 12 色随机抽 10 题不重复）：10 个进度点、“第 1 / 10 题”、三选一，答题前只显示英文不露中文', cq0.url === '#/wordquiz/colors' && cq0.dots === 10 && cq0.count.includes('第 1 / 10 题') && cq0.opts === 3 && cq0.hasZh === false && Boolean(colorsCat.words.find(w => w.en === cq0.en)) && cq0.sceneH <= 1080, JSON.stringify(cq0));
await shot(page, '25c-colors-quiz-1920');
let cqLog = [];
let cqAllOk = true;
for (let qi = 0; qi < 10; qi += 1) {
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 10 题`), qi, { timeout: 5000 });
  await page.waitForSelector('.wq-opt', { timeout: 3000 });
  await sleep(130);
  const st = await page.evaluate(() => ({
    en: document.querySelector('.quiz-q .qq-en')?.textContent,
    hasZh: Boolean(document.querySelector('.quiz-q .qq-zh')),
    opts: document.querySelectorAll('.wq-opt').length,
    ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
    optImgs: Array.from(document.querySelectorAll('.wq-opt .wq-emoji img.em-img')).map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })),
    animNone: Array.from(document.querySelectorAll('.wq-opt .wq-emoji')).every(e => getComputedStyle(e).animationName === 'none') && document.querySelectorAll('.wq-opt .wq-emoji[class*="anim-"]').length === 0,
  }));
  const w = colorsCat.words.find(x => x.en === st.en);
  const idsOk = Boolean(w) && st.opts === 3 && new Set(st.ids).size === 3 && st.ids.includes(w.id) && st.ids.every(id => colorsCat.words.some(x => x.id === id));
  const imgsOk = st.optImgs.length === 3 && st.optImgs.every(i => i.ok && /^icons\/emoji\/[^/]+\.svg$/.test(i.src));
  if (!idsOk || !imgsOk || st.hasZh || !st.animNone) cqAllOk = false;
  cqLog.push({ en: st.en, ok: idsOk && imgsOk && !st.hasZh && st.animNone });
  await page.locator(`.wq-opt[data-id="${w.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback.ok', { timeout: 3000 });
  await page.keyboard.press('Enter');
}
check('颜色小测 10 题每题 3 张选项图全部静止（animationName none、无 anim-* 类），同时图片均成功加载', cqAllOk && cqLog.length === 10, JSON.stringify(cqLog));
await page.waitForSelector('.result-screen', { timeout: 5000 });
await sleep(350);
const cqRes = await page.evaluate(() => ({
  url: location.hash,
  title: document.querySelector('.result-title')?.textContent,
  sub: document.querySelector('.result-sub')?.innerText.replace(/\s+/g, ' ').trim(),
  score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(),
  starsOn: document.querySelectorAll('.result-star.on').length,
  starsAll: document.querySelectorAll('.result-star').length,
  active: document.activeElement?.dataset?.action,
  activeId: document.activeElement?.dataset?.id,
  activeText: document.activeElement?.innerText.replace(/\s+/g, ' ').trim(),
  next: document.querySelector('.result-next')?.textContent,
  homeBtn: Boolean(document.querySelector('.result-actions [data-action="home"]')),
  rows: document.querySelectorAll('.result-actions-wq .result-actions-row').length,
  missing: /undefined|NaN/.test(document.querySelector('.result-card')?.innerText || ''),
}));
check('颜色小测 10 道题为 12 色中随机抽出的 10 个不同单词，每题 3 个选项均为同类颜色且大图加载成功、答题前不露中文', cqLog.length === 10 && new Set(cqLog.map(x => x.en)).size === 10 && cqLog.every(x => x.ok) && cqLog.every(x => colorsCat.words.some(w => w.en === x.en)), JSON.stringify({ distinct: new Set(cqLog.map(x => x.en)).size, words: cqLog.map(x => x.en), allOk: cqAllOk }));
check('颜色小测 10 题全对：成绩页「全对！听力小达人！」答对 10 / 10、点亮 10 颗星（共 10 颗）、新纪录', cqRes.url === '#/wordresult/colors' && cqRes.title === '全对！听力小达人！' && cqRes.sub.includes('颜色') && cqRes.score.includes('答对 10 / 10') && cqRes.score.includes('新纪录') && cqRes.starsOn === 10 && cqRes.starsAll === 10 && !cqRes.missing, JSON.stringify(cqRes));
check('颜色成绩页默认焦点在「下一类：🔢 数字 Numbers →」，第二行两行按钮结构保留「🏠 返回主页」', cqRes.active === 'open-wordcat' && cqRes.activeId === 'numbers' && cqRes.activeText.includes('下一类') && cqRes.activeText.includes('数字') && cqRes.next.includes('共 50 个词') && cqRes.homeBtn && cqRes.rows === 2, JSON.stringify({ active: cqRes.active, id: cqRes.activeId, t: cqRes.activeText, next: cqRes.next, rows: cqRes.rows }));
await shot(page, '25d-colors-result-1920');
check('颜色小测成绩写入存档（colors: bestStars=10 / attempts=1 / total=10 / seen=[gray, orange]）', await page.evaluate(k => { const c = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.colors; return c?.bestStars === 10 && c?.attempts === 1 && c?.total === 10 && c?.seen?.length === 2 && c.seen.includes('gray') && c.seen.includes('orange'); }, KEY));
await page.evaluate(() => { location.hash = '#/words'; });
await page.waitForSelector('.words-screen', { timeout: 4000 });
await sleep(350);
const wordsCol = await page.evaluate(() => ({
  colors: document.querySelector('.cat-card[data-id="colors"]')?.innerText.replace(/\s+/g, ' ').trim(),
  colorsBar: document.querySelector('.cat-card[data-id="colors"] .ch-bar i')?.getAttribute('style'),
  colorsDesc: document.querySelector('.cat-card[data-id="colors"] .cc-desc')?.textContent.trim(),
  topPill: document.querySelector('.top-pills .pill')?.textContent,
}));
check('单词书颜色卡同步：“12 个常用词 · 先中文后英文”、已听 2 / 12、⭐ 小测最好 10 / 10、进度条 17%，顶部“已听 6 / 362”（动物 4 + 颜色 2）', wordsCol.colorsDesc === '12 个常用词 · 先中文后英文' && wordsCol.colors.includes('已听 2 / 12') && wordsCol.colors.includes('⭐ 小测最好 10 / 10') && wordsCol.colorsBar === 'width:17%' && /已听\s*6\s*\/\s*362/.test(wordsCol.topPill), JSON.stringify(wordsCol));

/* ---------- v3.7.0：水果 50 + 身体 50 改用实物照片（icons/emoji/p-*.webp，400×400） ---------- */
const fnd = await (await fetch(BASE + 'data/foundations.json')).json();
const photoMapSrc = await (await fetch(BASE + 'data/emoji-map.js')).text();
const photoMap = JSON.parse(photoMapSrc.match(/window\.STARBUD_EMOJI = (\{[\s\S]*\});/)[1]);
const fruitWords = fnd.categories.find(c => c.id === 'fruits').words;
const bodyWords = fnd.categories.find(c => c.id === 'body').words;
const photoKeys = [...fruitWords.map(w => ({ w: w.id, key: w.emoji, want: 'p:fruit-' + w.id.replace(/ /g, '') })), ...bodyWords.map(w => ({ w: w.id, key: w.emoji, want: 'p:body-' + w.id.replace(/ /g, '') }))];
const photoKeyBad = photoKeys.filter(x => x.key !== x.want || !/^p-(fruit|body)-[a-z]+\.webp$/.test(photoMap[x.key] || ''));
const photoFiles = [...new Set(photoKeys.map(x => photoMap[x.want]))];
const allOldGone = [...fruitWords, ...bodyWords].every(w => !/^x:/.test(w.emoji)) && !Object.keys(photoMap).some(k => /^x:(fruit|body)-/.test(k));
const photoLoad = await page.evaluate(async (files) => {
  const bad = []; const dims = {}; let bytes = 0;
  await Promise.all(files.map(async (f) => {
    const url = 'icons/emoji/' + f;
    try {
      const res = await fetch(url); const buf = await res.arrayBuffer(); bytes += buf.byteLength;
      const head = new Uint8Array(buf.slice(0, 12));
      const riff = String.fromCharCode(...head.slice(0, 4)) === 'RIFF' && String.fromCharCode(...head.slice(8, 12)) === 'WEBP';
      const ok = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => resolve({ w: 0, h: 0 }); i.src = url; });
      dims[f] = ok.w + 'x' + ok.h;
      if (!res.ok || res.headers.get('content-type') !== 'image/webp' || !riff || buf.byteLength < 1500 || ok.w !== 400 || ok.h !== 400) bad.push({ f, status: res.status, type: res.headers.get('content-type'), riff, bytes: buf.byteLength, dims: dims[f] });
    } catch (e) { bad.push({ f, err: String(e) }); }
  }));
  return { count: files.length, bad, bytes, dimsSample: { 'p-fruit-loquat.webp': dims['p-fruit-loquat.webp'], 'p-body-eyebrow.webp': dims['p-body-eyebrow.webp'], 'p-fruit-watermelon.webp': dims['p-fruit-watermelon.webp'] } };
}, photoFiles);
check('v3.7.0 水果 50 + 身体 50 词全部改为实物照片：「水果」「身体」两类 foundations.json 的 emoji 键均为 p:fruit-<slug> / p:body-<slug>（50 + 50），emoji-map.js 中一一对应 p-*.webp 文件，旧 x:fruit-* / x:body-* 键已清除', photoKeys.length === 100 && photoKeyBad.length === 0 && photoFiles.length === 100 && allOldGone && photoFiles.every(f => /^p-(fruit|body)-[a-z]+\.webp$/.test(f)), JSON.stringify({ keys: photoKeys.length, files: photoFiles.length, bad: photoKeyBad.slice(0, 5), allOldGone }));
check('v3.7.0 实物照片资源：100 张 p-*.webp 均可访问、content-type=image/webp、RIFF/WEBP 文件头合法、每张 400×400、单张 ≥1.5 KB，全部合计 ≤ 2 MB（离线随预缓存下载）', photoLoad.count === 100 && photoLoad.bad.length === 0 && photoLoad.bytes > 500000 && photoLoad.bytes <= 2000000 && photoLoad.dimsSample['p-fruit-loquat.webp'] === '400x400' && photoLoad.dimsSample['p-body-eyebrow.webp'] === '400x400', JSON.stringify({ count: photoLoad.count, bad: photoLoad.bad.slice(0, 5), bytes: photoLoad.bytes, sample: photoLoad.dimsSample }));

/* ---------- Service Worker 离线缓存（v3.9.0：1864 项 = 1390 项英语资源 + 474 项数学乐园 math/：1 页面 + 13 脚本 + 2 样式 + 445 语音 + 1 视频 + 12 图片） ---------- */
const swSource = await (await fetch(BASE + 'sw.js')).text();
const swCode = swSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
check("v3.10.1 Service Worker：缓存名升级为 v3.10.1（旧缓存自动清理），保留 v3.5.1 性能优化（精确 URL 匹配不再用 ignoreSearch、小文件常驻 SW 内存 memCache + Response.clone、复用 cache 句柄），并新增 math/ 目录离线回退与 mp4 / 3D 大脚本不进内存缓存", swSource.includes("SW_VERSION = 'v3.10.1-2026-12-27'") && !swCode.includes('ignoreSearch') && swCode.includes('const memCache = new Map()') && swCode.includes('memCache.set(req.url') && swCode.includes('cached.clone()') && swCode.includes('const openCache =') && swCode.includes('math/index.html') && /\.\(mp3\|mp4\)/.test(swCode) && swCode.includes('owl-model-data') && swCode.includes('if (fresh && fresh.ok) return fresh'), JSON.stringify({ noIgnoreSearch: !swCode.includes('ignoreSearch'), hasMem: swCode.includes('const memCache = new Map()'), mathFallback: swCode.includes('math/index.html') }));
const swControlled = await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 12000 }).then(() => true).catch(() => false);
await sleep(800);
const swInfo = await page.evaluate(async (base) => {
  const keys = (await caches.keys()).filter(k => k.startsWith('starbud-en-tv-'));
  let pick = null; let best = 0;
  for (const k of keys) { const c = await caches.open(k); const n = (await c.keys()).length; if (n > best) { best = n; pick = k; } }
  const cache = await caches.open(pick || 'none');
  const reqs = await cache.keys();
  const urls = reqs.map(r => r.url);
  return {
    controlled: Boolean(navigator.serviceWorker.controller), keys, pick, count: reqs.length,
    m4a: urls.filter(u => u.endsWith('.m4a')).length, mp3: urls.filter(u => u.endsWith('.mp3')).length,
    zhMp3: urls.filter(u => /f_zh_[^/]+\.mp3$/.test(u)).length,
    enMp3: urls.filter(u => /f_(letter|word)_[^/]+\.mp3$/.test(u)).length,
    hasFoundations: urls.some(u => u.endsWith('data/foundations.json')),
    hasLetterA: urls.some(u => u.endsWith('f_letter_a.mp3')),
    hasWordApple: urls.some(u => u.endsWith('f_word_apple.mp3')),
    hasZhApple: urls.some(u => u.endsWith('f_zh_apple.mp3')),
    hasZhCat: urls.some(u => u.endsWith('f_zh_cat.mp3')),
    hasZhWatermelon: urls.some(u => u.endsWith('f_zh_watermelon.mp3')),
    svgEmoji: urls.filter(u => u.includes('/icons/emoji/') && u.endsWith('.svg')).length,
    hasEmojiMap: urls.some(u => u.endsWith('data/emoji-map.js')),
    hasEmojiApple: urls.some(u => u.endsWith('icons/emoji/1f34e.svg')),
    qZhMp3: urls.filter(u => /\/q_zh_[^/]+\.mp3$/.test(u)).length,
    ansMp3: urls.filter(u => /\/qa_[^/]+\.mp3$/.test(u)).length,
    hasAnsHappy: urls.some(u => u.endsWith('/qa_happy.mp3')),
    hasAnsEcho: urls.some(u => u.endsWith('/qa_echo_valley.mp3')),
    hasPartyPopper: urls.some(u => u.endsWith('icons/emoji/1f389.svg')),
    hasQuizZh: urls.some(u => u.endsWith('data/quiz-zh.json')),
    hasQZhQ1: urls.some(u => u.endsWith('q_zh_l1_001_q1.mp3')),
    hasWordEleven: urls.some(u => u.endsWith('f_word_eleven.mp3')),
    mathCount: urls.filter(u => /\/math\//.test(u)).length,
    mathMp3: urls.filter(u => /\/math\/assets\/voice\/v\d+\.mp3$/.test(u)).length,
    mathJs: urls.filter(u => /\/math\/assets\/js\/[^/]+\.js$/.test(u)).length,
    mathCss: urls.filter(u => /\/math\/assets\/css\/[^/]+\.css$/.test(u)).length,
    mathImg: urls.filter(u => /\/math\/assets\/(img|cat)\/[^/]+\.(webp|jpg)$/.test(u)).length,
    hasMathIndex: urls.some(u => u.endsWith('/math/index.html')),
    hasMathDpad: urls.some(u => u.endsWith('/math/assets/js/11-tv-dpad.js')),
    hasMathThree: urls.some(u => u.endsWith('/math/assets/js/lib-three.min.js')),
    hasMathOwl: urls.some(u => u.endsWith('/math/assets/js/owl-model-data.js')),
    hasMathVoice1: urls.some(u => u.endsWith('/math/assets/voice/v001.mp3')),
    hasMathVoice445: urls.some(u => u.endsWith('/math/assets/voice/v445.mp3')),
    hasMathVideo: urls.some(u => u.endsWith('/math/assets/video/video-1.mp4')),
    hasMathCatBell: urls.some(u => u.endsWith('/math/assets/cat/acc-bell.webp')),
    hasZhEleven: urls.some(u => u.endsWith('f_zh_eleven.mp3')),
    hasZhDurian: urls.some(u => u.endsWith('f_zh_durian.mp3')),
    hasCustomNum11: urls.some(u => u.endsWith('icons/emoji/x-num-11.svg')),
    hasPhotoPear: urls.some(u => u.endsWith('icons/emoji/p-fruit-pear.webp')),
    hasPhotoHead: urls.some(u => u.endsWith('icons/emoji/p-body-head.webp')),
    hasCustomFriend: urls.some(u => u.endsWith('icons/emoji/x-people-friend.svg')),
    photoCount: urls.filter(u => u.includes('/icons/emoji/p-') && u.endsWith('.webp')).length,
    hasOldFruitBodySvg: urls.some(u => /\/icons\/emoji\/x-(fruit|body)-/.test(u)),
    hasZhOrange: urls.some(u => u.endsWith('/f_zh_orange.mp3')),
    hasZhOrangeColor: urls.some(u => u.endsWith('/f_zh_orange-color.mp3')),
    hasZhGray: urls.some(u => u.endsWith('/f_zh_gray.mp3')),
    hasWordGold: urls.some(u => u.endsWith('/f_word_gold.mp3')),
    hasZhGold: urls.some(u => u.endsWith('/f_zh_gold.mp3')),
    hasColorOrange: urls.some(u => u.endsWith('icons/emoji/1f7e0.svg')),
    hasColorBlack: urls.some(u => u.endsWith('icons/emoji/26ab.svg')),
    hasColorBrown: urls.some(u => u.endsWith('icons/emoji/1f7e4.svg')),
    hasCustomColorWhite: urls.some(u => u.endsWith('icons/emoji/x-color-white.svg')),
    hasCustomColorGray: urls.some(u => u.endsWith('icons/emoji/x-color-gray.svg')),
    hasCustomColorGold: urls.some(u => u.endsWith('icons/emoji/x-color-gold.svg')),
    hasFontRegular: urls.some(u => u.endsWith('fonts/ipa-regular.woff2')),
    hasFontBold: urls.some(u => u.endsWith('fonts/ipa-bold.woff2')),
    fonts: urls.filter(u => u.includes('/fonts/')).map(u => u.replace(/^.*\/fonts\//, '')),
    expected: (await (await fetch(base + 'precache.json')).json()).length,
  };
}, BASE);
console.log('SW:', JSON.stringify(swInfo));
check('Service Worker 已接管页面', swInfo.controlled === true && swControlled, JSON.stringify({ controlled: swInfo.controlled, swControlled }));
check('离线缓存升级为全部 1864 项（英语 1390 项：13 页面/数据 + 2 字体 + 955 音频（含 36 条答案语音 qa_*.mp3）+ 320 表情 SVG + 100 张照片；数学乐园 math/ 474 项：1 页面 + 13 脚本 + 2 样式 + 445 语音 + 1 视频 + 12 图片），仅保留 v3.10.1 缓存', swInfo.count === 1864 && swInfo.expected === 1864 && swInfo.hasFontRegular === true && swInfo.hasFontBold === true && swInfo.fonts.join(',') === 'ipa-regular.woff2,ipa-bold.woff2' && swInfo.mp3 === 1400 && swInfo.m4a === 0 && swInfo.enMp3 === 395 && swInfo.zhMp3 === 370 && swInfo.qZhMp3 === 46 && swInfo.ansMp3 === 36 && swInfo.svgEmoji === 320 && swInfo.photoCount === 100 && swInfo.hasPhotoPear === true && swInfo.hasPhotoHead === true && swInfo.hasOldFruitBodySvg === false && swInfo.hasEmojiMap === true && swInfo.hasEmojiApple === true && swInfo.hasQuizZh === true && swInfo.hasQZhQ1 === true && swInfo.mathCount === 474 && swInfo.mathMp3 === 445 && swInfo.mathJs === 13 && swInfo.mathCss === 2 && swInfo.mathImg === 12 && swInfo.hasMathIndex === true && swInfo.hasMathDpad === true && swInfo.hasMathThree === true && swInfo.hasMathOwl === true && swInfo.hasMathVoice1 === true && swInfo.hasMathVoice445 === true && swInfo.hasMathVideo === true && swInfo.hasMathCatBell === true && swInfo.keys.length === 1 && swInfo.keys[0] === 'starbud-en-tv-v3.10.1-2026-12-27', JSON.stringify({ count: swInfo.count, expected: swInfo.expected, mp3: swInfo.mp3, enMp3: swInfo.enMp3, zhMp3: swInfo.zhMp3, qZhMp3: swInfo.qZhMp3, ansMp3: swInfo.ansMp3, mathCount: swInfo.mathCount, mathMp3: swInfo.mathMp3, mathJs: swInfo.mathJs, mathImg: swInfo.mathImg, mathIdx: swInfo.hasMathIndex, dpad: swInfo.hasMathDpad, three: swInfo.hasMathThree, owl: swInfo.hasMathOwl, keys: swInfo.keys }));
/* ---------- v3.8.0：故事答对英文朗读（36 条答案语音）+ 听读慢速 + 答对喝彩 ---------- */
const ansAnswers = [...new Set(lessons.flatMap(l => l.quiz.filter(q => q.type === 'image_choice').map(q => q.answer)))];
const ansLoad = await page.evaluate(async (list) => {
  const bad = []; let bytes = 0;
  await Promise.all(list.map(async (ans) => {
    const url = 'audio/qa_' + ans + '.mp3';
    try {
      const res = await fetch(url); const buf = await res.arrayBuffer(); bytes += buf.byteLength;
      const head = new Uint8Array(buf.slice(0, 3));
      const id3 = String.fromCharCode(...head) === 'ID3';
      const frame = head[0] === 0xFF && (head[1] & 0xE0) === 0xE0;
      if (!res.ok || res.headers.get('content-type') !== 'audio/mpeg' || !(id3 || frame) || buf.byteLength < 4000) bad.push({ ans, status: res.status, type: res.headers.get('content-type'), bytes: buf.byteLength });
    } catch (e) { bad.push({ ans, err: String(e) }); }
  }));
  return { count: list.length, bad, bytes };
}, ansAnswers);
check('v3.8.0 故事练习答案英文语音：36 个看图选一选答案各有 audio/qa_<answer>.mp3（含连写 echo_valley），全部可访问、content-type=audio/mpeg、MP3 帧头合法、单条 ≥ 4 KB，合计约 0.5 MB', ansAnswers.length === 36 && ansLoad.count === 36 && ansLoad.bad.length === 0 && ansLoad.bytes > 400000 && ansLoad.bytes <= 1500000, JSON.stringify({ n: ansAnswers.length, bad: ansLoad.bad.slice(0, 3), bytes: ansLoad.bytes }));
check('v3.8.0 离线缓存含 36 条答案语音与礼花筒图标：qa_happy.mp3 / qa_echo_valley.mp3 / icons/emoji/1f389.svg', swInfo.ansMp3 === 36 && swInfo.hasAnsHappy && swInfo.hasAnsEcho && swInfo.hasPartyPopper, JSON.stringify({ ansMp3: swInfo.ansMp3, happy: swInfo.hasAnsHappy, echo: swInfo.hasAnsEcho, popper: swInfo.hasPartyPopper }));
const v380Assets = { app: await (await fetch(BASE + 'app.js')).text(), css: await (await fetch(BASE + 'styles.css')).text() };
check('v3.8.0 实现要点：app.js 含 STORY_RATE = 0.8 并传给整篇朗读、playQuizAnswerAudio 播放 qa_ 答案语音、celebrate 礼花动画与 2300ms 自动移除、两处答对调用 celebrate；styles.css 含 .cheer-layer / .cheer-popper / .cheer-p / @keyframes cheerPop / cheerBurst 且 prefers-reduced-motion 下隐藏', /const STORY_RATE = 0\.8;/.test(v380Assets.app) && /, STORY_RATE\)/.test(v380Assets.app) && v380Assets.app.includes('playQuizAnswerAudio') && v380Assets.app.includes('qa_${question.answer}.mp3') && v380Assets.app.includes('setTimeout(() => layer.remove(), 2300)') && (v380Assets.app.match(/celebrate\(\)/g) || []).length >= 3 && ['.cheer-layer', '.cheer-popper', '.cheer-p', '@keyframes cheerPop', '@keyframes cheerBurst', '.cheer-layer { display: none; }'].every(s => v380Assets.css.includes(s)), JSON.stringify({ hasRate: v380Assets.app.includes('const STORY_RATE = 0.8;'), hasCss: v380Assets.css.includes('@keyframes cheerBurst') }));
check('离线缓存包含 foundations.json、395 条英文字母/单词音频、370 条中文释义音频（f_zh_*.mp3，含颜色 orange 专用的 f_zh_orange-color.mp3）、46 条故事题中文题干语音（q_zh_*.mp3）与新增词音频', swInfo.hasFoundations && swInfo.hasLetterA && swInfo.hasWordApple && swInfo.hasZhApple && swInfo.hasZhCat && swInfo.hasZhWatermelon && swInfo.hasQuizZh && swInfo.hasQZhQ1 && swInfo.qZhMp3 === 46 && swInfo.hasWordEleven && swInfo.hasZhEleven && swInfo.hasZhDurian, JSON.stringify({ hasFoundations: swInfo.hasFoundations, hasQuizZh: swInfo.hasQuizZh, hasQZhQ1: swInfo.hasQZhQ1, qZhMp3: swInfo.qZhMp3, hasWordEleven: swInfo.hasWordEleven, hasZhEleven: swInfo.hasZhEleven, hasZhDurian: swInfo.hasZhDurian }));
check('离线缓存包含自绘 SVG 图标（数字 11–50 号牌、人物 x-people-*、白灰金三色圆点）与水果/身体实物照片（p-fruit-pear.webp、p-body-head.webp 等 100 张 WebP）', swInfo.hasCustomNum11 && swInfo.hasCustomFriend && swInfo.hasPhotoPear && swInfo.hasPhotoHead && swInfo.hasCustomColorWhite && swInfo.hasCustomColorGray && swInfo.hasCustomColorGold, JSON.stringify({ num11: swInfo.hasCustomNum11, pear: swInfo.hasPhotoPear, friend: swInfo.hasCustomFriend, head: swInfo.hasPhotoHead, white: swInfo.hasCustomColorWhite, gray: swInfo.hasCustomColorGray, gold: swInfo.hasCustomColorGold }));
check('离线缓存包含新增 6 个颜色词的音频与图标（orange-color 中文释义与水果橙子并存；black / white / brown / gray / gold 音频；橙黑白棕 Twemoji 圆点）', swInfo.hasZhOrange && swInfo.hasZhOrangeColor && swInfo.hasZhGray && swInfo.hasWordGold && swInfo.hasZhGold && swInfo.hasColorOrange && swInfo.hasColorBlack && swInfo.hasColorBrown, JSON.stringify({ zhOrange: swInfo.hasZhOrange, zhOrangeColor: swInfo.hasZhOrangeColor, zhGray: swInfo.hasZhGray, wordGold: swInfo.hasWordGold, zhGold: swInfo.hasZhGold, cOrange: swInfo.hasColorOrange, cBlack: swInfo.hasColorBlack, cBrown: swInfo.hasColorBrown }));

/* ---------- v3.6.0：美式音标（IPA）数据与渲染 ---------- */
const ipaMapJson = await (await fetch(BASE + 'scripts/ipa-map.json')).json();
const ipaAll = [...fnd.letters.map(l => ({ w: l.word, ipa: l.ipa })), ...fnd.categories.flatMap(c => c.words.map(w => ({ w: w.en, ipa: w.ipa })))];
const ipaRe = /^[a-zæɑɔəɚɝɛɪʊʌʃʒθðŋɡˈˌ ]+$/;
const ipaBad = ipaAll.filter(x => !x.ipa || !ipaRe.test(x.ipa) || x.ipa.split(' ').some(t => (t.match(/ˈ/g) || []).length > 1 || (t.match(/ˌ/g) || []).length > 1));
const ipaTbl = Object.fromEntries(ipaAll.map(x => [x.w, x.ipa]));
const ipaJsonKeys = Object.keys(ipaMapJson);
check('v3.6.0 音标数据：foundations.json version 3，26 个字母例词 + 362 个单词共 388 条全部带美式音标（对应 ipa-map.json 的 369 个不重复词并逐条一致），每个单词（含缩写 UFO 的单字母）至多一个主重音 ˈ 与一个次重音 ˌ 且整条音标至少标一处重音，字符全部属于 IPA 音标集', fnd.version === 3 && ipaAll.length === 388 && ipaBad.length === 0 && ipaJsonKeys.length === 369 && ipaAll.every(x => ipaMapJson[x.w] === x.ipa) && ipaTbl.monkey === 'ˈmʌŋki' && ipaTbl.cat === 'ˈkæt' && ipaTbl.apple === 'ˈæpəl' && ipaTbl.orange === 'ˈɔrɪndʒ' && ipaTbl.thirteen === 'ˌθɝˈtin' && ipaTbl.kangaroo === 'ˌkæŋɡəˈru' && ipaTbl['ice cream'] === 'ˈaɪs ˈkrim' && ipaTbl['twenty-one'] === 'ˈtwɛnti ˈwʌn' && ipaTbl['twenty-six'] === 'ˈtwɛnti ˈsɪks' && ipaTbl['high-speed train'] === 'ˈhaɪ ˈspid ˈtreɪn' && ipaTbl.UFO === 'ˌju ɛf ˈoʊ', JSON.stringify({ version: fnd.version, total: ipaAll.length, bad: ipaBad.slice(0, 3), sample: { monkey: ipaTbl.monkey, thirteen: ipaTbl.thirteen, kangaroo: ipaTbl.kangaroo } }));
const ipaAssets = { app: await (await fetch(BASE + 'app.js')).text(), css: await (await fetch(BASE + 'styles.css')).text() };
check('v3.6.0 音标渲染：app.js 中字母页 .le-ipa 位于 .le-word 与 .le-zh 之间、单词卡 .word-ipa 位于 .word-en 与 .word-zh 之间，均按 word.ipa / letter.ipa 输出 /…/；styles.css 含 .word-ipa（21px 单行药丸）与 .le-ipa（40px 单行）规则', ipaAssets.app.includes('class="word-ipa"') && ipaAssets.app.includes('class="le-ipa"') && ipaAssets.app.includes('word.ipa ?') && ipaAssets.app.includes('letter.ipa ?') && ipaAssets.app.indexOf('class="word-en"') < ipaAssets.app.indexOf('class="word-ipa"') && ipaAssets.app.indexOf('class="word-ipa"') < ipaAssets.app.indexOf('class="word-zh"') && ipaAssets.app.indexOf('class="le-word"') < ipaAssets.app.indexOf('class="le-ipa"') && ipaAssets.app.indexOf('class="le-ipa"') < ipaAssets.app.indexOf('class="le-zh"') && /\.word-ipa \{[^}]*font-size: 21px[^}]*white-space: nowrap/.test(ipaAssets.css) && /\.le-ipa > span \{[^}]*font-size: 40px[^}]*white-space: nowrap/.test(ipaAssets.css), JSON.stringify({ appHint: ipaAssets.app.includes('class="word-ipa"') && ipaAssets.app.includes('class="le-ipa"'), cssHint: ipaAssets.css.includes('.word-ipa') && ipaAssets.css.includes('.le-ipa') }));

/* ---------- v3.6.1：音标内嵌字体（小米电视 WebView 66 缺 ɪ ʌ ə ɛ ɔ ˈ ˌ 等字形） ---------- */
const fontRegRes = await fetch(BASE + 'fonts/ipa-regular.woff2');
const fontBoldRes = await fetch(BASE + 'fonts/ipa-bold.woff2');
const fontRegBuf = fontRegRes.ok ? Buffer.from(await fontRegRes.arrayBuffer()) : Buffer.alloc(0);
const fontBoldBuf = fontBoldRes.ok ? Buffer.from(await fontBoldRes.arrayBuffer()) : Buffer.alloc(0);
const isWoff2 = (buf) => buf.length > 100 && buf.slice(0, 4).toString('latin1') === 'wOF2';
const ipaFontAssets = { reg: { ok: fontRegRes.ok, type: fontRegRes.headers.get('content-type'), size: fontRegBuf.length, woff2: isWoff2(fontRegBuf) }, bold: { ok: fontBoldRes.ok, type: fontBoldRes.headers.get('content-type'), size: fontBoldBuf.length, woff2: isWoff2(fontBoldBuf) }, ofl: (await fetch(BASE + 'fonts/OFL.txt')).status };
check('v3.6.1 内嵌音标字体文件：fonts/ipa-regular.woff2 与 fonts/ipa-bold.woff2 均可访问、为合法 WOFF2（wOF2 魔数）、每个 4–20KB（Noto Sans 子集，仅音标字符+字母+斜杠），fonts/OFL.txt 许可文件存在（200）', ipaFontAssets.reg.ok && ipaFontAssets.bold.ok && ipaFontAssets.reg.woff2 && ipaFontAssets.bold.woff2 && ipaFontAssets.reg.size >= 4000 && ipaFontAssets.reg.size <= 20480 && ipaFontAssets.bold.size >= 4000 && ipaFontAssets.bold.size <= 20480 && ipaFontAssets.ofl === 200, JSON.stringify(ipaFontAssets));
check('v3.6.1 内嵌音标字体样式：styles.css 在文件顶部声明 @font-face "Xiaojiu IPA"（400 用 ipa-regular.woff2、700 用 ipa-bold.woff2，format("woff2")，font-display: block），且 .word-ipa 与 .le-ipa > span 的 font-family 都以 "Xiaojiu IPA" 开头（其余文字仍用系统字体）', ipaAssets.css.includes('@font-face') && ipaAssets.css.includes('font-family: "Xiaojiu IPA";') && ipaAssets.css.includes('url("fonts/ipa-regular.woff2") format("woff2")') && ipaAssets.css.includes('url("fonts/ipa-bold.woff2") format("woff2")') && ipaAssets.css.includes('font-display: block') && /\.word-ipa \{[^}]*font-family: "Xiaojiu IPA", "Helvetica Neue"/.test(ipaAssets.css) && /\.le-ipa > span \{[^}]*font-family: "Xiaojiu IPA", "Helvetica Neue"/.test(ipaAssets.css) && /\.word-ipa \{[^}]*font-size: 21px[^}]*white-space: nowrap/.test(ipaAssets.css) && /@font-face \{\s*font-family: "Xiaojiu IPA";\s*src: url\("fonts\/ipa-regular\.woff2"\)/.test(ipaAssets.css), JSON.stringify({ face: ipaAssets.css.includes('"Xiaojiu IPA"'), reg: ipaAssets.css.includes('ipa-regular.woff2'), bold: ipaAssets.css.includes('ipa-bold.woff2'), word: /\.word-ipa \{[^}]*"Xiaojiu IPA"/.test(ipaAssets.css), le: /\.le-ipa > span \{[^}]*"Xiaojiu IPA"/.test(ipaAssets.css) }));
const ipaFontRuntime = await page.evaluate(async () => {
  try { await document.fonts.load('700 21px "Xiaojiu IPA"', 'ˈmʌŋki ˌθɝˈtin ɪ ə ʌ ɛ ɔ ʊ ʒ'); await document.fonts.load('400 21px "Xiaojiu IPA"', 'abcdefghijklmnopqrstuvwxyz/'); } catch (e) {}
  const faces = [];
  document.fonts.forEach(f => { if (String(f.family).replace(/["']/g, '') === 'Xiaojiu IPA') faces.push({ weight: f.weight, status: f.status }); });
  let w = 0;
  try { const c = document.createElement('canvas').getContext('2d'); c.font = '700 40px "Xiaojiu IPA", monospace'; w = c.measureText('ˈmʌŋki').width; } catch (e) {}
  return { checkBold: document.fonts.check('700 21px "Xiaojiu IPA"'), checkReg: document.fonts.check('400 21px "Xiaojiu IPA"'), faces, w: Math.round(w * 10) / 10 };
});
check('v3.6.1 内嵌音标字体在页面内加载成功：document.fonts 中 "Xiaojiu IPA" 的 400 与 700 两套字体均为 loaded，700 号可测量 /ˈmʌŋki/ 宽度（> 40px），页面字体栈不再依赖电视系统字体是否覆盖 IPA 字形', ipaFontRuntime.checkBold === true && ipaFontRuntime.checkReg === true && ipaFontRuntime.faces.length === 2 && ipaFontRuntime.faces.every(f => f.status === 'loaded') && ipaFontRuntime.w > 40, JSON.stringify(ipaFontRuntime));

await context.setOffline(true);
await page.goto(BASE + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.lobby-screen', { timeout: 6000 }).catch(() => {});
await sleep(350);
const offlineHome = await page.evaluate(() => ({ lobby: Boolean(document.querySelector('.lobby-screen')), cards: document.querySelectorAll('.chapter-card').length, ctaId: document.querySelector('.cta')?.dataset.id }));
check('断网后刷新仍能打开首页大厅（4 张章节卡）', offlineHome.lobby && offlineHome.cards === 4 && offlineHome.ctaId === 'c', JSON.stringify(offlineHome));

/* ---------- v3.9.0 断网：内置数学乐园 math/ 子页面可离线打开，遥控方向键可用 ---------- */
await page.goto(BASE + 'math/index.html', { waitUntil: 'load' });
await page.waitForSelector('#homeView .card', { timeout: 8000 }).catch(() => {});
await sleep(700);
const offlineMath = await page.evaluate(() => ({
  path: location.pathname, title: document.title,
  cards: document.querySelectorAll('#gameGrid .card').length, logic: document.querySelectorAll('#logicGrid .card').length,
  nav: ['tvBack', 'tvHome', 'tvExit'].map(id => document.getElementById(id)?.textContent.trim()),
  dpad: Boolean(document.querySelector('script[src*="11-tv-dpad.js"]')),
  debug: document.body.innerHTML.includes('星星人视频'), wechat: document.body.innerHTML.includes('微信'),
  sub: document.getElementById('tvSubtitle') ? 'ok' : '',
}));
check('断网状态下内置数学乐园可完整打开（math/index.html，来自预缓存）：8 个主游戏 + 4 个逻辑游戏、顶部“返回 / 主页 / 英语乐园 →”三个按钮、无调试字样与微信文案', /\/math\/index\.html$/.test(offlineMath.path) && /小九数学乐园/.test(offlineMath.title) && offlineMath.cards === 8 && offlineMath.logic === 4 && offlineMath.nav.join('|') === '← 返回|⌂ 主页|英语乐园 →' && offlineMath.dpad && offlineMath.debug === false && offlineMath.wechat === false, JSON.stringify(offlineMath));
await page.keyboard.press('ArrowRight');
await sleep(280);
const offlineMathFocus = await page.evaluate(() => ({ id: document.activeElement?.id, ring: document.querySelectorAll('.tv-focus').length }));
check('断网状态下数学乐园遥控方向键可用：首次按下高亮“今日小任务”（.tv-focus 1 个）', offlineMathFocus.id === 'taskBtn' && offlineMathFocus.ring === 1, JSON.stringify(offlineMathFocus));
await page.keyboard.press('Enter');
await sleep(900);
const offlineMathGame = await page.evaluate(() => ({ shown: getComputedStyle(document.getElementById('gameView')).display !== 'none', home: getComputedStyle(document.getElementById('homeView')).display === 'none', title: document.getElementById('gameTitle')?.textContent || '', prompt: document.getElementById('promptText')?.textContent.trim().slice(0, 30) || '' }));
check('断网状态下数学乐园按 OK 进入凑十法闯关：游戏页切换成功并显示题干', offlineMathGame.shown && offlineMathGame.home && offlineMathGame.title === '凑十法闯关' && offlineMathGame.prompt.includes('等于几'), JSON.stringify(offlineMathGame));
await page.goto(BASE + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.lobby-screen', { timeout: 8000 }).catch(() => {});
await sleep(300);
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/letter/a'; });
await page.waitForSelector('.letter-screen', { timeout: 5000 }).catch(() => {});
const offlinePop = await page.waitForSelector('.le-pic.pop', { timeout: 7000 }).then(() => true).catch(() => false);
const offlineSeq = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 7000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
const offlineSeenOff = await page.waitForFunction(() => !document.querySelector('.letter-glyph')?.classList.contains('speaking'), null, { timeout: 12000 }).then(() => true).catch(() => false);
const offlineLetter = await page.evaluate(() => ({ letter: document.querySelector('.lg-upper')?.textContent, word: document.querySelector('.le-word')?.textContent, ipa: document.querySelector('.le-ipa')?.textContent, zh: document.querySelector('.le-zh')?.textContent, toast: document.getElementById('toast')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show') }));
check('断网状态下字母页仍可完整播放「字母名 → 例词 apple → 中文 苹果」（离线缓存），例词音标 /ˈæpəl/ 正常显示（读音标不依赖网络）', offlineLetter.letter === 'A' && offlineLetter.word === 'apple' && offlineLetter.ipa === '/ˈæpəl/' && offlineLetter.zh === '苹果' && offlinePop === true && offlineSeenOff && !offlineLetter.toastShow && offlineSeq.join(',') === 'f_letter_a.mp3,f_word_apple.mp3,f_zh_apple.mp3', JSON.stringify({ offlineLetter, offlinePop, offlineSeq }));
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/wordcat/animals'; });
await page.waitForSelector('.wordcat-screen', { timeout: 5000 }).catch(() => {});
await sleep(350);
const offlineCat = await page.evaluate(() => ({
  cards: document.querySelectorAll('.word-card').length, seen: document.querySelectorAll('.word-card.seen').length,
  focus: document.activeElement?.dataset?.id,
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
}));
await page.keyboard.press('Enter');
const offlineWordSeq = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 8000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
check('断网状态下单词分类页仍可打开（第 1 页 10 个词、5 页翻页条、已听标记保留 3 个）', offlineCat.cards === 10 && offlineCat.seen === 3 && offlineCat.pager === '第 1 / 5 页 · 第 1–10 个词' && offlineCat.en.join(',') === 'cat,dog,pig,duck,rabbit,elephant,lion,tiger,panda,monkey', JSON.stringify(offlineCat));
check('断网状态下单词卡仍按「中文 → 英文 → 英文」朗读（自动定位首个未听词 pig：f_zh_pig → f_word_pig × 2）', offlineCat.focus === 'pig' && offlineWordSeq.join(',') === 'f_zh_pig.mp3,f_word_pig.mp3,f_word_pig.mp3', JSON.stringify({ focus: offlineCat.focus, offlineWordSeq }));

// 断网进入“数字”类：第 1 页键帽表情 1️⃣…🔟；翻到第 2 页 eleven：自绘号牌 x-num-11.svg 与新增词发音都可离线使用
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/wordcat/numbers'; });
await page.waitForFunction(() => document.querySelector('.lesson-title h1')?.textContent.includes('数字'), null, { timeout: 5000 }).catch(() => {});
await page.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(350);
const offNum1 = await page.evaluate(() => ({
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
  focus: document.activeElement?.dataset?.id,
}));
check('断网状态下数字类第 1 页（one–ten）：键帽表情 1️⃣…🔟 全部由本地 SVG 渲染，焦点在 one', offNum1.en.join(',') === 'one,two,three,four,five,six,seven,eight,nine,ten' && offNum1.focus === 'one' && offNum1.imgs.length === 10 && offNum1.imgs.every(x => x.ok && /^icons\/emoji\/[0-9a-f-]+\.svg$/.test(x.src)) && offNum1.imgs.find(x => x.id === 'one').src === 'icons/emoji/31-20e3.svg' && offNum1.imgs.find(x => x.id === 'ten').src === 'icons/emoji/1f51f.svg', JSON.stringify({ en: offNum1.en, imgs: offNum1.imgs.slice(0, 2).concat(offNum1.imgs.slice(-1)) }));
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(300);
const offNum2 = await page.evaluate(() => ({
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
  focus: document.activeElement?.dataset?.id,
}));
check('断网状态下数字类翻到第 2 页（eleven–twenty）：11–20 号牌（x-num-11…20.svg）全部正常显示，焦点在 eleven', offNum2.pager === '第 2 / 5 页 · 第 11–20 个词' && offNum2.en.join(',') === 'eleven,twelve,thirteen,fourteen,fifteen,sixteen,seventeen,eighteen,nineteen,twenty' && offNum2.focus === 'eleven' && offNum2.imgs.length === 10 && offNum2.imgs.every(x => x.ok) && offNum2.imgs.every((x, i) => x.src === `icons/emoji/x-num-${11 + i}.svg`), JSON.stringify({ en: offNum2.en, imgs: offNum2.imgs.slice(0, 2) }));
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
const offNumSeq = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 9000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
check('断网状态下新增数字词 eleven 仍按「中文 十一 → 英文 eleven → 英文 eleven」朗读（f_zh_eleven → f_word_eleven × 2）', offNumSeq.join(',') === 'f_zh_eleven.mp3,f_word_eleven.mp3,f_word_eleven.mp3', JSON.stringify(offNumSeq));
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/quiz/l1_001'; });
await page.waitForSelector('.quiz-screen', { timeout: 5000 }).catch(() => {});
const offlineQZh = await page.waitForFunction(() => window.__played.includes('q_zh_l1_001_q1.mp3') && document.querySelector('.quiz-prompt .quiz-pic img.em-img')?.complete, null, { timeout: 8000 }).then(() => true).catch(() => false);
const offlinePrompt = await page.evaluate(() => {
  const pic = document.querySelector('.quiz-prompt .quiz-pic img.em-img');
  return {
    prompt: document.querySelector('.quiz-prompt .quiz-q')?.textContent.trim() || '',
    pic: pic?.getAttribute('src') || '', picW: pic?.naturalWidth || 0,
    opts: Array.from(document.querySelectorAll('.options-grid.text-only .opt-card .opt-text')).map(e => e.textContent.trim()).join(','),
    toast: document.getElementById('toast')?.classList.contains('show'),
  };
});
check('断网状态下句子故事看图选一选仍可用（中文题干“红色是哪个？”+ 红圆图 + 纯文字选项 + 中文题干语音 q_zh_l1_001_q1.mp3）', offlineQZh && offlinePrompt.prompt === '红色是哪个？' && offlinePrompt.pic === 'icons/emoji/1f534.svg' && offlinePrompt.picW > 0 && offlinePrompt.opts === 'Red,Blue,Green' && !offlinePrompt.toast, JSON.stringify({ offlineQZh, offlinePrompt }));
await context.setOffline(false);

/* ---------- v3.9.0：大厅第 4 张卡进入内置数学乐园 + 遥控作答 + 返回英语乐园 ---------- */
await page.goto(BASE + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.lobby-screen', { timeout: 8000 }).catch(() => {});
await sleep(350);
const mathCard = await page.evaluate(() => {
  const c = document.querySelector('.chapter-card[data-action="goto-math"]');
  if (!c) return null;
  return { text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 100), cls: c.className, emoji: c.querySelector('.ch-emoji')?.textContent || '' };
});
check('首页第 4 张章节卡“数学乐园”：第 4 站 · 动脑筋 / 12 个游戏 · 一年级数学 / 去玩数学 →', Boolean(mathCard) && mathCard.cls.includes('ch-math') && mathCard.text.includes('数学乐园') && mathCard.text.includes('第 4 站') && mathCard.text.includes('12 个游戏') && mathCard.text.includes('去玩数学'), JSON.stringify(mathCard));
await page.locator('.chapter-card[data-action="goto-math"]').click();
await page.waitForLoadState('load');
await page.waitForSelector('#homeView .card', { timeout: 9000 }).catch(() => {});
await sleep(700);
const mathIn = await page.evaluate(() => ({
  path: location.pathname, title: document.title,
  cards: document.querySelectorAll('#gameGrid .card').length, logic: document.querySelectorAll('#logicGrid .card').length,
  nav: ['tvBack', 'tvHome', 'tvExit'].map(id => document.getElementById(id)?.textContent.trim()),
  dpad: Boolean(document.querySelector('script[src*="11-tv-dpad.js"]')),
}));
check('点击数学乐园卡片进入 math/index.html：数学首页正常渲染（8 主游戏 + 4 逻辑游戏）并带“英语乐园 →”按钮', /\/math\/index\.html$/.test(mathIn.path) && /小九数学乐园/.test(mathIn.title) && mathIn.cards === 8 && mathIn.logic === 4 && mathIn.nav.join('|') === '← 返回|⌂ 主页|英语乐园 →' && mathIn.dpad, JSON.stringify(mathIn));
await shot(page, '21-math-home-1920');
await page.keyboard.press('ArrowRight');
await sleep(280);
const mathFocus1 = await page.evaluate(() => ({ id: document.activeElement?.id, ring: document.querySelectorAll('.tv-focus').length }));
check('数学乐园遥控：首次按方向键高亮“今日小任务”', mathFocus1.id === 'taskBtn' && mathFocus1.ring === 1, JSON.stringify(mathFocus1));
await shot(page, '22-math-focus-1920');
await page.keyboard.press('Enter');
await sleep(950);
const mathGame1 = await page.evaluate(() => ({ shown: getComputedStyle(document.getElementById('gameView')).display !== 'none', title: document.getElementById('gameTitle')?.textContent || '', prompt: document.getElementById('promptText')?.textContent.trim().slice(0, 30) || '' }));
check('数学乐园：按 OK 进入凑十法闯关，显示标题与题干', mathGame1.shown && mathGame1.title === '凑十法闯关' && mathGame1.prompt.includes('等于几'), JSON.stringify(mathGame1));
await shot(page, '23-math-game-1920');
// 遥控轻点圆片：方向键找到圆片 → OK 选中 → 向左找到十格框空位 → OK 放入
let ballPicked = false, cellPlaced = false;
for (let i = 0; i < 8 && !ballPicked; i++) {
  await page.keyboard.press(i === 0 ? 'ArrowRight' : 'ArrowRight');
  await sleep(180);
  const cur = await page.evaluate(() => document.activeElement?.hasAttribute?.('data-ball'));
  if (cur) ballPicked = true;
}
await page.keyboard.press('Enter');
await sleep(350);
const ballSel = await page.evaluate(() => document.querySelectorAll('[data-ball].selected').length);
for (let i = 0; i < 10 && !cellPlaced; i++) {
  await page.keyboard.press('ArrowLeft');
  await sleep(160);
  const isCell = await page.evaluate(() => /cell/.test(document.activeElement?.className || ''));
  if (isCell) {
    await page.keyboard.press('Enter');
    await sleep(400);
    cellPlaced = await page.evaluate(() => document.querySelectorAll('#frameWrap .cell:not(.empty)').length > 0);
  }
}
check('数学乐园遥控作答：方向键选中圆片并按 OK 轻点（selected）、再移到十格框空位按 OK 放入格子', ballPicked && ballSel >= 1 && cellPlaced, JSON.stringify({ ballPicked, ballSel, cellPlaced }));
await shot(page, '24-math-couten-1920');
await page.locator('#tvExit').click();
await page.waitForLoadState('load');
await page.waitForSelector('.lobby-screen', { timeout: 9000 }).catch(() => {});
await sleep(400);
const mathBack = await page.evaluate(() => ({ path: location.pathname, lobby: Boolean(document.querySelector('.lobby-screen')), cards: document.querySelectorAll('.chapter-card').length }));
check('数学乐园“英语乐园 →”按钮返回小九英语启蒙首页大厅（4 张章节卡）', !/math/.test(mathBack.path) && mathBack.lobby && mathBack.cards === 4, JSON.stringify(mathBack));
const mathAudio = await page.evaluate(async () => { const r = await fetch('math/assets/voice/v001.mp3'); const b = await r.arrayBuffer(); const h = new Uint8Array(b.slice(0, 3)); return { ok: r.ok, type: r.headers.get('content-type'), bytes: b.byteLength, mp3: String.fromCharCode(...h) === 'ID3' || (h[0] === 0xFF && (h[1] & 0xE0) === 0xE0) }; });
check('数学乐园本地语音可访问：math/assets/voice/v001.mp3（audio/mpeg、MP3 帧头合法、≥ 4 KB）', mathAudio.ok && mathAudio.type === 'audio/mpeg' && mathAudio.mp3 && mathAudio.bytes > 4000, JSON.stringify(mathAudio));
const mathSrc = { idx: await (await fetch(BASE + 'math/index.html')).text(), remote: await (await fetch(BASE + 'math/assets/js/10-tv-remote.js')).text(), voice: await (await fetch(BASE + 'math/assets/js/02-voice.js')).text(), dpad: await (await fetch(BASE + 'math/assets/js/11-tv-dpad.js')).text(), tvCss: await (await fetch(BASE + 'math/assets/css/tv-layout.css')).text(), couten: await (await fetch(BASE + 'math/assets/js/05-game-couten.js')).text() };
check('v3.9.0–v3.9.2 数学乐园修改要点：引入 11-tv-dpad.js、视口 width=1920（电视 960 CSS 像素视口下整页等比缩小）、去掉“星星人视频 v9”与微信字样、顶部新增“英语乐园 →”返回 ../index.html、语速 1.15→1.0、方向键脚本含 .tv-focus 与 pointerdown/pointerup 轻点', mathSrc.idx.includes('11-tv-dpad.js') && !mathSrc.idx.includes('星星人视频') && !mathSrc.idx.includes('微信') && mathSrc.remote.includes('tvExit') && mathSrc.remote.includes("../index.html") && mathSrc.voice.includes('var VOICE_RATE = 1.0;') && !mathSrc.voice.includes('var VOICE_RATE = 1.15;') && mathSrc.dpad.includes('tv-focus') && mathSrc.dpad.includes("pointerdown") && mathSrc.dpad.includes("pointerup") && mathSrc.dpad.includes('scrollBy') && mathSrc.idx.includes('name="viewport" content="width=1920"') && mathSrc.tvCss.includes('pointer-events:none') && mathSrc.couten.includes('scrollIntoView'), JSON.stringify({ dpad: mathSrc.dpad.length, rate10: mathSrc.voice.includes('var VOICE_RATE = 1.0;'), hasWechat: mathSrc.idx.includes('微信'), viewport: (mathSrc.idx.match(/<meta name="viewport"[^>]*>/) || [''])[0] }));

check('全程无外部网络请求（仅访问本地 127.0.0.1）', logs.external.length === 0, JSON.stringify(logs.external.slice(0, 5)));
check('全程无页面脚本错误 / 控制台 error', logs.errors.length === 0, JSON.stringify(logs.errors.slice(0, 6)));
const realFailed = logs.failed.filter(u => !u.includes('ERR_ABORTED'));
check('全程无本地资源加载失败（忽略音频切换产生的 ERR_ABORTED）', realFailed.length === 0, JSON.stringify(realFailed.slice(0, 6)));
if (logs.failed.length) console.log('note: aborted requests =', logs.failed.length);
await page.evaluate(() => { location.hash = '#/home'; });
await page.waitForSelector('.lobby-screen');
await sleep(300);
await shot(page, '19-lobby-final-1920');
await context.close();

/* ================= 1280×720 布局验证 ================= */
const v2 = await newPage({ width: 1280, height: 720 });
const p720 = v2.page;
await p720.goto(BASE, { waitUntil: 'load' });
await p720.waitForSelector('.lobby-screen');
await sleep(450);
const v2home = await p720.evaluate(() => {
  const stage = document.getElementById('stage');
  const r = stage.getBoundingClientRect();
  const cta = document.querySelector('.cta')?.getBoundingClientRect();
  const cards = Array.from(document.querySelectorAll('.chapter-card')).map(c => Math.round(c.getBoundingClientRect().height));
  return { scale: getComputedStyle(stage).getPropertyValue('--stage-scale').trim(), w: Math.round(r.width), h: Math.round(r.height), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, ctaH: Math.round(cta.height), cards };
});
check('1280×720 下舞台等比缩放（scale≈0.667）且无滚动溢出', Math.abs(parseFloat(v2home.scale) - (1280 / 1920)) < 0.001 && v2home.scrollW <= 1280 && v2home.scrollH <= 720, JSON.stringify(v2home));
check('1280×720 首页主按钮高度 ≥ 80px、四张章节卡等高', v2home.ctaH >= 80 && v2home.cards.length === 4 && v2home.cards.every(h => h >= 280), JSON.stringify(v2home));
await shot(p720, '20-lobby-1280');

const layouts = [
  ['#/letters', '.letters-screen', '字母表', () => { const g = document.querySelector('.letters-grid').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), tileH: Math.round(document.querySelector('.ltile').getBoundingClientRect().height), tileW: Math.round(document.querySelector('.ltile').getBoundingClientRect().width) }; }],
  ['#/letter/a', '.letter-screen', '字母详情', () => { const c = document.querySelector('.letter-card').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); const glyph = document.querySelector('.lg-upper').getBoundingClientRect(); return { cardBottom: Math.round(c.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), glyphH: Math.round(glyph.height), glyphFs: getComputedStyle(document.querySelector('.lg-upper')).fontSize, emojiFs: getComputedStyle(document.querySelector('.le-emoji')).fontSize }; }],
  ['#/words', '.words-screen', '单词书', () => { const g = document.querySelector('.cat-grid').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), cardH: Math.round(document.querySelector('.cat-card').getBoundingClientRect().height), nameFs: getComputedStyle(document.querySelector('.cc-name')).fontSize }; }],
  ['#/wordcat/animals', '.wordcat-screen', '动物单词', () => { const g = document.querySelector('.word-grid').getBoundingClientRect(); const p = document.querySelector('.word-pager').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { pagerBottom: Math.round(p.bottom), pagerTop: Math.round(p.top), pagerH: Math.round(p.height), pagerBtnH: Math.round(document.querySelector('.pager-btn').getBoundingClientRect().height), pagerInfoFs: getComputedStyle(document.querySelector('.pager-info')).fontSize, gridTop: Math.round(g.top), gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), cardH: Math.round(document.querySelector('.word-card').getBoundingClientRect().height), cardW: Math.round(document.querySelector('.word-card').getBoundingClientRect().width), emojiFs: getComputedStyle(document.querySelector('.word-emoji')).fontSize }; }],
  ['#/wordquiz/animals', '.quiz-screen', '听一听选图片', () => { const o = document.querySelector('.wq-opt').getBoundingClientRect(); const f = document.querySelector('.quiz-footer').getBoundingClientRect(); return { optH: Math.round(o.height), optW: Math.round(o.width), emojiFs: getComputedStyle(document.querySelector('.wq-emoji')).fontSize, footBottom: Math.round(f.bottom) }; }],  ['#/quiz/l1_001', '.quiz-screen', '故事看图选一选', () => { const o = document.querySelector('.opt-card').getBoundingClientRect(); const f = document.querySelector('.quiz-footer').getBoundingClientRect(); const p = document.querySelector('.quiz-pic').getBoundingClientRect(); return { optH: Math.round(o.height), optW: Math.round(o.width), picW: Math.round(p.width), optTextFs: getComputedStyle(document.querySelector('.opt-text')).fontSize, qFs: getComputedStyle(document.querySelector('.quiz-q')).fontSize, footBottom: Math.round(f.bottom) }; }],
];
for (const [hash, sel, label, fn] of layouts) {
  await p720.evaluate(h => { location.hash = h; }, hash);
  await p720.waitForSelector(sel, { timeout: 5000 });
  await sleep(450);
  const info = await p720.evaluate(fnSrc => {
    const f = eval('(' + fnSrc + ')');
    return Object.assign({}, f(), { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight });
  }, fn.toString());
  const noOverflow = info.scrollW <= 1280 && info.scrollH <= 720 && (info.footBottom === undefined || info.footBottom <= 720) && (info.gridBottom === undefined || info.footTop === undefined || info.gridBottom <= info.footTop) && (info.gridTop === undefined || info.pagerBottom === undefined || info.gridTop >= info.pagerBottom) && (info.pagerTop === undefined || info.pagerTop >= 0);
  check(`1280×720 ${label}页无溢出${info.gridBottom !== undefined ? '且网格不压住底栏/翻页条' + (label === '动物单词' ? '（翻页按钮高 ≥ 28px、文字 ≥ 15px）' : '') : ''}`, noOverflow && (label !== '动物单词' || (info.pagerBtnH >= 28 && parseFloat(info.pagerInfoFs) >= 15 && info.pagerH >= 40)), JSON.stringify(info));
  console.log('layout', label, JSON.stringify(info));
}
// 车辆类 5 页全部翻完：长词字号自动缩小（25 / 30 / 36px）且不超出卡片；所有 Twemoji 图标加载成功
await p720.evaluate(() => { location.hash = '#/wordcat/vehicles'; });
await p720.waitForSelector('.wordcat-screen', { timeout: 5000 });
await sleep(400);
const vehiclePages = [];
for (let pg = 0; pg < 5; pg += 1) {
  await p720.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
  await sleep(180);
  const pinfo = await p720.evaluate(() => ({
    pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
    prevDisabled: document.querySelector('[data-action="word-page"][data-dir="-1"]')?.disabled,
    nextDisabled: document.querySelector('[data-action="word-page"][data-dir="1"]')?.disabled,
    scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
    cards: Array.from(document.querySelectorAll('.word-card')).map(c => {
      const en = c.querySelector('.word-en');
      const zh = c.querySelector('.word-zh');
      const im = c.querySelector('.word-emoji img.em-img');
      const cr = c.getBoundingClientRect();
      const er = en.getBoundingClientRect();
      const ip = c.querySelector('.word-ipa');
      const zr = zh.getBoundingClientRect();
      const ir = ip ? ip.getBoundingClientRect() : null;
      const ipaOver = !ip || !ir || !ir.width || ip.scrollWidth > ip.clientWidth + 1 || ir.left < cr.left - 0.5 || ir.right > cr.right + 0.5 || ir.top < cr.top || ir.bottom > cr.bottom || Math.round(er.bottom) > Math.round(ir.top) + 1 || Math.round(ir.bottom) > Math.round(zr.top) + 1;
      return { en: en.textContent, fs: parseFloat(getComputedStyle(en).fontSize), over: en.scrollWidth > en.clientWidth + 1 || c.scrollWidth > c.clientWidth + 1 || er.left < cr.left - 0.5 || er.right > cr.right + 0.5, zhOver: zh.scrollWidth > zh.clientWidth + 1, ipa: ip ? ip.textContent : '', ipaFs: ip ? parseFloat(getComputedStyle(ip).fontSize) : 0, ipaOver, imgOk: Boolean(im && im.complete && im.naturalWidth > 0) };
    }),
  }));
  vehiclePages.push(pinfo);
  if (pg < 4) {
    await p720.locator('.word-pager [data-action="word-page"][data-dir="1"]').click();
    await sleep(200);
  }
}
const vAll = vehiclePages.flatMap(p => p.cards);
const vLong = (name) => vAll.find(c => c.en === name) || {};
check('1280×720 车辆类 5 页翻完共 50 个不同单词，翻页按钮首尾禁用状态正确，50 个词均不溢出卡片（含音标单行不溢出、不压英文/中文，UFO / high-speed train 等长音标 40 个全在卡片内）', vehiclePages.length === 5 && vAll.length === 50 && new Set(vAll.map(c => c.en)).size === 50 && vehiclePages[0].pager === '第 1 / 5 页 · 第 1–10 个词' && vehiclePages[0].prevDisabled === true && vehiclePages[4].pager === '第 5 / 5 页 · 第 41–50 个词' && vehiclePages[4].nextDisabled === true && vehiclePages.slice(1).every(p => p.prevDisabled === false) && vehiclePages.slice(0, 4).every(p => p.nextDisabled === false) && vehiclePages.every(p => p.scrollW <= 1280 && p.scrollH <= 720 && p.cards.length === 10 && p.cards.every(c => !c.over && !c.zhOver && c.imgOk && c.ipa.startsWith('/') && c.ipa.endsWith('/') && c.ipaFs >= 19 && !c.ipaOver)), JSON.stringify({ pages: vehiclePages.map(p => p.pager), over: vAll.filter(c => c.over || c.zhOver).map(c => c.en), badIpa: vAll.filter(c => c.ipaOver).map(c => c.en), hs: vLong('high-speed train'), badImg: vAll.filter(c => !c.imgOk).map(c => c.en) }));
check('长单词自动缩小字号仍保持单行：high-speed train 25px、mountain train 25px、roller skates 25px、motorcycle 30px、steam train 30px、cable car 36px', vLong('high-speed train').fs === 25 && vLong('mountain train').fs === 25 && vLong('roller skates').fs === 25 && vLong('motorcycle').fs === 30 && vLong('steam train').fs === 30 && vLong('ambulance').fs === 36 && vLong('cable car').fs === 36, JSON.stringify({ hs: vLong('high-speed train').fs, mt: vLong('mountain train').fs, rs: vLong('roller skates').fs, mc: vLong('motorcycle').fs, st: vLong('steam train').fs, am: vLong('ambulance').fs, cc: vLong('cable car').fs }));
await shot(p720, '22b-wordcat-vehicles-1280');
check('1280×720 模式无外部请求、无脚本错误', v2.logs.external.length === 0 && v2.logs.errors.length === 0, JSON.stringify({ ext: v2.logs.external.slice(0, 3), err: v2.logs.errors.slice(0, 3) }));
await p720.evaluate(() => { location.hash = '#/letter/a'; });
await p720.waitForSelector('.letter-screen', { timeout: 5000 });
await sleep(400);
await shot(p720, '21-letter-1280');
await p720.evaluate(() => { location.hash = '#/wordcat/animals'; });
await p720.waitForSelector('.wordcat-screen', { timeout: 5000 });
await sleep(400);
await shot(p720, '22-wordcat-1280');
await p720.evaluate(() => { location.hash = '#/wordquiz/animals'; });
await p720.waitForSelector('.quiz-screen', { timeout: 5000 });
await sleep(400);
await shot(p720, '23-wordquiz-1280');
await v2.context.close();

/* ================= 存档兼容 / 全学完 / 容错 ================= */
const v3 = await newPage({ width: 1920, height: 1080 });
const p3 = v3.page;
await p3.goto(BASE, { waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
// 1) 旧版 v1 存档（只有 progress）可被 v2 读取
await p3.evaluate((arg) => {
  localStorage.setItem(arg.key, JSON.stringify({ version: 1, progress: { l1_001: { completed: true, bestStars: 2, total: 3, attempts: 1, completedAt: '2026-12-25T00:00:00.000Z' } } }));
}, { key: KEY });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await sleep(400);
const legacy = await p3.evaluate(() => ({
  ctaId: document.querySelector('.cta')?.dataset.id,
  chStories: document.querySelector('.ch-stories')?.innerText.replace(/\s+/g, ' ').trim(),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  statStories: Array.from(document.querySelectorAll('.stat-row .stat')).map(s => s.innerText.replace(/\s+/g, ' ').trim()),
}));
check('旧版 v1 存档（仅 progress）被 v2 正确读取：故事 1 / 20、2 颗星，字母单词从零开始（0 / 26、0 / 362）', legacy.ctaId === 'a' && legacy.chStories.includes('已学完 1 / 20') && legacy.statStories.some(s => s.includes('1 / 20')) && legacy.pills.some(p => /\b2\b/.test(p)) && legacy.pills.some(p => /0\s*\/\s*26/.test(p)) && legacy.pills.some(p => /0\s*\/\s*362/.test(p)), JSON.stringify(legacy));
await shot(p3, '22-lobby-legacy-1920');

// 2) 已认识 a–y，进入 z → 26 字母全部认识提示 + 下一站按钮变“学完啦 · 去学单词”
await p3.evaluate((arg) => {
  const letters = {};
  arg.ids.forEach(id => { letters[id] = { seen: true, seenAt: '2026-12-25T00:00:00.000Z' }; });
  localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters, words: {} } }));
}, { key: KEY, ids: found.letters.slice(0, 25).map(l => l.id) });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await p3.evaluate(() => { location.hash = '#/letter/z'; });
await p3.waitForFunction(() => document.querySelector('.lg-upper')?.textContent === 'Z', null, { timeout: 4000 });
await sleep(950);
const zPage = await p3.evaluate(() => ({
  glyph: document.querySelector('.lg-upper')?.textContent, word: document.querySelector('.le-word')?.textContent, zh: document.querySelector('.le-zh')?.textContent,
  nextAction: document.querySelector('.lesson-actions .btn-accent')?.dataset.action, nextText: document.querySelector('.lesson-actions .btn-accent')?.innerText.replace(/\s+/g, ' ').trim(),
  pill: document.querySelector('.top-pills .pill')?.textContent, toast: document.getElementById('toast')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show'),
  seen: document.querySelectorAll('.ls-item.seen').length, current: document.querySelectorAll('.ls-item.current').length,
  prevDisabled: document.querySelector('.lesson-actions .btn-ghost')?.disabled,
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('最后一个字母 Z z 页面内容正确（zebra 斑马），“上一个字母”可用、进度条 25 已学 + 1 当前', zPage.glyph === 'Z' && zPage.word === 'zebra' && zPage.zh === '斑马' && zPage.prevDisabled === false && zPage.seen === 25 && zPage.current === 1, JSON.stringify(zPage));
check('不认识 z 时第一次进入 Z 即触发“26 个字母全部认识啦”提示', zPage.toastShow && zPage.toast.includes('26 个字母全部认识啦'), JSON.stringify({ toast: zPage.toast, show: zPage.toastShow }));
check('最后一个字母的下一站按钮变为“学完啦 · 去学单词 →”（goto-words）', zPage.nextAction === 'goto-words' && zPage.nextText.includes('学完啦') && zPage.nextText.includes('去学单词'), JSON.stringify({ a: zPage.nextAction, t: zPage.nextText }));
await shot(p3, '23-letter-z-complete-1920');
await p3.locator('.lesson-actions .btn-accent').focus();
await p3.keyboard.press('Enter');
await p3.waitForSelector('.words-screen', { timeout: 4000 });
check('按“学完啦 · 去学单词”进入单词书', p3.url().endsWith('#/words'), p3.url());

// 3) 26 字母 + 362 单词 + 20 课全部完成 → 首页主 CTA 落到句子故事复习
await p3.evaluate((arg) => {
  const letters = {};
  arg.f.letters.forEach(l => { letters[l.id] = { seen: true, seenAt: '2026-12-25T00:00:00.000Z' }; });
  const words = {};
  arg.f.categories.forEach(c => { words[c.id] = { seen: c.words.map(w => w.id), bestStars: c.words.length, attempts: 1, total: c.words.length }; });
  const progress = {};
  arg.lessons.forEach((l, i) => { progress[l.id] = { completed: true, bestStars: i === 4 ? 0 : l.quizLength, total: l.quizLength, attempts: 1, completedAt: '2026-12-25T00:00:00.000Z' }; });
  localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress, foundations: { letters, words } }));
}, { key: KEY, f: found, lessons: lessons.map(l => ({ id: l.id, quizLength: l.quiz.length })) });
await p3.evaluate(() => { location.hash = '#/home'; });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await sleep(400);
const allDone = await p3.evaluate(() => ({
  ctaAction: document.querySelector('.cta')?.dataset.action, ctaId: document.querySelector('.cta')?.dataset.id, ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  chLetters: document.querySelector('.ch-letters')?.innerText.replace(/\s+/g, ' ').trim(),
  chWords: document.querySelector('.ch-words')?.innerText.replace(/\s+/g, ' ').trim(),
  chStories: document.querySelector('.ch-stories')?.innerText.replace(/\s+/g, ' ').trim(),
  statStories: Array.from(document.querySelectorAll('.stat-row .stat')).map(s => s.innerText.replace(/\s+/g, ' ').trim()),
}));
check('全部学完：字母 26/26、单词 362/362、故事 20/20 且首页推荐落到句子故事最弱一课 l1_005（复习）', allDone.ctaAction === 'open-lesson' && allDone.ctaId === 'l1_005' && allDone.ctaText.includes('第 3 站') && allDone.ctaText.includes('句子故事') && allDone.ctaText.includes('复习') && allDone.ctaText.includes('Good Morning') && allDone.chLetters.includes('已认识 26 / 26') && allDone.chWords.includes('已听 362 / 362') && allDone.statStories.some(s => s.includes('20 / 20')), JSON.stringify(allDone));
check('全部学完时顶部统计：字母 26/26、单词 362/362、总星数 = 26 字母 + 80 单词星（7 类 × 10 + 颜色 10）+ 47 课程星 = 153', allDone.pills.some(p => /26\s*\/\s*26/.test(p)) && allDone.pills.some(p => /362\s*\/\s*362/.test(p)) && allDone.pills.some(p => /\b153\b/.test(p)) && allDone.chWords.includes('小测 ⭐ 80'), JSON.stringify({ pills: allDone.pills, chWords: allDone.chWords }));
await shot(p3, '24-lobby-all-done-1920');

// 3b) 动物类已听 49 个（只差最后一个 hedgehog）：进入分类自动定位到第 5 页，听完最后一个触发“单词都听完啦”
await p3.evaluate((arg) => {
  const seen = arg.ids.slice(0, 49);
  localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: { animals: { seen, bestStars: 0, attempts: 0, total: 50 } } } }));
}, { key: KEY, ids: animals.words.map(w => w.id) });
await p3.evaluate(() => { location.hash = '#/wordcat/animals'; });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.wordcat-screen', { timeout: 5000 });
await p3.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(400);
const lastPage = await p3.evaluate(() => ({
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  seen: document.querySelectorAll('.word-card.seen').length,
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  prevDisabled: document.querySelector('[data-action="word-page"][data-dir="-1"]')?.disabled,
  nextDisabled: document.querySelector('[data-action="word-page"][data-dir="1"]')?.disabled,
  hedgeSrc: document.querySelector('.word-card[data-id="hedgehog"] .word-emoji img.em-img')?.getAttribute('src'),
  hedgeOk: (() => { const im = document.querySelector('.word-card[data-id="hedgehog"] .word-emoji img.em-img'); return Boolean(im && im.complete && im.naturalWidth > 0); })(),
}));
const lastPageActive = await active(p3);
check('已听 49 个后进入动物类：自动定位到第 5 页（第 41–50 个词），上一页可用、下一页禁用，9 张已听 + 焦点在最后一个未听词 hedgehog', lastPage.pager === '第 5 / 5 页 · 第 41–50 个词' && lastPage.en.join(',') === 'eagle,parrot,giraffe,zebra,deer,camel,kangaroo,koala,squirrel,hedgehog' && lastPage.seen === 9 && lastPage.prevDisabled === false && lastPage.nextDisabled === true && /49\s*\/\s*50/.test(lastPage.pill) && lastPageActive.action === 'play-word' && lastPageActive.id === 'hedgehog' && lastPage.hedgeSrc === 'icons/emoji/1f994.svg' && lastPage.hedgeOk, JSON.stringify({ lastPage, lastPageActive }));
await shot(p3, '24b-wordcat-animals-page5-1920');
await p3.evaluate(() => { window.__played.length = 0; });
await p3.keyboard.press('Enter');
const lastToast = await p3.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="hedgehog"]'); const t = document.getElementById('toast'); return Boolean(c && c.classList.contains('seen') && !c.classList.contains('is-playing') && t && t.classList.contains('show') && t.textContent.includes('单词都听完啦')); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(150);
const lastDone = await p3.evaluate(() => ({
  seen: document.querySelectorAll('.word-card.seen').length, pill: document.querySelector('[data-wc-pill]')?.textContent,
  toast: document.getElementById('toast')?.textContent, state: document.querySelector('.word-card[data-id="hedgehog"] .word-state')?.textContent,
 played: window.__played.slice(),
}));
check('听完第 50 个词 hedgehog：本页 10 张卡全部 ✓、顶部“已听 50 / 50”、弹出“动物单词都听完啦”引导去小测', lastToast && lastDone.seen === 10 && /50\s*\/\s*50/.test(lastDone.pill) && lastDone.state.includes('听过了') && lastDone.toast.includes('动物单词都听完啦') && lastDone.toast.includes('听一听 · 选图片') && lastDone.played.join(',') === 'f_zh_hedgehog.mp3,f_word_hedgehog.mp3,f_word_hedgehog.mp3', JSON.stringify(lastDone));

// 3c) 人物 / 身体类：翻到含自绘头像、身体部位示意图（x:people-* / x:body-*）的页面，图标均正常加载
await p3.evaluate((arg) => { localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: {} } })); }, { key: KEY });
await p3.evaluate(() => { location.hash = '#/wordcat/family'; });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.wordcat-screen', { timeout: 5000 });
await sleep(350);
for (let i = 0; i < 3; i += 1) { await p3.locator('.word-pager [data-action="word-page"][data-dir="1"]').click(); await sleep(160); }
await p3.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(300);
const peopleP4 = await p3.evaluate(() => ({
  title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(),
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
}));
check('人物类改名为“人物 People · 共 50 词”；第 4 页自定义头像（uncle / aunt / cousin / son 的 x-people-*.svg）与系统职业表情混排全部正常显示', peopleP4.title.includes('人物') && peopleP4.title.includes('People') && peopleP4.title.includes('共 50 词') && peopleP4.pager === '第 4 / 5 页 · 第 31–40 个词' && peopleP4.en.join(',') === 'santa,superhero,wizard,fairy,mermaid,clown,uncle,aunt,cousin,son' && peopleP4.imgs.length === 10 && peopleP4.imgs.every(x => x.ok) && peopleP4.imgs.find(x => x.id === 'uncle').src === 'icons/emoji/x-people-uncle.svg' && peopleP4.imgs.find(x => x.id === 'aunt').src === 'icons/emoji/x-people-aunt.svg' && peopleP4.imgs.find(x => x.id === 'clown').src === 'icons/emoji/1f921.svg', JSON.stringify(peopleP4.imgs));
await p3.evaluate(() => { location.hash = '#/wordcat/body'; });
await p3.waitForFunction(() => document.querySelector('.lesson-title h1')?.textContent.includes('身体'), null, { timeout: 5000 }).catch(() => {});
await sleep(350);
await p3.locator('.word-pager [data-action="word-page"][data-dir="1"]').click();
await p3.waitForFunction(() => [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
await sleep(300);
const bodyP2 = await p3.evaluate(() => ({
  pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(),
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  imgs: Array.from(document.querySelectorAll('.word-card')).map(c => { const im = c.querySelector('.word-emoji img.em-img'); return { id: c.dataset.id, src: im?.getAttribute('src') || '', ok: Boolean(im && im.complete && im.naturalWidth > 0) }; }),
}));
check('身体类第 2 页：10 张卡全部使用实物照片 WebP（骨头 / 心脏 / 肺 / 肌肉 / 指甲 / 头发 / 血液 / 头 / 脸 / 额头），加载成功且无旧 x-body-*.svg 残留', bodyP2.pager === '第 2 / 5 页 · 第 11–20 个词' && bodyP2.en.join(',') === 'bone,heart,lung,muscle,nail,hair,blood,head,face,forehead' && bodyP2.imgs.length === 10 && bodyP2.imgs.every(x => x.ok && /^icons\/emoji\/p-body-[a-z]+\.webp$/.test(x.src)) && bodyP2.imgs.find(x => x.id === 'heart').src === 'icons/emoji/p-body-heart.webp' && bodyP2.imgs.find(x => x.id === 'hair').src === 'icons/emoji/p-body-hair.webp' && bodyP2.imgs.find(x => x.id === 'head').src === 'icons/emoji/p-body-head.webp' && bodyP2.imgs.find(x => x.id === 'face').src === 'icons/emoji/p-body-face.webp', JSON.stringify(bodyP2.imgs));
await shot(p3, '24c-wordcat-body-page2-1920');

// 4) 损坏存档 / 半损坏 v2 存档容错
await p3.evaluate(k => localStorage.setItem(k, '{broken json!!'), KEY);
await p3.evaluate(() => { location.hash = '#/home'; });
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen', { timeout: 8000 });
await sleep(300);
const broken = await p3.evaluate(() => ({ cards: document.querySelectorAll('.chapter-card').length, ctaId: document.querySelector('.cta')?.dataset.id, pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()) }));
check('localStorage 内容损坏时自动回退为空进度且不崩溃', broken.cards === 4 && broken.ctaId === 'a' && broken.pills.some(p => /0\s*\/\s*26/.test(p)) && v3.logs.errors.length === 0, JSON.stringify({ broken, err: v3.logs.errors }));

await p3.evaluate(k => localStorage.setItem(k, JSON.stringify({ version: 2, progress: 'oops', foundations: { letters: { a: { seen: true }, b: 'bad', c: { seen: false } }, words: { animals: { seen: ['cat', 'ghost', 42, 'cat'], bestStars: 'abc', attempts: -3, total: 'x' }, nope: null } } })), KEY);
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await sleep(300);
const partial = await p3.evaluate(() => ({ pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), ctaId: document.querySelector('.cta')?.dataset.id }));
check('半损坏的 v2 存档被逐项清洗：仅保留有效 a + 单词 cat（非法项/负数/字符串忽略）', partial.pills.some(p => /1\s*\/\s*26/.test(p)) && partial.pills.some(p => /1\s*\/\s*362/.test(p)) && partial.ctaId === 'b' && v3.logs.errors.length === 0, JSON.stringify({ partial, err: v3.logs.errors }));
check('兼容性测试全程无外部请求 / 无失败资源', v3.logs.external.length === 0 && v3.logs.failed.filter(u => !u.includes('ERR_ABORTED')).length === 0, JSON.stringify({ ext: v3.logs.external.slice(0, 3), failed: v3.logs.failed.slice(0, 3) }));
await v3.context.close();


/* ---------- v3.10.1：备份 / 恢复工具页在 SW 接管后可达 + 长备份码 1080p 自动分页 + 恢复码容错 ---------- */
const t101 = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const p101 = await t101.newPage();
await p101.goto(BASE + 'index.html', { waitUntil: 'load' });
await p101.evaluate(() => navigator.serviceWorker.ready);
const sw101 = await p101.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(600);
await p101.goto(BASE + 'backup.html', { waitUntil: 'load' });
await sleep(400);
const b101 = await p101.evaluate(() => ({ title: document.title, code: (document.getElementById('code')?.textContent || '').length, meta: document.getElementById('meta')?.textContent || '', hint: document.getElementById('hint')?.textContent || '', fit: (() => { const c = document.getElementById('code'); return c.scrollHeight <= c.clientHeight + 1; })(), lobby: document.querySelectorAll('.lobby-screen').length }));
check('v3.10.1 SW 接管后仍能打开 backup.html（不再被回退成应用首页）：显示备份码与统计，空存档一页放得下', sw101 && b101.title === '小九英语启蒙 · 进度备份' && b101.code > 20 && b101.meta.startsWith('共 0 项存档，备份码 ') && b101.fit && b101.hint.includes('全部拍下来') && b101.lobby === 0, JSON.stringify({ sw101, ...b101 }));

// 长备份码（接近真实存档体量）在 1080p 下自动分页，每页都放得下，▶ ◀ 可翻页
const bigStore = JSON.stringify({ version: 2, progress: { l1_001: { completed: true, bestStars: 3, total: 3, attempts: 2, completedAt: '2026-12-27T02:47:33.561Z' }, l1_002: { completed: true, bestStars: 2, total: 2, attempts: 1, completedAt: '2026-12-26T18:49:53.366Z' } }, foundations: { letters: { a: { seen: true }, q: { seen: true }, r: { seen: true }, l: { seen: true } }, words: Object.fromEntries(['animals', 'fruits', 'colors', 'family', 'body', 'numbers', 'food'].map((c, i) => [c, { seen: Array.from({ length: [11, 11, 12, 10, 10, 1, 1][i] }, (_, j) => c + j), bestStars: [6, 6, 10, 2, 4, 0, 0][i], attempts: 1, total: 10 }])) } });
const bigMath = JSON.stringify({ stars: 1, correct: { a: 1 }, pet: { name: '团子', exp: 1, fish: 4 } });
await p101.goto(BASE + 'index.html', { waitUntil: 'load' });
await p101.evaluate(([k, v, m]) => { localStorage.setItem(k, v); localStorage.setItem('xiaojiu-math-v1', m); }, [KEY, bigStore, bigMath]);
await p101.goto(BASE + 'backup.html', { waitUntil: 'load' });
await sleep(400);
const rdPage = () => p101.evaluate(() => { const c = document.getElementById('code'); return { t: c.textContent, fit: c.scrollHeight <= c.clientHeight + 1, meta: document.getElementById('meta').textContent, hint: document.getElementById('hint').textContent }; });
const pg1 = await rdPage();
await p101.keyboard.press('ArrowRight');
await sleep(150);
const pg2 = await rdPage();
await p101.keyboard.press('ArrowLeft');
await sleep(150);
const pg1b = await rdPage();
const m101 = pg1.meta.match(/第 (\d+) \/ (\d+) 页$/);
check('v3.10.1 长备份码在 1080p 自动分页：每页都完整放得下不被裁切（scrollHeight ≤ clientHeight），▶ 翻下一页 / ◀ 翻回上一页，提示语说明分页拍照', Boolean(m101) && Number(m101[2]) >= 2 && pg1.fit && pg2.fit && pg2.t !== pg1.t && pg2.meta.includes('第 2 / ' + m101[2] + ' 页') && pg1b.t === pg1.t && pg1.hint.includes('已自动分页') && pg1.t.length + pg2.t.length > 2000, JSON.stringify({ pages: m101 && m101[2], p1len: pg1.t.length, p2len: pg2.t.length, fit: [pg1.fit, pg2.fit], meta1: pg1.meta, meta2: pg2.meta }));

// 恢复页：直接带恢复码打开（模拟重装后首次打开），容忍码中带入的换行空白
const rcode = Buffer.from(JSON.stringify({ v: 1, at: 1, data: { [KEY]: bigStore, 'xiaojiu-math-v1': bigMath } }), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const t101b = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const p101b = await t101b.newPage();
await p101b.goto(BASE + 'restore.html#' + rcode.replace(/(.{80})/g, '$1\n  '), { waitUntil: 'load' });
await sleep(300);
const r101 = await p101b.evaluate(() => ({ title: document.title, msg: document.getElementById('msg').textContent }));
await p101b.waitForURL(/index\.html$/, { timeout: 6000 }).catch(() => {});
await sleep(1200);
const r101store = await p101b.evaluate(() => { const g = JSON.parse(localStorage.getItem('starbud-english-tv-v1') || '{}'); const f = g.foundations || {}; let w = 0; Object.keys(f.words || {}).forEach(k => { w += (f.words[k].seen || []).length; }); return { url: location.href, letters: Object.keys(f.letters || {}).length, words: w, math: Boolean(localStorage.getItem('xiaojiu-math-v1')), lobby: document.querySelectorAll('.lobby-screen').length }; });
check('v3.10.1 恢复页 restore.html#<码>：容忍码中带入的换行空白，正确统计「字母记录 4 个 / 已听单词 56 个」（修复之前误读顶层恒为 0），写入存档后跳回首页', r101.title === '小九英语启蒙 · 进度恢复' && r101.msg.includes('已恢复 2 项') && r101.msg.includes('字母记录 4 个 / 已听单词 56 个') && r101store.url.endsWith('/index.html') && r101store.letters === 4 && r101store.words === 56 && r101store.math === true && r101store.lobby === 1, JSON.stringify({ r101, r101store }));
await t101b.close();
await t101.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n==== 共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length} ====`);
if (failed.length) { failed.forEach(f => console.log('FAILED:', f.name, '::', f.detail)); process.exitCode = 1; }
