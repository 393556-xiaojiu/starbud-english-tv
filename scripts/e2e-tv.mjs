// 星芽英语 TV v3 端到端验证脚本（Playwright + 系统 Chrome，模拟电视遥控器按键）
// v3 重点：中文在前、英文在后 —— 字母页「字母名 → 例词 → 中文」，单词卡「中文 → 英文 → 英文」，
//         小测改名「听一听 · 选图片」题面中英对照并读「中文 + 英文」；离线缓存 273 项（含 64 条中文语音）。
// 覆盖：三站首页、26 字母章节、8 类 48 词 + 动画 + 小测、旧版句子故事回归、存档兼容/容错、SW 离线、1280×720。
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
await page.waitForFunction(() => document.querySelectorAll('.chapter-card').length === 3, null, { timeout: 5000 });
await sleep(500);

check('首页（v2 大厅）渲染 3 张章节卡', await page.locator('.chapter-card').count() === 3);
const lobby0 = await page.evaluate(() => ({
  title: document.title,
  desc: document.querySelector('meta[name="description"]')?.content || '',
  ctaAction: document.querySelector('.cta')?.dataset.action, ctaId: document.querySelector('.cta')?.dataset.id,
  ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  cards: Array.from(document.querySelectorAll('.chapter-card')).map(c => ({ action: c.dataset.action, cls: c.className.replace('focusable ', ''), text: c.innerText.replace(/\s+/g, ' ').trim().slice(0, 60), desc: c.querySelector('.ch-desc')?.textContent || '', emojiAnim: getComputedStyle(c.querySelector('.ch-emoji')).animationName })),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()),
  sceneH: document.getElementById('scene').scrollHeight, docW: document.documentElement.scrollWidth,
  hero: document.querySelector('.hero-title')?.innerText.replace(/\s+/g, ' ').trim(),
}));
check('首页主 CTA 推荐“第 1 站 · 字母乐园 · 认识字母 Aa · apple”', lobby0.ctaAction === 'open-letter' && lobby0.ctaId === 'a' && lobby0.ctaText.includes('第 1 站') && lobby0.ctaText.includes('Aa') && lobby0.ctaText.includes('apple') && lobby0.ctaText.includes('苹果'), JSON.stringify({ a: lobby0.ctaAction, id: lobby0.ctaId, t: lobby0.ctaText }));
check('首页主标题为“先认字母，再学单词。”', lobby0.hero.includes('先认字母') && lobby0.hero.includes('再学单词'), lobby0.hero);
check('首页三张章节卡：字母乐园 → 常用单词 → 句子故事', lobby0.cards.map(c => c.action).join(',') === 'goto-letters,goto-words,goto-stories' && lobby0.cards[0].text.includes('字母乐园') && lobby0.cards[1].text.includes('常用单词') && lobby0.cards[2].text.includes('句子故事'), JSON.stringify(lobby0.cards.map(c => c.action)));
check('首页“常用单词”章节卡说明已更新为“先中文后英文 + 听一听选图片”', lobby0.cards[1].desc.includes('先中文后英文') && lobby0.cards[1].desc.includes('听一听选图片'), lobby0.cards[1].desc);
check('章节卡表情带 CSS 动画（animationName != none）', lobby0.cards.every(c => c.emojiAnim && c.emojiAnim !== 'none'), JSON.stringify(lobby0.cards.map(c => c.emojiAnim)));
check('首页统计初始为 0 / 26 字母、0 / 48 单词', lobby0.pills.some(p => p.includes('0') && p.includes('/ 26')) && lobby0.pills.some(p => p.includes('0') && p.includes('/ 48')), JSON.stringify(lobby0.pills));
check('首页无横向/纵向溢出', lobby0.sceneH <= 1080 && lobby0.docW <= 1920, `sceneH=${lobby0.sceneH} docW=${lobby0.docW}`);
const lobbyActive = await active(page);
check('首页默认焦点在主按钮且不再有黄色焦点框（描边透明、无金色光晕）', lobbyActive.action === 'open-letter' && lobbyActive.id === 'a' && lobbyActive.outline === '6px' && lobbyActive.outlineColor === 'rgba(0, 0, 0, 0)' && !/255, 216, 77/.test(lobbyActive.shadow), JSON.stringify(lobbyActive));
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
await page.keyboard.press('ArrowLeft');
const left1 = await active(page);
check('方向键← 从“句子故事”回到“常用单词”', left1.action === 'goto-words', JSON.stringify(left1));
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
  sceneH: document.getElementById('scene').scrollHeight,
}));
const wordsActive = await active(page);
check('单词书渲染 8 类（4 列 × 2 行）', wordsPage.cards === 8 && wordsPage.cols === 4 && wordsPage.names.length === 8 && wordsPage.names[0].includes('动物') && wordsPage.names[7].includes('食物'), JSON.stringify({ cards: wordsPage.cards, cols: wordsPage.cols, names: wordsPage.names }));
check('单词书标题更新为“先中文后英文 · 8 类 48 词”', wordsPage.title.includes('先中文后英文') && wordsPage.title.includes('8 类 48 词'), wordsPage.title);
check('8 类卡片各有独立配色（cat-tint-0…7）', wordsPage.tints.join(',') === '0,1,2,3,4,5,6,7', wordsPage.tints.join(','));
check('8 类表情全部带 CSS 动画', wordsPage.anims.every(a => a && a !== 'none'), JSON.stringify(wordsPage.anims));
check('单词书默认焦点在第一类“动物”（尚有未听单词）', wordsActive.action === 'open-wordcat' && wordsActive.id === 'animals' && wordsActive.outline === '6px', JSON.stringify(wordsActive));
check('单词书无溢出', wordsPage.sceneH <= 1080, `sceneH=${wordsPage.sceneH}`);
await shot(page, '05-words-1920');

// 进入动物类（6 个单词）
await page.keyboard.press('Enter');
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
await sleep(450);
const catPage = await page.evaluate(() => ({
  cards: document.querySelectorAll('.word-card').length,
  cols: getComputedStyle(document.querySelector('.word-grid')).gridTemplateColumns.split(' ').length,
  en: Array.from(document.querySelectorAll('.word-card .word-en')).map(e => e.textContent),
  emojiAnims: Array.from(document.querySelectorAll('.word-card .word-emoji')).map(e => ({ a: getComputedStyle(e).animationName, d: getComputedStyle(e).animationDuration })),
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  quizBtn: document.querySelector('[data-action="start-wordquiz"]')?.innerText.trim(),
  firstState: document.querySelector('.word-card .word-state')?.textContent,
  tip: document.querySelector('.lesson-tip')?.textContent,
  sceneH: document.getElementById('scene').scrollHeight,
  emojiFs: getComputedStyle(document.querySelector('.word-emoji')).fontSize,
  enFs: getComputedStyle(document.querySelector('.word-en')).fontSize,
}));
const catActive = await active(page);
check('动物分类 6 张单词卡（3 列 × 2 行）：cat dog pig duck rabbit elephant', catPage.cards === 6 && catPage.cols === 3 && catPage.en.join(',') === 'cat,dog,pig,duck,rabbit,elephant', JSON.stringify({ cards: catPage.cards, en: catPage.en }));
check('单词卡大图表情带 CSS 动画（字号 ≥ 100px）', catPage.emojiAnims.every(x => x.a && x.a !== 'none') && parseFloat(catPage.emojiFs) >= 100 && parseFloat(catPage.enFs) >= 40, JSON.stringify({ anims: catPage.emojiAnims.slice(0, 2), emojiFs: catPage.emojiFs, enFs: catPage.enFs }));
check('分类页默认焦点在第一个未听单词 cat', catActive.action === 'play-word' && catActive.cat === 'animals' && catActive.id === 'cat' && catActive.outline === '6px', JSON.stringify(catActive));
check('动物分类无溢出，底栏有“🧩 听一听 · 选图片”入口，卡片提示“听中文和英文”', catPage.sceneH <= 1080 && catPage.quizBtn.includes('听一听 · 选图片') && catPage.firstState.includes('听中文和英文') && catPage.tip.includes('先读中文意思') && catPage.tip.includes('再读两遍英文'), JSON.stringify({ sceneH: catPage.sceneH, quizBtn: catPage.quizBtn, firstState: catPage.firstState, tip: catPage.tip }));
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
check('cat 读完：卡片标记 ✓ 听过了，顶部“已听 1 / 6”', catDone.seen === true && catDone.state.includes('听过了') && /1\s*\/\s*6/.test(catDone.pill), JSON.stringify(catDone));
check('听完第一个词即写入 foundations.words.animals.seen', await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals?.seen || []; return s.length === 1 && s[0] === 'cat'; }, KEY));

// 网格行尾按 → 应停在原格（不误跳到“听一听 · 选图片”按钮）
await page.keyboard.press('ArrowRight');
const atDog = await active(page);
check('方向键 → 从 cat 移到 dog', atDog.id === 'dog', JSON.stringify(atDog));
await page.keyboard.press('Enter');
await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="dog"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 });
await page.keyboard.press('ArrowRight');
const atPig = await active(page);
check('方向键 → 从 dog 移到 pig', atPig.id === 'pig', JSON.stringify(atPig));
await page.keyboard.press('ArrowRight');
const edgeRight = await active(page);
check('单词网格行尾（pig）再按 → 停在原格，不跳出网格', edgeRight.action === 'play-word' && edgeRight.id === 'pig', JSON.stringify(edgeRight));
// 先听 pig，再用方向键按 3×2 网格走完剩余单词：pig →↓ elephant →← rabbit →← duck
await page.keyboard.press('Enter');
await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="pig"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 });
const walk = [['elephant', 'ArrowDown'], ['rabbit', 'ArrowLeft'], ['duck', 'ArrowLeft']];
let walkOk = true;
for (const [wid, key] of walk) {
  await page.keyboard.press(key);
  const f = await active(page);
  if (f.id !== wid) { check(`方向键移动到单词 ${wid}`, false, JSON.stringify(f)); walkOk = false; break; }
  await page.keyboard.press('Enter');
  await page.waitForFunction(id => { const c = document.querySelector(`.word-card[data-id="${id}"]`); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, wid, { timeout: 15000 });
}
check('方向键可在 3×2 单词网格中完成全部 6 个单词的听音操作', walkOk, '');
await sleep(200);
const allHeard = await page.evaluate(() => ({
  seen: document.querySelectorAll('.word-card.seen').length,
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  toast: document.getElementById('toast')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show'),
}));
check('6 个单词全部听完：全部标记已听、顶部 6 / 6', allHeard.seen === 6 && /6\s*\/\s*6/.test(allHeard.pill), JSON.stringify(allHeard));
check('全部听完后弹出提示引导去“听一听 · 选图片”', allHeard.toastShow && allHeard.toast.includes('单词都听完啦') && allHeard.toast.includes('听一听 · 选图片'), JSON.stringify(allHeard.toast));
check('存档中 animals.seen 含 6 个单词', await page.evaluate(k => (JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals?.seen || []).length === 6, KEY));
await shot(page, '08-wordcat-all-heard-1920');

// 从最后一个单词按 ↓ 进入“听一听 · 选图片”，再按 OK 开始
await page.keyboard.press('ArrowDown');
const quizBtnFocus = await active(page);
check('方向键↓ 从单词网格移到底栏“🧩 听一听 · 选图片”', quizBtnFocus.action === 'start-wordquiz' && quizBtnFocus.id === 'animals' && quizBtnFocus.text.includes('听一听 · 选图片'), JSON.stringify(quizBtnFocus));
if (quizBtnFocus.action !== 'start-wordquiz') await page.locator('[data-action="start-wordquiz"]').focus();
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await page.waitForSelector('.quiz-screen', { timeout: 4000 });
await page.waitForSelector('.wq-opt', { timeout: 4000 });
await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 8000 }).catch(() => {});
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
    qAria: document.querySelector('.quiz-q')?.getAttribute('aria-label'),
    type: document.querySelector('.quiz-type')?.textContent,
    chip: document.querySelector('.quiz-progress .chip')?.textContent,
    sub: document.querySelector('.quiz-qzh')?.textContent,
    dots: document.querySelectorAll('.qp-dot').length,
    count: document.querySelector('.qp-count')?.textContent,
    emojiAnim: Array.from(document.querySelectorAll('.wq-opt .wq-emoji')).map(e => getComputedStyle(e).animationName),
    replay: document.querySelector('[data-action="wq-replay"]')?.innerText.trim(),
    tip: document.querySelector('.quiz-tip')?.textContent,
    qEnFs: enEl ? parseFloat(getComputedStyle(enEl).fontSize) : 0,
    sceneH: document.getElementById('scene').scrollHeight,
  };
});
const wqActive = await active(page);
const pWq = await playerInfo(page);
const wqSeq0 = await page.evaluate(() => window.__played.slice(0, 2));
check('小测改名“👂 听一听 · 选图片”：3 个图片选项、6 个进度点、答题前选项不显示文字', wq0.opts === 3 && wq0.dots === 6 && wq0.words.every(w => w === '') && wq0.type.includes('听一听 · 选图片') && wq0.chip.includes('听一听 · 选图片') && wq0.count.includes('第 1 / 6 题'), JSON.stringify(wq0));
check('答题前题面只显示大号英文「cat」、不提前显示中文（作答后才显示「猫」）', wq0.hasZh === false && wq0.en === 'cat' && wq0.qAria.includes('cat') && !wq0.qAria.includes('猫') && wq0.sub.includes('听英文') && !wq0.sub.includes('猫') && wq0.qEnFs >= 60, JSON.stringify({ hasZh: wq0.hasZh, en: wq0.en, qAria: wq0.qAria, sub: wq0.sub, qEnFs: wq0.qEnFs }));
check('第 1 题进入后只自动朗读英文 1 次（f_word_cat.mp3，不读中文）', wqSeq0.join(',') === 'f_word_cat.mp3' && (pWq.paused === false || pWq.t > 0 || pWq.dur > 0), JSON.stringify({ wqSeq0, pWq }));
check('选项默认焦点在第 1 个、无黄色焦点框，表情带 CSS 动画', wqActive.action === 'wq-answer' && wqActive.optIdx === '0' && wqActive.outline === '6px' && wqActive.outlineColor === 'rgba(0, 0, 0, 0)' && !/255, 216, 77/.test(wqActive.shadow) && wq0.emojiAnim.every(a => a && a !== 'none'), JSON.stringify({ wqActive, anims: wq0.emojiAnim }));
check('小测无溢出，有“再听一遍（英文）”按钮且底部提示为“听英文选图片”', wq0.sceneH <= 1080 && wq0.replay.includes('再听一遍') && wq0.replay.includes('英文') && !wq0.replay.includes('中文') && wq0.tip.includes('听英文') && !wq0.tip.includes('中文'), JSON.stringify({ sceneH: wq0.sceneH, replay: wq0.replay, tip: wq0.tip }));
await shot(page, '09-wordquiz-1920');

// 再听一遍：仍只朗读英文（不读中文）
await page.evaluate(() => { window.__played.length = 0; });
await page.locator('[data-action="wq-replay"]').focus();
await page.keyboard.press('Enter');
const wqReplaySeq = await page.waitForFunction(() => window.__played.length >= 1, null, { timeout: 8000 })
  .then(() => page.evaluate(() => new Promise(r => setTimeout(() => r(window.__played.slice(0, 3)), 500)))).catch(() => []);
check('“🔊 再听一遍（英文）”只重播英文，不播放中文语音', wqReplaySeq.join(',') === 'f_word_cat.mp3' && !wqReplaySeq.some(f => f.startsWith('f_zh_')), JSON.stringify(wqReplaySeq));
await page.locator('.wq-opt').first().focus();
await page.evaluate(() => { window.__played.length = 0; });

// 动态答题：q0 对、q1 错、q2-q5 对 → 5 / 6
const plan = [true, false, true, true, true, true];
let quizLog = [];
for (let qi = 0; qi < plan.length; qi += 1) {
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 6 题`), qi, { timeout: 4000 });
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
  const correctIdx = st.ids.findIndex(id => id === word.id);
  const wrongIdx = st.ids.findIndex(id => id !== word.id);
  const targetIdx = plan[qi] ? correctIdx : wrongIdx;
  const curIdx = Number(st.cur);
  const key = targetIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(targetIdx - curIdx); k += 1) await page.keyboard.press(key);
  const moved = await active(page);
  if (qi === 0) check('小测方向键可移动到目标选项', moved.optIdx === String(targetIdx), JSON.stringify({ cur: st.cur, target: targetIdx, moved }));
  check(`第 ${qi + 1} 题作答前只显示英文「${word.en}」不露中文${qi === 0 ? '（第 1 题自动朗读已在前面验证）' : '、只读英文 1 次'}`, st.hasZh === false && st.zh === '' && st.en === word.en && st.preWords.every(w => w === '') && (qi === 0 || st.played.join(',') === `f_word_${word.id}.mp3`), JSON.stringify({ hasZh: st.hasZh, en: st.en, preWords: st.preWords, played: st.played }));
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback', { timeout: 3000 });
  const fb = await page.evaluate(() => ({
    cls: document.querySelector('.feedback').className,
    text: document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim(),
    zh: document.querySelector('.quiz-q .qq-zh')?.textContent || '',
    sub: document.querySelector('.quiz-qzh')?.textContent || '',
    words: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
    correctIds: Array.from(document.querySelectorAll('.wq-opt.correct')).map(e => e.dataset.id),
    wrongIds: Array.from(document.querySelectorAll('.wq-opt.wrong')).map(e => e.dataset.id),
    dim: document.querySelectorAll('.wq-opt.dim').length,
    disabled: Array.from(document.querySelectorAll('.wq-opt')).every(b => b.disabled),
    active: document.activeElement?.dataset?.action,
    dots: Array.from(document.querySelectorAll('.qp-dot')).map(d => d.className.replace('qp-dot', '').trim() || '-'),
  }));
  quizLog.push({ qi, zh: word.zh, correctIdx, targetIdx, ok: fb.cls.includes(' ok') || /\bok\b/.test(fb.cls) });
  check(`第 ${qi + 1} 题选完后题面显示中文「${word.zh} · ${word.en}」与释义句`, fb.zh === word.zh && fb.sub.includes(word.zh) && fb.sub.includes(word.en), JSON.stringify({ zh: fb.zh, sub: fb.sub }));
  if (plan[qi]) {
    check(`第 ${qi + 1} 题（${word.en}）选对：绿框标出正确项 + 选项显示英文名 + 反馈“太棒了”`, /\bok\b/.test(fb.cls) && fb.correctIds.length === 1 && fb.correctIds[0] === word.id && fb.dim === 2 && fb.words.every(w => w !== '') && fb.words.includes(word.en) && fb.text.includes('太棒了') && fb.text.includes(word.en) && fb.text.includes(word.zh) && fb.disabled, JSON.stringify(fb));
  } else {
    check(`第 ${qi + 1} 题（${word.en}）选错：标出正确项与错选项 + 显示“正确答案是”`, /\bbad\b/.test(fb.cls) && fb.correctIds[0] === word.id && fb.wrongIds.length === 1 && fb.wrongIds[0] !== word.id && fb.dim === 1 && fb.words.every(w => w !== '') && fb.text.includes('正确答案是') && fb.text.includes(word.en) && fb.text.includes(word.zh) && fb.disabled, JSON.stringify(fb));
  }
  check(`第 ${qi + 1} 题反馈后焦点自动到“下一题/看成绩”`, fb.active === 'wq-next', JSON.stringify(fb.active));
  if (qi === 0) await shot(page, '10-wordquiz-ok-1920');
  if (qi === 1) await shot(page, '11-wordquiz-bad-1920');
  await page.evaluate(() => { window.__played.length = 0; });
  await page.keyboard.press('Enter');
}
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
check('完成 6 题后跳到单词成绩页 #/wordresult/animals', wres.url === '#/wordresult/animals', wres.url);
check('单词成绩页：答对 5 / 6、点亮 5 颗星、新纪录、彩带', wres.score.includes('答对 5 / 6') && wres.score.includes('新纪录') && wres.starsOn === 5 && wres.starsAll === 6 && wres.title.includes('闯关成功') && wres.confetti > 0 && !wres.missing, JSON.stringify(wres));
check('成绩页默认焦点在“下一类：🍎 水果 Fruits →”', wres.active === 'open-wordcat' && wres.activeId === 'fruits' && wres.activeText.includes('下一类') && wres.activeText.includes('水果') && wres.next.includes('水果'), JSON.stringify({ active: wres.active, id: wres.activeId, t: wres.activeText }));
check('成绩写入存档（animals: bestStars=5 / attempts=1 / seen=6）', await page.evaluate(k => { const a = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals; return a?.bestStars === 5 && a?.attempts === 1 && a?.seen?.length === 6 && a?.total === 6; }, KEY));
await shot(page, '12-wordresult-1920');

// 下一类 → 水果分类
await page.keyboard.press('Enter');
await page.waitForSelector('.wordcat-screen', { timeout: 4000 });
await sleep(350);
const fruits = await page.evaluate(() => ({ title: document.querySelector('.lesson-title h1')?.innerText.replace(/\s+/g, ' ').trim(), cards: document.querySelectorAll('.word-card').length, first: document.querySelector('.word-card')?.dataset.id }));
const fruitsActive = await active(page);
check('成绩页按 OK 进入下一类“水果 Fruits”（6 词，焦点在 apple）', page.url().endsWith('#/wordcat/fruits') && fruits.title.includes('水果') && fruits.cards === 6 && fruits.first === 'apple' && fruitsActive.id === 'apple', JSON.stringify({ fruits, fruitsActive }));
await shot(page, '13-wordcat-fruits-1920');

// Escape → 单词书：水果成为推荐分类，动物显示 6/6 与 ⭐ 5/6
await page.keyboard.press('Escape');
await page.waitForSelector('.words-screen', { timeout: 4000 });
await sleep(400);
const words2 = await page.evaluate(() => ({
  animals: document.querySelector('.cat-card[data-id="animals"]')?.innerText.replace(/\s+/g, ' ').trim(),
  animalsBar: document.querySelector('.cat-card[data-id="animals"] .ch-bar i')?.getAttribute('style'),
  fruits: document.querySelector('.cat-card[data-id="fruits"]')?.innerText.replace(/\s+/g, ' ').trim(),
}));
const words2Active = await active(page);
check('返回单词书：动物卡显示“已听 6 / 6”与“⭐ 选图片最好 5 / 6”', words2.animals.includes('已听 6 / 6') && words2.animals.includes('⭐ 选图片最好') && words2.animals.includes('5 / 6') && words2.animalsBar === 'width:100%', JSON.stringify({ t: words2.animals, bar: words2.animalsBar }));
check('单词书推荐焦点自动移到下一个未听分类“水果”', words2Active.action === 'open-wordcat' && words2Active.id === 'fruits', JSON.stringify(words2Active));
await shot(page, '14-words-after-quiz-1920');

// Escape → 首页：统计 5 星 / 2 字母 / 6 单词；单词卡进度 6/48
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
check('首页统计更新：⭐ 7 颗星（2 字母 + 5 单词小测）、2 / 26 字母、6 / 48 单词', lobby2.pills.some(p => /\b7\b/.test(p) && p.includes('颗星')) && lobby2.pills.some(p => /2\s*\/\s*26/.test(p)) && lobby2.pills.some(p => /6\s*\/\s*48/.test(p)), JSON.stringify(lobby2.pills));
check('首页单词章节卡显示“已听 6 / 48”与小测星星', lobby2.chWords.includes('已听 6 / 48') && lobby2.chWords.includes('⭐ 5'), lobby2.chWords);
check('首页仍优先推荐未学完的字母 C（先字母，后单词）', lobby2.ctaAction === 'open-letter' && lobby2.ctaId === 'c', JSON.stringify({ a: lobby2.ctaAction, id: lobby2.ctaId }));
await shot(page, '15-lobby-progress-1920');

// 刷新后进度保持
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.lobby-screen');
await sleep(400);
const lobbyReload = await page.evaluate(() => ({ pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), ctaId: document.querySelector('.cta')?.dataset.id }));
check('刷新页面后字母 / 单词 / 星星进度全部保持', lobbyReload.ctaId === 'c' && lobbyReload.pills.some(p => /2\s*\/\s*26/.test(p)) && lobbyReload.pills.some(p => /6\s*\/\s*48/.test(p)) && lobbyReload.pills.some(p => /\b7\b/.test(p)), JSON.stringify(lobbyReload.pills));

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
  if (qi === 0) check('看图选一选答对反馈正常（ok + 太棒了 + 正确答案：Red）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('ok') && document.querySelector('.feedback').innerText.includes('太棒了') && document.querySelector('.feedback').innerText.includes('正确答案：Red')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
  if (qi === 1) check('看图选一选第 2 题答对反馈正常（ok + 正确答案：Rabbit）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('ok') && document.querySelector('.feedback').innerText.includes('正确答案：Rabbit')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
  if (qi === 2) check('看图选一选答错反馈显示正确答案（无图标，仅英文单词 Happy）', await page.evaluate(() => document.querySelector('.feedback').classList.contains('bad') && document.querySelector('.feedback').innerText.includes('正确答案是「Happy」')), JSON.stringify(await page.evaluate(() => document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim())));
  if (qi === 0) await shot(page, '17c-story-quiz-zh-feedback-1920');
  if (qi < plan001.length - 1) await page.evaluate(() => { window.__played.length = 0; });
  await page.keyboard.press('Enter');
}
check('看图选一选第 2 题：“谁发现了苹果？”题干图为 🐰、选项 Rabbit / Cat / Dog 纯文字、自动播 q_zh_l1_001_q2.mp3', Boolean(seenQZ[0]) && seenQZ[0].prompt === '谁发现了苹果？' && seenQZ[0].picSrc === 'icons/emoji/1f430.svg' && seenQZ[0].picOk && seenQZ[0].optImgs === 0 && seenQZ[0].optTexts === 'Rabbit,Cat,Dog' && seenQZ[0].focused === '0' && seenQZ[0].auto === true, JSON.stringify(seenQZ[0]));
check('看图选一选第 3 题：“兔子心情怎么样？”题干图为 😊、选项 Happy / Sad / Angry 纯文字、自动播 q_zh_l1_001_q3.mp3', Boolean(seenQZ[1]) && seenQZ[1].prompt === '兔子心情怎么样？' && seenQZ[1].picSrc === 'icons/emoji/1f60a.svg' && seenQZ[1].picOk && seenQZ[1].optImgs === 0 && seenQZ[1].optTexts === 'Happy,Sad,Angry' && seenQZ[1].focused === '0' && seenQZ[1].auto === true, JSON.stringify(seenQZ[1]));
await page.waitForSelector('.result-screen', { timeout: 5000 });
await sleep(250);
const res1 = await page.evaluate(() => ({ score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, active: document.activeElement?.dataset?.action, activeId: document.activeElement?.dataset?.id }));
check('句子故事成绩页：答对 2 / 3、焦点在“下一课 l1_002”', res1.score.includes('答对 2 / 3') && res1.starsOn === 2 && res1.active === 'open-lesson' && res1.activeId === 'l1_002', JSON.stringify(res1));
check('句子故事进度与字母单词进度共存于同一 v2 存档', await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || '{}'); return s.version === 2 && s.progress?.l1_001?.bestStars === 2 && s.foundations?.letters?.a?.seen === true && s.foundations?.words?.animals?.bestStars === 5; }, KEY));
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

/* ---------- Service Worker 离线缓存（440 项：273 原有 + 119 表情 SVG + emoji-map.js + 46 条中文题干语音 + quiz-zh.json） ---------- */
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
    hasQuizZh: urls.some(u => u.endsWith('data/quiz-zh.json')),
    hasQZhQ1: urls.some(u => u.endsWith('q_zh_l1_001_q1.mp3')),
    expected: (await (await fetch(base + 'precache.json')).json()).length,
  };
}, BASE);
console.log('SW:', JSON.stringify(swInfo));
check('Service Worker 已接管页面', swInfo.controlled === true && swControlled, JSON.stringify({ controlled: swInfo.controlled, swControlled }));
check('离线缓存升级为全部 440 项（原 393 项 + 46 条中文题干语音 + quiz-zh.json），仅保留 v3.2.1 缓存', swInfo.count === 440 && swInfo.expected === 440 && swInfo.mp3 === 308 && swInfo.m4a === 0 && swInfo.enMp3 === 90 && swInfo.zhMp3 === 64 && swInfo.qZhMp3 === 46 && swInfo.svgEmoji === 119 && swInfo.hasEmojiMap === true && swInfo.hasEmojiApple === true && swInfo.hasQuizZh === true && swInfo.hasQZhQ1 === true && swInfo.keys.length === 1 && swInfo.keys[0] === 'starbud-en-tv-v3.2.1-2026-12-26', JSON.stringify({ count: swInfo.count, expected: swInfo.expected, mp3: swInfo.mp3, m4a: swInfo.m4a, enMp3: swInfo.enMp3, zhMp3: swInfo.zhMp3, qZhMp3: swInfo.qZhMp3, svgEmoji: swInfo.svgEmoji, hasEmojiMap: swInfo.hasEmojiMap, hasQuizZh: swInfo.hasQuizZh, hasQZhQ1: swInfo.hasQZhQ1, keys: swInfo.keys }));
check('离线缓存包含 foundations.json、英文音频、64 条中文释义音频（f_zh_*.mp3）与 46 条故事题中文题干语音（q_zh_*.mp3）', swInfo.hasFoundations && swInfo.hasLetterA && swInfo.hasWordApple && swInfo.hasZhApple && swInfo.hasZhCat && swInfo.hasZhWatermelon && swInfo.hasQuizZh && swInfo.hasQZhQ1 && swInfo.qZhMp3 === 46, JSON.stringify({ hasFoundations: swInfo.hasFoundations, hasQuizZh: swInfo.hasQuizZh, hasQZhQ1: swInfo.hasQZhQ1, qZhMp3: swInfo.qZhMp3 }));

await context.setOffline(true);
await page.goto(BASE + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.lobby-screen', { timeout: 6000 }).catch(() => {});
await sleep(350);
const offlineHome = await page.evaluate(() => ({ lobby: Boolean(document.querySelector('.lobby-screen')), cards: document.querySelectorAll('.chapter-card').length, ctaId: document.querySelector('.cta')?.dataset.id }));
check('断网后刷新仍能打开三站首页大厅', offlineHome.lobby && offlineHome.cards === 3 && offlineHome.ctaId === 'c', JSON.stringify(offlineHome));
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/letter/a'; });
await page.waitForSelector('.letter-screen', { timeout: 5000 }).catch(() => {});
const offlinePop = await page.waitForSelector('.le-pic.pop', { timeout: 7000 }).then(() => true).catch(() => false);
const offlineSeq = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 7000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
const offlineSeenOff = await page.waitForFunction(() => !document.querySelector('.letter-glyph')?.classList.contains('speaking'), null, { timeout: 12000 }).then(() => true).catch(() => false);
const offlineLetter = await page.evaluate(() => ({ letter: document.querySelector('.lg-upper')?.textContent, word: document.querySelector('.le-word')?.textContent, zh: document.querySelector('.le-zh')?.textContent, toast: document.getElementById('toast')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show') }));
check('断网状态下字母页仍可完整播放「字母名 → 例词 apple → 中文 苹果」（离线缓存）', offlineLetter.letter === 'A' && offlineLetter.word === 'apple' && offlineLetter.zh === '苹果' && offlinePop === true && offlineSeenOff && !offlineLetter.toastShow && offlineSeq.join(',') === 'f_letter_a.mp3,f_word_apple.mp3,f_zh_apple.mp3', JSON.stringify({ offlineLetter, offlinePop, offlineSeq }));
await page.evaluate(() => { window.__played.length = 0; location.hash = '#/wordcat/animals'; });
await page.waitForSelector('.wordcat-screen', { timeout: 5000 }).catch(() => {});
await sleep(300);
const offlineCat = await page.evaluate(() => ({ cards: document.querySelectorAll('.word-card').length, seen: document.querySelectorAll('.word-card.seen').length, focus: document.activeElement?.dataset?.id }));
await page.keyboard.press('Enter');
const offlineWordSeq = await page.waitForFunction(() => window.__played.length >= 3, null, { timeout: 8000 })
  .then(() => page.evaluate(() => window.__played.slice(0, 3))).catch(() => []);
check('断网状态下单词分类页仍可打开（6 个词、已听标记保留）', offlineCat.cards === 6 && offlineCat.seen === 6, JSON.stringify(offlineCat));
check('断网状态下单词卡仍按「中文 → 英文 → 英文」朗读（cat：f_zh_cat → f_word_cat × 2）', offlineCat.focus === 'cat' && offlineWordSeq.join(',') === 'f_zh_cat.mp3,f_word_cat.mp3,f_word_cat.mp3', JSON.stringify({ focus: offlineCat.focus, offlineWordSeq }));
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
check('1280×720 首页主按钮高度 ≥ 80px、三张章节卡等高', v2home.ctaH >= 80 && v2home.cards.length === 3 && v2home.cards.every(h => h >= 280), JSON.stringify(v2home));
await shot(p720, '20-lobby-1280');

const layouts = [
  ['#/letters', '.letters-screen', '字母表', () => { const g = document.querySelector('.letters-grid').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), tileH: Math.round(document.querySelector('.ltile').getBoundingClientRect().height), tileW: Math.round(document.querySelector('.ltile').getBoundingClientRect().width) }; }],
  ['#/letter/a', '.letter-screen', '字母详情', () => { const c = document.querySelector('.letter-card').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); const glyph = document.querySelector('.lg-upper').getBoundingClientRect(); return { cardBottom: Math.round(c.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), glyphH: Math.round(glyph.height), glyphFs: getComputedStyle(document.querySelector('.lg-upper')).fontSize, emojiFs: getComputedStyle(document.querySelector('.le-emoji')).fontSize }; }],
  ['#/words', '.words-screen', '单词书', () => { const g = document.querySelector('.cat-grid').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), cardH: Math.round(document.querySelector('.cat-card').getBoundingClientRect().height), nameFs: getComputedStyle(document.querySelector('.cc-name')).fontSize }; }],
  ['#/wordcat/animals', '.wordcat-screen', '动物单词', () => { const g = document.querySelector('.word-grid').getBoundingClientRect(); const f = document.querySelector('.lesson-actions').getBoundingClientRect(); return { gridBottom: Math.round(g.bottom), footTop: Math.round(f.top), footBottom: Math.round(f.bottom), cardH: Math.round(document.querySelector('.word-card').getBoundingClientRect().height), emojiFs: getComputedStyle(document.querySelector('.word-emoji')).fontSize }; }],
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
  const noOverflow = info.scrollW <= 1280 && info.scrollH <= 720 && (info.footBottom === undefined || info.footBottom <= 720) && (info.gridBottom === undefined || info.footTop === undefined || info.gridBottom <= info.footTop);
  check(`1280×720 ${label}页无溢出${info.gridBottom !== undefined ? '且网格不压住底栏' : ''}`, noOverflow, JSON.stringify(info));
  console.log('layout', label, JSON.stringify(info));
}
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
check('旧版 v1 存档（仅 progress）被 v2 正确读取：故事 1 / 20、2 颗星，字母单词从零开始', legacy.ctaId === 'a' && legacy.chStories.includes('已学完 1 / 20') && legacy.statStories.some(s => s.includes('1 / 20')) && legacy.pills.some(p => /\b2\b/.test(p)) && legacy.pills.some(p => /0\s*\/\s*26/.test(p)), JSON.stringify(legacy));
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

// 3) 26 字母 + 48 单词 + 20 课全部完成 → 首页主 CTA 落到句子故事复习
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
check('全部学完：字母 26/26、单词 48/48、故事 20/20 且首页推荐落到句子故事最弱一课 l1_005（复习）', allDone.ctaAction === 'open-lesson' && allDone.ctaId === 'l1_005' && allDone.ctaText.includes('第 3 站') && allDone.ctaText.includes('句子故事') && allDone.ctaText.includes('复习') && allDone.ctaText.includes('Good Morning') && allDone.chLetters.includes('已认识 26 / 26') && allDone.chWords.includes('已听 48 / 48') && allDone.statStories.some(s => s.includes('20 / 20')), JSON.stringify(allDone));
check('全部学完时顶部统计：字母 26/26、单词 48/48、总星数 = 26 字母 + 48 单词星 + 47 课程星 = 121', allDone.pills.some(p => /26\s*\/\s*26/.test(p)) && allDone.pills.some(p => /48\s*\/\s*48/.test(p)) && allDone.pills.some(p => /\b121\b/.test(p)), JSON.stringify(allDone.pills));
await shot(p3, '24-lobby-all-done-1920');

// 4) 损坏存档 / 半损坏 v2 存档容错
await p3.evaluate(k => localStorage.setItem(k, '{broken json!!'), KEY);
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await sleep(300);
const broken = await p3.evaluate(() => ({ cards: document.querySelectorAll('.chapter-card').length, ctaId: document.querySelector('.cta')?.dataset.id, pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()) }));
check('localStorage 内容损坏时自动回退为空进度且不崩溃', broken.cards === 3 && broken.ctaId === 'a' && broken.pills.some(p => /0\s*\/\s*26/.test(p)) && v3.logs.errors.length === 0, JSON.stringify({ broken, err: v3.logs.errors }));

await p3.evaluate(k => localStorage.setItem(k, JSON.stringify({ version: 2, progress: 'oops', foundations: { letters: { a: { seen: true }, b: 'bad', c: { seen: false } }, words: { animals: { seen: ['cat', 'ghost', 42, 'cat'], bestStars: 'abc', attempts: -3, total: 'x' }, nope: null } } })), KEY);
await p3.reload({ waitUntil: 'load' });
await p3.waitForSelector('.lobby-screen');
await sleep(300);
const partial = await p3.evaluate(() => ({ pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), ctaId: document.querySelector('.cta')?.dataset.id }));
check('半损坏的 v2 存档被逐项清洗：仅保留有效 a + 单词 cat（非法项/负数/字符串忽略）', partial.pills.some(p => /1\s*\/\s*26/.test(p)) && partial.pills.some(p => /1\s*\/\s*48/.test(p)) && partial.ctaId === 'b' && v3.logs.errors.length === 0, JSON.stringify({ partial, err: v3.logs.errors }));
check('兼容性测试全程无外部请求 / 无失败资源', v3.logs.external.length === 0 && v3.logs.failed.filter(u => !u.includes('ERR_ABORTED')).length === 0, JSON.stringify({ ext: v3.logs.external.slice(0, 3), failed: v3.logs.failed.slice(0, 3) }));
await v3.context.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n==== 共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length} ====`);
if (failed.length) { failed.forEach(f => console.log('FAILED:', f.name, '::', f.detail)); process.exitCode = 1; }
