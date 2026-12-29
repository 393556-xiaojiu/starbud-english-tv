// 星芽英语 TV v3.3 端到端验证脚本（Playwright + 系统 Chrome，模拟电视遥控器按键）
// v3.3 重点：词库扩容 —— 8 类共 365 词（颜色 15 个常用色：动物 / 水果 / 数字 / 人物 / 身体 / 交通 / 食物各 50 词 + 颜色 15 词；v3.11.4 颜色由 12 色扩到 15 色）；
//         分类页 5 列 × 2 行每页 10 卡 + 翻页（按钮与行尾/行首方向键自动翻页）；小测只考听过的词（v3.11.10 起：至少听过 3 个才能开测，题目与 3 个选项都只来自已听词，题数 = 已听词数、最多 10 题）；数字类小测答题前选项不显示中文（v3.11.11 起：只留数字牌图，选完对 / 错后才显示中文释义，其他 7 类仍按 v3.10.0 答题前就显示选项中文）；
//         系统表情没有的词（数字 11–50、部分水果 / 人物 / 身体部位）改用自绘本地 SVG（x:xxx → icons/emoji/x-*.svg）。
// 覆盖：三站首页、26 字母章节、365 词 + 动画 + 翻页 + 只考已听词的小测（v3.11.11 数字类答题前不露中文）+ 自定义图标、旧版句子故事回归、存档兼容/容错、SW 离线、1280×720、数学乐园全页一屏与底栏字幕不遮挡（v3.11.12）、数学乐园首页（游戏地图）一屏（v3.11.13）。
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
check('首页统计初始为 0 / 26 字母、0 / 365 单词，章节卡与导语同步为“8 类 · 365 个单词”', lobby0.pills.some(p => p.includes('0') && p.includes('/ 26')) && lobby0.pills.some(p => p.includes('0') && p.includes('/ 365')) && lobby0.wordsSub === '8 类 · 365 个单词' && lobby0.lead.includes('365 个常用单词'), JSON.stringify({ pills: lobby0.pills, sub: lobby0.wordsSub, lead: lobby0.lead }));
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
check('单词书标题更新为“先中文后英文 · 8 类 365 词”', wordsPage.title.includes('先中文后英文') && wordsPage.title.includes('8 类 365 词'), wordsPage.title);
check('单词书 7 类各 50 个常用词、颜色类 15 个常用色（v3.11.4 颜色由 12 扩到 15）', wordsPage.descs.filter(d => d.includes('50 个常用词 · 先中文后英文')).length === 7 && wordsPage.descs.filter(d => d.includes('15 个常用词 · 先中文后英文')).length === 1 && wordsPage.counts.join(',') === '已听 0 / 50,已听 0 / 50,已听 0 / 15,已听 0 / 50,已听 0 / 50,已听 0 / 50,已听 0 / 50,已听 0 / 50' && wordsPage.pill.replace(/\s+/g, ' ').trim() === '已听 0 / 365', JSON.stringify({ descs: wordsPage.descs, counts: wordsPage.counts, pill: wordsPage.pill }));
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
check('动物分类无溢出，底栏有“🧩 听一听 · 选图片”入口，卡片提示“听中文和英文”，底栏提示“小测只考听过的词”', catPage.sceneH <= 1080 && catPage.quizBtn.includes('听一听 · 选图片') && catPage.firstState.includes('听中文和英文') && catPage.tip.includes('每页 10 个词') && catPage.tip.includes('可翻页') && catPage.tip.includes('先读中文再读两遍英文') && catPage.tip.includes('小测只考听过的词'), JSON.stringify({ sceneH: catPage.sceneH, quizBtn: catPage.quizBtn, firstState: catPage.firstState, tip: catPage.tip }));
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
const seenAnimalIds = ['cat', 'dog', 'rabbit', 'bear'];
const wq0OptsOk = Boolean(wq0Word) && wq0.ids.length === 3 && new Set(wq0.ids).size === 3 && wq0.ids.includes(wq0Word.id) && wq0.ids.every(id => seenAnimalIds.includes(id));
check('v3.11.10 小测“👂 听一听 · 选图片”只考听过的词：动物类已听 4 个（cat/dog/rabbit/bear）→ 只有 4 题、4 个进度点，题目与 3 个选项都只来自这 4 个已听词；三选一 + 中文释义（v3.10.0 起）', wq0.opts === 3 && wq0.dots === 4 && wq0.words.length === 3 && wq0.words.every((w, i) => w && animals.words.find(x => x.id === wq0.ids[i])?.zh === w) && new Set(wq0.words).size === 3 && wq0.type.includes('听一听 · 选图片') && wq0.chip.includes('听一听 · 选图片') && wq0.count.includes('第 1 / 4 题') && Boolean(wq0Word) && seenAnimalIds.includes(wq0Word.id) && wq0OptsOk, JSON.stringify({ wq0, seenAnimalIds }));
check(`答题前题面只显示大号英文「${wq0.en}」（已听 4 词之一、选项含正确图与 2 个已听干扰项）、不提前显示中文`, wq0.hasZh === false && Boolean(wq0Word) && wq0.en === wq0Word.en && wq0.qAria.includes(wq0.en) && !wq0.qAria.includes(wq0Word.zh) && wq0.sub.includes('听英文') && !wq0.sub.includes(wq0Word.zh) && wq0.qEnFs >= 60, JSON.stringify({ hasZh: wq0.hasZh, en: wq0.en, zh: wq0Word?.zh, qAria: wq0.qAria, sub: wq0.sub, qEnFs: wq0.qEnFs }));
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

// 动态答题（v3.11.10：只考已听 4 词 → 4 题）：第 1 题对、第 2 题错、第 3–4 题对 → 3 / 4
const plan = [true, false, true, true];
let quizLog = [];
let quizOptsOk = true;
for (let qi = 0; qi < plan.length; qi += 1) {
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 4 题`), qi, { timeout: 4000 });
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
  const idsValid = Boolean(word) && seenAnimalIds.includes(word.id) && st.ids.length === 3 && new Set(st.ids).size === 3 && st.ids.includes(word.id) && st.ids.every(id => seenAnimalIds.includes(id));
  if (!idsValid) quizOptsOk = false;
  const correctIdx = st.ids.findIndex(id => id === word.id);
  const wrongIdx = st.ids.findIndex(id => id !== word.id);
  const targetIdx = plan[qi] ? correctIdx : wrongIdx;
  const curIdx = Number(st.cur);
  const key = targetIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(targetIdx - curIdx); k += 1) await page.keyboard.press(key);
  const moved = await active(page);
  if (qi === 0) check('小测方向键可移动到目标选项', moved.optIdx === String(targetIdx), JSON.stringify({ cur: st.cur, target: targetIdx, moved }));
  check(`第 ${qi + 1} 题作答前题面只显示英文「${word.en}」不露中文释义、选项图下方显示各自中文释义${qi === 0 ? '（第 1 题自动朗读已在前面验证）' : '、只读英文 1 次'}、3 个选项都来自已听 4 词`, st.hasZh === false && st.zh === '' && st.en === word.en && st.preWords.length === 3 && st.preWords.every((w, i) => w && animals.words.find(x => x.id === st.ids[i])?.zh === w) && idsValid && (qi === 0 || st.played.join(',') === word.audio), JSON.stringify({ hasZh: st.hasZh, en: st.en, ids: st.ids, preWords: st.preWords, played: st.played }));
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
check('v3.11.10 已听 4 词一轮小测正好 4 题，就是这 4 个已听词（cat/dog/rabbit/bear 各一次、不出没学过的词）', quizLog.length === 4 && quizDistinct === 4 && quizOptsOk && quizLog.every(q => seenAnimalIds.includes(animals.words.find(w => w.en === q.en).id)), JSON.stringify({ distinct: quizDistinct, words: quizLog.map(q => q.en) }));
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
check('完成 4 题后跳到单词成绩页 #/wordresult/animals', wres.url === '#/wordresult/animals', wres.url);
check('v3.11.10 单词成绩页：按本轮题数显示“答对 3 / 4”题、点亮 3 颗星（共 4 颗）、新纪录、彩带', wres.score.includes('答对 3 / 4') && wres.score.includes('新纪录') && wres.starsOn === 3 && wres.starsAll === 4 && wres.title.includes('闯关成功') && wres.confetti > 0 && !wres.missing, JSON.stringify(wres));
check('成绩页默认焦点在“下一类：🍎 水果 Fruits →”', wres.active === 'open-wordcat' && wres.activeId === 'fruits' && wres.activeText.includes('下一类') && wres.activeText.includes('水果') && wres.next.includes('水果') && wres.next.includes('共 50 个词'), JSON.stringify({ active: wres.active, id: wres.activeId, t: wres.activeText, next: wres.next }));
check('成绩写入存档（animals: bestStars=3 / attempts=1 / seen=4 / total=10 满星基数不变）', await page.evaluate(k => { const a = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.animals; return a?.bestStars === 3 && a?.attempts === 1 && a?.seen?.length === 4 && a?.total === 10 && ['cat', 'dog', 'rabbit', 'bear'].every(id => a?.seen?.includes(id)); }, KEY));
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
check('成绩页按「🏠 返回主页」回到首页大厅 #/home，进度保留（5 颗星 = 2 字母 + 3 单词小测、2 / 26 字母、4 / 365 单词）', afterHome.url === '#/home' && afterHome.cards === 4 && afterHome.pills.some(p => /\b5\b/.test(p)) && afterHome.pills.some(p => /2\s*\/\s*26/.test(p)) && afterHome.pills.some(p => /4\s*\/\s*365/.test(p)), JSON.stringify(afterHome));
// 回到成绩页（按存档成绩渲染）再按 OK 进入下一类“水果”
await page.evaluate(() => { location.hash = '#/wordresult/animals'; });
await page.waitForSelector('.result-screen', { timeout: 4000 });
await sleep(350);
const wresBack = await page.evaluate(() => ({ active: document.activeElement?.dataset?.action, activeId: document.activeElement?.dataset?.id, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, homeBtn: Boolean(document.querySelector('.result-actions [data-action="home"]')) }));
check('重新打开成绩页 #/wordresult/animals（同一会话，本轮成绩仍在）：显示答对 3 / 4、3 颗亮星，默认焦点仍是“下一类：🍎 水果 Fruits →”，返回主页按钮仍在', wresBack.active === 'open-wordcat' && wresBack.activeId === 'fruits' && wresBack.score.includes('答对 3 / 4') && wresBack.starsOn === 3 && wresBack.homeBtn, JSON.stringify(wresBack));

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

// 水果翻到第 3 页：pear / plum / durian 等透明底实物照片（p-fruit-*.png）在应用内正常显示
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
check('v3.11.3 水果第 3 页 10 张卡：全部使用透明底实物照片 PNG（p-fruit-pear / p-fruit-plum / p-fruit-durian 等，不再是白底 WebP）且加载成功', fruitP3.pager === '第 3 / 5 页 · 第 21–30 个词' && fruitP3.en.join(',') === 'green apple,pear,plum,pomegranate,persimmon,fig,papaya,dragon fruit,lychee,durian' && fruitP3.focus === 'green apple' && fruitP3.imgs.length === 10 && fruitP3.imgs.every(x => x.hasImg && x.ok && /^icons\/emoji\/p-fruit-[a-z]+\.png$/.test(x.src)) && fruitP3.imgs.find(x => x.id === 'pear').src === 'icons/emoji/p-fruit-pear.png' && fruitP3.imgs.find(x => x.id === 'plum').src === 'icons/emoji/p-fruit-plum.png' && fruitP3.imgs.find(x => x.id === 'durian').src === 'icons/emoji/p-fruit-durian.png', JSON.stringify(fruitP3));
await shot(page, '13b-wordcat-fruits-page3-1920');

// Escape → 单词书：动物卡显示已听 4 / 50 与小测 3 / 10，仍是推荐分类（还有 46 个词没听）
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
check('返回单词书：动物卡显示“已听 4 / 50”与“⭐ 小测最好 3 / 10”，进度条 8%，顶部“已听 4 / 365”', words2.animals.includes('已听 4 / 50') && words2.animals.includes('⭐ 小测最好 3 / 10') && words2.animalsBar === 'width:8%' && /已听\s*4\s*\/\s*365/.test(words2.topPill), JSON.stringify({ t: words2.animals, bar: words2.animalsBar, pill: words2.topPill }));
check('单词书推荐焦点仍停在“动物”（该分类还有 46 个词没听）', words2Active.action === 'open-wordcat' && words2Active.id === 'animals', JSON.stringify(words2Active));
await shot(page, '14-words-after-quiz-1920');

// Escape → 首页：统计 2 字母 + 3 单词小测 = 5 颗星；字母 2 / 26、单词 4 / 365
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
check('首页统计更新：⭐ 5 颗星（2 字母 + 3 单词小测）、2 / 26 字母、4 / 365 单词', lobby2.pills.some(p => /\b5\b/.test(p) && p.includes('颗星')) && lobby2.pills.some(p => /2\s*\/\s*26/.test(p)) && lobby2.pills.some(p => /4\s*\/\s*365/.test(p)), JSON.stringify(lobby2.pills));
check('首页单词章节卡显示“已听 4 / 365”与小测 ⭐ 3', lobby2.chWords.includes('已听 4 / 365') && lobby2.chWords.includes('小测 ⭐ 3'), lobby2.chWords);
check('首页仍优先推荐未学完的字母 C（先字母，后单词）', lobby2.ctaAction === 'open-letter' && lobby2.ctaId === 'c', JSON.stringify({ a: lobby2.ctaAction, id: lobby2.ctaId }));
await shot(page, '15-lobby-progress-1920');

// 刷新后进度保持
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.lobby-screen');
await sleep(400);
const lobbyReload = await page.evaluate(() => ({ pills: Array.from(document.querySelectorAll('.brand-stats .pill')).map(p => p.innerText.replace(/\s+/g, ' ').trim()), ctaId: document.querySelector('.cta')?.dataset.id }));
check('刷新页面后字母 / 单词 / 星星进度全部保持', lobbyReload.ctaId === 'c' && lobbyReload.pills.some(p => /2\s*\/\s*26/.test(p)) && lobbyReload.pills.some(p => /4\s*\/\s*365/.test(p)) && lobbyReload.pills.some(p => /\b5\b/.test(p)), JSON.stringify(lobbyReload.pills));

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
check('句子故事进度与字母单词进度共存于同一 v2 存档', await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || '{}'); return s.version === 2 && s.progress?.l1_001?.bestStars === 2 && s.foundations?.letters?.a?.seen === true && s.foundations?.words?.animals?.bestStars === 3; }, KEY));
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

/* ---------- v3.4.0 颜色扩到 12 个常用色；v3.11.4 扩到 15 个常用色（红黄蓝绿紫粉 + 橙黑白棕灰金 + 银米青；2 页 + 10 题小测） ---------- */
const colorsCat = found.categories.find(c => c.id === 'colors');
const fruitsCat = found.categories.find(c => c.id === 'fruits');
const colorEn = colorsCat.words.map(w => w.en).join(',');
const colorZh = colorsCat.words.map(w => w.zh).join(',');
check('v3.11.4 词库颜色类扩到 15 个常用色（红黄蓝绿紫粉 + 橙黑白棕灰金 + 银 silver / 米 beige / 青 cyan），8 类总词数 365', found.categories.length === 8 && colorsCat.words.length === 15 && colorEn === 'red,yellow,blue,green,purple,pink,orange,black,white,brown,gray,gold,silver,beige,cyan' && colorZh === '红色,黄色,蓝色,绿色,紫色,粉色,橙色,黑色,白色,棕色,灰色,金色,银色,米色,青色' && found.categories.reduce((sum, c) => sum + c.words.length, 0) === 365, JSON.stringify({ n: colorsCat.words.length, colorEn, colorZh }));
const newColors114 = ['silver', 'beige', 'cyan'].map(id => colorsCat.words.find(w => w.id === id));
check('v3.11.4 新增 3 色数据完整：silver 银色 / beige 米色 / cyan 青色 带美式音标（ˈsɪlvɚ / ˈbeɪʒ / ˈsaɪæn）、自绘圆点 x:color-*、英文音频 f_word_*.mp3 与中文音频 f_zh_*.mp3', newColors114.every((w, i) => w && w.en === ['silver', 'beige', 'cyan'][i] && w.zh === ['银色', '米色', '青色'][i] && w.ipa === ['ˈsɪlvɚ', 'ˈbeɪʒ', 'ˈsaɪæn'][i] && w.emoji === 'x:color-' + w.en && w.audio === 'f_word_' + w.en + '.mp3' && w.zhAudio === 'f_zh_' + w.en + '.mp3') && colorsCat.words.find(w => w.id === 'silver').anim === 'wiggle' && colorsCat.words.find(w => w.id === 'beige').anim === 'sway' && colorsCat.words.find(w => w.id === 'cyan').anim === 'float', JSON.stringify(newColors114));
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
check('v3.11.4 颜色分类 15 词分 2 页：第 1 页 10 张卡（5 列 × 2 行：red…brown），标题“共 15 词”、顶栏“已听 0 / 15”“⭐ 小测 0 / 10”、翻页条“第 1 / 2 页 · 第 1–10 个词”（上一页禁用、下一页可用）', colP1.title.includes('颜色') && colP1.title.includes('Colors') && colP1.title.includes('共 15 词') && colP1.cards === 10 && colP1.cols === 5 && colP1.rows === 2 && colP1.en.join(',') === 'red,yellow,blue,green,purple,pink,orange,black,white,brown' && colP1.zh.join(',') === '红色,黄色,蓝色,绿色,紫色,粉色,橙色,黑色,白色,棕色' && colP1.pager === '第 1 / 2 页 · 第 1–10 个词' && colP1.prevDisabled === true && colP1.nextDisabled === false && /已听\s*0\s*\/\s*15/.test(colP1.pill) && /小测\s*0\s*\/\s*10/.test(colP1.quizPill) && colP1.sceneH <= 1080, JSON.stringify({ title: colP1.title, cards: colP1.cards, en: colP1.en, pager: colP1.pager, prev: colP1.prevDisabled, next: colP1.nextDisabled, pill: colP1.pill, quizPill: colP1.quizPill }));
const cImg = id => colP1.imgs.find(x => x.id === id)?.src;
check('颜色第 1 页 10 张卡图标全部加载成功：红黄蓝绿紫粉沿用 Twemoji（1f534/1f7e1/1f535/1f7e2/1f7e3/1f338），新增橙 1f7e0、黑 26ab、白自绘 x-color-white、棕 1f7e4', colP1.imgs.length === 10 && colP1.imgs.every(x => x.ok) && cImg('red') === 'icons/emoji/1f534.svg' && cImg('yellow') === 'icons/emoji/1f7e1.svg' && cImg('blue') === 'icons/emoji/1f535.svg' && cImg('green') === 'icons/emoji/1f7e2.svg' && cImg('purple') === 'icons/emoji/1f7e3.svg' && cImg('pink') === 'icons/emoji/1f338.svg' && cImg('orange') === 'icons/emoji/1f7e0.svg' && cImg('black') === 'icons/emoji/26ab.svg' && cImg('white') === 'icons/emoji/x-color-white.svg' && cImg('brown') === 'icons/emoji/1f7e4.svg' && colP1.anims.every(a => a && a !== 'none'), JSON.stringify(colP1.imgs));
check('颜色第 1 页默认焦点在第一个未听色 red', colP1Active.action === 'play-word' && colP1Active.cat === 'colors' && colP1Active.id === 'red', JSON.stringify(colP1Active));
await shot(page, '25-colors-page1-1920');

// 翻到第 2 页：5 张卡（gray / gold / silver / beige / cyan，全部自绘圆点）
await page.locator('.word-pager [data-action="word-page"][data-dir="1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('.word-card').length === 5 && [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 6000 }).catch(() => {});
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
check('v3.11.4 翻到颜色第 2 页：5 张卡（gray 灰色 / gold 金色 / silver 银色 / beige 米色 / cyan 青色，全部为自绘圆点 x-color-*.svg），翻页条“第 2 / 2 页 · 第 11–15 个词”，上一页可用、下一页禁用，焦点在 gray，卡片无溢出', colP2.cards === 5 && colP2.en.join(',') === 'gray,gold,silver,beige,cyan' && colP2.zh.join(',') === '灰色,金色,银色,米色,青色' && colP2.pager === '第 2 / 2 页 · 第 11–15 个词' && colP2.prevDisabled === false && colP2.nextDisabled === true && colP2.imgs.length === 5 && colP2.imgs.every(x => x.ok && x.src === 'icons/emoji/x-color-' + x.id + '.svg') && colP2Active.action === 'play-word' && colP2Active.id === 'gray' && colP2.sceneH <= 1080 && colP2.cardH > 300, JSON.stringify({ colP2, colP2Active }));
await shot(page, '25b-colors-page2-1920');

// 听 gray：f_zh_gray → f_word_gray × 2
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
const grayDone = await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="gray"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const graySeq = await page.evaluate(() => window.__played.slice());
check('第 2 页灰色 gray 按 OK 按「中文 → 英文 → 英文」朗读：f_zh_gray → f_word_gray × 2', grayDone && graySeq.join(',') === 'f_zh_gray.mp3,f_word_gray.mp3,f_word_gray.mp3', JSON.stringify({ grayDone, graySeq }));

// v3.11.4 新增颜色：第 2 页银色 silver 按 OK → f_zh_silver → f_word_silver × 2
await page.locator('.word-card[data-id="silver"]').focus();
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await sleep(170);
const silverPlay = await page.evaluate(() => { const c = document.querySelector('.word-card[data-id="silver"]'); return { playing: c?.classList.contains('is-playing'), state: c?.querySelector('.word-state')?.textContent, zh: c?.querySelector('.word-zh')?.textContent }; });
const pSilver = await playerInfo(page);
check('v3.11.4 银色 silver 卡片中文为“银色”，按 OK 先播 f_zh_silver.mp3、显示“正在读：银色 → silver”', silverPlay.zh === '银色' && pSilver.file === 'f_zh_silver.mp3' && silverPlay.playing === true && silverPlay.state.includes('正在读：银色 → silver'), JSON.stringify({ silverPlay, pSilver }));
const silverDone = await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="silver"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const silverSeq = await page.evaluate(() => window.__played.slice());
check('v3.11.4 银色 silver 完整朗读顺序为 f_zh_silver → f_word_silver × 2', silverDone && silverSeq.join(',') === 'f_zh_silver.mp3,f_word_silver.mp3,f_word_silver.mp3', JSON.stringify({ silverDone, silverSeq }));

// 点「◀ 上一页」回第 1 页，听 orange：中文用专属 f_zh_orange-color.mp3（不串水果的“橙子”）
await page.locator('.word-pager [data-action="word-page"][data-dir="-1"]').focus();
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('.word-card').length === 10, null, { timeout: 4000 }).catch(() => {});
await sleep(250);
const colBack = await page.evaluate(() => ({ pager: document.querySelector('.pager-info')?.textContent.replace(/\s+/g, ' ').trim(), focus: document.activeElement?.dataset?.id, focusAction: document.activeElement?.dataset?.action, pill: document.querySelector('[data-wc-pill]')?.textContent }));
check('从颜色第 2 页点「◀ 上一页」回到第 1 页：翻页条“第 1 / 2 页 · 第 1–10 个词”，焦点自动落在第一个未听色 red，顶部“已听 2 / 15”（gray + silver）', colBack.pager === '第 1 / 2 页 · 第 1–10 个词' && colBack.focus === 'red' && colBack.focusAction === 'play-word' && /已听\s*2\s*\/\s*15/.test(colBack.pill), JSON.stringify(colBack));
await page.locator('.word-card[data-id="orange"]').focus();
await page.evaluate(() => { window.__played.length = 0; });
await page.keyboard.press('Enter');
await sleep(170);
const orangePlay = await page.evaluate(() => { const c = document.querySelector('.word-card[data-id="orange"]'); return { playing: c?.classList.contains('is-playing'), state: c?.querySelector('.word-state')?.textContent, zh: c?.querySelector('.word-zh')?.textContent, pill: document.querySelector('[data-wc-pill]')?.textContent }; });
const pOrange = await playerInfo(page);
check('橙色 orange 卡片中文为“橙色”，按 OK 先播专属中文释义 f_zh_orange-color.mp3（不是水果的 f_zh_orange.mp3），卡片显示“正在读：橙色 → orange”，顶部“已听 3 / 15”', orangePlay.zh === '橙色' && pOrange.file === 'f_zh_orange-color.mp3' && orangePlay.playing === true && orangePlay.state.includes('正在读：橙色 → orange') && /已听\s*3\s*\/\s*15/.test(orangePlay.pill), JSON.stringify({ orangePlay, pOrange }));
const orangeDone = await page.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="orange"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const orangeSeq = await page.evaluate(() => window.__played.slice());
check('橙色 orange 完整朗读顺序为 f_zh_orange-color → f_word_orange × 2', orangeDone && orangeSeq.join(',') === 'f_zh_orange-color.mp3,f_word_orange.mp3,f_word_orange.mp3', JSON.stringify({ orangeDone, orangeSeq }));

// 颜色小测（v3.11.10）：只听 gray / silver / orange 3 个已听色 → 3 题，题目与选项都只来自这 3 色；全对 → 3 / 3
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
  optIds: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
  hasZh: Boolean(document.querySelector('.quiz-q .qq-zh')),
  sceneH: document.getElementById('scene').scrollHeight,
}));
const seenColorIds = ['gray', 'silver', 'orange'];
check('v3.11.10 颜色小测只考听过的词：已听 3 色（gray/silver/orange）→ 3 题、3 个进度点、“第 1 / 3 题”、三选一（3 个选项都在已听 3 色内），答题前只显示英文不露中文', cq0.url === '#/wordquiz/colors' && cq0.dots === 3 && cq0.count.includes('第 1 / 3 题') && cq0.opts === 3 && cq0.hasZh === false && seenColorIds.includes(colorsCat.words.find(w => w.en === cq0.en)?.id) && cq0.optIds.length === 3 && new Set(cq0.optIds).size === 3 && cq0.optIds.every(id => seenColorIds.includes(id)) && cq0.sceneH <= 1080, JSON.stringify(cq0));
await shot(page, '25c-colors-quiz-1920');
let cqLog = [];
let cqAllOk = true;
for (let qi = 0; qi < 3; qi += 1) {
  await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 3 题`), qi, { timeout: 5000 });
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
  const idsOk = Boolean(w) && seenColorIds.includes(w.id) && st.opts === 3 && new Set(st.ids).size === 3 && st.ids.includes(w.id) && st.ids.every(id => seenColorIds.includes(id));
  const imgsOk = st.optImgs.length === 3 && st.optImgs.every(i => i.ok && /^icons\/emoji\/[^/]+\.svg$/.test(i.src));
  if (!idsOk || !imgsOk || st.hasZh || !st.animNone) cqAllOk = false;
  cqLog.push({ en: st.en, ok: idsOk && imgsOk && !st.hasZh && st.animNone });
  await page.locator(`.wq-opt[data-id="${w.id}"]`).focus();
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback.ok', { timeout: 3000 });
  await page.keyboard.press('Enter');
}
check('v3.11.10 颜色小测 3 题每题 3 张选项图全部静止（animationName none、无 anim-* 类），同时图片均成功加载', cqAllOk && cqLog.length === 3, JSON.stringify(cqLog));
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
check('v3.11.10 颜色小测 3 题就是已听的 gray / silver / orange（不出没学过的颜色），每题选项也只在已听 3 色内、3 张选项图静止且加载成功、答题前不露中文', cqLog.length === 3 && new Set(cqLog.map(x => x.en)).size === 3 && cqLog.every(x => x.ok) && cqLog.every(x => seenColorIds.includes(colorsCat.words.find(w => w.en === x.en)?.id)) && cqLog.map(x => colorsCat.words.find(w => w.en === x.en)?.id).sort().join(',') === 'gray,orange,silver', JSON.stringify({ words: cqLog.map(x => x.en), allOk: cqAllOk }));
check('v3.11.10 颜色小测 3 题全对：成绩页按本轮题数显示「全对！听力小达人！」答对 3 / 3、点亮 3 颗星（共 3 颗）、新纪录', cqRes.url === '#/wordresult/colors' && cqRes.title === '全对！听力小达人！' && cqRes.sub.includes('颜色') && cqRes.score.includes('答对 3 / 3') && cqRes.score.includes('新纪录') && cqRes.starsOn === 3 && cqRes.starsAll === 3 && !cqRes.missing, JSON.stringify(cqRes));
check('颜色成绩页默认焦点在「下一类：🔢 数字 Numbers →」，第二行两行按钮结构保留「🏠 返回主页」', cqRes.active === 'open-wordcat' && cqRes.activeId === 'numbers' && cqRes.activeText.includes('下一类') && cqRes.activeText.includes('数字') && cqRes.next.includes('共 50 个词') && cqRes.homeBtn && cqRes.rows === 2, JSON.stringify({ active: cqRes.active, id: cqRes.activeId, t: cqRes.activeText, next: cqRes.next, rows: cqRes.rows }));
await shot(page, '25d-colors-result-1920');
check('颜色小测成绩写入存档（colors: bestStars=3 / attempts=1 / total=10 满星基数 / seen=[gray, silver, orange]）', await page.evaluate(k => { const c = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.colors; return c?.bestStars === 3 && c?.attempts === 1 && c?.total === 10 && c?.seen?.length === 3 && c.seen.includes('gray') && c.seen.includes('silver') && c.seen.includes('orange'); }, KEY));
await page.evaluate(() => { location.hash = '#/words'; });
await page.waitForSelector('.words-screen', { timeout: 4000 });
await sleep(350);
const wordsCol = await page.evaluate(() => ({
  colors: document.querySelector('.cat-card[data-id="colors"]')?.innerText.replace(/\s+/g, ' ').trim(),
  colorsBar: document.querySelector('.cat-card[data-id="colors"] .ch-bar i')?.getAttribute('style'),
  colorsDesc: document.querySelector('.cat-card[data-id="colors"] .cc-desc')?.textContent.trim(),
  topPill: document.querySelector('.top-pills .pill')?.textContent,
}));
check('单词书颜色卡同步：“15 个常用词 · 先中文后英文”、已听 3 / 15、⭐ 小测最好 3 / 10、进度条 20%，顶部“已听 7 / 365”（动物 4 + 颜色 3）', wordsCol.colorsDesc === '15 个常用词 · 先中文后英文' && wordsCol.colors.includes('已听 3 / 15') && wordsCol.colors.includes('⭐ 小测最好 3 / 10') && wordsCol.colorsBar === 'width:20%' && /已听\s*7\s*\/\s*365/.test(wordsCol.topPill), JSON.stringify(wordsCol));

/* ---------- v3.7.0：水果 50 + 身体 50 改用实物照片；v3.11.3：白底 WebP → 透明底 PNG（icons/emoji/p-*.png，320×320，调色板 + tRNS） ---------- */
const fnd = await (await fetch(BASE + 'data/foundations.json')).json();
const photoMapSrc = await (await fetch(BASE + 'data/emoji-map.js')).text();
const photoMap = JSON.parse(photoMapSrc.match(/window\.STARBUD_EMOJI = (\{[\s\S]*\});/)[1]);
const fruitWords = fnd.categories.find(c => c.id === 'fruits').words;
const bodyWords = fnd.categories.find(c => c.id === 'body').words;
const photoKeys = [...fruitWords.map(w => ({ w: w.id, key: w.emoji, want: 'p:fruit-' + w.id.replace(/ /g, '') })), ...bodyWords.map(w => ({ w: w.id, key: w.emoji, want: 'p:body-' + w.id.replace(/ /g, '') }))];
const photoKeyBad = photoKeys.filter(x => x.key !== x.want || !/^p-(fruit|body)-[a-z]+\.png$/.test(photoMap[x.key] || ''));
const photoFiles = [...new Set(photoKeys.map(x => photoMap[x.want]))];
const allOldGone = [...fruitWords, ...bodyWords].every(w => !/^x:/.test(w.emoji)) && !Object.keys(photoMap).some(k => /^x:(fruit|body)-/.test(k));
const oldWebpLeft = Object.values(photoMap).filter(v => /\.webp$/i.test(v));
const photoLoad = await page.evaluate(async (files) => {
  const bad = []; const dims = {}; const meta = {}; let bytes = 0; let withTrns = 0;
  const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  await Promise.all(files.map(async (f) => {
    const url = 'icons/emoji/' + f;
    try {
      const res = await fetch(url); const buf = await res.arrayBuffer(); bytes += buf.byteLength;
      const head = new Uint8Array(buf.slice(0, 33));
      const sig = PNG_SIG.every((b, i) => head[i] === b);
      const dv = new DataView(buf.slice(0, 33));
      const w = dv.getUint32(16), h = dv.getUint32(20), bitDepth = head[24], colorType = head[25];
      /* 调色板 PNG（colorType 3）带 tRNS 透明表 → 背景真正透明；RGBA（colorType 6）自带 alpha */
      const bytesU8 = new Uint8Array(buf);
      let hasTrns = false;
      for (let i = 33; i < bytesU8.length - 3; i += 1) { if (bytesU8[i] === 116 && bytesU8[i + 1] === 82 && bytesU8[i + 2] === 78 && bytesU8[i + 3] === 83) { hasTrns = true; break; } }
      if (hasTrns) withTrns += 1;
      const ok = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => resolve({ w: 0, h: 0 }); i.src = url; });
      dims[f] = ok.w + 'x' + ok.h; meta[f] = { w, h, bitDepth, colorType, hasTrns, bytes: buf.byteLength };
      if (!res.ok || res.headers.get('content-type') !== 'image/png' || !sig || w !== 320 || h !== 320 || ok.w !== 320 || ok.h !== 320 || !(colorType === 3 && hasTrns) || buf.byteLength < 2000) bad.push({ f, status: res.status, type: res.headers.get('content-type'), sig, w, h, colorType, hasTrns, bytes: buf.byteLength });
    } catch (e) { bad.push({ f, err: String(e) }); }
  }));
  return { count: files.length, bad, bytes, withTrns, dimsSample: { 'p-fruit-loquat.png': dims['p-fruit-loquat.png'], 'p-body-eyebrow.png': dims['p-body-eyebrow.png'], 'p-fruit-watermelon.png': dims['p-fruit-watermelon.png'] }, metaSample: { 'p-fruit-banana.png': meta['p-fruit-banana.png'], 'p-body-hair.png': meta['p-body-hair.png'] } };
}, photoFiles);
check('v3.11.3 水果 50 + 身体 50 词全部为透明底实物照片：「水果」「身体」两类 foundations.json 的 emoji 键均为 p:fruit-<slug> / p:body-<slug>（50 + 50），emoji-map.js 里全部指向 p-*.png（已无任何 p-*.webp 引用），旧 x:fruit-* / x:body-* 键已清除', photoKeys.length === 100 && photoKeyBad.length === 0 && photoFiles.length === 100 && allOldGone && oldWebpLeft.length === 0 && photoFiles.every(f => /^p-(fruit|body)-[a-z]+\.png$/.test(f)), JSON.stringify({ keys: photoKeys.length, files: photoFiles.length, bad: photoKeyBad.slice(0, 5), allOldGone, oldWebpLeft: oldWebpLeft.slice(0, 5) }));
check('v3.11.3 透明 PNG 资源：100 张 p-*.png 均可访问、content-type=image/png、PNG 签名合法、每张 320×320、全部为带 tRNS 的调色板透明图（去掉了白底）、单张 ≥ 2 KB 且合计 ≤ 3 MB', photoLoad.count === 100 && photoLoad.bad.length === 0 && photoLoad.withTrns === 100 && photoLoad.bytes > 1500000 && photoLoad.bytes <= 3000000 && photoLoad.dimsSample['p-fruit-loquat.png'] === '320x320' && photoLoad.dimsSample['p-body-eyebrow.png'] === '320x320' && photoLoad.dimsSample['p-fruit-watermelon.png'] === '320x320', JSON.stringify({ count: photoLoad.count, bad: photoLoad.bad.slice(0, 5), bytes: photoLoad.bytes, withTrns: photoLoad.withTrns, sample: photoLoad.dimsSample, meta: photoLoad.metaSample }));

/* ---------- Service Worker 离线缓存（v3.11.12：1919 项 = 1400 项英语资源 + 519 项数学乐园 math/：1 页面 + 14 脚本 + 2 样式 + 489 语音 + 1 视频 + 12 图片） ---------- */
const swSource = await (await fetch(BASE + 'sw.js')).text();
const swCode = swSource.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
check("v3.11.17 Service Worker：缓存名升级为 v3.12.1-2026-12-29（旧缓存自动清理；预缓存课堂标注脚本 annotate.js 等 2704 项，含数学 783 条整句语音与 01b / 02b 脚本），保留 v3.5.1 性能优化（精确 URL 匹配不再用 ignoreSearch、小文件常驻 SW 内存 memCache + Response.clone、复用 cache 句柄），并保留 math/ 目录离线回退与 mp4 / 3D 大脚本不进内存缓存", swSource.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && !swCode.includes('ignoreSearch') && swCode.includes('const memCache = new Map()') && swCode.includes('memCache.set(req.url') && swCode.includes('cached.clone()') && swCode.includes('const openCache =') && swCode.includes('math/index.html') && /\.\(mp3\|mp4\)/.test(swCode) && swCode.includes('owl-model-data') && swCode.includes('if (fresh && fresh.ok) return fresh'), JSON.stringify({ noIgnoreSearch: !swCode.includes('ignoreSearch'), hasMem: swCode.includes('const memCache = new Map()'), mathFallback: swCode.includes('math/index.html') }));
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
    mathWholeMp3: urls.filter(u => /\/math\/assets\/voice\/whole\/w[0-9a-f_]+\.mp3$/.test(u)).length,
    hasMath01b: urls.some(u => u.endsWith('/math/assets/js/01b-math-text.js')),
    hasMath02b: urls.some(u => u.endsWith('/math/assets/js/02b-voice-whole.js')),
    mathJs: urls.filter(u => /\/math\/assets\/js\/[^/]+\.js$/.test(u)).length,
    mathCss: urls.filter(u => /\/math\/assets\/css\/[^/]+\.css$/.test(u)).length,
    mathImg: urls.filter(u => /\/math\/assets\/(img|cat)\/[^/]+\.(webp|jpg)$/.test(u)).length,
    hasMathIndex: urls.some(u => u.endsWith('/math/index.html')),
    hasMathDpad: urls.some(u => u.endsWith('/math/assets/js/11-tv-dpad.js')),
    hasMathThree: urls.some(u => u.endsWith('/math/assets/js/lib-three.min.js')),
    hasMathOwl: urls.some(u => u.endsWith('/math/assets/js/owl-model-data.js')),
    hasMathVoice1: urls.some(u => u.endsWith('/math/assets/voice/v001.mp3')),
    hasMathVoice445: urls.some(u => u.endsWith('/math/assets/voice/v445.mp3')),
    hasMathVoice489: urls.some(u => u.endsWith('/math/assets/voice/v489.mp3')),
    hasMathPinyin: urls.some(u => u.endsWith('/math/assets/js/00-pinyin.js')),
    hasMathVideo: urls.some(u => u.endsWith('/math/assets/video/video-1.mp4')),
    hasMathCatBell: urls.some(u => u.endsWith('/math/assets/cat/acc-bell.webp')),
    hasZhEleven: urls.some(u => u.endsWith('f_zh_eleven.mp3')),
    hasZhDurian: urls.some(u => u.endsWith('f_zh_durian.mp3')),
    hasCustomNum11: urls.some(u => u.endsWith('icons/emoji/x-num-11.svg')),
    hasPhotoPear: urls.some(u => u.endsWith('icons/emoji/p-fruit-pear.png')),
    hasPhotoHead: urls.some(u => u.endsWith('icons/emoji/p-body-head.png')),
    hasCustomFriend: urls.some(u => u.endsWith('icons/emoji/x-people-friend.svg')),
    photoCount: urls.filter(u => u.includes('/icons/emoji/p-') && u.endsWith('.png')).length,
    oldPhotoWebp: urls.filter(u => u.includes('/icons/emoji/p-') && u.endsWith('.webp')).length,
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
    hasCustomColorSilver: urls.some(u => u.endsWith('icons/emoji/x-color-silver.svg')),
    hasCustomColorBeige: urls.some(u => u.endsWith('icons/emoji/x-color-beige.svg')),
    hasCustomColorCyan: urls.some(u => u.endsWith('icons/emoji/x-color-cyan.svg')),
    hasWordSilver: urls.some(u => u.endsWith('/f_word_silver.mp3')),
    hasZhSilver: urls.some(u => u.endsWith('/f_zh_silver.mp3')),
    hasWordBeige: urls.some(u => u.endsWith('/f_word_beige.mp3')),
    hasZhBeige: urls.some(u => u.endsWith('/f_zh_beige.mp3')),
    hasWordCyan: urls.some(u => u.endsWith('/f_word_cyan.mp3')),
    hasZhCyan: urls.some(u => u.endsWith('/f_zh_cyan.mp3')),
    hasAnnotate: urls.some(u => u.endsWith('/annotate.js')),
    hasFontRegular: urls.some(u => u.endsWith('fonts/ipa-regular.woff2')),
    hasFontBold: urls.some(u => u.endsWith('fonts/ipa-bold.woff2')),
    fonts: urls.filter(u => u.includes('/fonts/')).map(u => u.replace(/^.*\/fonts\//, '')),
    expected: (await (await fetch(base + 'precache.json')).json()).length,
  };
}, BASE);
console.log('SW:', JSON.stringify(swInfo));
check('Service Worker 已接管页面', swInfo.controlled === true && swControlled, JSON.stringify({ controlled: swInfo.controlled, swControlled }));
check('v3.11.17 离线缓存为全部 2704 项（英语 1400 项：14 页面/数据/脚本（含课堂标注 annotate.js）+ 2 字体 + 961 音频（含 36 条答案语音 qa_*.mp3）+ 323 表情 SVG + 100 张透明底 PNG 照片；数学乐园 math/ 1304 项：1 页面 + 16 脚本 + 2 样式 + 489 旧片段语音 + 783 整句语音 + 1 视频 + 12 图片），仅保留当前版本缓存', swInfo.count === 2704 && swInfo.expected === 2704 && swInfo.hasAnnotate === true && swInfo.oldPhotoWebp === 0 && swInfo.hasFontRegular === true && swInfo.hasFontBold === true && swInfo.fonts.join(',') === 'ipa-regular.woff2,ipa-bold.woff2' && swInfo.mp3 === 2233 && swInfo.m4a === 0 && swInfo.enMp3 === 398 && swInfo.zhMp3 === 373 && swInfo.qZhMp3 === 46 && swInfo.ansMp3 === 36 && swInfo.svgEmoji === 323 && swInfo.photoCount === 100 && swInfo.hasPhotoPear === true && swInfo.hasPhotoHead === true && swInfo.hasOldFruitBodySvg === false && swInfo.hasEmojiMap === true && swInfo.hasEmojiApple === true && swInfo.hasQuizZh === true && swInfo.hasQZhQ1 === true && swInfo.mathCount === 1304 && swInfo.mathMp3 === 489 && swInfo.mathWholeMp3 === 783 && swInfo.mathJs === 16 && swInfo.mathCss === 2 && swInfo.mathImg === 12 && swInfo.hasMath01b === true && swInfo.hasMath02b === true && swInfo.hasMathIndex === true && swInfo.hasMathDpad === true && swInfo.hasMathThree === true && swInfo.hasMathOwl === true && swInfo.hasMathVoice1 === true && swInfo.hasMathVoice445 === true && swInfo.hasMathVoice489 === true && swInfo.hasMathPinyin === true && swInfo.hasMathVideo === true && swInfo.hasMathCatBell === true && swInfo.keys.length === 1 && swInfo.keys[0] === 'starbud-en-tv-v3.12.1-2026-12-29' && swInfo.hasCustomColorSilver === true && swInfo.hasCustomColorBeige === true && swInfo.hasCustomColorCyan === true && swInfo.hasWordSilver === true && swInfo.hasZhSilver === true && swInfo.hasWordBeige === true && swInfo.hasZhBeige === true && swInfo.hasWordCyan === true && swInfo.hasZhCyan === true, JSON.stringify({ count: swInfo.count, expected: swInfo.expected, hasAnnotate: swInfo.hasAnnotate, mp3: swInfo.mp3, enMp3: swInfo.enMp3, zhMp3: swInfo.zhMp3, qZhMp3: swInfo.qZhMp3, ansMp3: swInfo.ansMp3, mathCount: swInfo.mathCount, mathMp3: swInfo.mathMp3, mathWholeMp3: swInfo.mathWholeMp3, mathJs: swInfo.mathJs, hasMath01b: swInfo.hasMath01b, hasMath02b: swInfo.hasMath02b, mathImg: swInfo.mathImg, mathIdx: swInfo.hasMathIndex, dpad: swInfo.hasMathDpad, three: swInfo.hasMathThree, owl: swInfo.hasMathOwl, keys: swInfo.keys }));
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
check('v3.11.4 离线缓存包含 foundations.json、398 条英文字母/单词音频、373 条中文释义音频（f_zh_*.mp3，含颜色 orange 专用的 f_zh_orange-color.mp3）、46 条故事题中文题干语音（q_zh_*.mp3）与新增词音频', swInfo.hasFoundations && swInfo.hasLetterA && swInfo.hasWordApple && swInfo.hasZhApple && swInfo.hasZhCat && swInfo.hasZhWatermelon && swInfo.hasQuizZh && swInfo.hasQZhQ1 && swInfo.qZhMp3 === 46 && swInfo.hasWordEleven && swInfo.hasZhEleven && swInfo.hasZhDurian, JSON.stringify({ hasFoundations: swInfo.hasFoundations, hasQuizZh: swInfo.hasQuizZh, hasQZhQ1: swInfo.hasQZhQ1, qZhMp3: swInfo.qZhMp3, hasWordEleven: swInfo.hasWordEleven, hasZhEleven: swInfo.hasZhEleven, hasZhDurian: swInfo.hasZhDurian }));
check('离线缓存包含自绘 SVG 图标（数字 11–50 号牌、人物 x-people-*、白灰金三色圆点）与水果/身体透明底实物照片（p-fruit-pear.png、p-body-head.png 等 100 张 PNG，旧 p-*.webp 已清理）', swInfo.hasCustomNum11 && swInfo.hasCustomFriend && swInfo.hasPhotoPear && swInfo.hasPhotoHead && swInfo.hasCustomColorWhite && swInfo.hasCustomColorGray && swInfo.hasCustomColorGold, JSON.stringify({ num11: swInfo.hasCustomNum11, pear: swInfo.hasPhotoPear, friend: swInfo.hasCustomFriend, head: swInfo.hasPhotoHead, white: swInfo.hasCustomColorWhite, gray: swInfo.hasCustomColorGray, gold: swInfo.hasCustomColorGold }));
check('离线缓存包含新增 6 个颜色词的音频与图标（orange-color 中文释义与水果橙子并存；black / white / brown / gray / gold 音频；橙黑白棕 Twemoji 圆点）', swInfo.hasZhOrange && swInfo.hasZhOrangeColor && swInfo.hasZhGray && swInfo.hasWordGold && swInfo.hasZhGold && swInfo.hasColorOrange && swInfo.hasColorBlack && swInfo.hasColorBrown, JSON.stringify({ zhOrange: swInfo.hasZhOrange, zhOrangeColor: swInfo.hasZhOrangeColor, zhGray: swInfo.hasZhGray, wordGold: swInfo.hasWordGold, zhGold: swInfo.hasZhGold, cOrange: swInfo.hasColorOrange, cBlack: swInfo.hasColorBlack, cBrown: swInfo.hasColorBrown }));
check('v3.11.4 离线缓存包含新增 3 色的 6 条语音与 3 个自绘圆点（f_word_silver / f_zh_silver、f_word_beige / f_zh_beige、f_word_cyan / f_zh_cyan 与 x-color-silver / x-color-beige / x-color-cyan）', swInfo.hasWordSilver && swInfo.hasZhSilver && swInfo.hasWordBeige && swInfo.hasZhBeige && swInfo.hasWordCyan && swInfo.hasZhCyan && swInfo.hasCustomColorSilver && swInfo.hasCustomColorBeige && swInfo.hasCustomColorCyan, JSON.stringify({ wS: swInfo.hasWordSilver, zS: swInfo.hasZhSilver, wB: swInfo.hasWordBeige, zB: swInfo.hasZhBeige, wC: swInfo.hasWordCyan, zC: swInfo.hasZhCyan, iS: swInfo.hasCustomColorSilver, iB: swInfo.hasCustomColorBeige, iC: swInfo.hasCustomColorCyan }));

/* ---------- v3.6.0：美式音标（IPA）数据与渲染 ---------- */
const ipaMapJson = await (await fetch(BASE + 'scripts/ipa-map.json')).json();
const ipaAll = [...fnd.letters.map(l => ({ w: l.word, ipa: l.ipa })), ...fnd.categories.flatMap(c => c.words.map(w => ({ w: w.en, ipa: w.ipa })))];
const ipaRe = /^[a-zæɑɔəɚɝɛɪʊʌʃʒθðŋɡˈˌ ]+$/;
const ipaBad = ipaAll.filter(x => !x.ipa || !ipaRe.test(x.ipa) || x.ipa.split(' ').some(t => (t.match(/ˈ/g) || []).length > 1 || (t.match(/ˌ/g) || []).length > 1));
const ipaTbl = Object.fromEntries(ipaAll.map(x => [x.w, x.ipa]));
const ipaJsonKeys = Object.keys(ipaMapJson);
check('v3.11.4 音标数据：foundations.json version 3，26 个字母例词 + 365 个单词共 391 条全部带美式音标（对应 ipa-map.json 的 372 个不重复词并逐条一致），每个单词（含缩写 UFO 的单字母）至多一个主重音 ˈ 与一个次重音 ˌ 且整条音标至少标一处重音，字符全部属于 IPA 音标集', fnd.version === 3 && ipaAll.length === 391 && ipaBad.length === 0 && ipaJsonKeys.length === 372 && ipaAll.every(x => ipaMapJson[x.w] === x.ipa) && ipaTbl.monkey === 'ˈmʌŋki' && ipaTbl.cat === 'ˈkæt' && ipaTbl.apple === 'ˈæpəl' && ipaTbl.orange === 'ˈɔrɪndʒ' && ipaTbl.thirteen === 'ˌθɝˈtin' && ipaTbl.kangaroo === 'ˌkæŋɡəˈru' && ipaTbl['ice cream'] === 'ˈaɪs ˈkrim' && ipaTbl['twenty-one'] === 'ˈtwɛnti ˈwʌn' && ipaTbl['twenty-six'] === 'ˈtwɛnti ˈsɪks' && ipaTbl['high-speed train'] === 'ˈhaɪ ˈspid ˈtreɪn' && ipaTbl.UFO === 'ˌju ɛf ˈoʊ' && ipaTbl.silver === 'ˈsɪlvɚ' && ipaTbl.beige === 'ˈbeɪʒ' && ipaTbl.cyan === 'ˈsaɪæn', JSON.stringify({ version: fnd.version, total: ipaAll.length, bad: ipaBad.slice(0, 3), sample: { monkey: ipaTbl.monkey, thirteen: ipaTbl.thirteen, kangaroo: ipaTbl.kangaroo } }));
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
check('断网状态下内置数学乐园可完整打开（math/index.html，来自预缓存）：6 个主游戏 + 4 个逻辑游戏、顶部“返回 / 主页 / 英语乐园 →”三个按钮、无调试字样与微信文案', /\/math\/index\.html$/.test(offlineMath.path) && /小九数学乐园/.test(offlineMath.title) && offlineMath.cards === 6 && offlineMath.logic === 4 && offlineMath.nav.join('|') === '← 返回|⌂ 主页|英语乐园 →' && offlineMath.dpad && offlineMath.debug === false && offlineMath.wechat === false, JSON.stringify(offlineMath));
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
check('首页第 4 张章节卡“数学乐园”：第 4 站 · 动脑筋 / 12 个游戏 · 一年级数学 / 去玩数学 →', Boolean(mathCard) && mathCard.cls.includes('ch-math') && mathCard.text.includes('数学乐园') && mathCard.text.includes('第 4 站') && mathCard.text.includes('10 个游戏') && mathCard.text.includes('去玩数学'), JSON.stringify(mathCard));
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
check('点击数学乐园卡片进入 math/index.html：数学首页正常渲染（6 主游戏 + 4 逻辑游戏）并带“英语乐园 →”按钮', /\/math\/index\.html$/.test(mathIn.path) && /小九数学乐园/.test(mathIn.title) && mathIn.cards === 6 && mathIn.logic === 4 && mathIn.nav.join('|') === '← 返回|⌂ 主页|英语乐园 →' && mathIn.dpad, JSON.stringify(mathIn));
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
/* ---------- v3.11.5 数学乐园 8 项改进：主题/拼音/凑十法分步/停顿/立体图形与自动旋转/简短反馈 ---------- */
const m315 = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  openGame('couten'); await sleep(140);
  const pr = document.getElementById('promptText');
  const couten = {
    prompt: pr.textContent.trim(),
    py: pr.querySelectorAll('.py').length,
    pyAttr: pr.querySelector('.py') ? pr.querySelector('.py').getAttribute('data-py') : '',
    eq: document.getElementById('coutenEq').textContent.replace(/\s+/g, ' ').trim(),
    eqMarks: (document.getElementById('coutenEq').textContent.match(/=/g) || []).length,
    hasStepsBefore: !!document.querySelector('.eq-steps'),
    task: (document.getElementById('coutenTask') || {}).textContent || '',
  };
  openGame('shapes'); await sleep(160);
  const st = document.getElementById('stageArea');
  const c = document.getElementById('shapeCanvas');
  const shapes = {
    kind: session.questions[session.round].kind,
    opts: [...st.querySelectorAll('.opt .opt-name')].map(e => e.textContent.trim()),
    hasLeftRight: /左边|右边/.test(st.textContent),
    pyInOpts: st.querySelectorAll('.opt .py').length,
    yaw0: c ? c.getAttribute('data-yaw') : null,
  };
  await sleep(1300);
  shapes.yaw1 = c ? c.getAttribute('data-yaw') : null;
  session.round = 6; renderQuestion(); await sleep(200);
  const q2 = session.questions[session.round];
  const st2 = document.getElementById('stageArea');
  const wa = document.getElementById('shapeCanvasL'), wb = document.getElementById('shapeCanvasR');
  const sc = {
    kind: q2.kind,
    opts: [...st2.querySelectorAll('.opt .opt-name')].map(e => e.textContent.trim()),
    names: [SHAPE_DEFS[q2.pair[0].shape].name, SHAPE_DEFS[q2.pair[1].shape].name],
    hasLeftRight: /左边|右边/.test(st2.textContent),
    answerVal: q2.answer,
    yawA: wa ? wa.getAttribute('data-yaw') : null, yawB: wb ? wb.getAttribute('data-yaw') : null,
    shapeKeys: Object.keys(SHAPE_DEFS),
  };
  await sleep(1300);
  sc.yawA2 = wa ? wa.getAttribute('data-yaw') : null;
  sc.yawB2 = wb ? wb.getAttribute('data-yaw') : null;
  const goodBtn = [...st2.querySelectorAll('.opt')].find(b => b.getAttribute('data-val') === q2.answer);
  if (goodBtn) goodBtn.click();
  await sleep(80);
  const fbGood = document.getElementById('feedback').textContent.replace(/\s+/g, ' ').trim();
  /* v3.11.6：解码时长（裁剪后）+ 排程起点实测 */
  window.__starts = [];
  const __origStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (w) { try { window.__starts.push({ when: w, dur: this.buffer ? this.buffer.duration : 0 }); } catch (e) {} return __origStart.apply(this, arguments); };
  const vsrc = { v308: './assets/voice/v308.mp3', v400: './assets/voice/v400.mp3', v306: './assets/voice/v306.mp3', v402: './assets/voice/v402.mp3', v002: './assets/voice/v002.mp3' };
  const vd = {};
  for (const k in vsrc) { await new Promise(res => getVoiceBuffer(vsrc[k], voiceGen, b => { vd[k] = b ? b.duration : -1; res(); })); }
  soundOn = true;
  speak('9 加 7 等于几？');
  await sleep(700);
  const vst = window.__starts.slice();
  const voice316 = { vd: vd, starts: vst, gaps: [], total: vst.length ? +(vst[vst.length - 1].when + vst[vst.length - 1].dur - vst[0].when).toFixed(3) : -1 };
  for (let i = 1; i < vst.length; i++) voice316.gaps.push(Math.round((vst[i].when - (vst[i - 1].when + vst[i - 1].dur)) * 1000));
  return { couten, shapes, sc, fbGood, voice316, hasRubify: typeof rubifyText === 'function', gapBase: VOICE_GAP_BASE, gapOp: VOICE_GAP_OP, opsCount: Object.keys(VOICE_OPS).length, wrongSpeakN: typeof session.wrongN };
});
// v3.11.2：点过按钮后不再叠出多个橙框（原生 :focus 描边 + .tv-focus 都不画），且最多只有 1 个 .tv-focus
const mathRing = await page.evaluate(() => {
  const lb = document.getElementById('listenBtn');
  lb.click();
  const cs = getComputedStyle(lb);
  return { rings: document.querySelectorAll('.tv-focus').length, activeId: document.activeElement?.id, outline: cs.outlineStyle, width: cs.outlineWidth, shadow: cs.boxShadow, focusedIsRing: lb.classList.contains('tv-focus') };
});
check('v3.11.2 数学页去掉所有焦点框：点击「听一听」后焦点在按钮上，但 outline 与 box-shadow 都为 none（只保留 1 个 .tv-focus 位置标记）', mathRing.focusedIsRing && mathRing.activeId === 'listenBtn' && mathRing.rings === 1 && mathRing.outline === 'none' && mathRing.shadow === 'none', JSON.stringify(mathRing));
const m317 = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  openGame('frog'); await sleep(180);
  const q = { kind: 'frog', dir: 'right', start: 4, jump: 5, answer: 9, key: 'frog|right|4|5',
    prompt: '小青蛙站在 4，向右跳 5 格，会落到哪个数？', speak: '站在4，向右跳5格，会落到哪个数',
    hint: '从 4 开始，一格一格往右数 5 下，手指点着数。', hintSpeak: '想一想，4加5等于几',
    explain: '从 4 跳 5 格，落到 9。', explainSpeak: '4加5等于9', result: '4 加 5 等于 9。', resultSpeak: '4加5等于9。' };
  session.questions[session.round] = q;
  renderQuestion(); await sleep(160);
  const st = document.getElementById('stageArea');
  const arc0 = st.querySelector('.nl-arc');
  const badges0 = [...st.querySelectorAll('.nl-badge')];
  const before = {
    target: st.querySelectorAll('.nl-badge.target, #targetBadge').length,
    badgeCount: badges0.length,
    badgeTexts: badges0.map(b => b.textContent.trim()).join(','),
    hasQ: badges0.some(b => b.textContent.trim() === '?'),
    arcExists: !!arc0,
    arcOpacity: arc0 ? getComputedStyle(arc0).opacity : null,
    solved: !!st.querySelector('.numberline.solved'),
    frogLeft: document.getElementById('frog').style.left,
  };
  const frog = document.getElementById('frog');
  for (let i = 0; i < 5; i++) frog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  await sleep(60);
  const mid = { badge: document.getElementById('posBadge').textContent.trim(), arcOpacity: getComputedStyle(arc0).opacity };
  frog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await sleep(650);
  const badges1 = [...st.querySelectorAll('.nl-badge')];
  const arc1 = st.querySelector('.nl-arc');
  const after = {
    solved: !!st.querySelector('.numberline.solved'),
    arcOpacity: arc1 ? getComputedStyle(arc1).opacity : null,
    badgeCount: badges1.length,
    badgeTexts: badges1.map(b => b.textContent.trim()).join(','),
    frogLeft: frog.style.left,
  };
  return { before, mid, after };
});
/* ---------- v3.11.8 课堂标注（数学页运行时） ---------- */
const mA0 = await page.evaluate(() => {
  const has = !!(window.Annot && document.getElementById('annotCanvas') && document.getElementById('annotBar') && document.getElementById('annotToggle') && document.getElementById('annotClear'));
  if (Annot.isOn()) Annot.disable();
  Annot.clear();
  document.body.dispatchEvent(new MouseEvent('mousedown', { button: 4, bubbles: true, cancelable: true }));
  return { has: has, on: Annot.isOn(), pe: document.getElementById('annotCanvas').style.pointerEvents, btn: document.getElementById('annotToggle').textContent, toast: document.getElementById('annotToast').textContent };
});
await page.mouse.move(560, 420);
await page.mouse.down();
await page.mouse.move(760, 500, { steps: 10 });
await page.mouse.move(920, 430, { steps: 10 });
await page.mouse.up();
const beforeAnnotClickTitle = await page.evaluate(() => document.getElementById('promptText').textContent);
const mA1 = await page.evaluate(() => {
  const c = document.getElementById('annotCanvas'); const ctx = c.getContext('2d');
  const sx = Math.min(600, c.width - 1), sy = Math.min(400, c.height - 1);
  const w = Math.min(360, c.width - sx), h = Math.min(160, c.height - sy);
  const d = ctx.getImageData(sx, sy, w, h).data; let red = 0, white = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 90 && d[i + 3] > 180) red++;
    if (d[i] > 220 && d[i + 1] > 220 && d[i + 2] > 220 && d[i + 3] > 120) white++;
  }
  return { on: Annot.isOn(), n: Annot.strokeCount(), red: red, white: white, btn: document.getElementById('annotToggle').textContent, pe: c.style.pointerEvents };
});
// 标注模式下点击页面：画布拦住点击（只多一笔，题目没被下面按钮点走）
await page.mouse.click(960, 760);
const mA2 = await page.evaluate((t) => ({ n: Annot.strokeCount(), samePrompt: document.getElementById('promptText').textContent === t }), beforeAnnotClickTitle);
await page.waitForTimeout(320);
await page.evaluate(() => { document.body.dispatchEvent(new MouseEvent('mousedown', { button: 4, bubbles: true, cancelable: true })); });
const mA3 = await page.evaluate(() => ({ on: Annot.isOn(), pe: document.getElementById('annotCanvas').style.pointerEvents, n: Annot.strokeCount(), btn: document.getElementById('annotToggle').textContent }));
await page.mouse.click(400, 300, { button: 'middle' });
const mA4 = await page.evaluate(() => ({ n: Annot.strokeCount(), toast: document.getElementById('annotToast').textContent }));
await page.locator('#annotToggle').click();
await page.mouse.move(500, 430); await page.mouse.down(); await page.mouse.move(680, 500, { steps: 8 }); await page.mouse.up();
const mA5a = await page.evaluate(() => Annot.strokeCount());
await page.locator('#annotClear').click();
const mA5 = await page.evaluate(() => ({ n: Annot.strokeCount(), on: Annot.isOn() }));
await page.mouse.move(500, 430); await page.mouse.down(); await page.mouse.move(680, 500, { steps: 8 }); await page.mouse.up();
const mA6a = await page.evaluate(() => Annot.strokeCount());
await page.mouse.click(400, 300, { button: 'right' });
const mA6 = await page.evaluate(() => Annot.strokeCount());
await page.mouse.move(500, 430); await page.mouse.down(); await page.mouse.move(680, 500, { steps: 8 }); await page.mouse.up();
const mA7a = await page.evaluate(() => { const n = Annot.strokeCount(); document.getElementById('annotToast').textContent = ''; renderQuestion(); return n; });
const mA7 = await page.evaluate(() => ({ n: Annot.strokeCount(), toast: document.getElementById('annotToast').textContent, on: Annot.isOn() }));
await page.keyboard.press('Escape');
const mA8 = await page.evaluate(() => ({ on: Annot.isOn(), pe: document.getElementById('annotCanvas').style.pointerEvents, n: Annot.strokeCount() }));
check('v3.11.8 数学页课堂标注：前进侧键开标注（画布开始接管鼠标）→ 左键拖动落笔（红笔 26 号以上像素 + 白边）→ 标注中不误触底下题目界面 → 再按侧键退出（笔画保留）→ 中键单击清除 → 工具条开/退出标注并在标注中仍可点「清除」→ 右键单击清除 → 切题 renderQuestion 自动清空且不弹提示 → Esc 退出标注', mA0.has && mA0.on && mA0.pe === 'auto' && mA0.btn === '退出标注' && mA0.toast.indexOf('标注模式') >= 0 && mA1.on && mA1.n === 1 && mA1.red >= 80 && mA1.white >= 40 && mA1.btn === '退出标注' && mA2.n === 2 && mA2.samePrompt && mA3.on === false && mA3.pe === 'none' && mA3.btn === '标注' && mA3.n >= 1 && mA4.n === 0 && mA4.toast === '已清除标注' && mA5a === 1 && mA5.n === 0 && mA5.on === true && mA6a === 1 && mA6 === 0 && mA7a === 1 && mA7.n === 0 && mA7.toast === '' && mA7.on === true && mA8.on === false && mA8.pe === 'none' && mA8.n === 0, JSON.stringify({ mA0, mA1, mA2, mA3, mA4, mA5a, mA5, mA6a, mA6, mA7a, mA7, mA8 }));
const annotSrc = await page.evaluate(async () => {
  const txt = async u => (await fetch(u)).text();
  return {
    js: await txt('/annotate.js'), idx: await txt('/index.html'), midx: await txt('/math/index.html'), app: await txt('/app.js'),
    pet: await txt('/math/assets/js/09-pet-star.js'), home: await txt('/math/assets/js/04-home-framework.js'),
    render: await txt('/math/assets/js/08-game-render.js'), couten: await txt('/math/assets/js/05-game-couten.js'),
    layout: await txt('/math/assets/css/tv-layout.css')
  };
});
const annotChecks = {
  jsOk: annotSrc.js.includes('window.Annot = {') && annotSrc.js.includes("canvas.id = 'annotCanvas'") && annotSrc.js.includes("bar.id = 'annotBar'") && annotSrc.js.includes("toggleBtn = makeBtn('annotToggle'") && annotSrc.js.includes("clearBtn = makeBtn('annotClear'") && annotSrc.js.includes('function autoClear()') && annotSrc.js.includes('b === 4') && annotSrc.js.includes('b === 1') && annotSrc.js.includes("'contextmenu'") && annotSrc.js.includes('kc === 125') && annotSrc.js.includes("key === 'Escape'") && annotSrc.js.includes("toast(enabled ? '标注模式：按住左键拖动书写'") && annotSrc.js.includes('version: '),
  idxOk: annotSrc.idx.includes('<script src="annotate.js"></script>\n    <script src="app.js" defer></script>'),
  midxOk: annotSrc.midx.includes('<script src="../annotate.js"></script>') && annotSrc.midx.includes('11-tv-dpad.js'),
  appHooks: (annotSrc.app.match(/window\.Annot\.autoClear\(\)/g) || []).length,
  mathHooks: annotSrc.pet.includes('function hideAllViews(){\n  pauseCatVideo();\n  if (window.Annot) window.Annot.autoClear();') && annotSrc.home.includes('function finishGame(extraText){\n  petOnFinish();\n  if (window.Annot) window.Annot.autoClear();'),
  renderHook: annotSrc.render.includes('function renderQuestion(){\n  hideFeedback();\n  if (window.Annot) window.Annot.autoClear();'),
  coutenHook: annotSrc.couten.includes('function coutenRound(){\n  hideFeedback();\n  if (window.Annot) window.Annot.autoClear();'),
};
check('v3.11.8 标注脚本与接入点：annotate.js 含 Annot 接口 / 画布 + 工具条 / 自动清空 / 前进侧键(button 4)与滚轮中键(button 1) / 右键 contextmenu / KEYCODE_FORWARD(125) / Esc 退出；index.html 与 math/index.html 均引入；英语 16 处整屏渲染前、数学 renderQuestion / hideAllViews / finishGame / coutenRound 均调 autoClear', annotChecks.jsOk && annotChecks.idxOk && annotChecks.midxOk && annotChecks.appHooks >= 14 && annotChecks.appHooks <= 18 && annotChecks.mathHooks && annotChecks.renderHook && annotChecks.coutenHook, JSON.stringify(Object.assign({ jsLen: annotSrc.js.length }, annotChecks)));
/* ---------- v3.11.9 数学页一屏完整 + 答题反馈 / 下一题在右侧栏 ---------- */
const v319Src = {
  cssOk: annotSrc.layout.includes('.tv-game-side .feedback{') && annotSrc.layout.includes('.tv-game-side .next-btn{') && annotSrc.layout.includes('.tv-game-side .next-btn.show{display:block}') && annotSrc.layout.includes('.tv-game-side.fb-on .tv-tip{display:none}') && annotSrc.layout.includes('.couten-row .side-balls{gap:0;max-width:430px}'),
  jsOk: annotSrc.js.includes("canvas.style.display = 'none'") && annotSrc.js.includes('new ResizeObserver') && annotSrc.js.includes('function scheduleMeasure(') && annotSrc.js.includes("version: '3.11.9'"),
  homeOk: annotSrc.home.includes('var side=$("tvGameSide"); if(side) side.classList.add("fb-on");') && annotSrc.home.includes('var side=$("tvGameSide"); if(side) side.classList.remove("fb-on");'),
  htmlOk: /<aside class="tv-game-side" id="tvGameSide">[\s\S]*?id="feedback"[\s\S]*?id="nextBtn"[\s\S]*?<\/aside>/.test(annotSrc.midx) && annotSrc.midx.indexOf('id="tvGameSide"') < annotSrc.midx.indexOf('id="feedback"') && annotSrc.midx.indexOf('id="feedback"') < annotSrc.midx.indexOf('id="nextBtn"'),
};
const v319 = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const doc = document.documentElement;
  const R = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), l: Math.round(r.left), r: Math.round(r.right) }; };
  const shown = el => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const ids = ['balance', 'split', 'shapes', 'cubes', 'frog', 'pattern', 'classify', 'queue', 'logicPattern', 'couten'];
  const games = {};
  const side = document.getElementById('tvGameSide');
  const fb = document.getElementById('feedback');
  const nxt = document.getElementById('nextBtn');
  const tip = document.querySelector('#tvGameSide .tv-tip');
  for (const id of ids) {
    if (!gameById(id)) continue;
    openGame(id);
    await sleep(300);
    const pc = document.querySelector('.prompt-card');
    const cv = document.getElementById('annotCanvas');
    games[id] = {
      sh: doc.scrollHeight, ih: window.innerHeight,
      cardB: pc ? Math.round(pc.getBoundingClientRect().bottom) : null,
      sideB: side ? Math.round(side.getBoundingClientRect().bottom) : null,
      canvH: cv ? Math.round(cv.getBoundingClientRect().height) : null,
    };
  }
  // 天平代换：答错 → 答对 → 下一题
  openGame('balance');
  await sleep(300);
  const q = session.questions[session.round];
  const opts = [...document.querySelectorAll('#stageArea .opt')];
  const wrongBtn = opts.find(b => String(b.getAttribute('data-val')) !== String(q.answer));
  const rightBtn = opts.find(b => String(b.getAttribute('data-val')) === String(q.answer));
  wrongBtn.click();
  await sleep(800);
  const sub = document.getElementById('tvSubtitle');
  const wrong = {
    text: fb.textContent.trim(), cls: fb.className, inSide: side.contains(fb), sideOn: side.classList.contains('fb-on'),
    fb: R(fb), nextShown: shown(nxt), tipShown: shown(tip), sub: shown(sub) ? R(sub) : null,
    subText: sub ? sub.textContent : '', sh: doc.scrollHeight,
  };
  rightBtn.click();
  await sleep(800);
  const right = {
    text: fb.textContent.trim(), cls: fb.className, inSide: side.contains(fb),
    fb: R(fb), nextText: nxt.textContent.trim(), nextInSide: side.contains(nxt), nextShown: shown(nxt), next: R(nxt),
    tipShown: shown(tip), side: R(side), sub: shown(sub) ? R(sub) : null,
    subText: sub ? sub.textContent : '', sh: doc.scrollHeight,
  };
  nxt.click();
  await sleep(300);
  const next = {
    round: session.round, text: fb.textContent.trim(), nextShown: shown(nxt), sideOn: side.classList.contains('fb-on'),
    tipShown: shown(tip), sh: doc.scrollHeight,
  };
  return { games, wrong, right, next };
});
const v319g = v319.games;
const v319ids = Object.keys(v319g);
check('v3.11.9 数学乐园 10 个游戏一屏完整不滚动：首页（内容 1400px）切进游戏页后标注画布自动缩回 1080px（不再撑高文档）；天平代换 / 分与合 / 图形 / 搭积木 / 数轴 / 找规律 / 分类 / 排队 / 图形推理 / 凑十法（最多 9 个待拖圆也只折 2 行）的 scrollHeight 均为 1080、.prompt-card 与右侧栏底边均 ≤ 1080', v319ids.length === 10 && v319ids.every(k => v319g[k].sh === 1080 && v319g[k].ih === 1080 && v319g[k].canvH === 1080 && v319g[k].cardB <= 1080 && v319g[k].sideB <= 1080), JSON.stringify(v319g));
check('v3.11.9 数学答错反馈在右侧栏：天平等式题点错选项 → 「没关系，再想一想。」出现在 #tvGameSide 内（不占选项下方），右侧栏出现 .fb-on 自动隐藏「小提示」，「下一题」不出现，反馈底边在底部字幕条顶边（≈995）之上、scrollHeight 仍 1080', v319.wrong.inSide && v319.wrong.sideOn && !v319.wrong.tipShown && !v319.wrong.nextShown && /^没关系，再想一想。/.test(v319.wrong.text) && v319.wrong.fb.b < (v319.wrong.sub ? v319.wrong.sub.t : 1080) && v319.wrong.fb.b < 995 && v319.wrong.sh === 1080, JSON.stringify(v319.wrong));
check('v3.11.9 数学答对夸奖语 +「下一题」在右侧栏且在 1080 一屏内：点对选项 → 反馈含夸奖（真棒！/ 太厉害了！/ 答对啦，你真聪明！/ 好样的！/ 就是这样，继续加油！）+ 结果，在 #tvGameSide 内且底边 < 底部字幕条顶边；「下一题 ›」显示在右侧栏内、底边 < 字幕条顶边且 ≤ 1080；「小提示」隐藏；点「下一题」后反馈清空、按钮隐藏、小提示恢复、scrollHeight 仍 1080', v319.right.inSide && /^(真棒！|太厉害了！|答对啦，你真聪明！|好样的！|就是这样，继续加油！)\s*等于/.test(v319.right.text) && v319.right.cls.indexOf('good') >= 0 && v319.right.fb.b < (v319.right.sub ? v319.right.sub.t : 1080) && v319.right.fb.b < 995 && v319.right.nextInSide && v319.right.nextShown && v319.right.nextText === '下一题 ›' && v319.right.next.b < (v319.right.sub ? v319.right.sub.t : 1080) && v319.right.next.b < 995 && v319.right.next.b <= 1080 && !v319.right.tipShown && v319.right.sh === 1080 && v319.next.round === 1 && v319.next.text === '' && !v319.next.nextShown && !v319.next.sideOn && v319.next.tipShown && v319.next.sh === 1080, JSON.stringify({ wrong: v319.wrong, right: v319.right, next: v319.next }).slice(0, 1200));
check('v3.11.9 源码检查：tv-layout.css 含 .tv-game-side .feedback / .next-btn / .next-btn.show{display:block} / .fb-on .tv-tip{display:none} / 凑十法 .side-balls{gap:0;max-width:430px}；annotate.js 量画布前先 display:none、有 scheduleMeasure + ResizeObserver 重测、version 3.11.9；04-home-framework.js 的 hideFeedback/showFeedback 维护 #tvGameSide 的 fb-on 类；math/index.html 的 #feedback、#nextBtn 已移进 #tvGameSide', v319Src.cssOk && v319Src.jsOk && v319Src.homeOk && v319Src.htmlOk, JSON.stringify(v319Src));
await page.locator('#tvExit').click();
await page.waitForLoadState('load');
await page.waitForSelector('.lobby-screen', { timeout: 9000 }).catch(() => {});
await sleep(400);
const mathBack = await page.evaluate(() => ({ path: location.pathname, lobby: Boolean(document.querySelector('.lobby-screen')), cards: document.querySelectorAll('.chapter-card').length }));
check('数学乐园“英语乐园 →”按钮返回小九英语启蒙首页大厅（4 张章节卡）', !/math/.test(mathBack.path) && mathBack.lobby && mathBack.cards === 4, JSON.stringify(mathBack));
/* ---------- v3.11.8 课堂标注（英语页运行时） ---------- */
const eA0 = await page.evaluate(() => ({ has: !!(window.Annot && document.getElementById('annotCanvas') && document.getElementById('annotBar')), script: !!document.querySelector('script[src="annotate.js"]'), on: Annot.isOn() }));
await page.locator('#annotToggle').click();
await page.mouse.move(760, 420);
await page.mouse.down();
await page.mouse.move(900, 520, { steps: 10 });
await page.mouse.up();
const eA1 = await page.evaluate(() => {
  const c = document.getElementById('annotCanvas'); const ctx = c.getContext('2d');
  const sx = Math.min(740, c.width - 1), sy = Math.min(400, c.height - 1);
  const w = Math.min(220, c.width - sx), h = Math.min(160, c.height - sy);
  const d = ctx.getImageData(sx, sy, w, h).data; let red = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] < 90 && d[i + 3] > 180) red++; }
  return { on: Annot.isOn(), n: Annot.strokeCount(), red: red, pe: c.style.pointerEvents, btn: document.getElementById('annotToggle').textContent };
});
await page.keyboard.press('Escape');
const eA2 = await page.evaluate(() => ({ on: Annot.isOn(), n: Annot.strokeCount(), pe: document.getElementById('annotCanvas').style.pointerEvents, hash: location.hash }));
await page.mouse.click(300, 300, { button: 'middle' });
const eA3 = await page.evaluate(() => ({ n: Annot.strokeCount() }));
await page.locator('#annotToggle').click();
await page.mouse.move(760, 420); await page.mouse.down(); await page.mouse.move(900, 520, { steps: 8 }); await page.mouse.up();
const eA4a = await page.evaluate(() => Annot.strokeCount());
await page.evaluate(() => { location.hash = '#/letters'; });
await page.waitForSelector('.letters-screen', { timeout: 5000 });
await sleep(300);
const eA4 = await page.evaluate(() => ({ n: Annot.strokeCount(), on: Annot.isOn(), screen: !!document.querySelector('.letters-screen') }));
await page.evaluate(() => { location.hash = '#/home'; });
await page.waitForSelector('.lobby-screen', { timeout: 5000 });
await sleep(250);
await page.evaluate(() => { if (Annot.isOn()) Annot.disable(); });
check('v3.11.8 英语页课堂标注：index.html 引入 annotate.js，工具条开标注 → 左键拖动画出红笔（≥ 40 个红色像素），Esc 先退出标注（不删笔画，也不触发返回），中键单击清除，换页（路由渲染 scene 前 autoClear）自动清空旧笔画', eA0.has && eA0.script && eA0.on === false && eA1.on && eA1.n === 1 && eA1.red >= 40 && eA1.btn === '退出标注' && eA2.on === false && eA2.n === 1 && eA2.hash !== '#/letters' && eA3.n === 0 && eA4a === 1 && eA4.n === 0 && eA4.screen, JSON.stringify({ eA0, eA1, eA2, eA3, eA4a, eA4 }));
const mathAudio = await page.evaluate(async () => { const r = await fetch('math/assets/voice/v001.mp3'); const b = await r.arrayBuffer(); const h = new Uint8Array(b.slice(0, 3)); return { ok: r.ok, type: r.headers.get('content-type'), bytes: b.byteLength, mp3: String.fromCharCode(...h) === 'ID3' || (h[0] === 0xFF && (h[1] & 0xE0) === 0xE0) }; });
check('数学乐园本地语音可访问：math/assets/voice/v001.mp3（audio/mpeg、MP3 帧头合法、≥ 4 KB）', mathAudio.ok && mathAudio.type === 'audio/mpeg' && mathAudio.mp3 && mathAudio.bytes > 4000, JSON.stringify(mathAudio));
const mathSrc = { idx: await (await fetch(BASE + 'math/index.html')).text(), remote: await (await fetch(BASE + 'math/assets/js/10-tv-remote.js')).text(), voice: await (await fetch(BASE + 'math/assets/js/02-voice.js')).text(), dpad: await (await fetch(BASE + 'math/assets/js/11-tv-dpad.js')).text(), tvCss: await (await fetch(BASE + 'math/assets/css/tv-layout.css')).text(), baseCss: await (await fetch(BASE + 'math/assets/css/base.css')).text(), couten: await (await fetch(BASE + 'math/assets/js/05-game-couten.js')).text(), pinyin: await (await fetch(BASE + 'math/assets/js/00-pinyin.js')).text(), qb: await (await fetch(BASE + 'math/assets/js/07-question-bank.js')).text(), render: await (await fetch(BASE + 'math/assets/js/08-game-render.js')).text() };
check('v3.9.0–v3.9.2 数学乐园修改要点：引入 11-tv-dpad.js、视口 width=1920（电视 960 CSS 像素视口下整页等比缩小）、去掉“星星人视频 v9”与微信字样、顶部新增“英语乐园 →”返回 ../index.html、语速 1.15→1.0、方向键脚本含 .tv-focus 与 pointerdown/pointerup 轻点', mathSrc.idx.includes('11-tv-dpad.js') && !mathSrc.idx.includes('星星人视频') && !mathSrc.idx.includes('微信') && mathSrc.remote.includes('tvExit') && mathSrc.remote.includes("../index.html") && mathSrc.voice.includes('var VOICE_RATE = 1.0;') && !mathSrc.voice.includes('var VOICE_RATE = 1.15;') && mathSrc.dpad.includes('tv-focus') && mathSrc.dpad.includes("pointerdown") && mathSrc.dpad.includes("pointerup") && mathSrc.dpad.includes('scrollBy') && mathSrc.idx.includes('name="viewport" content="width=1920"') && mathSrc.tvCss.includes('pointer-events:none') && mathSrc.couten.includes('scrollIntoView'), JSON.stringify({ dpad: mathSrc.dpad.length, rate10: mathSrc.voice.includes('var VOICE_RATE = 1.0;'), hasWechat: mathSrc.idx.includes('微信'), viewport: (mathSrc.idx.match(/<meta name="viewport"[^>]*>/) || [''])[0] }));
check('v3.11.2 数学页朗读引擎升级为 Web Audio 逐段拼接（不再用 <audio>.load() 预热/队列，避免电视端只念一个数字就停），所有 :focus 描边与 .tv-focus 多层橙框均已去掉', mathSrc.voice.includes('createBufferSource') && mathSrc.voice.includes('decodeAudioData') && mathSrc.voice.includes('function chainVoice') && mathSrc.voice.includes('ensureVoiceCtx()') && !mathSrc.voice.includes('getVoiceAudio(srcs[i])') && !mathSrc.voice.includes('.load(); }catch') && mathSrc.dpad.includes('.tv-focus{outline:none !important;box-shadow:none !important;}') && !mathSrc.dpad.includes('#ff9f1c') && mathSrc.tvCss.includes(':focus{outline:none !important}') && !mathSrc.tvCss.includes('button:focus{outline:6px solid #ffb703') && !mathSrc.baseCss.includes('button:focus{outline:4px solid #ffb703') && !mathSrc.baseCss.includes('.canvas-stage:focus{outline:4px solid') && !mathSrc.baseCss.includes('.frog:focus{outline:4px solid') && !mathSrc.baseCss.includes('.cat-tap-layer:focus{outline:4px solid') && !mathSrc.baseCss.includes('outline:4px solid #ffb703;outline-offset:-4px'), JSON.stringify({ webAudio: mathSrc.voice.includes('createBufferSource'), decode: mathSrc.voice.includes('decodeAudioData'), chain: mathSrc.voice.includes('function chainVoice'), dpadPlain: mathSrc.dpad.includes('.tv-focus{outline:none !important;box-shadow:none !important;}'), tvFocusNone: mathSrc.tvCss.includes(':focus{outline:none !important}') }));
check('v3.11.5 数学乐园换成深紫星空主题并重排：深紫渐变 + 星点层（fixed 伪元素）、黄字强调、快捷导航 absolute 不再压住药丸/圆点', mathSrc.baseCss.includes('radial-gradient(1100px 760px at 88% -12%') && mathSrc.baseCss.includes('linear-gradient(160deg,#120D30 0%,#1A1240 48%,#241653 100%)') && mathSrc.baseCss.includes('html{background:#120D30}') && mathSrc.tvCss.includes('#tvNav{position:absolute') && mathSrc.tvCss.includes('#tvSubtitle{position:fixed;left:50%;bottom:6px') && mathSrc.tvCss.includes('.py::before') && mathSrc.tvCss.includes('.opt-name'), JSON.stringify({ grad: mathSrc.baseCss.includes('#120D30'), navAbs: mathSrc.tvCss.includes('#tvNav{position:absolute') }));
check('v3.11.5 题面与图形选项加拼音：00-pinyin.js 提供 rubifyText/PINYIN_MAP，题面每个汉字包成 span.py[data-py]，textContent 仍是纯文字（含连续“等于几”）', mathSrc.idx.includes('00-pinyin.js') && m315.hasRubify && m315.couten.py >= 4 && /^[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+$/.test(m315.couten.pyAttr) && m315.couten.prompt.includes('等于几') && mathSrc.pinyin.includes('function rubifyText') && mathSrc.pinyin.includes('PINYIN_MAP') && mathSrc.pinyin.includes('class=\"py\" data-py=') && mathSrc.pinyin.includes('class=\"pn\"'), JSON.stringify({ py: m315.couten.py, attr: m315.couten.pyAttr, prompt: m315.couten.prompt }));
check('v3.11.5 凑十法题面不再显示“9 + 5 = 10 + 4 = ?”连等式：题面算式只有一个等号，拖满十后出现 1/2/3 三步分解卡片', m315.couten.eqMarks === 1 && /^\d+ \+ \d+ = \?$/.test(m315.couten.eq) && !m315.couten.hasStepsBefore && mathSrc.couten.includes('function stepsHTML') && mathSrc.couten.includes('couten-done') && mathSrc.couten.includes('couten-solved') && mathSrc.couten.includes('先凑成十') && mathSrc.couten.includes('拆开') && !mathSrc.couten.includes('decomp-main'), JSON.stringify({ eq: m315.couten.eq, marks: m315.couten.eqMarks, stepsBefore: m315.couten.hasStepsBefore }));
check('v3.11.5/v3.11.6 语音逐词留停顿：tokenizeVoice 返回 {src,gap}，算式词两侧 120ms、词间 60ms、逗号 240ms、句号 360ms，且用 list[idx].src 取音频', mathSrc.voice.includes('VOICE_GAP_BASE = 60, VOICE_GAP_OP = 120') && mathSrc.voice.includes('function voicePauseFor') && mathSrc.voice.includes('VOICE_OPS') && mathSrc.voice.includes('getVoiceBuffer(list[idx].src') && mathSrc.voice.includes('items[items.length-1].gap = g') && m315.gapBase === 60 && m315.gapOp === 120 && m315.opsCount >= 8, JSON.stringify({ gapBase: m315.gapBase, gapOp: m315.gapOp, ops: m315.opsCount }));
check('v3.11.6 数学语音不再一顿一顿：解码裁掉录音首尾静音（约 0.16s / 0.85s → 留 15ms / 50ms 余量），整句各段一次排到 WebAudio 时间线（段长 + gap），「9 加 7 等于几？」3 个间隙均为 120ms、总长约 1.9s', mathSrc.voice.includes('function trimVoiceBuffer') && mathSrc.voice.includes('VOICE_TRIM_HEAD = 0.015, VOICE_TRIM_TAIL = 0.05') && mathSrc.voice.includes('buf = trimVoiceBuffer(ctx, buf)') && mathSrc.voice.includes('voiceNodes.push(node)') && mathSrc.voice.includes('node.start(t)') && mathSrc.voice.includes('t += (item.buf.duration / VOICE_RATE) + (item.gap || 0) / 1000') && !mathSrc.voice.includes('setTimeout(function(){ if(gen === voiceGen) chainVoice') && m315.voice316.vd.v308 > 0.2 && m315.voice316.vd.v308 < 0.5 && m315.voice316.vd.v400 > 0.15 && m315.voice316.vd.v400 < 0.45 && m315.voice316.vd.v306 > 0.2 && m315.voice316.vd.v306 < 0.45 && m315.voice316.vd.v402 > 0.4 && m315.voice316.vd.v402 < 0.8 && m315.voice316.vd.v002 > 4.3 && m315.voice316.vd.v002 < 5.4 && m315.voice316.starts.length === 4 && m315.voice316.gaps.join(',') === '120,120,120' && m315.voice316.total >= 1.6 && m315.voice316.total <= 2.1, JSON.stringify({ vd: m315.voice316.vd, gaps: m315.voice316.gaps, total: m315.voice316.total }));
check('v3.11.7 数轴小青蛙答题前不暴露答案：只显示小青蛙和起点数字，不画跳跃虚线弧、不放“?”目标虚线框；答对后才显示弧线并把数字牌移到落点', mathSrc.render.includes('id="posBadge"') && !mathSrc.render.includes('targetBadge') && !mathSrc.render.includes('nl-badge target') && !mathSrc.baseCss.includes('.nl-badge.target') && mathSrc.baseCss.includes('.nl-arc{position:absolute;top:-66px;height:52px;border:4px dashed #ff9f43;border-bottom:0;border-radius:99px 99px 0 0;pointer-events:none;opacity:0;transition:opacity .3s}') && mathSrc.baseCss.includes('.numberline.solved .nl-arc{opacity:1}') && mathSrc.render.includes('nl.classList.add("solved")') && m317.before.target === 0 && m317.before.badgeCount === 1 && m317.before.badgeTexts === '4' && !m317.before.hasQ && m317.before.arcExists && m317.before.arcOpacity === '0' && !m317.before.solved && m317.mid.badge === '9' && m317.mid.arcOpacity === '0' && m317.after.solved && m317.after.arcOpacity === '1' && m317.after.badgeCount === 1 && m317.after.badgeTexts === '9' && m317.after.frogLeft === '45%', JSON.stringify(m317));
check('v3.11.5 立体图形扩到 9 种（正方体/长方体/圆柱/球/圆锥/三棱柱/四棱锥/六棱柱/圆台），图形题去掉“左边/右边”文字、选项直接写图形名并带拼音', m315.sc.shapeKeys.length === 9 && ['cube', 'cuboid', 'cylinder', 'sphere', 'cone', 'prism3', 'pyramid4', 'prism6', 'frustum'].every(k => m315.sc.shapeKeys.includes(k)) && m315.shapes.hasLeftRight === false && m315.shapes.pyInOpts >= 2 && m315.sc.kind === 'shapeChoice' && m315.sc.hasLeftRight === false && m315.sc.opts.join(',') === m315.sc.names.join(',') && mathSrc.qb.includes('SHAPE_ROLL_KEYS') && mathSrc.qb.includes('SHAPE_ROUND_KEYS') && mathSrc.qb.includes('SHAPE_BOX_KEYS'), JSON.stringify({ keys: m315.sc.shapeKeys, shapeOpts: m315.shapes.opts, scOpts: m315.sc.opts, names: m315.sc.names }));
check('v3.11.5 图形自动慢慢旋转：shape 与 shapeChoice 的画布 yaw 在 1.3 秒内持续变化（两张对比画布都在转）', m315.shapes.yaw0 !== m315.shapes.yaw1 && m315.sc.yawA !== m315.sc.yawA2 && m315.sc.yawB !== m315.sc.yawB2 && mathSrc.render.includes('prismFaces') && mathSrc.render.includes('pyramidFaces') && mathSrc.render.includes('frustumFaces') && mathSrc.render.includes('{spin:0.008}'), JSON.stringify({ yaw: [m315.shapes.yaw0, m315.shapes.yaw1], pair: [m315.sc.yawA, m315.sc.yawA2, m315.sc.yawB, m315.sc.yawB2] }));
check('v3.11.5 答对只说“真棒！+ 结果”的简短肯定（如“这是圆柱。”“圆柱能滚动。”），长解释仅答错第二次起才追加', /^(真棒！|太厉害了！|答对啦，你真聪明！|好样的！|就是这样，继续加油！)\s/.test(m315.fbGood) && m315.fbGood.length <= 32 && /这是|能滚动|有圆圆的面|一共有/.test(m315.fbGood) && m315.wrongSpeakN === 'number' && mathSrc.render.includes('q.result !== undefined ? q.result : q.explain') && mathSrc.render.includes('session.wrongN >= 2 && q.explain') && mathSrc.qb.includes('resultSpeak:') && mathSrc.render.includes('var spRes = q.resultSpeak !== undefined'), JSON.stringify({ fb: m315.fbGood, len: m315.fbGood.length }));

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
// v3.11.10：小测只考听过的词（至少 3 个才能进），先给这个上下文写入 3 个已听动物词，保证后面 #/wordquiz/animals 能打开
await p720.evaluate(arg => {
  localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: { animals: { seen: ['cat', 'dog', 'rabbit'], bestStars: 0, attempts: 0, total: 50 } } } }));
}, { key: KEY });
await p720.reload({ waitUntil: 'load' });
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
check('旧版 v1 存档（仅 progress）被 v2 正确读取：故事 1 / 20、2 颗星，字母单词从零开始（0 / 26、0 / 365）', legacy.ctaId === 'a' && legacy.chStories.includes('已学完 1 / 20') && legacy.statStories.some(s => s.includes('1 / 20')) && legacy.pills.some(p => /\b2\b/.test(p)) && legacy.pills.some(p => /0\s*\/\s*26/.test(p)) && legacy.pills.some(p => /0\s*\/\s*365/.test(p)), JSON.stringify(legacy));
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

// 3) 26 字母 + 365 单词 + 20 课全部完成 → 首页主 CTA 落到句子故事复习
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
check('全部学完：字母 26/26、单词 365/365、故事 20/20 且首页推荐落到句子故事最弱一课 l1_005（复习）', allDone.ctaAction === 'open-lesson' && allDone.ctaId === 'l1_005' && allDone.ctaText.includes('第 3 站') && allDone.ctaText.includes('句子故事') && allDone.ctaText.includes('复习') && allDone.ctaText.includes('Good Morning') && allDone.chLetters.includes('已认识 26 / 26') && allDone.chWords.includes('已听 365 / 365') && allDone.statStories.some(s => s.includes('20 / 20')), JSON.stringify(allDone));
check('全部学完时顶部统计：字母 26/26、单词 365/365、总星数 = 26 字母 + 80 单词星（7 类 × 10 + 颜色 10）+ 47 课程星 = 153', allDone.pills.some(p => /26\s*\/\s*26/.test(p)) && allDone.pills.some(p => /365\s*\/\s*365/.test(p)) && allDone.pills.some(p => /\b153\b/.test(p)) && allDone.chWords.includes('小测 ⭐ 80'), JSON.stringify({ pills: allDone.pills, chWords: allDone.chWords }));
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
check('v3.11.3 身体类第 2 页：10 张卡全部使用透明底实物照片 PNG（骨头 / 心脏 / 肺 / 肌肉 / 指甲 / 头发 / 血液 / 头 / 脸 / 额头），加载成功且无旧 x-body-*.svg / p-body-*.webp 残留', bodyP2.pager === '第 2 / 5 页 · 第 11–20 个词' && bodyP2.en.join(',') === 'bone,heart,lung,muscle,nail,hair,blood,head,face,forehead' && bodyP2.imgs.length === 10 && bodyP2.imgs.every(x => x.ok && /^icons\/emoji\/p-body-[a-z]+\.png$/.test(x.src)) && bodyP2.imgs.find(x => x.id === 'heart').src === 'icons/emoji/p-body-heart.png' && bodyP2.imgs.find(x => x.id === 'hair').src === 'icons/emoji/p-body-hair.png' && bodyP2.imgs.find(x => x.id === 'head').src === 'icons/emoji/p-body-head.png' && bodyP2.imgs.find(x => x.id === 'face').src === 'icons/emoji/p-body-face.png', JSON.stringify(bodyP2.imgs));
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
check('半损坏的 v2 存档被逐项清洗：仅保留有效 a + 单词 cat（非法项/负数/字符串忽略）', partial.pills.some(p => /1\s*\/\s*26/.test(p)) && partial.pills.some(p => /1\s*\/\s*365/.test(p)) && partial.ctaId === 'b' && v3.logs.errors.length === 0, JSON.stringify({ partial, err: v3.logs.errors }));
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
const bigStore = JSON.stringify({ version: 2, progress: { l1_001: { completed: true, bestStars: 3, total: 3, attempts: 2, completedAt: '2026-12-27T02:47:33.561Z' }, l1_002: { completed: true, bestStars: 2, total: 2, attempts: 1, completedAt: '2026-12-26T18:49:53.366Z' } }, foundations: { letters: { a: { seen: true }, q: { seen: true }, r: { seen: true }, l: { seen: true } }, words: Object.fromEntries(['animals', 'fruits', 'colors', 'family', 'body', 'numbers', 'food'].map((c, i) => [c, { seen: Array.from({ length: [11, 11, 15, 10, 10, 1, 1][i] }, (_, j) => c + j), bestStars: [6, 6, 10, 2, 4, 0, 0][i], attempts: 1, total: 10 }])) } });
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
check('v3.10.1 恢复页 restore.html#<码>：容忍码中带入的换行空白，正确统计「字母记录 4 个 / 已听单词 59 个」（修复之前误读顶层恒为 0；v3.11.4 颜色 15 词使测试存档多 3 个已听词），写入存档后跳回首页', r101.title === '小九英语启蒙 · 进度恢复' && r101.msg.includes('已恢复 2 项') && r101.msg.includes('字母记录 4 个 / 已听单词 59 个') && r101store.url.endsWith('/index.html') && r101store.letters === 4 && r101store.words === 59 && r101store.math === true && r101store.lobby === 1, JSON.stringify({ r101, r101store }));
await t101b.close();
await t101.close();

/* ---------- v3.11.0：第 5 站 · 单词游戏屋（单词打地鼠 + 单词大炮打气球） ---------- */
const t110 = await newPage({ width: 1920, height: 1080 });
const p110 = t110.page;
const animalsCat = found.categories.find(c => c.id === 'animals');
const gameState = () => p110.evaluate(() => {
  const board = document.querySelector('.mole-board, .cannon-sky');
  const screen = document.querySelector('.mole-screen') ? 'mole' : document.querySelector('.cannon-screen') ? 'cannon' : null;
  const opts = Array.from(document.querySelectorAll('.mole-slot, .balloon'));
  const a = document.activeElement;
  return {
    screen, hash: location.hash,
    sceneH: document.getElementById('scene').scrollHeight, docW: document.documentElement.scrollWidth,
    answer: board?.dataset.answer ?? null, qmode: board?.dataset.qmode || null, word: board?.dataset.word || null,
    count: (document.querySelector('[data-game-count]')?.innerText || '').replace(/\s+/g, ' ').trim(),
    mode: (document.querySelector('[data-game-mode]')?.innerText || '').replace(/\s+/g, ' ').trim(),
    combo: (document.querySelector('[data-game-combo]')?.innerText || '').replace(/\s+/g, ' ').trim(),
    correctPill: (document.querySelector('[data-game-correct]')?.innerText || '').replace(/\s+/g, ' ').trim(),
    dots: Array.from(document.querySelectorAll('.qp-dot')).map(d => d.className.replace('qp-dot', '').trim()),
    sub: document.querySelector('.game-sub')?.textContent || '',
    opts: opts.map(el => ({ action: el.dataset.action, opt: Number(el.dataset.opt), slot: Number(el.dataset.slot), dead: el.dataset.dead === '1', cls: el.className, focused: el === a })),
    holes: document.querySelectorAll('.mole-hole').length,
    emptyHoles: document.querySelectorAll('.mole-hole.empty').length,
    focus: a ? { action: a.dataset?.action || null, opt: a.dataset?.opt != null ? Number(a.dataset.opt) : null, slot: a.dataset?.slot != null ? Number(a.dataset.slot) : null, inScene: Boolean(a.closest('#scene')) } : null,
    played: window.__played.slice(),
  };
});
const focus110 = () => p110.evaluate(() => {
  const a = document.activeElement;
  return a ? { action: a.dataset?.action || null, opt: a.dataset?.opt != null ? Number(a.dataset.opt) : null, slot: a.dataset?.slot != null ? Number(a.dataset.slot) : null, inScene: Boolean(a.closest('#scene')) } : null;
});
const waitQ110 = (n, timeout = 8000) => p110.waitForFunction(k => ((document.querySelector('[data-game-count]')?.innerText || '').replace(/\s+/g, ' ')).includes(`第 ${k} / 10 题`), n, { timeout }).then(() => true).catch(() => false);
const countIn = (list, x) => list.filter(v => v === x).length;

await p110.goto(BASE, { waitUntil: 'load' });
await p110.waitForSelector('.lobby-screen', { timeout: 8000 });
await sleep(450);

const ge110 = await p110.evaluate(() => {
  const e = document.querySelector('.games-entry');
  if (!e) return null;
  const r = e.getBoundingClientRect();
  const cta = document.querySelector('.cta').getBoundingClientRect();
  const stats = document.querySelector('.stat-row').getBoundingClientRect();
  return { action: e.dataset.action, text: e.innerText.replace(/\s+/g, ' ').trim(), h: Math.round(r.height), focusable: e.classList.contains('focusable'), belowCta: r.top >= cta.bottom - 1, aboveStats: r.bottom <= stats.top + 1, sceneH: document.getElementById('scene').scrollHeight, chapters: document.querySelectorAll('.chapter-card').length };
});
check('v3.11.0 首页新增「单词游戏屋」入口：位于主按钮下方、统计卡上方、可聚焦，文案含打地鼠 / 大炮打气球，章节卡仍为 4 张且首页无溢出', Boolean(ge110) && ge110.action === 'goto-games' && ge110.focusable && ge110.text.includes('单词游戏屋') && ge110.text.includes('打地鼠') && ge110.text.includes('大炮打气球') && ge110.belowCta && ge110.aboveStats && ge110.h >= 64 && ge110.sceneH <= 1080 && ge110.chapters === 4, JSON.stringify(ge110));
await shot(p110, '25-lobby-games-entry-1920');

// 键盘：主按钮 ↓ 到游戏屋入口 → Enter 进入游戏屋
await p110.locator('.cta').focus();
await p110.keyboard.press('ArrowDown');
const down110 = await focus110();
check('v3.11.0 方向键 ↓ 从首页主按钮移到「单词游戏屋」入口', down110.action === 'goto-games', JSON.stringify(down110));
await p110.keyboard.press('Enter');
await p110.waitForSelector('.games-screen', { timeout: 5000 });
await sleep(450);
const games110 = await p110.evaluate(() => ({
  hash: location.hash,
  cards: Array.from(document.querySelectorAll('.game-card')).map(c => ({ id: c.dataset.id, action: c.dataset.action, name: c.querySelector('.gcard-name')?.textContent || '', en: c.querySelector('.gcard-en')?.textContent || '', h: Math.round(c.getBoundingClientRect().height), w: Math.round(c.getBoundingClientRect().width), tags: Array.from(c.querySelectorAll('.gcard-tag')).map(t => t.textContent), count: c.querySelector('.gcard-count')?.textContent || '', foot: c.querySelector('.gcard-foot')?.textContent || '', auto: c.hasAttribute('data-autofocus'), anim: getComputedStyle(c.querySelector('.gcard-emoji')).animationName })),
  pill: (document.querySelector('.top-pills .pill')?.innerText || '').replace(/\s+/g, ' ').trim(),
  title: (document.querySelector('.lesson-title h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
  sceneH: document.getElementById('scene').scrollHeight,
  focus: document.activeElement?.dataset?.id || null,
}));
check('v3.11.0 单词游戏屋首页 #/games：两张并排游戏卡（单词打地鼠 WHACK-A-WORD / 单词大炮打气球 WORD CANNON），各 3 个玩法标签 + 最高成绩进度 + 默认焦点在第 1 张，无溢出', games110.hash === '#/games' && games110.cards.length === 2 && games110.cards.map(c => c.id).join(',') === 'mole,cannon' && games110.cards.every(c => c.action === 'goto-game' && c.h >= 600 && c.w >= 800 && c.tags.length === 3 && c.count.includes('最高一次答对') && c.count.includes('0 / 10') && c.count.includes('还没玩过') && c.foot.includes('开始玩') && c.anim !== 'none') && games110.cards[0].name === '单词打地鼠' && games110.cards[0].en === 'WHACK-A-WORD' && games110.cards[1].name === '单词大炮打气球' && games110.cards[1].en === 'WORD CANNON' && games110.cards[0].tags.join('|') === '🔊 听英文发音|🖼️ 看图 · 看词选|🔨 答错还能再砸' && games110.cards[1].tags.join('|') === '🔊 听英文发音|🎯 方向键瞄准气球|🎈 答错还能再打' && games110.pill.includes('已玩') && games110.pill.includes('0') && games110.title.includes('单词游戏屋') && games110.sceneH <= 1080 && games110.focus === 'mole' && games110.cards[0].auto, JSON.stringify(games110));
await shot(p110, '26-games-1920');
await p110.keyboard.press('ArrowRight');
const cardRight = await focus110();
await p110.keyboard.press('ArrowLeft');
const cardLeft = await focus110();
check('v3.11.0 游戏屋 ←→ 在两款游戏之间切换焦点', cardRight.action === 'goto-game' && cardLeft.action === 'goto-game', JSON.stringify({ cardRight, cardLeft }));

// 进入打地鼠 → 选词库
await p110.keyboard.press('Enter');
await p110.waitForSelector('.pick-screen', { timeout: 5000 });
await sleep(400);
const pick110 = await p110.evaluate(() => ({
  hash: location.hash,
  title: (document.querySelector('.lesson-title h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
  chip: document.querySelector('.lesson-title .chip')?.textContent || '',
  lead: document.querySelector('.pick-lead')?.textContent || '',
  pill: (document.querySelector('.top-pills .pill')?.innerText || '').replace(/\s+/g, ' ').trim(),
  cats: Array.from(document.querySelectorAll('.gcat-card')).map(c => ({ cat: c.dataset.cat, kind: c.dataset.kind, action: c.dataset.action, name: c.querySelector('.gcat-name')?.textContent || '', note: c.querySelector('.gcat-note')?.textContent || '', prog: c.querySelector('.gcat-progress')?.textContent || '', auto: c.hasAttribute('data-autofocus'), h: Math.round(c.getBoundingClientRect().height), w: Math.round(c.getBoundingClientRect().width) })),
  sceneH: document.getElementById('scene').scrollHeight,
  focus: { action: document.activeElement?.dataset?.action || null, cat: document.activeElement?.dataset?.cat || null },
}));
check('v3.11.0 选词库页 #/mole：8 类单词 4×2 彩色卡（动物 / 水果 / 颜色 / 数字 / 人物 / 身体 / 交通 / 食物），未听过任何词时提示“整类 N 个词出题”，默认焦点在动物卡', pick110.hash === '#/mole' && pick110.cats.length === 8 && pick110.cats.map(c => c.cat).join(',') === 'animals,fruits,colors,numbers,family,body,vehicles,food' && pick110.cats.every(c => c.kind === 'mole' && c.action === 'start-game' && c.h >= 300 && c.w >= 380 && c.prog.startsWith('已听 0 /')) && pick110.cats.find(c => c.cat === 'animals').note === '整类 50 个词' && pick110.cats.find(c => c.cat === 'colors').note === '整类 15 个词' && pick110.cats.filter(c => c.auto).length === 1 && pick110.focus.action === 'start-game' && pick110.focus.cat === 'animals' && pick110.title.includes('单词打地鼠') && pick110.title.includes('先选一类单词') && pick110.chip.includes('第 5 站') && pick110.lead.includes('砸中对应的图片或单词') && pick110.pill.includes('最高 ⭐') && pick110.pill.includes('0') && pick110.sceneH <= 1080, JSON.stringify(pick110));
await shot(p110, '27-pick-mole-1920');

// 开局：动物类 → 打地鼠第 1 题（看图听音）
await p110.locator('.gcat-card[data-cat="animals"]').click();
await p110.waitForSelector('.mole-screen', { timeout: 5000 });
await sleep(1000);
let q110 = await gameState();
const w110a = animalsCat.words.find(w => w.en === q110.word);
const moleBoard110 = await p110.evaluate(() => {
  const faces = Array.from(document.querySelectorAll('.mole-slot')).map(s => { const f = s.querySelector('.mole-face'); const fr = f.getBoundingClientRect(); const sr = s.getBoundingClientRect(); return { opt: Number(s.dataset.opt), inCell: fr.left >= sr.left - 1 && fr.right <= sr.right + 1 && fr.top >= sr.top - 1 && fr.bottom <= sr.bottom + 1, h: Math.round(fr.height), over: f.scrollHeight > f.clientHeight + 1, visible: getComputedStyle(f).opacity !== '0' }; });
  const board = document.querySelector('.mole-board').getBoundingClientRect();
  return { faces, boardBottom: Math.round(board.bottom), boardW: Math.round(board.width), anim: getComputedStyle(document.querySelector('.mole-face')).animationName };
});
check('v3.11.0 打地鼠对局 #/mole/animals 第 1 题：3×3 洞口里钻出 4 只地鼠（4 个选项 + 5 个空洞），看图听音模式（大图 + 中文），自动播放该词英文音频，焦点在地鼠上', q110.screen === 'mole' && q110.hash === '#/mole/animals' && q110.count === '第 1 / 10 题' && q110.qmode === 'pic' && q110.mode.includes('砸中对应的图片') && q110.sub.includes('整类 50 个词') && q110.opts.length === 4 && q110.opts.every(o => o.action === 'game-hit') && new Set(q110.opts.map(o => o.slot)).size === 4 && q110.opts.every(o => o.slot >= 0 && o.slot <= 8) && q110.holes === 9 && q110.emptyHoles === 5 && q110.answer !== null && q110.opts.some(o => o.opt === Number(q110.answer)) && new Set(q110.opts.map(o => o.opt)).size === 4 && Boolean(w110a) && q110.played.includes(w110a.audio) && q110.focus.action === 'game-hit' && q110.sceneH <= 1080, JSON.stringify({ q110: { count: q110.count, qmode: q110.qmode, mode: q110.mode, opts: q110.opts, holes: q110.holes, empty: q110.emptyHoles, played: q110.played, focus: q110.focus }, word: w110a }));
check('v3.11.0 打地鼠地鼠卡片完整落在洞口格子里（不溢出、不遮挡文字）且有弹出动画', moleBoard110.faces.length === 4 && moleBoard110.faces.every(f => f.inCell && !f.over && f.visible && f.h >= 70) && moleBoard110.anim === 'moleUp' && moleBoard110.boardBottom <= 1080 && moleBoard110.boardW >= 1200, JSON.stringify(moleBoard110));
await shot(p110, '28-mole-pic-1920');

// 方向键导航：只在地鼠与「再听一遍」之间移动，不跑出题目区
const navLog110 = [];
for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowDown']) {
  await p110.keyboard.press(k);
  await sleep(60);
  navLog110.push({ k, ...(await focus110()) });
}
check('v3.11.0 打地鼠方向键只在题目区内移动（焦点始终是地鼠或“再听一遍”，不会跳到顶栏返回键）', navLog110.every(n => (n.action === 'game-hit' && n.inScene) || n.action === 'game-replay'), JSON.stringify(navLog110));
const playedBeforeReplay = (await gameState()).played.length;
await p110.locator('[data-action="game-replay"]').click();
await sleep(250);
const afterReplay = await focus110();
const playedAfterReplay = (await gameState()).played;
check('v3.11.0 点「再听一遍」重新播放当前单词英文音频', afterReplay.action === 'game-replay' && playedAfterReplay.length === playedBeforeReplay + 1 && playedAfterReplay[playedAfterReplay.length - 1] === w110a.audio, JSON.stringify({ afterReplay, played: playedAfterReplay.slice(-2) }));
await p110.keyboard.press('ArrowDown');
await sleep(60);
const afterDown = await focus110();
let upLoop = [];
for (let i = 0; i < 5; i += 1) { await p110.keyboard.press('ArrowUp'); await sleep(50); const f = await focus110(); upLoop.push(f.action); if (f.action === 'game-replay') break; }
check('v3.11.0 从「再听一遍」按 ↓ 回到地鼠，从地鼠一路按 ↑ 能回到「再听一遍」', afterDown.action === 'game-hit' && upLoop[upLoop.length - 1] === 'game-replay', JSON.stringify({ afterDown, upLoop }));

// 答对第 1 题
const beforeAnswer110 = (await gameState()).played.length;
await p110.locator(`.mole-slot[data-opt="${q110.answer}"]`).click();
await sleep(520);
const fb110a = await p110.evaluate(() => ({
  correct: Array.from(document.querySelectorAll('.mole-slot.is-correct')).map(s => Number(s.dataset.opt)),
  dim: document.querySelectorAll('.mole-slot.is-dim').length,
  wrong: document.querySelectorAll('.mole-slot.is-wrong').length,
  mode: (document.querySelector('[data-game-mode]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  combo: (document.querySelector('[data-game-combo]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  correctPill: (document.querySelector('[data-game-correct]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  reveal: Array.from(document.querySelectorAll('.mole-slot .gopt-reveal')).map(e => getComputedStyle(e).display),
  disabled: document.querySelectorAll('.mole-slot[disabled]').length,
  cheer: document.querySelectorAll('.cheer-layer').length,
  focus: { action: document.activeElement?.dataset?.action || null, opt: document.activeElement?.dataset?.opt != null ? Number(document.activeElement.dataset.opt) : null },
  played: window.__played.slice(),
}));
await sleep(700);
const playedAfterFb110 = (await gameState()).played;
check('v3.11.0 打地鼠答对：选中的地鼠亮起 ✓ 并补全英文，其余 3 只变暗 ✕ 显示另一半；提示“答对啦！单词 + 中文”，连击 ×1、答对 1，放礼花喝彩，焦点留在选中的地鼠上', fb110a.correct.join(',') === String(q110.answer) && fb110a.dim === 3 && fb110a.wrong === 0 && fb110a.mode.includes('答对啦') && fb110a.mode.includes(w110a.en) && fb110a.mode.includes(w110a.zh) && fb110a.combo.includes('×1') && fb110a.correctPill.includes('1') && fb110a.reveal.length === 4 && fb110a.reveal.every(d => d === 'block') && fb110a.disabled === 0 && fb110a.cheer === 1 && fb110a.focus.action === 'game-hit' && fb110a.focus.opt === Number(q110.answer), JSON.stringify({ fb110a, word: w110a }));
const reReadM110 = playedAfterFb110.slice(beforeAnswer110);
check('v3.11.0 答对后 ~0.4 秒再慢慢把英文单词读一遍（放慢语速重读 1 次、不重复出声；连同出题那次共 2 次）', countIn(reReadM110, w110a.audio) === 1 && countIn(playedAfterFb110, w110a.audio) >= 2, JSON.stringify({ reRead: reReadM110, total: countIn(playedAfterFb110, w110a.audio) }));
await shot(p110, '29-mole-correct-1920');
const nextToQ2 = await waitQ110(2);
await sleep(750);

// 第 2 题：看词听音（只给英文单词）
q110 = await gameState();
const w110b = animalsCat.words.find(w => w.en === q110.word);
check('v3.11.3 答对约 1.9 秒后自动进入第 2 题：换成看单词模式（透明底图片 + 英文单词 + 中文名字，中文始终显示），自动播放新单词音频，进度点第 1 题变绿', nextToQ2 && q110.count === '第 2 / 10 题' && q110.qmode === 'word' && q110.mode.includes('英文单词') && q110.opts.length === 4 && q110.opts.every(o => o.action === 'game-hit' && !o.dead) && q110.dots[0] === 'ok' && q110.dots[1] === 'active' && q110.focus.action === 'game-hit' && Boolean(w110b) && q110.played[q110.played.length - 1] === w110b.audio && q110.combo.includes('×1') && q110.correctPill.includes('1'), JSON.stringify({ count: q110.count, qmode: q110.qmode, mode: q110.mode, dots: q110.dots, played: q110.played.slice(-1), focus: q110.focus }));
const wordOptsM110 = await p110.evaluate(() => Array.from(document.querySelectorAll('.mole-slot')).map(s => {
  const pic = s.querySelector('.gopt-pic'); const en = s.querySelector('.gopt-en'); const zh = s.querySelector('.gopt-zh'); const rv = s.querySelector('.gopt-reveal');
  const img = pic ? pic.querySelector('img.em-img') : null;
  const pr = pic ? pic.getBoundingClientRect() : null; const er = en ? en.getBoundingClientRect() : null; const zr = zh ? zh.getBoundingClientRect() : null;
  const zcs = zh ? getComputedStyle(zh) : null;
  return {
    en: (en?.textContent || '').trim(), enSize: en ? parseFloat(getComputedStyle(en).fontSize) : 0,
    img: img ? img.getAttribute('src') : null, imgLoaded: img ? (img.complete && img.naturalWidth > 0) : false,
    picTop: pr ? pr.top : 0, picBottom: pr ? pr.bottom : 0, picW: pr ? Math.round(pr.width) : 0, picH: pr ? Math.round(pr.height) : 0,
    enTop: er ? er.top : 0, enBottom: er ? er.bottom : 0,
    reveal: rv ? rv.getBoundingClientRect().width : null, zh: (zh?.textContent || '').trim(),
    zhShown: Boolean(zh && zcs.display !== 'none' && zcs.visibility !== 'hidden' && parseFloat(zcs.opacity) > 0.9 && zr.width > 0 && zr.height > 0),
    zhTop: zr ? zr.top : 0, zhBottom: zr ? zr.bottom : 0, zhSize: zcs ? parseFloat(zcs.fontSize) : 0,
    faceH: Math.round(s.querySelector('.mole-face').getBoundingClientRect().height), cellH: Math.round(s.getBoundingClientRect().height),
  };
}));
const expectWordImgM = wordOptsM110.map(o => { const w = animalsCat.words.find(x => x.en === o.en); return w ? `icons/emoji/${encodeURIComponent(photoMap[w.emoji] || '')}` : null; });
check('v3.11.3 打地鼠单词模式：每只地鼠都显示「透明底图片 + 英文单词 + 中文名字」——图在上、词在中、中文在下且始终可见（不再等答对才显示），图片加载完成，整只地鼠完整落在洞口格内', wordOptsM110.length === 4 && wordOptsM110.every((o, i) => o.en && o.img === expectWordImgM[i] && o.imgLoaded && o.picH >= 56 && o.picW >= 56 && o.picBottom <= o.enTop + 1 && o.picTop < o.enTop && o.enSize >= 28 && o.enSize <= 40 && o.zh && o.zhShown && o.zhTop >= o.enBottom - 1 && o.zhSize >= 20 && o.zhSize <= 24 && o.reveal === null && o.faceH <= o.cellH - 10) && new Set(wordOptsM110.map(o => o.zh)).size === 4, JSON.stringify(wordOptsM110));
await shot(p110, '30-mole-word-1920');

// 先点错一只，再点对
const wrongOpt110 = q110.opts.find(o => o.opt !== Number(q110.answer)).opt;
const beforeWrong110 = (await gameState()).played.length;
await p110.locator(`.mole-slot[data-opt="${wrongOpt110}"]`).click();
await sleep(360);
const wr110 = await gameState();
check('v3.11.0 打地鼠点错：那只变红 ✕ 且不能再选（data-dead），连击归零但答对题数不扣，可以继续点别的', wr110.opts.filter(o => o.cls.includes('is-wrong')).length === 1 && wr110.opts.find(o => o.opt === wrongOpt110).cls.includes('is-wrong') && wr110.opts.find(o => o.opt === wrongOpt110).dead && wr110.opts.filter(o => !o.dead).length === 3 && wr110.opts.filter(o => o.cls.includes('is-dim') || o.cls.includes('is-correct')).length === 0 && wr110.combo.includes('×0') && wr110.correctPill.includes('1') && wr110.mode.includes('听一听') && wr110.focus.opt === wrongOpt110 && wr110.played.length === beforeWrong110, JSON.stringify({ opts: wr110.opts, combo: wr110.combo, correctPill: wr110.correctPill, focus: wr110.focus }));
await shot(p110, '31-mole-wrong-1920');
await p110.locator(`.mole-slot[data-opt="${wrongOpt110}"]`).click();
await sleep(320);
const wrAgain110 = await gameState();
check('v3.11.0 再点已经打错的地鼠没有反应（不加错、不重新扣连击、不重播）', wrAgain110.opts.filter(o => o.cls.includes('is-wrong')).length === 1 && wrAgain110.opts.find(o => o.opt === wrongOpt110).dead && wrAgain110.played.length === beforeWrong110 && wrAgain110.combo.includes('×0'), JSON.stringify({ wrong: wrAgain110.opts.filter(o => o.cls.includes('is-wrong')).length, playedDelta: wrAgain110.played.length - beforeWrong110 }));
await p110.locator(`.mole-slot[data-opt="${q110.answer}"]`).click();
await sleep(520);
const wrThenRight110 = await p110.evaluate(() => ({
  correct: Array.from(document.querySelectorAll('.mole-slot.is-correct')).map(s => Number(s.dataset.opt)),
  wrong: document.querySelectorAll('.mole-slot.is-wrong').length,
  combo: (document.querySelector('[data-game-combo]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  correctPill: (document.querySelector('[data-game-correct]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  mode: (document.querySelector('[data-game-mode]')?.innerText || '').replace(/\s+/g, ' ').trim(),
}));
check('v3.11.0 打错后再打对：同样锁定并进入下一题，但这一题只算“一次答对”0 题（⭐ 仍为 1），连击重新从 0 开始', wrThenRight110.correct.join(',') === String(q110.answer) && wrThenRight110.wrong === 1 && wrThenRight110.correctPill.includes('1') && wrThenRight110.combo.includes('×0') && wrThenRight110.mode.includes('答对啦'), JSON.stringify(wrThenRight110));
const nextToQ3 = await waitQ110(3);
await sleep(300);
const q3State110 = await gameState();
check('v3.11.0 第 2 题（打错后补对）的进度点变红，第 1 题保持绿色', nextToQ3 && q3State110.dots[0] === 'ok' && q3State110.dots[1] === 'bad' && q3State110.dots[2] === 'active' && q3State110.qmode === 'pic', JSON.stringify(q3State110.dots));

// 打完剩余 8 题（全部一次答对）；同时记录 10 题的目标词（v3.11.3：整类 50 词里不重复抽 10 题）
const moleWords110 = [w110a.en, w110b.en];
let moleLoopBad = null;
for (let n = 3; n <= 10; n += 1) {
  const cur = await gameState();
  if (cur.answer === null || !cur.opts.some(o => o.opt === Number(cur.answer) && !o.dead)) { moleLoopBad = { n, cur }; break; }
  moleWords110.push(cur.word);
  await p110.locator(`.mole-slot[data-opt="${cur.answer}"]`).click();
  await sleep(260);
  if (n < 10) {
    const ok = await waitQ110(n + 1);
    if (!ok) { moleLoopBad = { n, stuck: true }; break; }
    await sleep(240);
  }
}
await p110.waitForSelector('.result-screen', { timeout: 8000 });
await sleep(750);
const res110 = await p110.evaluate(() => ({
  title: document.querySelector('.result-title')?.textContent || '',
  eyebrow: document.querySelector('.result-card .eyebrow')?.textContent || '',
  sub: (document.querySelector('.result-sub')?.innerText || '').replace(/\s+/g, ' ').trim(),
  stars: document.querySelectorAll('.result-star').length,
  on: document.querySelectorAll('.result-star.on').length,
  score: (document.querySelector('.result-score')?.innerText || '').replace(/\s+/g, ' ').trim(),
  mascot: document.querySelector('.result-mascot')?.textContent || '',
  btns: Array.from(document.querySelectorAll('.result-actions .btn')).map(b => ({ action: b.dataset.action, id: b.dataset.id || null, text: b.innerText.replace(/\s+/g, ' ').trim(), auto: b.hasAttribute('data-autofocus') })),
  next: (document.querySelector('.result-next')?.innerText || '').replace(/\s+/g, ' ').trim(),
  store: JSON.parse(localStorage.getItem('starbud-english-tv-v1') || '{}').games || null,
  hash: location.hash,
  sceneH: document.getElementById('scene').scrollHeight,
}));
const moleBtns = res110.btns.map(b => b.action).join(',');
check('v3.11.0 打地鼠成绩页：10 颗星亮 9 颗，“一次答对 9 / 10 题 · 最高连击 ×8 · 新纪录！”，下一行按钮“再玩一局（🐶 动物）/ 换一类单词 / 去玩单词大炮打气球 / 返回主页”，焦点在再玩一局', moleLoopBad === null && res110.title === '太棒了，闯关成功！' && res110.eyebrow.includes('WORD GAMES COMPLETE') && res110.eyebrow.includes('WHACK-A-WORD') && res110.sub.includes('单词打地鼠') && res110.sub.includes('动物') && res110.mascot === '🔨' && res110.stars === 10 && res110.on === 9 && res110.score === '一次答对 9 / 10 题 · 最高连击 ×8 · 新纪录！' && res110.btns.length === 4 && moleBtns === 'restart-game,change-cat,goto-game,home' && res110.btns[0].text.includes('再玩一局') && res110.btns[0].text.includes('动物') && res110.btns[0].text.includes('🐶') && res110.btns[0].auto && res110.btns[1].text.includes('换一类') && res110.btns[2].id === 'cannon' && res110.btns[2].text.includes('单词大炮打气球') && res110.btns[3].text.includes('返回主页') && res110.next.includes('最高 ⭐ 9 / 10') && res110.next.includes('已玩 1 局') && res110.hash === '#/mole/animals' && res110.sceneH <= 1080, JSON.stringify({ moleLoopBad, res110 }));
check('v3.11.3 打地鼠一局 10 题：目标词互不重复（从整类 50 个词里抽 10 个不同的词出题，不再反复只考少数几个词）', moleWords110.length === 10 && new Set(moleWords110).size === 10 && moleWords110.every(w => animalsCat.words.some(x => x.en === w)), JSON.stringify(moleWords110));
check('v3.11.0 游戏成绩写入本机存档 games.mole：best 9 / played 1 / correct 10（含补对的那题）/ bestCombo 8，不影响原有存档字段', res110.store && res110.store.mole && res110.store.mole.best === 9 && res110.store.mole.played === 1 && res110.store.mole.correct === 10 && res110.store.mole.bestCombo === 8 && res110.store.cannon && res110.store.cannon.played === 0, JSON.stringify(res110.store));
await shot(p110, '32-mole-result-1920');

// 再玩一局（Enter）→ 重新开局；Esc 返回游戏屋看进度
await p110.keyboard.press('Enter');
await p110.waitForSelector('.mole-screen', { timeout: 5000 });
await sleep(900);
const restart110 = await gameState();
check('v3.11.0 成绩页按 OK 重新开始一局（仍在动物类，回到第 1 题，地鼠全部可点，进度点重置）', restart110.screen === 'mole' && restart110.count === '第 1 / 10 题' && restart110.opts.length === 4 && restart110.opts.every(o => !o.dead) && restart110.dots.filter(d => d === 'active').length === 1 && restart110.dots.filter(d => d === 'ok' || d === 'bad').length === 0 && restart110.combo.includes('×0') && restart110.correctPill.includes('0'), JSON.stringify({ count: restart110.count, dots: restart110.dots, opts: restart110.opts.map(o => o.dead) }));
await p110.keyboard.press('Escape');
await p110.waitForSelector('.games-screen', { timeout: 5000 });
await sleep(400);
const gamesAfter110 = await p110.evaluate(() => ({
  hash: location.hash,
  counts: Array.from(document.querySelectorAll('.gcard-count')).map(e => e.textContent || ''),
  pills: Array.from(document.querySelectorAll('.top-pills .pill')).map(e => e.innerText.replace(/\s+/g, ' ').trim()),
}));
check('v3.11.0 游戏中/成绩页按遥控“返回”回到游戏屋：打地鼠显示“最高一次答对 ⭐ 9 / 10 · 已玩 1 局”，大炮仍是“还没玩过”，顶部“已玩 1 局”', gamesAfter110.hash === '#/games' && gamesAfter110.counts[0].includes('最高一次答对 ⭐ 9 / 10') && gamesAfter110.counts[0].includes('已玩 1 局') && gamesAfter110.counts[1].includes('还没玩过') && gamesAfter110.pills.join(' ').includes('1'), JSON.stringify(gamesAfter110));

// 进入大炮打气球
await p110.keyboard.press('ArrowRight');
await sleep(80);
const cannonFocus110 = await focus110();
await p110.keyboard.press('Enter');
await p110.waitForSelector('.pick-screen', { timeout: 5000 });
await sleep(400);
const pickCannon110 = await p110.evaluate(() => ({
  hash: location.hash,
  title: (document.querySelector('.lesson-title h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
  pill: (document.querySelector('.top-pills .pill')?.innerText || '').replace(/\s+/g, ' ').trim(),
  kinds: [...new Set(Array.from(document.querySelectorAll('.gcat-card')).map(c => c.dataset.kind))],
  autoCat: document.querySelector('.gcat-card[data-autofocus]')?.dataset?.cat || null,
}));
check('v3.11.0 选“单词大炮打气球”进入选词库 #/cannon：8 类都带 data-kind=cannon，最高 ⭐ 0 / 10', cannonFocus110.action === 'goto-game' && pickCannon110.hash === '#/cannon' && pickCannon110.title.includes('单词大炮打气球') && pickCannon110.title.includes('先选一类单词') && pickCannon110.kinds.join(',') === 'cannon' && pickCannon110.autoCat === 'animals' && pickCannon110.pill.includes('0'), JSON.stringify({ cannonFocus110, pickCannon110 }));
await shot(p110, '33-pick-cannon-1920');
await p110.locator('.gcat-card[data-cat="animals"]').click();
await p110.waitForSelector('.cannon-screen', { timeout: 5000 });
await sleep(1100);
q110 = await gameState();
const w110c = animalsCat.words.find(w => w.en === q110.word);
const sky110 = await p110.evaluate(() => {
  const sky = document.querySelector('.cannon-sky');
  const sr = sky.getBoundingClientRect();
  const balloons = Array.from(document.querySelectorAll('.balloon')).map(b => {
    const r = b.getBoundingClientRect();
    const body = b.querySelector('.balloon-body');
    const br = body.getBoundingClientRect();
    return { opt: Number(b.dataset.opt), slot: Number(b.dataset.slot), inSky: r.left >= sr.left - 2 && r.right <= sr.right + 2 && r.top >= sr.top - 2 && r.bottom <= sr.bottom + 2, bodyInSky: br.left >= sr.left - 2 && br.right <= sr.right + 2 && br.top >= sr.top - 2 && br.bottom <= sr.bottom + 2, over: body.scrollHeight > body.clientHeight + 1, w: Math.round(r.width), h: Math.round(r.height), sway: getComputedStyle(b.querySelector('.balloon-float')).animationName };
  });
  return {
    skyTop: Math.round(sr.top), skyBottom: Math.round(sr.bottom), skyW: Math.round(sr.width), balloons,
    barrel: document.querySelector('.cannon-barrel')?.style.transform || '',
    parts: ['.cannon', '.cannon-pivot', '.cannon-barrel', '.cannon-muzzle', '.cannon-body', '.cannon-ball'].every(sel => Boolean(document.querySelector(sel))),
    cannonInSky: (() => { const c = document.querySelector('.cannon').getBoundingClientRect(); return c.bottom <= sr.bottom + 1 && c.top > sr.top + sr.height * 0.5; })(),
  };
});
check('v3.11.0 大炮对局 #/cannon/animals 第 1 题：4 个气球飘在天空中（4 个选项互不重叠、都在天空内），看图听音模式自动播放英文音频，焦点在气球上', q110.screen === 'cannon' && q110.hash === '#/cannon/animals' && q110.count === '第 1 / 10 题' && q110.qmode === 'pic' && q110.mode.includes('打爆对应的图片气球') && q110.opts.length === 4 && q110.opts.every(o => o.action === 'cannon-fire') && q110.opts.map(o => o.slot).sort().join(',') === '0,1,2,3' && Boolean(w110c) && q110.played.includes(w110c.audio) && q110.focus.action === 'cannon-fire' && q110.sceneH <= 1080, JSON.stringify({ count: q110.count, qmode: q110.qmode, mode: q110.mode, opts: q110.opts, played: q110.played.slice(-1), focus: q110.focus, word: w110c }));
check('v3.11.0 大炮画面：天空 + 4 个气球 + 大炮（炮管 / 炮口 / 炮身 / 炮弹）齐全，气球和炮身都在天空内不溢出，气球带左右轻轻摆动的动画', sky110.parts && sky110.balloons.length === 4 && sky110.balloons.every(b => b.inSky && b.bodyInSky && !b.over && b.w >= 280 && b.sway === 'balloonSway') && sky110.cannonInSky && sky110.skyBottom <= 1080 && sky110.skyW >= 1700, JSON.stringify(sky110));
check('v3.11.0 大炮焦点落在气球上时炮管自动转向该气球（rotate 角度）', /^rotate\(-?\d+(\.\d+)?deg\)$/.test(sky110.barrel), sky110.barrel);
const picOptsC114 = await p110.evaluate(() => Array.from(document.querySelectorAll('.balloon')).map(b => {
  const body = b.querySelector('.balloon-body');
  const pic = body.querySelector('.gopt-pic'); const en = body.querySelector('.gopt-en'); const zh = body.querySelector('.gopt-zh'); const rv = body.querySelector('.gopt-reveal');
  const img = pic ? pic.querySelector('img.em-img') : null;
  const pr = pic ? pic.getBoundingClientRect() : null; const zr = zh ? zh.getBoundingClientRect() : null;
  const zcs = zh ? getComputedStyle(zh) : null;
  /* 气球持续轻摆，上下顺序与所在位置用相对气球体的 offset 值（不受摆动旋转影响） */
  const off = el => el ? { top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, left: el.offsetLeft, right: el.offsetLeft + el.offsetWidth } : null;
  const po = off(pic), eo = off(en), zo = off(zh);
  return {
    en: (en?.textContent || '').trim(), enSize: en ? parseFloat(getComputedStyle(en).fontSize) : 0,
    img: img ? img.getAttribute('src') : null, imgLoaded: img ? (img.complete && img.naturalWidth > 0) : false,
    picTop: po ? po.top : 0, picBottom: po ? po.bottom : 0, picW: pr ? Math.round(pr.width) : 0, picH: pr ? Math.round(pr.height) : 0,
    enTop: eo ? eo.top : 0, enBottom: eo ? eo.bottom : 0,
    reveal: rv ? rv.getBoundingClientRect().width : null, zh: (zh?.textContent || '').trim(),
    zhShown: Boolean(zh && zcs.display !== 'none' && zcs.visibility !== 'hidden' && parseFloat(zcs.opacity) > 0.9 && zr.width > 0 && zr.height > 0),
    zhTop: zo ? zo.top : 0, zhSize: zcs ? parseFloat(zcs.fontSize) : 0,
    inBody: Boolean(po && eo && zo && pr && zr) && po.left >= 0 && po.right <= body.clientWidth + 1 && zo.bottom <= body.clientHeight + 1 && pr.top >= body.getBoundingClientRect().top - 8 && zr.bottom <= body.getBoundingClientRect().bottom + 8,
    label: b.getAttribute('aria-label') || '',
  };
}));
const animalsEnSetC = new Set(animalsCat.words.map(w => w.en));
check('v3.11.4 大炮第 1 题（看图听音）气球不再只有图 + 中文：每个气球都显示「透明底图片 + 英文单词 + 中文名字」，英文单词始终可见（与第 2 题完全一致，页面里没有隐藏的 .gopt-reveal），图在上、词在中、中文在下，图片加载完成，三者都在气球内，4 个英文互不相同且都属于动物类', picOptsC114.length === 4 && picOptsC114.every(o => o.en && animalsEnSetC.has(o.en) && o.img && o.imgLoaded && o.reveal === null && o.picH >= 60 && o.picW >= 60 && o.picBottom <= o.enTop + 1 && o.picTop < o.enTop && o.enSize >= 28 && o.enSize <= 40 && o.zh && o.zhShown && o.zhTop >= o.enBottom - 1 && o.zhSize >= 21 && o.zhSize <= 25 && o.inBody && o.label.includes(o.en)) && new Set(picOptsC114.map(o => o.en)).size === 4 && new Set(picOptsC114.map(o => o.zh)).size === 4, JSON.stringify(picOptsC114));
await shot(p110, '34-cannon-pic-1920');

// 大炮方向键：←→ 按气球左右位置移动，↑ 到“再听一遍”，↓ 回气球（首焦气球的槽位是随机分布的，按所在位置选方向）
const f0 = await focus110();
const enabledSlots = q110.opts.map(o => o.slot).sort((a, b) => a - b);
const moveDir = f0.slot < enabledSlots[enabledSlots.length - 1] ? 'ArrowRight' : 'ArrowLeft';
const backDir = moveDir === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
const expectMove = moveDir === 'ArrowRight'
  ? enabledSlots.find(s => s > f0.slot)
  : [...enabledSlots].reverse().find(s => s < f0.slot);
await p110.keyboard.press(moveDir);
await sleep(120);
const fR = await focus110();
const barrelAfterR = await p110.evaluate(() => document.querySelector('.cannon-barrel')?.style.transform || '');
await p110.keyboard.press(backDir);
await sleep(120);
const fL = await focus110();
await p110.keyboard.press('ArrowUp');
await sleep(80);
const fU = await focus110();
await p110.keyboard.press('ArrowDown');
await sleep(80);
const fD = await focus110();
check('v3.11.0 大炮方向键：按 →/← 移到相邻气球（炮管跟着重新瞄准）、再按回来回到原气球、↑ 到“再听一遍”、↓ 回到气球，不会跳到顶栏', fR.action === 'cannon-fire' && fR.slot === expectMove && fL.action === 'cannon-fire' && fL.slot === f0.slot && fU.action === 'game-replay' && fD.action === 'cannon-fire' && barrelAfterR !== sky110.barrel, JSON.stringify({ f0, moveDir, expectMove, fR, fL, fU, fD, barrelBefore: sky110.barrel, barrelAfterR }));

// 答对第 1 题（开炮 → 炮弹飞 0.3 秒 → 命中）
const beforeCannonAns = (await gameState()).played.length;
await p110.locator(`.balloon[data-opt="${q110.answer}"]`).click();
await sleep(140);
const firing110 = await p110.evaluate(() => ({ firing: Boolean(document.querySelector('.cannon.is-firing')), ballOpacity: Number(getComputedStyle(document.querySelector('.cannon-ball')).opacity), correct: document.querySelectorAll('.balloon.is-correct').length }));
await sleep(1100);
const fbC110 = await p110.evaluate(() => ({
  correct: Array.from(document.querySelectorAll('.balloon.is-correct')).map(b => Number(b.dataset.opt)),
  dim: document.querySelectorAll('.balloon.is-dim').length,
  wrong: document.querySelectorAll('.balloon.is-wrong').length,
  firing: Boolean(document.querySelector('.cannon.is-firing')),
  mode: (document.querySelector('[data-game-mode]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  combo: (document.querySelector('[data-game-combo]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  correctPill: (document.querySelector('[data-game-correct]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  reveal: Array.from(document.querySelectorAll('.balloon .gopt-reveal')).map(e => getComputedStyle(e).display),
  disabled: document.querySelectorAll('.balloon[disabled]').length,
  focus: { action: document.activeElement?.dataset?.action || null, opt: document.activeElement?.dataset?.opt != null ? Number(document.activeElement.dataset.opt) : null },
  played: window.__played.slice(),
  barrel: document.querySelector('.cannon-barrel')?.style.transform || '',
}));
check('v3.11.4 大炮开炮：按下 OK 后炮身会后坐、炮弹沿瞄准方向飞向气球，约 0.3 秒命中后气球亮起 ✓ 并放礼花（每个气球本来就显示图 + 英文 + 中文，不再有答对才出现的隐藏英文），其余 3 个变暗，提示“答对啦！单词 + 中文”', firing110.firing === true && firing110.ballOpacity > 0 && firing110.correct === 0 && fbC110.correct.join(',') === String(q110.answer) && fbC110.dim === 3 && fbC110.wrong === 0 && fbC110.firing === false && fbC110.mode.includes('答对啦') && fbC110.mode.includes(w110c.en) && fbC110.mode.includes(w110c.zh) && fbC110.combo.includes('×1') && fbC110.correctPill.includes('1') && fbC110.reveal.length === 0 && fbC110.disabled === 0 && fbC110.focus.action === 'cannon-fire' && fbC110.focus.opt === Number(q110.answer) && /^rotate\(-?\d+(\.\d+)?deg\)$/.test(fbC110.barrel), JSON.stringify({ firing110, fbC110: { ...fbC110, played: undefined } }));
const reReadC110 = fbC110.played.slice(beforeCannonAns);
check('v3.11.0 大炮答对后慢慢再读一遍英文（放慢语速重读 1 次，开炮本身不额外配音；连同出题那次共 2 次）', countIn(reReadC110, w110c.audio) === 1 && countIn(fbC110.played, w110c.audio) >= 2, JSON.stringify({ reRead: reReadC110, total: countIn(fbC110.played, w110c.audio) }));
await shot(p110, '35-cannon-hit-1920');
const cannonNext2 = await waitQ110(2);
await sleep(800);
q110 = await gameState();
const w110d = animalsCat.words.find(w => w.en === q110.word);
check('v3.11.3 大炮自动进入第 2 题：换成单词气球模式（透明底图片 + 英文单词 + 中文名字，中文始终显示），自动播放新词音频，第 1 题进度点变绿', cannonNext2 && q110.count === '第 2 / 10 题' && q110.qmode === 'word' && q110.mode.includes('单词气球') && q110.opts.length === 4 && q110.opts.every(o => o.action === 'cannon-fire' && !o.dead) && q110.dots[0] === 'ok' && q110.dots[1] === 'active' && q110.focus.action === 'cannon-fire' && Boolean(w110d) && q110.played[q110.played.length - 1] === w110d.audio, JSON.stringify({ count: q110.count, qmode: q110.qmode, mode: q110.mode, dots: q110.dots, played: q110.played.slice(-1), word: w110d }));
const wordOptsC110 = await p110.evaluate(() => Array.from(document.querySelectorAll('.balloon')).map(b => {
  const body = b.querySelector('.balloon-body');
  const pic = body.querySelector('.gopt-pic'); const en = body.querySelector('.gopt-en'); const zh = body.querySelector('.gopt-zh'); const rv = body.querySelector('.gopt-reveal');
  const img = pic ? pic.querySelector('img.em-img') : null;
  const pr = pic ? pic.getBoundingClientRect() : null; const zr = zh ? zh.getBoundingClientRect() : null;
  const zcs = zh ? getComputedStyle(zh) : null;
  /* 气球一直在左右轻摆（rotate），rect 会被旋转带偏几像素；上下顺序与是否在气球内用相对气球体的 offset 值判断 */
  const off = el => el ? { top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, left: el.offsetLeft, right: el.offsetLeft + el.offsetWidth } : null;
  const po = off(pic), eo = off(en), zo = off(zh);
  return {
    en: (en?.textContent || '').trim(), enSize: en ? parseFloat(getComputedStyle(en).fontSize) : 0,
    img: img ? img.getAttribute('src') : null, imgLoaded: img ? (img.complete && img.naturalWidth > 0) : false,
    picTop: po ? po.top : 0, picBottom: po ? po.bottom : 0, picW: pr ? Math.round(pr.width) : 0, picH: pr ? Math.round(pr.height) : 0,
    enTop: eo ? eo.top : 0, enBottom: eo ? eo.bottom : 0,
    reveal: rv ? rv.getBoundingClientRect().width : null, zh: (zh?.textContent || '').trim(),
    zhShown: Boolean(zh && zcs.display !== 'none' && zcs.visibility !== 'hidden' && parseFloat(zcs.opacity) > 0.9 && zr.width > 0 && zr.height > 0),
    zhTop: zo ? zo.top : 0, zhBottom: zo ? zo.bottom : 0, zhSize: zcs ? parseFloat(zcs.fontSize) : 0,
    inBody: Boolean(po && eo && zo && pr && zr) && po.left >= 0 && po.right <= body.clientWidth + 1 && zo.bottom <= body.clientHeight + 1 && pr.top >= body.getBoundingClientRect().top - 8 && zr.bottom <= body.getBoundingClientRect().bottom + 8,
  };
}));
const expectWordImgC = wordOptsC110.map(o => { const w = animalsCat.words.find(x => x.en === o.en); return w ? `icons/emoji/${encodeURIComponent(photoMap[w.emoji] || '')}` : null; });
check('v3.11.3 大炮单词气球模式：每个气球都显示「透明底图片 + 英文单词 + 中文名字」——图在上、词在中、中文在下且始终可见（不再等答对才显示），图片加载完成，三者都在气球内、4 个中文互不相同', wordOptsC110.length === 4 && wordOptsC110.every((o, i) => o.en && o.img === expectWordImgC[i] && o.imgLoaded && o.picH >= 60 && o.picW >= 60 && o.picBottom <= o.enTop + 1 && o.picTop < o.enTop && o.enSize >= 28 && o.enSize <= 40 && o.zh && o.zhShown && o.zhTop >= o.enBottom - 1 && o.zhSize >= 21 && o.zhSize <= 25 && o.reveal === null && o.inBody) && new Set(wordOptsC110.map(o => o.zh)).size === 4, JSON.stringify(wordOptsC110));
await shot(p110, '36-cannon-word-1920');
const cwrong110 = q110.opts.find(o => o.opt !== Number(q110.answer)).opt;
await p110.locator(`.balloon[data-opt="${cwrong110}"]`).click();
await sleep(800);
const cwr110 = await gameState();
check('v3.11.0 大炮打错气球：那个气球变灰 ✕ 不能再打（data-dead），连击归零但答对题数不扣，可以继续打别的', cwr110.opts.filter(o => o.cls.includes('is-wrong')).map(o => o.opt).join(',') === String(cwrong110) && cwr110.opts.find(o => o.opt === cwrong110).dead && cwr110.opts.filter(o => !o.dead).length === 3 && cwr110.combo.includes('×0') && cwr110.correctPill.includes('1') && cwr110.focus.opt === cwrong110 && cwr110.mode.includes('听一听'), JSON.stringify({ opts: cwr110.opts, combo: cwr110.combo, correctPill: cwr110.correctPill, focus: cwr110.focus }));
await shot(p110, '37-cannon-wrong-1920');
const pLenBefore = cwr110.played.length;
await p110.locator(`.balloon[data-opt="${cwrong110}"]`).click();
await sleep(600);
const cwrAgain = await gameState();
check('v3.11.0 再打一次已经打错的气球没有反应（不发射、不重播）', cwrAgain.played.length === pLenBefore && cwrAgain.opts.filter(o => o.cls.includes('is-wrong')).length === 1, JSON.stringify({ delta: cwrAgain.played.length - pLenBefore }));
await p110.locator(`.balloon[data-opt="${q110.answer}"]`).click();
await sleep(700);
const cwrThenRight = await p110.evaluate(() => ({
  correct: Array.from(document.querySelectorAll('.balloon.is-correct')).map(b => Number(b.dataset.opt)),
  wrong: document.querySelectorAll('.balloon.is-wrong').length,
  combo: (document.querySelector('[data-game-combo]')?.innerText || '').replace(/\s+/g, ' ').trim(),
  correctPill: (document.querySelector('[data-game-correct]')?.innerText || '').replace(/\s+/g, ' ').trim(),
}));
check('v3.11.0 大炮打错后再打对：这一题不计入“一次答对”（⭐ 仍为 1），连击从 0 重新开始', cwrThenRight.correct.join(',') === String(q110.answer) && cwrThenRight.wrong === 1 && cwrThenRight.correctPill.includes('1') && cwrThenRight.combo.includes('×0'), JSON.stringify(cwrThenRight));
await waitQ110(3);
await sleep(300);
const cq3 = await gameState();
check('v3.11.0 大炮第 2 题（打错后补对）进度点变红，第 1 题保持绿色', cq3.dots[0] === 'ok' && cq3.dots[1] === 'bad' && cq3.dots[2] === 'active', JSON.stringify(cq3.dots));
let cannonLoopBad = null;
for (let n = 3; n <= 10; n += 1) {
  const cur = await gameState();
  if (cur.answer === null || !cur.opts.some(o => o.opt === Number(cur.answer) && !o.dead)) { cannonLoopBad = { n, cur }; break; }
  await p110.locator(`.balloon[data-opt="${cur.answer}"]`).click();
  await sleep(620);
  if (n < 10) {
    const ok = await waitQ110(n + 1);
    if (!ok) { cannonLoopBad = { n, stuck: true }; break; }
    await sleep(240);
  }
}
await p110.waitForSelector('.result-screen', { timeout: 9000 });
await sleep(750);
const resC110 = await p110.evaluate(() => ({
  title: document.querySelector('.result-title')?.textContent || '',
  eyebrow: document.querySelector('.result-card .eyebrow')?.textContent || '',
  sub: (document.querySelector('.result-sub')?.innerText || '').replace(/\s+/g, ' ').trim(),
  stars: document.querySelectorAll('.result-star').length,
  on: document.querySelectorAll('.result-star.on').length,
  score: (document.querySelector('.result-score')?.innerText || '').replace(/\s+/g, ' ').trim(),
  mascot: document.querySelector('.result-mascot')?.textContent || '',
  btns: Array.from(document.querySelectorAll('.result-actions .btn')).map(b => ({ action: b.dataset.action, id: b.dataset.id || null, text: b.innerText.replace(/\s+/g, ' ').trim(), auto: b.hasAttribute('data-autofocus') })),
  next: (document.querySelector('.result-next')?.innerText || '').replace(/\s+/g, ' ').trim(),
  store: JSON.parse(localStorage.getItem('starbud-english-tv-v1') || '{}').games || null,
  hash: location.hash,
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('v3.11.0 大炮成绩页：10 颗星亮 9 颗，“一次答对 9 / 10 题 · 最高连击 ×8 · 新纪录！”，按钮“再玩一局（🐶 动物）/ 换一类单词 / 去玩单词打地鼠 / 返回主页”，焦点在再玩一局', cannonLoopBad === null && resC110.title === '太棒了，闯关成功！' && resC110.eyebrow.includes('WORD CANNON') && resC110.sub.includes('单词大炮打气球') && resC110.sub.includes('动物') && resC110.mascot === '🎈' && resC110.stars === 10 && resC110.on === 9 && resC110.score === '一次答对 9 / 10 题 · 最高连击 ×8 · 新纪录！' && resC110.btns.map(b => b.action).join(',') === 'restart-game,change-cat,goto-game,home' && resC110.btns[0].text.includes('再玩一局') && resC110.btns[0].auto && resC110.btns[2].id === 'mole' && resC110.btns[2].text.includes('单词打地鼠') && resC110.next.includes('最高 ⭐ 9 / 10') && resC110.next.includes('已玩 1 局') && resC110.hash === '#/cannon/animals' && resC110.sceneH <= 1080, JSON.stringify({ cannonLoopBad, resC110 }));
check('v3.11.0 存档 games 两款游戏互不影响：mole 仍为 9 / 1，cannon 写入 9 / 1 / 10 / 8', resC110.store && resC110.store.mole.best === 9 && resC110.store.mole.played === 1 && resC110.store.cannon.best === 9 && resC110.store.cannon.played === 1 && resC110.store.cannon.correct === 10 && resC110.store.cannon.bestCombo === 8, JSON.stringify(resC110.store));
await shot(p110, '38-cannon-result-1920');

// 换一类单词 → 回游戏屋 → 回首页
await p110.locator('[data-action="change-cat"]').click();
await p110.waitForSelector('.pick-screen', { timeout: 5000 });
await sleep(400);
const changeCat110 = await p110.evaluate(() => ({
  hash: location.hash,
  title: (document.querySelector('.lesson-title h1')?.innerText || '').replace(/\s+/g, ' ').trim(),
  pill: (document.querySelector('.top-pills .pill')?.innerText || '').replace(/\s+/g, ' ').trim(),
  kinds: [...new Set(Array.from(document.querySelectorAll('.gcat-card')).map(c => c.dataset.kind))],
}));
check('v3.11.0 成绩页点“换一类单词”回到大炮的选词库，顶部显示最高 ⭐ 9 / 10', changeCat110.hash === '#/cannon' && changeCat110.title.includes('单词大炮打气球') && changeCat110.title.includes('先选一类单词') && changeCat110.pill.includes('9') && changeCat110.kinds.join(',') === 'cannon', JSON.stringify(changeCat110));
await p110.keyboard.press('Escape');
await p110.waitForSelector('.games-screen', { timeout: 5000 });
await sleep(400);
const gamesFinal110 = await p110.evaluate(() => ({
  hash: location.hash,
  counts: Array.from(document.querySelectorAll('.gcard-count')).map(e => e.textContent || ''),
  foots: Array.from(document.querySelectorAll('.gcard-foot')).map(e => e.textContent || ''),
  bars: Array.from(document.querySelectorAll('.gcard-progress .ch-bar i')).map(e => e.style.width),
  pill: (document.querySelector('.top-pills .pill')?.innerText || '').replace(/\s+/g, ' ').trim(),
}));
check('v3.11.0 游戏屋进度同步：两款游戏都显示“最高一次答对 ⭐ 9 / 10 · 已玩 1 局”，进度条 90%，按钮变“再玩一局 →”，顶部“已玩 2 局”', gamesFinal110.hash === '#/games' && gamesFinal110.counts.every(c => c.includes('最高一次答对 ⭐ 9 / 10') && c.includes('已玩 1 局')) && gamesFinal110.foots.every(f => f.includes('再玩一局')) && gamesFinal110.bars.join(',') === '90%,90%' && gamesFinal110.pill.includes('2'), JSON.stringify(gamesFinal110));
await shot(p110, '39-games-progress-1920');

// 重新加载后进度仍在（存档持久化）
await p110.reload({ waitUntil: 'load' });
await p110.waitForSelector('.games-screen', { timeout: 8000 });
await sleep(500);
const reload110 = await p110.evaluate(() => ({ hash: location.hash, counts: Array.from(document.querySelectorAll('.gcard-count')).map(e => e.textContent || ''), sceneH: document.getElementById('scene').scrollHeight }));
check('v3.11.0 刷新页面（#/games）后游戏成绩仍在：两款游戏都保留“最高一次答对 ⭐ 9 / 10 · 已玩 1 局”', reload110.hash === '#/games' && reload110.counts.length === 2 && reload110.counts.every(c => c.includes('⭐ 9 / 10') && c.includes('已玩 1 局')) && reload110.sceneH <= 1080, JSON.stringify(reload110));
await p110.locator('[data-action="home"]').first().click();
await p110.waitForSelector('.lobby-screen', { timeout: 5000 });
await sleep(350);
const homeBack110 = await p110.evaluate(() => ({ hash: location.hash, sceneH: document.getElementById('scene').scrollHeight, entry: Boolean(document.querySelector('.games-entry')) }));
check('v3.11.0 从游戏屋点“← 首页”回到大厅，首页无溢出、游戏屋入口仍在', homeBack110.hash === '#/home' && homeBack110.sceneH <= 1080 && homeBack110.entry, JSON.stringify(homeBack110));

// v3.11.3 词库：始终用整类全部单词出题（不再只限已听过的词——以前只听 6 个词时两款游戏只会反复出这 6 个词），
// 选词库卡片统一写“整类 N 个词”，已听进度只作展示；默认焦点落在已听最多的分类
const seen6 = animalsCat.words.slice(0, 6).map(w => w.id);
const seen6en = animalsCat.words.slice(0, 6).map(w => w.en);
const allColors = colorsCat.words.map(w => w.id);
await p110.evaluate(arg => {
  localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: { animals: { seen: arg.seen6, bestStars: 0, attempts: 0, total: 50 }, colors: { seen: arg.allColors, bestStars: 0, attempts: 0, total: 15 } } }, games: { mole: { best: 9, played: 1, correct: 10, bestCombo: 8 }, cannon: { best: 9, played: 1, correct: 10, bestCombo: 8 } } }));
}, { key: KEY, seen6, allColors });
await p110.evaluate(() => { location.hash = '#/mole'; });
await p110.reload({ waitUntil: 'load' });
await p110.waitForSelector('.pick-screen', { timeout: 8000 });
await sleep(500);
const pickSeen110 = await p110.evaluate(() => ({
  animals: { note: document.querySelector('.gcat-card[data-cat="animals"] .gcat-note')?.textContent || '', prog: document.querySelector('.gcat-card[data-cat="animals"] .gcat-progress')?.textContent || '' },
  colors: { note: document.querySelector('.gcat-card[data-cat="colors"] .gcat-note')?.textContent || '', prog: document.querySelector('.gcat-card[data-cat="colors"] .gcat-progress')?.textContent || '' },
  fruits: { note: document.querySelector('.gcat-card[data-cat="fruits"] .gcat-note')?.textContent || '', prog: document.querySelector('.gcat-card[data-cat="fruits"] .gcat-progress')?.textContent || '' },
  notes: Array.from(document.querySelectorAll('.gcat-card .gcat-note')).map(e => e.textContent || ''),
  lead: document.querySelector('.pick-lead')?.textContent || '',
  autoCat: document.querySelector('.gcat-card[data-autofocus]')?.dataset?.cat || null,
}));
check('v3.11.4 整类词库（不再只出听过的词）：动物已听 6 个也写“整类 50 个词”、颜色 15 个全听也写“整类 15 个词”、水果 0 个写“整类 50 个词”，8 张卡都不再出现“用已听过的 N 个词”，已听进度保留，默认焦点落在已听最多的颜色类', pickSeen110.animals.note === '整类 50 个词' && pickSeen110.animals.prog === '已听 6 / 50' && pickSeen110.colors.note === '整类 15 个词' && pickSeen110.colors.prog === '已听 15 / 15' && pickSeen110.fruits.note === '整类 50 个词' && pickSeen110.fruits.prog === '已听 0 / 50' && pickSeen110.notes.every(n => /^整类 \d+ 个词$/.test(n)) && pickSeen110.lead.includes('每一类都用整类全部单词随机出题') && pickSeen110.autoCat === 'colors', JSON.stringify(pickSeen110));
await shot(p110, '40-pick-seen-1920');
await p110.locator('.gcat-card[data-cat="animals"]').click();
await p110.waitForSelector('.mole-screen', { timeout: 5000 });
await sleep(900);
const animalsEnSet = new Set(animalsCat.words.map(w => w.en));
const animalsZhSet = new Set(animalsCat.words.map(w => w.zh));
const qSeen110 = await gameState();
const seenOpts110 = await p110.evaluate(() => Array.from(document.querySelectorAll('.mole-slot')).map(s => ({ en: s.querySelector('.gopt-en')?.textContent || '', zh: s.querySelector('.gopt-zh')?.textContent || '' })));
check('v3.11.3 动物已听 6 个词但词库仍用整类：副标题写“单词来自「动物」整类 50 个词随机出题”（不再写“已听过的 6 个词”），第 1 题目标词来自整类 50 词', qSeen110.sub.includes('单词来自「动物」整类 50 个词随机出题') && !qSeen110.sub.includes('已听过') && qSeen110.opts.length === 4 && qSeen110.qmode === 'pic' && Boolean(qSeen110.word) && animalsEnSet.has(qSeen110.word), JSON.stringify({ sub: qSeen110.sub, word: qSeen110.word, seen6en }));
check('v3.11.3 打地鼠 4 个选项（看图模式）中文互不相同且都属于动物类；已听过的 6 个词不再锁死词库（是否出现没听过的词都可以）', seenOpts110.length === 4 && seenOpts110.every(o => animalsZhSet.has(o.zh)) && new Set(seenOpts110.map(o => o.zh)).size === 4, JSON.stringify(seenOpts110));

// v3.11.3 水果类打地鼠：选项里的实物照片全部换成透明底 PNG（p-fruit-*.png），不再用白底 WebP
await p110.evaluate(() => { location.hash = '#/mole/fruits'; });
await p110.waitForSelector('.mole-screen', { timeout: 5000 });
await sleep(1000);
const fruitMole110 = await p110.evaluate(() => ({
  hash: location.hash,
  sub: document.querySelector('.game-sub')?.textContent || '',
  opts: Array.from(document.querySelectorAll('.mole-slot')).map(s => { const img = s.querySelector('img.em-img'); return { en: (s.querySelector('.gopt-en')?.textContent || '').trim(), zh: (s.querySelector('.gopt-zh')?.textContent || '').trim(), src: img?.getAttribute('src') || '', ok: Boolean(img && img.complete && img.naturalWidth > 0), w: img?.naturalWidth || 0, h: img?.naturalHeight || 0 }; }),
}));
const fruitZhSet = new Set(fruitWords.map(w => w.zh));
check('v3.11.3 水果类对局（看图模式）：4 个选项图片全部是透明底 PNG（icons/emoji/p-fruit-*.png，320×320）且加载成功，中文互不相同且都是水果类，副标题写“单词来自「水果」整类 50 个词随机出题”', fruitMole110.hash === '#/mole/fruits' && fruitMole110.sub.includes('单词来自「水果」整类 50 个词随机出题') && fruitMole110.opts.length === 4 && fruitMole110.opts.every(o => /^icons\/emoji\/p-fruit-[a-z]+\.png$/.test(o.src) && o.ok && o.w === 320 && o.h === 320 && o.zh && fruitZhSet.has(o.zh)) && new Set(fruitMole110.opts.map(o => o.zh)).size === 4, JSON.stringify(fruitMole110));
await shot(p110, '44-mole-fruit-png-1920');

// v3.11.4 颜色类（15 色）大炮对局：所有气球都是「圆点图标 + 英文单词 + 中文名字」，词库为整类 15 个词
await p110.evaluate(() => { location.hash = '#/cannon/colors'; });
await p110.waitForSelector('.cannon-screen', { timeout: 5000 });
await sleep(1100);
const colorsEnSet = new Set(colorsCat.words.map(w => w.en));
const colorsZhSet = new Set(colorsCat.words.map(w => w.zh));
const colorCannon114 = await p110.evaluate(() => ({
  hash: location.hash,
  sub: document.querySelector('.game-sub')?.textContent || '',
  opts: Array.from(document.querySelectorAll('.balloon')).map(b => {
    const body = b.querySelector('.balloon-body');
    const img = body.querySelector('img.em-img');
    const en = body.querySelector('.gopt-en'); const zh = body.querySelector('.gopt-zh');
    const rv = body.querySelector('.gopt-reveal');
    const zcs = zh ? getComputedStyle(zh) : null;
    /* 气球持续轻摆，用相对气球体的 offset 值判断三者位置（不受旋转影响） */
    const off = el => el ? { top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, left: el.offsetLeft, right: el.offsetLeft + el.offsetWidth } : null;
    const eo = off(en), zo = off(zh);
    return { en: (en?.textContent || '').trim(), zh: (zh?.textContent || '').trim(), src: img?.getAttribute('src') || '', ok: Boolean(img && img.complete && img.naturalWidth > 0), reveal: rv ? 1 : 0, zhShown: Boolean(zh && zcs && zcs.display !== 'none' && parseFloat(zcs.opacity) > 0.9 && zo && zo.bottom > zo.top), inBody: Boolean(eo && zo) && eo.left >= 0 && eo.right <= body.clientWidth + 1 && zo.bottom <= body.clientHeight + 1 && zo.top >= eo.bottom - 1, label: b.getAttribute('aria-label') || '' };
  }),
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('v3.11.4 颜色类大炮对局：副标题“单词来自「颜色」整类 15 个词随机出题”，4 个气球都显示「圆点图标 + 英文单词 + 中文名字」（无隐藏英文），图标为 Twemoji 或自绘 x-color-*.svg 且加载成功，4 个词都属于颜色类 15 词且互不相同，三者都在气球内', colorCannon114.hash === '#/cannon/colors' && colorCannon114.sub.includes('单词来自「颜色」整类 15 个词随机出题') && colorCannon114.opts.length === 4 && colorCannon114.opts.every(o => o.en && colorsEnSet.has(o.en) && o.zh && colorsZhSet.has(o.zh) && /^icons\/emoji\/(x-color-(white|gray|gold|silver|beige|cyan)|1f534|1f7e1|1f535|1f7e2|1f7e3|1f338|1f7e0|26ab|1f7e4)\.svg$/.test(o.src) && o.ok && o.reveal === 0 && o.zhShown && o.inBody && o.label.includes(o.en) && o.label.includes(o.zh)) && new Set(colorCannon114.opts.map(o => o.en)).size === 4 && new Set(colorCannon114.opts.map(o => o.zh)).size === 4 && colorCannon114.sceneH <= 1080, JSON.stringify(colorCannon114));
await shot(p110, '45-cannon-colors-1920');

// 容错：非法分类 / 无成绩直接进成绩页 / 损坏的 games 存档
await p110.evaluate(() => { location.hash = '#/mole/nope'; });
await sleep(700);
const badCat110 = await p110.evaluate(() => ({ hash: location.hash, pick: document.querySelectorAll('.pick-screen').length, title: (document.querySelector('.lesson-title h1')?.innerText || '').replace(/\s+/g, ' ').trim() }));
check('v3.11.0 非法分类 #/mole/nope 自动退回打地鼠选词库 #/mole', badCat110.hash === '#/mole' && badCat110.pick === 1 && badCat110.title.includes('单词打地鼠'), JSON.stringify(badCat110));
await p110.evaluate(() => { location.hash = '#/gameresult/mole'; });
await sleep(700);
const badRes110 = await p110.evaluate(() => ({ hash: location.hash, games: document.querySelectorAll('.games-screen').length, cards: document.querySelectorAll('.game-card').length }));
check('v3.11.0 没有成绩时直接打开 #/gameresult/mole 会退回游戏屋 #/games，不白屏', badRes110.hash === '#/games' && badRes110.games === 1 && badRes110.cards === 2, JSON.stringify(badRes110));
await p110.evaluate(arg => {
  const cur = JSON.parse(localStorage.getItem(arg.key) || '{}');
  cur.games = { mole: { best: 'abc', played: -2, correct: 'x' }, cannon: { best: 99, played: 3, correct: 5, bestCombo: 100000 }, nope: { best: 5 } };
  localStorage.setItem(arg.key, JSON.stringify(cur));
}, { key: KEY });
await p110.reload({ waitUntil: 'load' });
await p110.waitForSelector('.games-screen', { timeout: 8000 });
await sleep(500);
const corrupt110 = await p110.evaluate(() => ({
  counts: Array.from(document.querySelectorAll('.gcard-count')).map(e => e.textContent || ''),
  boxes: Array.from(document.querySelectorAll('.game-card')).map(e => e.querySelector('.gcard-kicker')?.textContent || ''),
  pills: Array.from(document.querySelectorAll('.brand-stats .pill').length),
  store: JSON.parse(localStorage.getItem('starbud-english-tv-v1') || '{}'),
}));
check('v3.11.0 损坏的 games 存档被逐项清洗：mole 非法值归 0（还没玩过）、cannon 最高分封顶 10 题、已玩 3 局、未知游戏忽略，原有学习进度不丢', corrupt110.counts[0].includes('⭐ 0 / 10') && corrupt110.counts[0].includes('还没玩过') && corrupt110.counts[1].includes('⭐ 10 / 10') && corrupt110.counts[1].includes('已玩 3 局') && corrupt110.store.foundations && corrupt110.store.foundations.words && corrupt110.store.foundations.words.animals && corrupt110.store.foundations.words.animals.seen.length === 6, JSON.stringify({ counts: corrupt110.counts, store: corrupt110.store.games }));
check('v3.11.0 游戏流程全程 1920×1080 无外部请求 / 无脚本错误', t110.logs.external.length === 0 && t110.logs.errors.length === 0, JSON.stringify({ ext: t110.logs.external.slice(0, 3), err: t110.logs.errors.slice(0, 5) }));
await t110.context.close();

/* ---------- v3.11.0：1280×720 下游戏屋 / 打地鼠 / 大炮打气球布局 ---------- */
const t110v = await newPage({ width: 1280, height: 720 });
const p110v = t110v.page;
await p110v.goto(BASE, { waitUntil: 'load' });
await p110v.waitForSelector('.lobby-screen', { timeout: 8000 });
await sleep(450);
const lobby720g = await p110v.evaluate(() => ({
  scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight,
  entryH: Math.round(document.querySelector('.games-entry').getBoundingClientRect().height),
  sceneH: document.getElementById('scene').scrollHeight,
}));
check('v3.11.0 1280×720 首页含游戏屋入口仍无溢出（入口高 ≥ 44px）', lobby720g.scrollW <= 1280 && lobby720g.scrollH <= 720 && lobby720g.entryH >= 44 && lobby720g.sceneH <= 1080, JSON.stringify(lobby720g));
await p110v.evaluate(() => { location.hash = '#/games'; });
await p110v.waitForSelector('.games-screen', { timeout: 5000 });
await sleep(450);
const games720 = await p110v.evaluate(() => {
  const cards = Array.from(document.querySelectorAll('.game-card')).map(c => { const r = c.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), over: c.scrollHeight > c.clientHeight + 1 }; });
  return { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, cards, vh: window.innerHeight, vw: window.innerWidth };
});
check('v3.11.0 1280×720 游戏屋两卡并排不溢出（卡片完整在视口内、内容不超出卡片）', games720.scrollW <= 1280 && games720.scrollH <= 720 && games720.cards.length === 2 && games720.cards.every(c => c.top >= 0 && c.bottom <= 720 && c.w >= 520 && c.h >= 380 && !c.over), JSON.stringify(games720));
await shot(p110v, '41-games-1280');
await p110v.evaluate(() => { location.hash = '#/mole/animals'; });
await p110v.waitForSelector('.mole-screen', { timeout: 5000 });
await sleep(1000);
const mole720 = await p110v.evaluate(() => {
  const board = document.querySelector('.mole-board').getBoundingClientRect();
  const faces = Array.from(document.querySelectorAll('.mole-slot')).map(s => { const f = s.querySelector('.mole-face'); const fr = f.getBoundingClientRect(); const sr = s.getBoundingClientRect(); return { inCell: fr.left >= sr.left - 1 && fr.right <= sr.right + 1 && fr.top >= sr.top - 1 && fr.bottom <= sr.bottom + 1, over: f.scrollHeight > f.clientHeight + 1 }; });
  return { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, boardTop: Math.round(board.top), boardBottom: Math.round(board.bottom), boardW: Math.round(board.width), faces, faceH: Math.round(document.querySelector('.mole-face').getBoundingClientRect().height) };
});
check('v3.11.0 1280×720 打地鼠对局无溢出：洞口面板完整在视口内，4 只地鼠都落在各自洞口格内不压字', mole720.scrollW <= 1280 && mole720.scrollH <= 720 && mole720.boardTop >= 0 && mole720.boardBottom <= 720 && mole720.boardW >= 900 && mole720.faces.length === 4 && mole720.faces.every(f => f.inCell && !f.over) && mole720.faceH >= 50, JSON.stringify(mole720));
await shot(p110v, '42-mole-1280');
await p110v.evaluate(() => { location.hash = '#/cannon/animals'; });
await p110v.waitForSelector('.cannon-screen', { timeout: 5000 });
await sleep(1000);
const cannon720 = await p110v.evaluate(() => {
  const sky = document.querySelector('.cannon-sky').getBoundingClientRect();
  const balloons = Array.from(document.querySelectorAll('.balloon')).map(b => { const r = b.getBoundingClientRect(); const body = b.querySelector('.balloon-body'); const br = body.getBoundingClientRect(); return { inSky: r.left >= sky.left - 2 && r.right <= sky.right + 2 && r.top >= sky.top - 2 && r.bottom <= sky.bottom + 2, bodyInSky: br.top >= sky.top - 2 && br.bottom <= sky.bottom + 2 && br.left >= sky.left - 2 && br.right <= sky.right + 2, over: body.scrollHeight > body.clientHeight + 1 }; });
  return { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, skyTop: Math.round(sky.top), skyBottom: Math.round(sky.bottom), balloons };
});
check('v3.11.0 1280×720 大炮打气球无溢出：天空面板在视口内，4 个气球都在天空内且文字不超出气球', cannon720.scrollW <= 1280 && cannon720.scrollH <= 720 && cannon720.skyTop >= 0 && cannon720.skyBottom <= 720 && cannon720.balloons.length === 4 && cannon720.balloons.every(b => b.inSky && b.bodyInSky && !b.over), JSON.stringify(cannon720));
await shot(p110v, '43-cannon-1280');
check('v3.11.0 1280×720 游戏流程无外部请求、无脚本错误', t110v.logs.external.length === 0 && t110v.logs.errors.length === 0, JSON.stringify({ ext: t110v.logs.external.slice(0, 3), err: t110v.logs.errors.slice(0, 3) }));
await t110v.context.close();

/* ---------- v3.11.10：常用单词两处修复（数字首次点击即朗读 + 小测只考听过的词） ---------- */
const t3110 = await newPage({ width: 1920, height: 1080 });
const p3110 = t3110.page;
const numbersCat = found.categories.find(c => c.id === 'numbers');
const numFirst10 = numbersCat.words.slice(0, 10).map(w => w.id);
const numFirst20 = numbersCat.words.slice(0, 20).map(w => w.id);
const numByEn = new Map(numbersCat.words.map(w => [w.en, w]));
const numById = new Map(numbersCat.words.map(w => [w.id, w]));
const NUM_TOAST = '先点单词听一听（至少 3 个），再来「听一听 · 选图片」吧';

await p3110.goto(BASE + '#/wordcat/numbers', { waitUntil: 'load' });
await p3110.waitForSelector('.wordcat-screen', { timeout: 8000 });
await p3110.waitForFunction(() => document.querySelectorAll('.word-card').length === 10 && [...document.querySelectorAll('.word-card .word-emoji img.em-img')].every(i => i.complete), null, { timeout: 6000 }).catch(() => {});
await sleep(350);
const nFirst0 = await p3110.evaluate(() => ({
  hash: location.hash,
  en: document.querySelector('.word-card .word-en')?.textContent,
  focus: document.activeElement?.dataset?.id,
  focusAction: document.activeElement?.dataset?.action,
  pill: document.querySelector('[data-wc-pill]')?.textContent,
  tip: document.querySelector('.lesson-tip')?.textContent,
}));
check('v3.11.10 数字分类首次进入：第 1 页 10 词（one…ten），焦点在第一个未听词 one，顶栏“已听 0 / 50”，底栏提示“小测只考听过的词”', nFirst0.hash === '#/wordcat/numbers' && nFirst0.en === 'one' && nFirst0.focus === 'one' && nFirst0.focusAction === 'play-word' && /已听\s*0\s*\/\s*50/.test(nFirst0.pill) && nFirst0.tip.includes('小测只考听过的词'), JSON.stringify(nFirst0));

// 首次进入后第一次按 OK 就完整朗读 one（不等第二次点）
await p3110.evaluate(() => { window.__played.length = 0; });
await p3110.keyboard.press('Enter');
await sleep(260);
const nOneEarly = await p3110.evaluate(() => { const c = document.querySelector('.word-card[data-id="one"]'); const p = document.getElementById('player'); return { playing: c?.classList.contains('is-playing'), state: c?.querySelector('.word-state')?.textContent, file: (p.currentSrc || p.src || '').split('/').pop(), toastShow: document.getElementById('toast')?.classList.contains('show') }; });
const nOneDone = await p3110.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="one"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const nOneAfter = await p3110.evaluate(() => { const c = document.querySelector('.word-card[data-id="one"]'); return { seq: window.__played.slice(), seen: c?.classList.contains('seen'), state: c?.querySelector('.word-state')?.textContent, pill: document.querySelector('[data-wc-pill]')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show') }; });
check('v3.11.10 数字分类第一次点 one 就完整朗读（中文「一」→ 英文 → 英文），不用点别的词再回来：f_zh_one → f_word_one × 2，播完 ✓ 听过了、顶栏“已听 1 / 50”、无错误提示', nOneEarly.playing === true && nOneEarly.state.includes('正在读：一 → one') && nOneEarly.file === 'f_zh_one.mp3' && !nOneEarly.toastShow && nOneDone && nOneAfter.seq.join(',') === 'f_zh_one.mp3,f_word_one.mp3,f_word_one.mp3' && nOneAfter.seen === true && nOneAfter.state.includes('听过了') && /已听\s*1\s*\/\s*50/.test(nOneAfter.pill) && !nOneAfter.toastShow, JSON.stringify({ nOneEarly, nOneDone, nOneAfter }));

// 紧接着点 two 也完整朗读
await p3110.locator('.word-card[data-id="two"]').focus();
await p3110.evaluate(() => { window.__played.length = 0; });
await p3110.keyboard.press('Enter');
const nTwoDone = await p3110.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="two"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 15000 }).then(() => true).catch(() => false);
await sleep(120);
const nTwoAfter = await p3110.evaluate(() => ({ seq: window.__played.slice(), pill: document.querySelector('[data-wc-pill]')?.textContent, toastShow: document.getElementById('toast')?.classList.contains('show') }));
check('v3.11.10 随后点 two 仍按 f_zh_two → f_word_two × 2 完整朗读，顶栏“已听 2 / 50”', nTwoDone && nTwoAfter.seq.join(',') === 'f_zh_two.mp3,f_word_two.mp3,f_word_two.mp3' && /已听\s*2\s*\/\s*50/.test(nTwoAfter.pill) && !nTwoAfter.toastShow, JSON.stringify({ nTwoDone, nTwoAfter }));

const resetNumbersStore3110 = async seen => {
  await p3110.evaluate(arg => {
    localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: { numbers: { seen: arg.seen, bestStars: 0, attempts: 0, total: 50 } } } }));
    location.hash = '#/home';
  }, { key: KEY, seen });
  await p3110.reload({ waitUntil: 'load' });
  await p3110.waitForSelector('.lobby-screen', { timeout: 8000 });
  await sleep(250);
};
async function answerNumbersQuiz3110(allowedIds, total) {
  const log = []; const bad = [];
  for (let qi = 0; qi < total; qi += 1) {
    await p3110.waitForFunction(arg => document.querySelector('.qp-count')?.textContent.includes(`第 ${arg.i + 1} / ${arg.n} 题`), { i: qi, n: total }, { timeout: 5000 });
    await p3110.waitForSelector('.wq-opt', { timeout: 3000 });
    await sleep(100);
    // v3.11.11：答题前数字类 3 个选项只显示数字牌图、不显示中文（.wq-word 为空串）
    const st = await p3110.evaluate(() => ({
      en: document.querySelector('.quiz-q .qq-en')?.textContent,
      ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
      preZh: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
      preEmoji: document.querySelectorAll('.wq-opt .wq-emoji').length,
      dots: document.querySelectorAll('.qp-dot').length,
    }));
    const w = numByEn.get(st.en);
    const preNoZh = st.preZh.length === 3 && st.preZh.every(t => t === '') && st.preEmoji === 3;
    const ok = Boolean(w) && allowedIds.includes(w.id) && st.dots === total && st.ids.length === 3 && new Set(st.ids).size === 3 && st.ids.includes(w.id) && st.ids.every(id => allowedIds.includes(id)) && preNoZh;
    if (!ok) bad.push({ qi, ...st, w: w?.id, preNoZh });
    log.push(st.en);
    await p3110.locator(`.wq-opt[data-id="${w.id}"]`).focus();
    await p3110.keyboard.press('Enter');
    await p3110.waitForSelector('.feedback.ok', { timeout: 3000 });
    await sleep(80);
    // v3.11.11：选完后（答对）3 个选项照常显示各自中文释义，反馈条含正确词的中文与英文
    const post = await p3110.evaluate(() => ({
      ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
      zh: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent),
      fb: document.querySelector('.feedback')?.innerText.replace(/\s+/g, ' ').trim() || '',
    }));
    const postOk = post.zh.length === 3 && post.zh.every((t, i) => t && t === (numById.get(post.ids[i])?.zh || '')) && post.fb.includes(w.zh) && post.fb.includes(w.en);
    if (!postOk) bad.push({ qi, post: true, post, w: w.id });
    await p3110.keyboard.press('Enter');
  }
  await p3110.waitForSelector('.result-screen', { timeout: 5000 });
  await sleep(300);
  const res = await p3110.evaluate(() => ({ hash: location.hash, title: document.querySelector('.result-title')?.textContent, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, starsAll: document.querySelectorAll('.result-star').length }));
  return { log, bad, res };
}

// 只听了 one…ten 开小测：10 题全在已听 10 词内
await resetNumbersStore3110(numFirst10);
await p3110.evaluate(() => { location.hash = '#/wordquiz/numbers'; });
await p3110.waitForSelector('.quiz-screen', { timeout: 4000 });
await p3110.waitForSelector('.wq-opt', { timeout: 4000 });
await sleep(300);
const nq0 = await p3110.evaluate(() => ({ hash: location.hash, dots: document.querySelectorAll('.qp-dot').length, count: document.querySelector('.qp-count')?.textContent, en: document.querySelector('.quiz-q .qq-en')?.textContent, ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id), preZh: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent), preEmoji: document.querySelectorAll('.wq-opt .wq-emoji').length, preWordH: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => Math.round(e.getBoundingClientRect().height)) }));
const nqA = await answerNumbersQuiz3110(numFirst10, 10);
check('v3.11.10 只听了数字 1–10（one…ten）时进小测：正常 10 题、10 个进度点、“第 1 / 10 题”，第 1 题与 3 个选项都只在 one…ten 里（不出现 eleven…fifty）', nq0.hash === '#/wordquiz/numbers' && nq0.dots === 10 && nq0.count.includes('第 1 / 10 题') && numFirst10.includes(numByEn.get(nq0.en)?.id) && nq0.ids.length === 3 && new Set(nq0.ids).size === 3 && nq0.ids.every(id => numFirst10.includes(id)), JSON.stringify(nq0));
check('v3.11.11 数字类小测答题前 3 个选项只显示数字牌图、不显示中文（.wq-word 文本为空串，仍占位不塌版），题面英文照常显示；选完后 3 个选项都显示各自中文释义、反馈条含正确词中文', nq0.preEmoji === 3 && nq0.preZh.length === 3 && nq0.preZh.every(t => t === '') && nq0.preWordH.every(h => h >= 50) && Boolean(nq0.en) && nqA.bad.length === 0, JSON.stringify({ preEmoji: nq0.preEmoji, preZh: nq0.preZh, preWordH: nq0.preWordH, bad: nqA.bad.slice(0, 2) }));
check('v3.11.10 数字 1–10 小测 10 题正好考 one…ten 各一次、每题 3 个选项也都在已听 10 词内；全对 → 成绩页「全对！听力小达人！」答对 10 / 10、10 颗星、新纪录', nqA.bad.length === 0 && nqA.log.length === 10 && new Set(nqA.log).size === 10 && nqA.log.every(en => numFirst10.includes(numByEn.get(en)?.id)) && nqA.log.slice().sort().join(',') === numFirst10.slice().sort().join(',') && nqA.res.hash === '#/wordresult/numbers' && nqA.res.title === '全对！听力小达人！' && nqA.res.score.includes('答对 10 / 10') && nqA.res.score.includes('新纪录') && nqA.res.starsOn === 10 && nqA.res.starsAll === 10, JSON.stringify({ words: nqA.log, bad: nqA.bad.slice(0, 3), res: nqA.res }));
check('v3.11.10 数字 1–10 小测成绩写入存档（numbers: bestStars=10 / attempts=1 / total=10 / seen 为 one…ten）', await p3110.evaluate(k => { const n = JSON.parse(localStorage.getItem(k) || '{}')?.foundations?.words?.numbers; return n?.bestStars === 10 && n?.attempts === 1 && n?.total === 10 && n?.seen?.length === 10 && ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'].every(id => n?.seen?.includes(id)); }, KEY));
// 刷新后直接打开成绩页（没有本轮成绩，只能按存档最好成绩渲染）：答对 10 / 10、10 颗星
await p3110.reload({ waitUntil: 'load' });
await p3110.waitForSelector('.result-screen', { timeout: 6000 });
await sleep(350);
const nqReload = await p3110.evaluate(() => ({ hash: location.hash, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, starsAll: document.querySelectorAll('.result-star').length, missing: /undefined|NaN/.test(document.querySelector('.result-card')?.innerText || '') }));
check('v3.11.10 刷新后直接打开 #/wordresult/numbers（无本轮成绩）：回退按存档最好成绩显示“答对 10 / 10 题”、10 颗亮星（共 10 颗）', nqReload.hash === '#/wordresult/numbers' && nqReload.score.includes('答对 10 / 10') && nqReload.starsOn === 10 && nqReload.starsAll === 10 && !nqReload.missing, JSON.stringify(nqReload));

// 已听 20 词（one…twenty）：随机抽 10 题，题目与选项仍只在已听 20 词内
await resetNumbersStore3110(numFirst20);
await p3110.evaluate(() => { location.hash = '#/wordquiz/numbers'; });
await p3110.waitForSelector('.quiz-screen', { timeout: 4000 });
await p3110.waitForSelector('.wq-opt', { timeout: 4000 });
await sleep(300);
const nq20First = await p3110.evaluate(() => ({ dots: document.querySelectorAll('.qp-dot').length, count: document.querySelector('.qp-count')?.textContent, en: document.querySelector('.quiz-q .qq-en')?.textContent, ids: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id), preZh: Array.from(document.querySelectorAll('.wq-opt .wq-word')).map(e => e.textContent) }));
const nqB = await answerNumbersQuiz3110(numFirst20, 10);
check('v3.11.10 已听数字 1–20（one…twenty）：小测只从已听 20 词随机抽 10 题（不重复），每题题目与 3 个选项都在已听 20 词内（不出 twenty-one…fifty）', nq20First.dots === 10 && nq20First.count.includes('第 1 / 10 题') && numFirst20.includes(numByEn.get(nq20First.en)?.id) && nq20First.ids.length === 3 && new Set(nq20First.ids).size === 3 && nq20First.ids.every(id => numFirst20.includes(id)) && nq20First.preZh.length === 3 && nq20First.preZh.every(t => t === '') && nqB.bad.length === 0 && nqB.log.length === 10 && new Set(nqB.log).size === 10 && nqB.log.every(en => numFirst20.includes(numByEn.get(en)?.id)) && nqB.res.score.includes('答对 10 / 10'), JSON.stringify({ first: nq20First, words: nqB.log, bad: nqB.bad.slice(0, 3) }));

// 已听不足 3 个：不能开小测，留在分类页并提示；直接访问小测地址也被退回分类页
await resetNumbersStore3110(['one']);
await p3110.evaluate(() => { location.hash = '#/wordcat/numbers'; });
await p3110.waitForSelector('.wordcat-screen', { timeout: 4000 });
await sleep(300);
await p3110.locator('[data-action="start-wordquiz"]').focus();
await p3110.keyboard.press('Enter');
await sleep(300);
const nLess3a = await p3110.evaluate(() => ({ hash: location.hash, toast: document.getElementById('toast')?.textContent || '', show: document.getElementById('toast')?.classList.contains('show'), screen: document.querySelectorAll('.quiz-screen').length }));
await sleep(2700);
const nLess3Hide = await p3110.evaluate(() => document.getElementById('toast')?.classList.contains('show'));
await p3110.evaluate(() => { location.hash = '#/wordquiz/numbers'; });
await p3110.waitForFunction(() => location.hash === '#/wordcat/numbers' && document.getElementById('toast')?.classList.contains('show'), null, { timeout: 4000 }).catch(() => {});
const nLess3b = await p3110.evaluate(() => ({ hash: location.hash, toast: document.getElementById('toast')?.textContent || '', show: document.getElementById('toast')?.classList.contains('show'), screen: document.querySelectorAll('.quiz-screen').length, wordcat: document.querySelectorAll('.wordcat-screen').length }));
check('v3.11.10 只听了 1 个词时不能开小测：分类页点「🧩 听一听 · 选图片」留在 #/wordcat/numbers 并提示；直接访问 #/wordquiz/numbers 也被兜底退回分类页并提示', nLess3a.hash === '#/wordcat/numbers' && nLess3a.screen === 0 && nLess3a.show && nLess3a.toast === NUM_TOAST && nLess3Hide === false && nLess3b.hash === '#/wordcat/numbers' && nLess3b.screen === 0 && nLess3b.wordcat === 1 && nLess3b.show && nLess3b.toast === NUM_TOAST, JSON.stringify({ nLess3a, nLess3Hide, nLess3b }));

const src3110 = {
  appSrc: await (await fetch(BASE + 'app.src.js')).text(),
  appJs: await (await fetch(BASE + 'app.js')).text(),
  sw: await (await fetch(BASE + 'sw.js')).text(),
  pkg: await (await fetch(BASE + 'package.json')).text(),
};
const app3110Code = src3110.appSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const stopFn3110 = (app3110Code.match(/function stopHard\(\) \{[\s\S]*?\n  \}/) || [''])[0];
const playFn3110 = (app3110Code.match(/function playFile\([\s\S]*?\n  \}/) || [''])[0];
const makeWq3110 = (app3110Code.match(/function makeWQuiz\([\s\S]*?\n  \}/) || [''])[0];
const playWordFn3110 = (app3110Code.match(/function playWord\([\s\S]*?\n  \}/) || [''])[0];
check("v3.11.10 源码检查：stopHard() 只 player.pause()，不再 removeAttribute('src') + load()；playFile() 失败后 120ms 重试一次（attempts < 2 / retryTimer）；playWord() 末尾有 .catch 兜底；makeWQuiz() 用 wQuizSeenWords() + WQUIZ_MIN_SEEN = 3 只从已听词出题与选项", stopFn3110.length > 0 && !stopFn3110.includes("removeAttribute('src')") && !stopFn3110.includes('load()') && stopFn3110.includes('player.pause()') && playFn3110.includes('retryTimer') && playFn3110.includes('attempts < 2') && playFn3110.includes('setTimeout(start, 120)') && playWordFn3110.includes('.catch(') && src3110.appSrc.includes('const WQUIZ_MIN_SEEN = 3;') && src3110.appSrc.includes('function wQuizSeenWords(') && makeWq3110.includes('wQuizSeenWords(') && makeWq3110.includes('seenWords') && src3110.appSrc.includes('pendingToast'), JSON.stringify({ stopOk: stopFn3110.length > 0 && !stopFn3110.includes("removeAttribute('src')"), retry: playFn3110.includes('retryTimer'), playWordCatch: playWordFn3110.includes('.catch('), wq: makeWq3110.length > 0 }));
check('v3.11.11 源码检查：renderWordQuiz() 用 showOptZh = quiz.catId !== \'numbers\' || Boolean(fb) 控制选项中文，数字类答题前 .wq-word 渲染为空、选完（对 / 错）后才渲染中文释义；其他分类不受影响', src3110.appSrc.includes("const showOptZh = quiz.catId !== 'numbers' || Boolean(fb);") && src3110.appSrc.includes("<span class=\"wq-word\">${showOptZh ? esc(opt.zh) : ''}</span>") && src3110.appSrc.includes('图 + 中文 加深印象）保持 v3.10.0 原样'), JSON.stringify({ showOptZh: src3110.appSrc.includes('const showOptZh'), tpl: src3110.appSrc.includes('showOptZh ? esc(opt.zh)') }));
check('v3.11.14 构建产物与版本：app.js（chrome66）含 retryTimer / WQUIZ_MIN_SEEN / wQuizSeenWords / pendingToast / showOptZh 且无残留可选链 ?.；sw.js 为 v3.12.1-2026-12-29；package.json 3.12.1；本段小测流程无脚本错误、无外部请求', src3110.appJs.includes('retryTimer') && src3110.appJs.includes('WQUIZ_MIN_SEEN') && src3110.appJs.includes('wQuizSeenWords') && src3110.appJs.includes('pendingToast') && src3110.appJs.includes('showOptZh') && !src3110.appJs.includes('?.') && src3110.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3110.pkg.includes('"version": "3.12.1"') && t3110.logs.errors.length === 0 && t3110.logs.external.length === 0, JSON.stringify({ retry: src3110.appJs.includes('retryTimer'), wqMin: src3110.appJs.includes('WQUIZ_MIN_SEEN'), optChain: src3110.appJs.includes('?.'), err: t3110.logs.errors.slice(0, 4), ext: t3110.logs.external.slice(0, 3) }));
await t3110.context.close();

/* ---------- v3.11.12 数学乐园一屏放下（模拟电视 TVBro 顶栏占高后的可用视口 1920×937）+ 底部字幕条贴底不再遮挡 ---------- */
const src3112 = {
  tv: await (await fetch(BASE + 'math/assets/css/tv-layout.css')).text(),
  base: await (await fetch(BASE + 'math/assets/css/base.css')).text(),
  idx: await (await fetch(BASE + 'math/index.html')).text(),
  render: await (await fetch(BASE + 'math/assets/js/08-game-render.js')).text(),
  pet: await (await fetch(BASE + 'math/assets/js/09-pet-star.js')).text(),
  sw: await (await fetch(BASE + 'sw.js')).text(),
  pkg: await (await fetch(BASE + 'package.json')).text(),
};
const v3112CatSide = src3112.idx.indexOf('<div class="tv-cat-side">');
const v3112CatEnd = src3112.idx.indexOf('</main>', v3112CatSide);
const v3112G = src3112.idx.indexOf('id="growthRoute"');
const v3112W = src3112.idx.indexOf('id="wardrobe"');
const v3112Src = {
  subOk: src3112.tv.includes('#tvSubtitle{position:fixed;left:50%;bottom:6px') && src3112.tv.includes('max-width:1780px') && src3112.tv.includes('.tv-subtitle,#tvSubtitle{font-size:22px;line-height:1.25;padding:6px 20px;bottom:4px}'),
  wrapOk: src3112.tv.includes('.wrap{width:1840px;max-width:96vw;margin:0 auto;padding:88px 36px 12px;box-sizing:border-box}') && src3112.tv.includes('.tv-cat-layout{display:grid;grid-template-columns:1fr 640px') && src3112.tv.includes('@media(max-width:1500px)') && src3112.tv.includes('@media(max-height:820px)'),
  splitOk: src3112.tv.includes('.stage-area.split-done .chip-pile{display:none}') && src3112.render.includes('$("stageArea").classList.add("split-done");') && src3112.render.includes('$("stageArea").classList.remove("split-done");') && src3112.pet.includes('if ($("stageArea")) $("stageArea").classList.remove("split-done");'),
  xingOk: src3112.base.includes('.xing-fig{position:relative;width:100%;height:100%;flex:none;transform-origin:50% 100%}'),
  catOk: v3112CatSide > 0 && v3112CatEnd > v3112CatSide && v3112G > v3112CatSide && v3112G < v3112CatEnd && v3112W > v3112CatSide && v3112W < v3112CatEnd && v3112G < v3112W,
  verOk: src3112.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3112.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.12 源码检查：底部字幕条贴底小字号（bottom:6px / 30px，1366 档 22px+bottom:4px）；.wrap 上移收紧；分与合 .split-done 收起圆片堆（render 添加 / render 重题 + pet 切页各清理一次）；base.css .xing-fig 补 width:100%；math/index.html 的成长路线 + 换装衣橱都在 .tv-cat-side 内（且在 </main> 前）；矮屏 @media(max-height:820px) 档；sw/package 版本 v3.11.12', Object.values(v3112Src).every(Boolean), JSON.stringify(v3112Src));

async function probe3112(vw, vh, rounds) {
  const env = await newPage({ width: vw, height: vh });
  const p = env.page;
  await p.goto(BASE + 'math/index.html', { waitUntil: 'load' });
  await sleep(900);
  const r = await p.evaluate(async (rounds) => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const R = el => { if (!el) return null; const x = el.getBoundingClientRect(); return { t: Math.round(x.top), b: Math.round(x.bottom), l: Math.round(x.left), r: Math.round(x.right), h: Math.round(x.height), w: Math.round(x.width) }; };
    const out = { vw: window.innerWidth, vh: window.innerHeight, games: {}, states: {}, sub: null };
    const ids = ['split', 'shapes', 'cubes', 'couten', 'balance', 'classify', 'queue', 'frog', 'pattern', 'logicPattern'];
    const sub = document.getElementById('tvSubtitle');
    speak('把左边 3 个和右边 9 个圆片都拖进大篮子里合起来，然后再数一数一共有几个，选一选。');
    await sleep(450);
    out.sub = { rect: R(sub), disp: getComputedStyle(sub).display, text: sub.textContent };
    const sr = sub.getBoundingClientRect();
    const hits = () => {
      const els = Array.from(document.querySelectorAll('#gameView .prompt-card, #gameView .tv-game-side, #gameView .opt, #gameView button, #gameView .chip, #gameView .basket, #catView .tv-cat-side, #catView .cat-stage, #checkView .tv-check-layout'));
      return els.filter(e => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const x = e.getBoundingClientRect(); return x.width > 0 && x.height > 0 && x.bottom > sr.top + 1 && x.top < sr.bottom && x.right > sr.left && x.left < sr.right; }).map(e => String(e.className || e.id).slice(0, 36));
    };
    for (const id of ids) {
      let shMax = 0, cardMax = 0, sideMax = 0;
      for (let k = 0; k < rounds; k++) {
        openGame(id); await sleep(140);
        const c = document.querySelector('.prompt-card'), sd = document.getElementById('tvGameSide');
        shMax = Math.max(shMax, document.documentElement.scrollHeight);
        if (c) cardMax = Math.max(cardMax, Math.round(c.getBoundingClientRect().bottom));
        if (sd) sideMax = Math.max(sideMax, Math.round(sd.getBoundingClientRect().bottom));
      }
      openGame(id); await sleep(160);
      out.games[id] = { sh: document.documentElement.scrollHeight, shMax, cardMax, sideMax, ov: hits() };
    }
    // 分与合：圆片全部拖完 → 自动收起圆片堆 + 出现选项，一屏内且不被字幕条压住
    openGame('split'); await sleep(350);
    for (const chip of Array.from(document.querySelectorAll('[data-chip]'))) {
      const x = chip.getBoundingClientRect();
      const ini = { bubbles: true, cancelable: true, clientX: x.left + x.width / 2, clientY: x.top + x.height / 2, pointerId: 7, pointerType: 'touch', isPrimary: true };
      chip.dispatchEvent(new PointerEvent('pointerdown', ini));
      chip.dispatchEvent(new PointerEvent('pointerup', ini));
      await sleep(35);
      const targets = Array.from(document.querySelectorAll('[data-basket]')).filter(b => +b.getAttribute('data-count') < +b.getAttribute('data-cap'));
      (targets[0] || document.querySelector('[data-basket]')).click();
      await sleep(50);
    }
    await sleep(250);
    out.states.split = { sh: document.documentElement.scrollHeight, done: document.getElementById('stageArea').classList.contains('split-done'), pileDisp: getComputedStyle(document.getElementById('chipPile')).display, card: R(document.querySelector('.prompt-card')), opts: R(document.querySelector('#answerOptions .options')), optsDisp: getComputedStyle(document.getElementById('answerOptions')).display, ov: hits() };
    speak('把左边 3 个和右边 9 个圆片都拖进大篮子里合起来，然后再数一数一共有几个，选一选。');
    await sleep(300);
    // 凑十法：星星拖满十格 → 分解卡片出现；再答对 → 反馈 + 下一题
    openGame('couten'); await sleep(350);
    for (let k = 0; k < 12; k++) {
      if (!document.querySelector('#frameWrap .cell.empty')) break;
      const ball = document.querySelector('[data-ball]:not(.gone)');
      if (!ball) break;
      const x = ball.getBoundingClientRect();
      const ini = { bubbles: true, cancelable: true, clientX: x.left + x.width / 2, clientY: x.top + x.height / 2, pointerId: 9, pointerType: 'touch', isPrimary: true };
      ball.dispatchEvent(new PointerEvent('pointerdown', ini));
      ball.dispatchEvent(new PointerEvent('pointerup', ini));
      await sleep(60);
      document.querySelector('#frameWrap .cell.empty').click();
      await sleep(100);
    }
    await sleep(250);
    out.states.coutenDone = { sh: document.documentElement.scrollHeight, card: R(document.querySelector('.prompt-card')), opts: R(document.querySelector('#coutenOptions .options')), ov: hits() };
    const rgt = Array.from(document.querySelectorAll('#coutenOptions .opt')).find(b => { const q = session.rounds[session.round]; return +b.getAttribute('data-val') === q.a + q.b; });
    if (rgt) { rgt.click(); await sleep(450); }
    out.states.coutenSolved = { sh: document.documentElement.scrollHeight, card: R(document.querySelector('.prompt-card')), fb: R(document.getElementById('feedback')), next: R(document.getElementById('nextBtn')), ov: hits() };
    // 星星人小屋：右栏含成长路线 + 换装衣橱，星星人图片有真实宽度（不是塌成 0）
    showCat(); await sleep(600);
    const gcell = document.querySelector('.growth-cell');
    const gfig = gcell ? gcell.querySelector('.xing-fig') : null;
    const gimg = gcell ? gcell.querySelector('.xing-img') : null;
    const ofig = document.querySelector('.outfit-card .xing-fig');
    out.states.cat = { sh: document.documentElement.scrollHeight, layout: R(document.querySelector('.tv-cat-layout')), stage: R(document.querySelector('.cat-stage')), side: R(document.querySelector('.tv-cat-side')), growth: R(document.getElementById('growthRoute')), wardrobe: R(document.getElementById('wardrobe')), gFigW: gfig ? Math.round(gfig.getBoundingClientRect().width) : 0, gImgW: gimg ? Math.round(gimg.getBoundingClientRect().width) : 0, gImgNat: gimg ? gimg.naturalWidth : 0, oFigW: ofig ? Math.round(ofig.getBoundingClientRect().width) : 0, ov: hits() };
    // 每日打卡
    showCheck(); await sleep(400);
    out.states.check = { sh: document.documentElement.scrollHeight, layout: R(document.querySelector('.tv-check-layout')), ov: hits() };
    // 结算页
    openGame('pattern'); await sleep(220);
    finishGame('一次答对 5 / 5 题。'); await sleep(350);
    out.states.finish = { sh: document.documentElement.scrollHeight, card: R(document.querySelector('.finish')), finishPet: R(document.querySelector('.finish-pet')), btns: R(document.querySelector('.finish-btns')), ov: hits() };
    return out;
  }, rounds);
  env.context.close();
  return { r, logs: env.logs };
}
const st3112ok = (st, sub, vh, chk) => ['split', 'coutenDone', 'coutenSolved', 'cat', 'check', 'finish'].every(k => {
  const s = st[k];
  if (!s || s.sh > vh || (chk.ov && s.ov.length)) return false;
  if (chk.max && s.card && s.card.b >= sub.rect.t) return false;
  if (chk.max && s.layout && s.layout.b >= sub.rect.t) return false;
  if (chk.max && s.side && s.side.b >= sub.rect.t) return false;
  return true;
});
const p937 = await probe3112(1920, 937, 4);
const r937 = p937.r;
const g937 = Object.entries(r937.games);
check('v3.11.12 数学乐园 10 个游戏在 1920×937（模拟电视 TVBro 顶栏占高后的可用视口）全部一屏放下：每个游戏多次进入 scrollHeight 都 ≤ 937，.prompt-card 与右侧栏底边都在底部两行长字幕顶边（约 838）之上，且所有选项 / 按钮 / 圆片 / 篮子都不与字幕条重叠、不压住底栏', r937.vw === 1920 && r937.vh === 937 && g937.length === 10 && g937.every(([, g]) => g.sh <= 937 && g.shMax <= 937 && g.cardMax < r937.sub.rect.t && g.sideMax < r937.sub.rect.t && g.ov.length === 0) && r937.sub.disp !== 'none' && r937.sub.rect.b >= 925 && r937.sub.rect.b <= 937, JSON.stringify({ sub: r937.sub.rect, maxCard: Math.max(...g937.map(([, g]) => g.cardMax)), maxSide: Math.max(...g937.map(([, g]) => g.sideMax)), bad: g937.filter(([, g]) => g.shMax > 937 || g.cardMax >= r937.sub.rect.t || g.sideMax >= r937.sub.rect.t || g.ov.length).map(([k, g]) => k + ':' + g.shMax + '/' + g.cardMax + '/' + g.sideMax + '/' + g.ov.join(',')) }));
check('v3.11.12 1920×937 关键状态全部一屏且不被字幕条压住：① 分与合圆片拖完 → #stageArea.split-done、#chipPile 隐藏、选项出现且底边 < 字幕顶边 ② 凑十法凑满十（分解卡片 + 选项）③ 凑十法答对（反馈 + 下一题在右栏）④ 星星人小屋（成长路线 + 换装衣橱进右栏，星星人图片宽 > 0 且 naturalWidth = 800）⑤ 每日打卡 ⑥ 结算页（四个按钮 + 宠物经验卡）', st3112ok(r937.states, r937.sub, 937, { ov: true, max: true }) && r937.states.split.done === true && r937.states.split.pileDisp === 'none' && r937.states.split.optsDisp !== 'none' && r937.states.split.opts && r937.states.split.opts.b < r937.sub.rect.t && r937.states.cat.gFigW >= 24 && r937.states.cat.gImgW >= 24 && r937.states.cat.gImgNat === 800 && r937.states.cat.oFigW >= 24 && r937.states.cat.growth && r937.states.cat.wardrobe && r937.states.cat.growth.b <= 937 && r937.states.cat.wardrobe.b <= 937 && r937.states.cat.side && r937.states.cat.side.b < r937.sub.rect.t, JSON.stringify(r937.states));
const p720m = await probe3112(1280, 720, 2);
const r720m = p720m.r;
const g720m = Object.entries(r720m.games);
check('v3.11.12 1280×720 小窗口（矮屏 @media(max-height:820px) 收紧档）：10 个游戏 scrollHeight 均 = 720 且卡片 / 右栏不与字幕条重叠；分与合完成态 / 凑十法凑满十 / 凑十法答对 / 星星人小屋 / 每日打卡 / 结算页全部一屏（结算页不再撑到 787），没有任何元素被底栏字幕压住', r720m.vw === 1280 && r720m.vh === 720 && g720m.length === 10 && g720m.every(([, g]) => g.sh <= 720 && g.shMax <= 720 && g.cardMax < r720m.sub.rect.t && g.sideMax < r720m.sub.rect.t && g.ov.length === 0) && st3112ok(r720m.states, r720m.sub, 720, { ov: true, max: true }) && r720m.states.split.done === true && r720m.states.split.pileDisp === 'none', JSON.stringify({ sub: r720m.sub.rect, maxCard: Math.max(...g720m.map(([, g]) => g.cardMax)), bad: g720m.filter(([, g]) => g.shMax > 720 || g.cardMax >= r720m.sub.rect.t || g.sideMax >= r720m.sub.rect.t || g.ov.length).map(([k, g]) => k + ':' + g.shMax + '/' + g.cardMax + '/' + g.ov.join(',')), states: Object.fromEntries(Object.entries(r720m.states).map(([k, s]) => [k, { sh: s.sh, card: s.card && s.card.b, layout: s.layout && s.layout.b, ov: s.ov }])) }));
check('v3.11.12 两个数学页视口（1920×937 / 1280×720）全程无页面脚本错误、无外部请求', p937.logs.errors.length === 0 && p720m.logs.errors.length === 0 && p937.logs.external.length === 0 && p720m.logs.external.length === 0, JSON.stringify({ e937: p937.logs.errors.slice(0, 3), e720: p720m.logs.errors.slice(0, 3), x937: p937.logs.external.slice(0, 2), x720: p720m.logs.external.slice(0, 2) }));

/* ---------- v3.11.13 数学乐园首页（游戏地图）压到一屏：937 视口不再 1362 高、1280×720 不再 896 高 ---------- */
const src3113 = {
  tv: await (await fetch(BASE + 'math/assets/css/tv-layout.css')).text(),
  idx: await (await fetch(BASE + 'math/index.html')).text(),
  sw: await (await fetch(BASE + 'sw.js')).text(),
  pkg: await (await fetch(BASE + 'package.json')).text(),
};
const v3113LayoutEnd = src3113.idx.indexOf('<!-- /tv-home-layout -->');
const v3113NoteAt = src3113.idx.indexOf('<div class="parent-note">');
const v3113HomeEnd = src3113.idx.indexOf('</main>', v3113NoteAt);
const v3113MainEnd = src3113.idx.indexOf('<!-- /tv-home-main -->');
const v3113Src = {
  gridOk: src3113.tv.includes('.tv-home-main .grid{display:grid;grid-template-columns:repeat(4,1fr);grid-gap:12px}') && src3113.tv.includes('.tv-home-main .section-title{margin:0 4px 2px}') && src3113.tv.includes('.tv-home-main .section-title h2{font-size:26px}'),
  cardOk: src3113.tv.includes('.card{min-height:0;padding:8px 12px 7px;border-radius:22px;display:grid;grid-template-columns:50px 1fr;grid-column-gap:10px;align-content:start}') && src3113.tv.includes('.card .desc{grid-column:1 / span 2;grid-row:3;font-size:17px;line-height:1.28;margin-top:3px}') && src3113.tv.includes('.card .progress-row{grid-column:1 / span 2;grid-row:4;font-size:15px;line-height:1.2;margin-top:3px}'),
  stickerOk: src3113.tv.includes('.stickers{display:grid;grid-template-columns:repeat(10,1fr);grid-gap:8px}') && src3113.tv.includes('.sticker svg{display:block;width:30px;height:30px;margin:0 auto}') && src3113.tv.includes('.sticker .sname{font-size:14.5px;margin-top:2px;line-height:1.2}'),
  noteOk: src3113.tv.includes('.parent-note{margin-top:8px;padding:7px 20px;font-size:16px;line-height:1.42;border-radius:18px}') && src3113.tv.includes('.parent-note{margin-top:6px;padding:5px 12px;font-size:12.5px;line-height:1.38}') && src3113.tv.includes('@media(max-width:1500px) and (max-height:820px){') && v3113LayoutEnd > 0 && v3113NoteAt > v3113LayoutEnd && v3113HomeEnd > v3113NoteAt && v3113MainEnd > 0 && v3113MainEnd < v3113LayoutEnd,
  verOk: src3113.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3113.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.13 源码检查：首页卡片收紧（.card padding 8/12/7、图标 50、说明 17px/1.28、进度 15px/1.2）；贴纸 10 列一行 + svg display:block；陪玩小提示 16px 整宽（矮屏 12.5px）+ 矮屏组合档 @media(max-width:1500px) and (max-height:820px)；math/index.html 的 .parent-note 移出两栏（在 /tv-home-layout 之后、</main> 之前，仍在 #homeView 内）；sw/package 版本 v3.11.13', Object.values(v3113Src).every(Boolean), JSON.stringify(v3113Src));

async function probe3113(vw, vh) {
  const env = await newPage({ width: vw, height: vh });
  const p = env.page;
  await p.goto(BASE + 'math/index.html', { waitUntil: 'load' });
  await sleep(900);
  const r = await p.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const R = el => { if (!el) return null; const x = el.getBoundingClientRect(); return { t: Math.round(x.top), b: Math.round(x.bottom), l: Math.round(x.left), r: Math.round(x.right), h: Math.round(x.height), w: Math.round(x.width) }; };
    const q = s => document.querySelector(s);
    const all = s => Array.from(document.querySelectorAll(s));
    const LONG = '把左边 3 个和右边 9 个圆片都拖进大篮子里合起来，然后再数一数一共有几个，选一选。';
    const measure = () => {
      const sub = q('#tvSubtitle'); const sr = sub.getBoundingClientRect();
      const cards = all('.tv-home-main .card');
      const stickers = all('#stickerBook .sticker');
      const note = q('.parent-note'); const nr = R(note);
      const els = all('.tv-home-main .card, #stickerBook .sticker, .parent-note, .task-btn, .cat-home, .cat-check-btn, .star-pill, .tv-home-main .section-title');
      const ov = els.filter(e => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const x = e.getBoundingClientRect(); return x.width > 0 && x.height > 0 && x.bottom > sr.top + 1 && x.top < sr.bottom; }).map(e => String(e.className || e.id).slice(0, 32));
      const hidden = all('.tv-home-main .card h3, .tv-home-main .card .unit, .tv-home-main .card .desc, .tv-home-main .card .progress-row, #stickerBook .sname').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => String(e.className));
      const tops = stickers.map(s => Math.round(s.getBoundingClientRect().top));
      return {
        sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth,
        gameCards: all('#gameGrid .card').length, logicCards: all('#logicGrid .card').length, stickers: stickers.length,
        cardMax: cards.length ? Math.round(Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom))) : 0,
        cardMin: cards.length ? Math.round(Math.min.apply(null, cards.map(c => c.getBoundingClientRect().top))) : 0,
        cardH: cards.length ? Math.round(cards[0].getBoundingClientRect().height) : 0,
        stickerRows: tops.length ? new Set(tops).size : 0,
        stickerBottom: stickers.length ? Math.round(Math.max.apply(null, stickers.map(s => s.getBoundingClientRect().bottom))) : 0,
        side: R(q('.tv-home-side')), main: R(q('.tv-home-main')), note: nr, sub: { t: Math.round(sr.top), b: Math.round(sr.bottom), disp: getComputedStyle(sub).display },
        nav: R(q('#tvNav')), task: R(q('#taskBtn')), cat: R(q('#catHomeCard')),
        titles: all('.tv-home-main .section-title').length,
        ov, hidden: hidden,
        focusables: all('#homeView button, #homeView [tabindex]').length,
        noteInHome: !!(q('#homeView') && note && q('#homeView').contains(note)),
        noteAfterLayout: !!(q('.tv-home-layout') && note && note.getBoundingClientRect().top >= q('.tv-home-layout').getBoundingClientRect().bottom - 1),
      };
    };
    const out = { vw: window.innerWidth, vh: window.innerHeight };
    speak(LONG); await sleep(450);
    out.home = measure();
    // 进游戏再返回首页（showHome）同样一屏
    openGame('split'); await sleep(300);
    showHome(); await sleep(350);
    speak(LONG); await sleep(350);
    out.back = measure();
    return out;
  });
  env.context.close();
  return { r, logs: env.logs };
}
const homeOk = (m, vw, vh) => m.sh <= vh && m.sw <= vw && m.gameCards === 6 && m.logicCards === 4 && m.stickers === 10 && m.titles === 3 && m.cardMax < m.sub.t && m.stickerBottom < m.sub.t && !!(m.note && m.note.b < m.sub.t) && !!(m.side && m.side.b < m.sub.t) && !!(m.main && m.main.b < m.sub.t) && m.ov.length === 0 && m.hidden.length === 0 && m.sub.disp !== 'none' && m.focusables >= 13 && m.noteInHome && m.noteAfterLayout && m.stickerRows === 1 && m.cardMin >= m.nav.b - 1;
const p937h = await probe3113(1920, 937);
const h937 = p937h.r.home, hb937 = p937h.r.back;
check('v3.11.13 数学乐园首页（游戏地图）在 1920×937 一屏放下（原文档高 1362）：6 张游戏卡 + 4 张逻辑卡 + 10 张贴纸（单行一行）+ 陪玩小提示 + 左侧小任务 / 星星人卡片全部在屏内，scrollHeight ≤ 937，所有卡片 / 贴纸 / 陪玩小提示底边都在两行长字幕顶边（838）之上且零重叠，无文字截断，从游戏返回首页（showHome）同样一屏', p937h.r.vw === 1920 && p937h.r.vh === 937 && homeOk(h937, 1920, 937) && homeOk(hb937, 1920, 937), JSON.stringify({ sub: h937.sub, sh: h937.sh, cardH: h937.cardH, cardMax: h937.cardMax, stickerBottom: h937.stickerBottom, note: h937.note, side: h937.side && h937.side.b, main: h937.main && h937.main.b, stickerRows: h937.stickerRows, focus: h937.focusables, ov: h937.ov, hidden: h937.hidden, back: { sh: hb937.sh, note: hb937.note && hb937.note.b, cardMax: hb937.cardMax } }));
const p720h = await probe3113(1280, 720);
const h720 = p720h.r.home, hb720 = p720h.r.back;
check('v3.11.13 1280×720 小窗口首页一屏放下（原文档高 896）：卡片高 114、贴纸 10 列一行高 45、陪玩小提示 12.5px 4 行，scrollHeight ≤ 720，所有区块底边都在两行长字幕顶边（647）之上且零重叠，无文字截断，返回首页同样一屏', p720h.r.vw === 1280 && p720h.r.vh === 720 && homeOk(h720, 1280, 720) && homeOk(hb720, 1280, 720), JSON.stringify({ sub: h720.sub, sh: h720.sh, cardH: h720.cardH, cardMax: h720.cardMax, stickerBottom: h720.stickerBottom, note: h720.note, side: h720.side && h720.side.b, main: h720.main && h720.main.b, stickerRows: h720.stickerRows, focus: h720.focusables, ov: h720.ov, hidden: h720.hidden, back: { sh: hb720.sh, note: hb720.note && hb720.note.b } }));
check('v3.11.13 两个首页视口（1920×937 / 1280×720）全程无页面脚本错误、无外部请求', p937h.logs.errors.length === 0 && p720h.logs.errors.length === 0 && p937h.logs.external.length === 0 && p720h.logs.external.length === 0, JSON.stringify({ e937: p937h.logs.errors.slice(0, 3), e720: p720h.logs.errors.slice(0, 3), x937: p937h.logs.external.slice(0, 2), x720: p720h.logs.external.slice(0, 2) }));

/* ---------- v3.11.14 数学乐园移除「点数小星星」「比大小擂台」两个板块（用户：“这两个板块删掉吧，我觉得用不上了”） ---------- */
async function fetchText3114(url) {
  let err = null;
  for (let i = 0; i < 5; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.text(); err = 'HTTP ' + r.status; } catch (e) { err = e && e.message; }
    await sleep(350);
  }
  console.log('fetchText3114 FAILED', url, err);
  return '';
}
const src3114 = {
  cat: await fetchText3114(BASE + 'math/assets/js/03-svg-catalog.js'),
  tv: await fetchText3114(BASE + 'math/assets/css/tv-layout.css'),
  mhtml: await fetchText3114(BASE + 'math/index.html'),
  app: await fetchText3114(BASE + 'app.js'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const g3114Ids = [...src3114.cat.matchAll(/\{ id:"([a-zA-Z]+)"/g)].map(m => m[1]);
const v3114Src = {
  gamesOk: g3114Ids.length === 10 && g3114Ids.indexOf('count') < 0 && g3114Ids.indexOf('compare') < 0 && g3114Ids.indexOf('couten') >= 0 && g3114Ids.indexOf('split') >= 0 && g3114Ids.indexOf('logicPattern') >= 0,
  cssOk: src3114.tv.includes('.stickers{display:grid;grid-template-columns:repeat(10,1fr);grid-gap:8px}') && src3114.tv.includes('#gameGrid{grid-template-columns:repeat(3,1fr)}') && !src3114.tv.includes('repeat(12,1fr)'),
  htmlOk: src3114.mhtml.includes('10 个游戏每个有 50 道以上不重复的题目') && !src3114.mhtml.includes('12 个游戏每个'),
  appOk: src3114.app.includes('10 个游戏 · 一年级数学') && !src3114.app.includes('12 个游戏 · 一年级数学'),
  verOk: src3114.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3114.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.14 源码检查：GAMES 只剩 10 个游戏（已删 count 点数小星星 / compare 比大小擂台，其余 10 个保留）；贴纸网格 10 列、游戏地图 3 列 × 2 行；math/index.html 陪玩小提示与 app.js 数学卡片文案改「10 个游戏」；sw/package 版本 v3.12.1', Object.values(v3114Src).every(Boolean), JSON.stringify({ ids: g3114Ids, gamesOk: v3114Src.gamesOk, cssOk: v3114Src.cssOk, htmlOk: v3114Src.htmlOk, appOk: v3114Src.appOk, verOk: v3114Src.verOk }));

const env3114 = await newPage({ width: 1920, height: 937 });
await env3114.context.addInitScript(() => {
  try {
    if (!localStorage.getItem('__seeded3114')) {
      localStorage.setItem('__seeded3114', '1');
      localStorage.setItem('xiaojiu-math-v1', JSON.stringify({ stars: 20, correct: { count: 0, compare: 8, couten: 6, split: 2 }, stickers: { compare: true }, progress: { compare: 8 } }));
    }
  } catch (e) {}
});
const p3114 = env3114.page;
await p3114.goto(BASE + 'math/index.html', { waitUntil: 'load' });
await sleep(800);
const r3114 = await p3114.evaluate(() => {
  const cards = Array.from(document.querySelectorAll('#gameGrid .card'));
  return {
    ids: GAMES.map(g => g.id),
    countGone: gameById('count') === null && gameById('compare') === null,
    gridIds: cards.map(c => c.getAttribute('data-game')),
    logicIds: Array.from(document.querySelectorAll('#logicGrid .card')).map(c => c.getAttribute('data-game')),
    names: Array.from(document.querySelectorAll('#gameGrid .card h3, #logicGrid .card h3')).map(h => h.textContent.trim()),
    stickers: Array.from(document.querySelectorAll('#stickerBook .sticker .sname')).map(e => e.textContent.trim()),
    stickerRows: new Set(Array.from(document.querySelectorAll('#stickerBook .sticker')).map(e => Math.round(e.getBoundingClientRect().top))).size,
    note: (document.querySelector('.parent-note') || {}).textContent || '',
    coutenCard: (document.querySelector('#gameGrid .card[data-game="couten"] .progress-row') || {}).textContent || '',
    savedCompare: (function(){ try { return (JSON.parse(localStorage.getItem('xiaojiu-math-v1')) || {}).correct || {}; } catch (e) { return {}; } })(),
    sh: document.documentElement.scrollHeight,
  };
});
check('v3.11.14 数学乐园首页实测：游戏地图 6 张卡（凑十法 / 分与合 / 图形 / 搭积木 / 数轴 / 找规律）+ 逻辑大冒险 4 张卡 = 10 个游戏，点数小星星与比大小擂台不再出现；贴纸图鉴 10 张（无 数星星高手 / 大小裁判员）且仍 1 行；陪玩小提示写「10 个游戏」；带旧存档（count 0 / compare 8 / 贴纸 compare）打开不报错、其他游戏进度（凑十法 6/50）保留、1920×937 仍一屏', r3114.ids.length === 10 && r3114.countGone && r3114.gridIds.length === 6 && r3114.gridIds.indexOf('count') < 0 && r3114.gridIds.indexOf('compare') < 0 && r3114.logicIds.length === 4 && r3114.names.indexOf('点数小星星') < 0 && r3114.names.indexOf('比大小擂台') < 0 && r3114.names.length === 10 && r3114.stickers.length === 10 && r3114.stickers.indexOf('数星星高手') < 0 && r3114.stickers.indexOf('大小裁判员') < 0 && r3114.stickerRows === 1 && r3114.note.includes('10 个游戏') && !r3114.note.includes('12 个游戏') && r3114.coutenCard.includes('6/50') && r3114.savedCompare.couten === 6 && r3114.savedCompare.compare === 8 && r3114.sh <= 937, JSON.stringify(r3114));
check('v3.11.14 数学首页移除两个板块后无脚本错误、无外部请求', env3114.logs.errors.length === 0 && env3114.logs.external.length === 0, JSON.stringify({ e: env3114.logs.errors.slice(0, 3), x: env3114.logs.external.slice(0, 2) }));
env3114.context.close();

/* ---------- v3.11.15 数学乐园「分与合」提示语防误读（用户反馈：总有「把左」两个字的语音有规律地冒出来） ---------- */
const src3115 = {
  render: await fetchText3114(BASE + 'math/assets/js/08-game-render.js'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const v3115Src = {
  joinHintOk: src3115.render.includes('id="splitHint" aria-hidden="true">左边 \'+q.a+\' 个、右边 \'+q.b+\' 个圆片，一起拖进大篮子里合起来</div>'),
  splitHintOk: src3115.render.includes('id="splitHint" aria-hidden="true">\'+q.total+\' 个圆片拖进两个篮子：左边篮子放 \'+q.known+\' 个，剩下的放右边'),
  noBaZuoOk: !src3115.render.includes('把左'),
  verOk: src3115.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3115.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.15 源码检查：分与合 join（合起来）提示不再以「把左边」开头（改为「左边 A 个、右边 B 个圆片，一起拖进大篮子里合起来」）；分 / 合两种模式 #splitHint 都带 aria-hidden="true"（移出无障碍树）；08-game-render.js 运行时代码不再含「把左」；sw / package 版本 v3.11.15', Object.values(v3115Src).every(Boolean), JSON.stringify(v3115Src));

async function probe3115(vw, vh) {
  const env = await newPage({ width: vw, height: vh });
  const p = env.page;
  await p.goto(BASE + 'math/index.html', { waitUntil: 'load' });
  await sleep(500);
  const r = await p.evaluate(() => {
    const out = {};
    ['join', 'split'].forEach(function(kind){
      let q = null;
      for (let i = 0; i < 40 && !q; i++) {
        const qs = buildQuestions('split');
        for (let j = 0; j < qs.length; j++) if (qs[j].kind === kind) { q = qs[j]; break; }
      }
      if (!q) { out[kind] = { found: false }; return; }
      hideAllViews();
      session = { id: 'split', round: 0, firstTry: 0, earned: 0, wrongThis: false, petExp: 0, petFish: 0, petFinished: false, questions: [q] };
      $('gameTitle').textContent = '分与合';
      $('gameView').style.display = 'block';
      $('stagePills').innerHTML = '';
      renderQuestion();
      window.scrollTo(0, 0);
      const hint = document.getElementById('splitHint');
      let maxB = 0;
      const els = document.querySelectorAll('#gameView *');
      for (let i = 0; i < els.length; i++) {
        const cs = getComputedStyle(els[i]);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const rc = els[i].getBoundingClientRect();
        if (rc.width > 0 && rc.height > 0 && rc.bottom > maxB) maxB = rc.bottom;
      }
      const bodyText = document.body.innerText || '';
      out[kind] = {
        found: true,
        hint: hint ? hint.textContent : '',
        aria: hint ? hint.getAttribute('aria-hidden') : null,
        speech: typeof lastSpeak === 'string' ? lastSpeak : '',
        hasBaZuo: bodyText.indexOf('把左') >= 0 || (hint ? hint.textContent.indexOf('把左') >= 0 : true),
        hintH: hint ? Math.round(hint.getBoundingClientRect().height) : 0,
        maxB: Math.round(maxB),
        sh: document.documentElement.scrollHeight,
        ih: window.innerHeight,
      };
    });
    return out;
  });
  env.context.close();
  return { r, logs: env.logs };
}
const p3115a = await probe3115(1920, 937);
const p3115b = await probe3115(1280, 720);
const ok3115 = (x, vh) => x && x.found && x.hint.length > 0 && x.hint.indexOf('把左') < 0 && x.hasBaZuo === false && x.aria === 'true' && x.hintH > 0 && x.speech.length > 0 && x.speech.indexOf('把左') < 0 && x.sh <= vh && x.maxB <= vh - 36;
check('v3.11.15 1920×937 分与合实测（分 / 合两种模式）：#splitHint 可见、不为空、不含「把左」（join 提示为「左边 A 个、右边 B 个圆片，一起拖进大篮子里合起来」）、带 aria-hidden="true"，朗读文本（…合起来是几 / …可以分成…和几）不含「把左」，整页一屏不滚动且不压底栏字幕', ok3115(p3115a.r.join, 937) && ok3115(p3115a.r.split, 937), JSON.stringify(p3115a.r));
check('v3.11.15 1280×720 小窗分与合实测（分 / 合两种模式）：提示不含「把左」、aria-hidden="true"，一屏不滚动且不压底栏字幕', ok3115(p3115b.r.join, 720) && ok3115(p3115b.r.split, 720), JSON.stringify(p3115b.r));
check('v3.11.15 分与合两视口全程无脚本错误、无外部请求', p3115a.logs.errors.length === 0 && p3115b.logs.errors.length === 0 && p3115a.logs.external.length === 0 && p3115b.logs.external.length === 0, JSON.stringify({ ea: p3115a.logs.errors.slice(0, 3), eb: p3115b.logs.errors.slice(0, 3), xa: p3115a.logs.external.slice(0, 2), xb: p3115b.logs.external.slice(0, 2) }));

/* ---------- v3.11.16 英语单词小测「听一听 · 选图片」题目顺序打乱（不再 one→six 顺序出题） ---------- */
const src3116 = {
  appSrc: await fetchText3114(BASE + 'app.src.js'),
  app: await fetchText3114(BASE + 'app.js'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const v3116Src = {
  srcOk: src3116.appSrc.includes('const pool = shuffleList(seenWords).slice(0, QUIZ_SIZE);') && !src3116.appSrc.includes('seenWords.length <= QUIZ_SIZE ? [...seenWords]'),
  appOk: src3116.app.includes('shuffleList(seenWords).slice(0, QUIZ_SIZE)') && !src3116.app.includes('seenWords.length <= QUIZ_SIZE') && !src3116.app.includes('?.'),
  verOk: src3116.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3116.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.16 源码检查：app.src.js 的 makeWQuiz 出题池改为始终 shuffleList(seenWords).slice(0, QUIZ_SIZE)（不再在已听词 ≤ 10 个时按词表顺序 one→six 出题）；app.js（chrome66）同步重建含同一逻辑且无残留 ?.；sw / package 版本 v3.11.16', Object.values(v3116Src).every(Boolean), JSON.stringify(v3116Src));

const seen3116 = ['one', 'two', 'three', 'four', 'five', 'six'];
const env3116 = await newPage({ width: 1920, height: 1080 });
await env3116.context.addInitScript(arg => {
  try {
    if (!localStorage.getItem('__seeded3116')) {
      localStorage.setItem('__seeded3116', '1');
      localStorage.setItem(arg.key, JSON.stringify({ version: 2, progress: {}, foundations: { letters: {}, words: { numbers: { seen: arg.seen, bestStars: 0, attempts: 0, total: 50 } } } }));
    }
  } catch (e) {}
}, { key: KEY, seen: seen3116 });
const p3116 = env3116.page;
await p3116.goto(BASE + 'index.html', { waitUntil: 'load' });
await sleep(500);
await p3116.evaluate(() => { location.hash = '#/wordquiz/numbers'; });
await p3116.waitForSelector('.wq-opt', { timeout: 6000 });
await sleep(200);
const fullRun3116 = [];
let fullBad3116 = [];
for (let qi = 0; qi < 6; qi += 1) {
  await p3116.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i + 1} / 6 题`), qi, { timeout: 5000 });
  await p3116.waitForSelector('.wq-opt', { timeout: 3000 });
  await sleep(90);
  const st = await p3116.evaluate(() => ({
    en: document.querySelector('.quiz-q .qq-en')?.textContent,
    dots: document.querySelectorAll('.qp-dot').length,
    opts: Array.from(document.querySelectorAll('.wq-opt')).map(b => b.dataset.id),
    hasZh: Boolean(document.querySelector('.quiz-q .qq-zh')),
  }));
  const ok = seen3116.includes(st.en) && st.dots === 6 && st.opts.length === 3 && new Set(st.opts).size === 3 && st.opts.includes(st.en) && st.opts.every(id => seen3116.includes(id)) && !st.hasZh;
  if (!ok) fullBad3116.push({ qi, ...st });
  fullRun3116.push(st.en);
  await p3116.locator(`.wq-opt[data-id="${st.en}"]`).focus();
  await p3116.keyboard.press('Enter');
  await p3116.waitForSelector('.feedback.ok', { timeout: 3000 });
  await p3116.keyboard.press('Enter');
}
await p3116.waitForSelector('.result-screen', { timeout: 5000 }).catch(() => {});
check('v3.11.16 已听 one…six（6 个数字词）进「听一听 · 选图片」完整做 6 题：每题 3 个选项都是已听 6 词里的 3 个不同词且含正确词、答题前不露中文，6 题正好把 one…six 各考一次（题目顺序为打乱后的顺序）', fullBad3116.length === 0 && fullRun3116.length === 6 && new Set(fullRun3116).size === 6 && fullRun3116.slice().sort().join(',') === seen3116.slice().sort().join(','), JSON.stringify({ order: fullRun3116, bad: fullBad3116.slice(0, 2) }));

const firstWords3116 = [fullRun3116[0]];
for (let r = 0; r < 15; r += 1) {
  await p3116.evaluate(() => { location.hash = '#/words'; });
  await sleep(140);
  await p3116.evaluate(() => { location.hash = '#/wordquiz/numbers'; });
  await p3116.waitForSelector('.wq-opt', { timeout: 5000 });
  await sleep(110);
  const en = await p3116.evaluate(() => document.querySelector('.quiz-q .qq-en')?.textContent || '');
  firstWords3116.push(en);
}
const distinctFirst3116 = Array.from(new Set(firstWords3116));
check('v3.11.16 同一批已听 6 词连续重开小测 16 次（1 次做完整局 + 15 次重进）：第 1 题不再固定是 one，16 次里至少出现 3 个不同首题且存在非 one 首题（旧逻辑已听 ≤ 10 时每次都按 one→six 顺序出题）', distinctFirst3116.length >= 3 && distinctFirst3116.every(en => seen3116.includes(en)) && firstWords3116.some(en => en !== 'one'), JSON.stringify({ firstWords: firstWords3116, distinct: distinctFirst3116 }));
check('v3.11.16 打乱题目顺序后无脚本错误、无外部请求', env3116.logs.errors.length === 0 && env3116.logs.external.length === 0, JSON.stringify({ e: env3116.logs.errors.slice(0, 3), x: env3116.logs.external.slice(0, 2) }));
env3116.context.close();

/* ---------- v3.11.17 「把左」音频再排查 + 电视端自动跟上新版本（用户反馈：15:54:45-55 又频繁听到「把左」） ---------- */
const src3117 = {
  render: await fetchText3114(BASE + 'math/assets/js/08-game-render.js'),
  remote: await fetchText3114(BASE + 'math/assets/js/10-tv-remote.js'),
  appSrc: await fetchText3114(BASE + 'app.src.js'),
  app: await fetchText3114(BASE + 'app.js'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const v3117Src = {
  splitHintOk: src3117.render.includes('id="splitHint" aria-hidden="true">\u0027+q.total+\u0027 个圆片拖进两个篮子：左边篮子放 \u0027+q.known+\u0027 个，剩下的放右边</div>'),
  joinHintOk: src3117.render.includes('左边 \u0027+q.a+\u0027 个、右边 \u0027+q.b+\u0027 个圆片，一起拖进大篮子里合起来</div>'),
  splitNoBaOk: !src3117.render.includes('>把 \u0027+q.total+\u0027 个圆片'),
  noBaZuoAll: !src3117.render.includes('把左') && !src3117.remote.includes('把左') && !src3117.appSrc.includes('把左') && !src3117.app.includes('把左'),
  appSwReloadOk: src3117.appSrc.includes("addEventListener('controllerchange'") && src3117.appSrc.includes('swReloadAt') && src3117.appSrc.includes('hadCtrl') && src3117.app.includes('controllerchange') && src3117.app.includes('swReloadAt') && !src3117.app.includes('?.'),
  mathSwReloadOk: src3117.remote.includes('addEventListener("controllerchange"') && src3117.remote.includes('swReloadAt') && src3117.remote.includes('hadCtrl') && src3117.remote.includes('sw.register("../sw.js")'),
  verOk: src3117.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3117.pkg.includes('"version": "3.12.1"'),
};
check('v3.11.17 源码检查：分与合「分开」提示改为数字开头（「N 个圆片拖进两个篮子：左边篮子放 K 个，剩下的放右边」），界面文字不再出现「把」紧跟「左」；app.js 与 math 10-tv-remote.js 都带 Service Worker 更新自动刷新（controllerchange + hadCtrl 首次不刷 + swReloadAt 8 秒防循环），app.js 无残留 ?.；sw / package 版本 v3.12.1', Object.values(v3117Src).every(Boolean), JSON.stringify(v3117Src));

async function probe3117(vw, vh) {
  const env = await newPage({ width: vw, height: vh });
  const p = env.page;
  await p.goto(BASE + 'math/index.html', { waitUntil: 'load' });
  await sleep(500);
  const r = await p.evaluate(() => {
    const out = {};
    let q = null;
    for (let i = 0; i < 40 && !q; i++) {
      const qs = buildQuestions('split');
      for (let j = 0; j < qs.length; j++) if (qs[j].kind === 'split') { q = qs[j]; break; }
    }
    if (!q) { out.found = false; return out; }
    hideAllViews();
    session = { id: 'split', round: 0, firstTry: 0, earned: 0, wrongThis: false, petExp: 0, petFish: 0, petFinished: false, questions: [q] };
    $('gameTitle').textContent = '分与合';
    $('gameView').style.display = 'block';
    $('stagePills').innerHTML = '';
    renderQuestion();
    window.scrollTo(0, 0);
    const hint = document.getElementById('splitHint');
    let maxB = 0;
    const els = document.querySelectorAll('#gameView *');
    for (let i = 0; i < els.length; i++) {
      const cs = getComputedStyle(els[i]);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const rc = els[i].getBoundingClientRect();
      if (rc.width > 0 && rc.height > 0 && rc.bottom > maxB) maxB = rc.bottom;
    }
    const bodyText = document.body.innerText || '';
    const hintText = hint ? hint.textContent : '';
    out.found = true;
    out.expected = q.total + ' 个圆片拖进两个篮子：左边篮子放 ' + q.known + ' 个，剩下的放右边';
    out.hint = hintText;
    out.exact = hintText === out.expected;
    out.startsBa = /^\s*把/.test(hintText);
    out.aria = hint ? hint.getAttribute('aria-hidden') : null;
    out.speech = typeof lastSpeak === 'string' ? lastSpeak : '';
    out.hasBaZuo = bodyText.indexOf('把左') >= 0 || hintText.indexOf('把左') >= 0 || /把\s*左/.test(bodyText) || /把\s*左/.test(out.speech);
    out.maxB = Math.round(maxB);
    out.sh = document.documentElement.scrollHeight;
    out.ih = window.innerHeight;
    return out;
  });
  env.context.close();
  return { r, logs: env.logs };
}
const p3117a = await probe3117(1920, 937);
const p3117b = await probe3117(1280, 720);
const ok3117 = (x, vh) => x && x.found && x.exact && x.startsBa === false && x.aria === 'true' && x.hasBaZuo === false && x.speech.length > 0 && x.sh <= vh && x.maxB <= vh - 36;
check('v3.11.17 1920×937 分与合「分开」题实测：提示为「N 个圆片拖进两个篮子：左边篮子放 K 个，剩下的放右边」（数字开头、exactly 一致、不以「把」开头），整页可见文字与朗读文本中无「把…左」相邻组合，aria-hidden="true"，一屏不滚动且不压底栏字幕', ok3117(p3117a.r, 937), JSON.stringify(p3117a.r));
check('v3.11.17 1280×720 小窗分与合「分开」题实测：提示格式一致、不以「把」开头、无「把…左」、aria-hidden="true"，一屏不滚动且不压底栏字幕', ok3117(p3117b.r, 720), JSON.stringify(p3117b.r));
check('v3.11.17 分与合两视口全程无脚本错误、无外部请求', p3117a.logs.errors.length === 0 && p3117b.logs.errors.length === 0 && p3117a.logs.external.length === 0 && p3117b.logs.external.length === 0, JSON.stringify({ ea: p3117a.logs.errors.slice(0, 3), eb: p3117b.logs.errors.slice(0, 3), xa: p3117a.logs.external.slice(0, 2), xb: p3117b.logs.external.slice(0, 2) }));

async function probe3117sw() {
  const env = await newPage({ width: 1920, height: 1080 });
  const p = env.page;
  await p.goto(BASE + 'index.html', { waitUntil: 'load' });
  await p.evaluate(() => { window.__noReload = 1; });
  const ctrl = await p.waitForFunction(() => Boolean(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 15000 }).then(() => true).catch(() => false);
  await sleep(1200);
  const st = await p.evaluate(() => ({
    mark: window.__noReload === 1,
    ctrl: Boolean(navigator.serviceWorker && navigator.serviceWorker.controller),
    reloadAt: sessionStorage.getItem('swReloadAt'),
    reg: Boolean(navigator.serviceWorker.ready),
  }));
  env.context.close();
  return { st, ctrl, logs: env.logs };
}
const p3117s = await probe3117sw();
check('v3.11.17 Service Worker 首次接管不误刷新：英语首页加载后 SW 完成接管（controller 就绪），页面未因 controllerchange 被刷新（页面标记仍在、swReloadAt 未写入，首次安装 hadCtrl=false 不触发自动刷新），全程无脚本错误、无外部请求', p3117s.ctrl && p3117s.st.mark && p3117s.st.ctrl && p3117s.st.reloadAt === null && p3117s.st.reg && p3117s.logs.errors.length === 0 && p3117s.logs.external.length === 0, JSON.stringify({ st: p3117s.st, ctrl: p3117s.ctrl, e: p3117s.logs.errors.slice(0, 3), x: p3117s.logs.external.slice(0, 2) }));

/* ---------- v3.12.0 数学乐园固定题库 + 整句预生成语音（zh-CN-XiaoxiaoNeural、语速 -5%、783 条） ---------- */
const src3120 = {
  text: await fetchText3114(BASE + 'math/assets/js/01b-math-text.js'),
  whole: await fetchText3114(BASE + 'math/assets/js/02b-voice-whole.js'),
  voice: await fetchText3114(BASE + 'math/assets/js/02-voice.js'),
  qb: await fetchText3114(BASE + 'math/assets/js/07-question-bank.js'),
  home: await fetchText3114(BASE + 'math/assets/js/04-home-framework.js'),
  couten: await fetchText3114(BASE + 'math/assets/js/05-game-couten.js'),
  render: await fetchText3114(BASE + 'math/assets/js/08-game-render.js'),
  mhtml: await fetchText3114(BASE + 'math/index.html'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const wholeUrls3120 = [...new Set([...src3120.whole.matchAll(/"(\.\/assets\/voice\/whole\/w[0-9a-f_]+\.mp3)"/g)].map(m => m[1]))];
const i01b3120 = src3120.mhtml.indexOf('01b-math-text.js'), i023120 = src3120.mhtml.indexOf('02-voice.js'), i02b3120 = src3120.mhtml.indexOf('02b-voice-whole.js');
const v3120Src = {
  textOk: src3120.text.includes('function normalizeMathText') && src3120.text.includes('function intToChinese') && src3120.text.includes('MATH_MEASURE_WORDS'),
  wholeOk: wholeUrls3120.length === 783 && src3120.whole.includes('var VOICE_WHOLE = {'),
  voiceOk: src3120.voice.includes('function wholeVoiceSrc') && src3120.voice.includes('VOICE_WHOLE[key]') && src3120.voice.includes('function voiceUnitsFor') && src3120.voice.includes('function speakParts') && src3120.voice.includes('function tokenizeVoice') && src3120.voice.includes('VOICE_GAP_BASE = 60'),
  qbOk: src3120.qb.includes('MATH_BANK_VER = "math-bank-v1"') && src3120.qb.includes('MATH_BANK_MIN = 50') && src3120.qb.includes('function mathBankFor') && src3120.qb.includes('function bankDraw') && src3120.qb.includes('function mathBankSeed'),
  homeOk: src3120.home.includes('session.questions = bankDraw(id);'),
  coutenOk: src3120.couten.includes('session.rounds = bankDraw("couten");'),
  renderOk: src3120.render.includes('speakParts([p, spRes])') && src3120.render.includes('var spRes = q.resultSpeak !== undefined'),
  htmlOk: i01b3120 > 0 && i023120 > i01b3120 && i02b3120 > i023120,
  verOk: src3120.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3120.pkg.includes('"version": "3.12.1"'),
};
check('v3.12.0 源码检查：01b-math-text.js（normalizeMathText 数字转中文读法）、02b-voice-whole.js（VOICE_WHOLE 783 条整句映射）存在；02-voice.js 先查整句再回退旧分词；07-question-bank.js 固定题库 mathBankFor / bankDraw（≥50 题 / 游戏）；04/05 改用 bankDraw；08 markCorrect 用 speakParts([p, spRes]) 两段播夸奖 + 结果；index.html 按 01b → 02 → 02b 引入；sw / package 版本 v3.12.1', Object.values(v3120Src).every(Boolean), JSON.stringify({ textOk: v3120Src.textOk, wholeOk: v3120Src.wholeOk, voiceOk: v3120Src.voiceOk, qbOk: v3120Src.qbOk, homeOk: v3120Src.homeOk, coutenOk: v3120Src.coutenOk, renderOk: v3120Src.renderOk, htmlOk: v3120Src.htmlOk, verOk: v3120Src.verOk, wholeUrls: wholeUrls3120.length, order: [i01b3120, i023120, i02b3120] }));

const env3120 = await newPage({ width: 1920, height: 937 });
const p3120 = env3120.page;
await p3120.goto(BASE + 'math/index.html', { waitUntil: 'load' });
await sleep(600);
const r3120 = await p3120.evaluate(() => {
  const normCases = [
    ['10加5等于几', '十加五等于几'],
    ['1个苹果和2个橘子一样重', '一个苹果和两个橘子一样重'],
    ['18大于0。', '十八大于零。'],
    ['10加6等于16。', '十加六等于十六。'],
    ['9加7等于几', '九加七等于几'],
    ['凑成十，7分成3和4，10加4等于几', '凑成十，七分成三和四，十加四等于几'],
    ['20', '二十'], ['100', '一百'], ['42个', '四十二个'], ['2只', '两只'], ['2', '二']
  ];
  const norms = normCases.map(function (c) { const got = normalizeMathText(c[0]); return { raw: c[0], want: c[1], got: got, ok: got === c[1] }; });
  const wholeKeys = Object.keys(VOICE_WHOLE || {});
  const keysWithDigit = wholeKeys.filter(function (k) { return /\d/.test(k); }).length;
  const miss = [];
  let total = 0, hits = 0;
  const perGame = [];
  PRAISES.forEach(function (t) { total++; if (wholeVoiceSrc(t)) hits++; else miss.push({ src: 'praise', text: t }); });
  GAMES.forEach(function (g) {
    const bank = mathBankFor(g.id);
    let gt = 0, gh = 0;
    function chk(t) {
      if (typeof t !== 'string') { miss.push({ game: g.id, bad: true }); return; }
      total++; gt++;
      if (wholeVoiceSrc(t)) { hits++; gh++; } else if (miss.length < 12) miss.push({ game: g.id, text: t });
    }
    bank.pools.forEach(function (pool) {
      pool.forEach(function (q) {
        if (g.id === 'couten') {
          const a = q.a, b = q.b, need = 10 - a, rem = b - need, ans = a + b;
          chk(a + '加' + b + '等于几');
          chk('凑成十，' + b + '分成' + need + '和' + rem + '，10加' + rem + '等于几');
          chk('没关系，再想一想。想一想，10加' + rem + '等于几');
          chk(a + '加' + b + '等于' + ans + '。');
          for (let f = 1; f < need; f++) chk(String(a + f));
        } else {
          chk(q.speak);
          chk('没关系，再想一想。' + (q.hintSpeak !== undefined ? q.hintSpeak : q.hint));
          chk(q.resultSpeak !== undefined ? q.resultSpeak : (q.explainSpeak !== undefined ? q.explainSpeak : q.explain));
        }
      });
    });
    perGame.push({ id: g.id, keys: bank.keys, papers: bank.papers, slots: bank.pools.map(function (p) { return p.length; }).join('/'), total: gt, hits: gh });
  });
  const unitsWhole = voiceUnitsFor('9加7等于几');
  const wholeUrlSample = wholeVoiceSrc('9加7等于几');
  const unitsLegacy = voiceUnitsFor('9 加 7 等于几？');
  const unitsNone = voiceUnitsFor('这是一句完全不在表里的测试文本');
  const praiseHits = PRAISES.map(function (t) { return { t: t, hit: !!wholeVoiceSrc(t) }; });
  const fixedProbe = ['闯关成功！小九真棒！', '哇，我长大啦，变成大星星啦！', '你是我最好的朋友！', '小鱼干不够啦，做题就能赚到哦！', '毛线球最好玩啦！'].map(function (t) { return { t: t, hit: !!wholeVoiceSrc(t) }; });
  /* 抽题：10 个游戏每局题量 / 题位与题库一致；凑十法连抽 5 局看是否有变化 */
  const drawsOk = [];
  GAMES.forEach(function (g) {
    if (g.id === 'couten') return;
    openGame(g.id);
    const bank = mathBankFor(g.id);
    const qs = session.questions || [];
    drawsOk.push({ id: g.id, len: qs.length, pools: bank.pools.length, ok: qs.length === bank.pools.length });
  });
  const coutenDraws = [];
  for (let i = 0; i < 5; i++) {
    openGame('couten');
    const rs = session.rounds || [];
    coutenDraws.push(rs.map(function (r) { return r.key; }).join(','));
    drawsOk.push({ id: 'couten#' + i, len: rs.length, pools: mathBankFor('couten').pools.length, ok: rs.length === mathBankFor('couten').pools.length && rs.every(function (r) { return !!wholeVoiceSrc(r.a + '加' + r.b + '等于几'); }) });
  }
  return {
    norms: norms, totalKeys: wholeKeys.length, keysWithDigit: keysWithDigit,
    total: total, hits: hits, missCount: total - hits, miss: miss, perGame: perGame,
    unitsWhole: unitsWhole ? unitsWhole.map(function (u) { return { src: u.src, gap: u.gap }; }) : null,
    wholeUrlSample: wholeUrlSample,
    unitsLegacy: unitsLegacy ? unitsLegacy.map(function (u) { return { src: u.src, gap: u.gap }; }) : null,
    unitsNone: unitsNone,
    praiseHits: praiseHits, fixedProbe: fixedProbe,
    voiceWholeCount: (window.XiaoJiuTest && window.XiaoJiuTest.voiceWholeCount) || 0,
    drawsOk: drawsOk, coutenDraws: coutenDraws, coutenDistinct: [...new Set(coutenDraws)].length,
  };
});
check('v3.12.0 数字读法规范化抽查：10→十、2个→两个、18→十八、0→零、16→十六、20→二十、100→一百、42个→四十二个、单独 2→二（带量词「2只」→两只）', r3120.norms.every(n => n.ok), JSON.stringify(r3120.norms));
check('v3.12.0 整句映射表：VOICE_WHOLE 共 783 条、键里无阿拉伯数字（残留 0）、5 条夸奖句与固定台词抽查全部命中、XiaoJiuTest.voiceWholeCount === 783', r3120.totalKeys === 783 && r3120.keysWithDigit === 0 && r3120.praiseHits.every(x => x.hit) && r3120.fixedProbe.every(x => x.hit) && r3120.voiceWholeCount === 783, JSON.stringify({ totalKeys: r3120.totalKeys, keysWithDigit: r3120.keysWithDigit, praiseHits: r3120.praiseHits, fixedProbe: r3120.fixedProbe, hook: r3120.voiceWholeCount }));
check('v3.12.0 覆盖率 100%：10 个游戏固定题库每道题的全部朗读文本（题面 / 答错提示 / 答对结果 / 凑十法各句）+ 5 条夸奖句，normalizeMathText 后逐条查整句表全部命中（0 漏句）', r3120.missCount === 0 && r3120.hits === r3120.total && r3120.total > 1500, JSON.stringify({ total: r3120.total, hits: r3120.hits, missCount: r3120.missCount, miss: r3120.miss.slice(0, 6), perGame: r3120.perGame }));
check('v3.12.0 固定题库：10 个游戏每个 ≥50 道不同题（keys ≥ 50）、按题位分池每池非空；每局抽题数量与题位数一致（其余 9 个游戏题量 = 题位池数，凑十法每局 6 轮）且每轮题面整句命中', r3120.perGame.every(g => g.keys >= 50 && g.slots.split('/').every(n => Number(n) >= 1)) && r3120.drawsOk.every(d => d.ok), JSON.stringify({ perGame: r3120.perGame, drawsOk: r3120.drawsOk }));
check('v3.12.0 整句直出与回退：voiceUnitsFor(整句) 只返回 1 条整句（gap 0，src 指向 ./assets/voice/whole/）；带空格旧文本「9 加 7 等于几？」仍走旧分词 4 段（v008 / v400 / v306 / v002 类片段）；表外文本返回 null 交给 speakFallback；连续 5 次开凑十法抽到 ≥3 种不同题序', r3120.unitsWhole && r3120.unitsWhole.length === 1 && r3120.unitsWhole[0].gap === 0 && /^\.\/assets\/voice\/whole\/w[0-9a-f_]+\.mp3$/.test(r3120.unitsWhole[0].src) && r3120.unitsWhole[0].src === r3120.wholeUrlSample && r3120.unitsLegacy && r3120.unitsLegacy.length === 4 && r3120.unitsLegacy.every(u => /^\.\/assets\/voice\/v\d+\.mp3$/.test(u.src)) && r3120.unitsNone === null && r3120.coutenDistinct >= 3, JSON.stringify({ unitsWhole: r3120.unitsWhole, unitsLegacy: r3120.unitsLegacy, unitsNone: r3120.unitsNone, coutenDistinct: r3120.coutenDistinct, draws: r3120.coutenDraws }));

/* 783 条整句 mp3 全部 HTTP 可取：audio/mpeg、≥ 1000 B、ID3 或 MPEG 帧头合法 */
const wholeFetch3120 = { count: 0, badCount: 0, bad: [], bytes: 0 };
for (let i = 0; i < wholeUrls3120.length; i += 8) {
  const batch = wholeUrls3120.slice(i, i + 8);
  const res = await Promise.all(batch.map(async (u) => {
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(BASE + 'math/' + u.replace(/^\.\//, ''));
        const buf = await r.arrayBuffer();
        const h = new Uint8Array(buf.slice(0, 3));
        const id3 = String.fromCharCode(...h) === 'ID3';
        const frame = h[0] === 0xFF && (h[1] & 0xE0) === 0xE0;
        const ok = r.ok && r.headers.get('content-type') === 'audio/mpeg' && buf.byteLength >= 1000 && (id3 || frame);
        return { u, ok, bytes: buf.byteLength, status: r.status, type: r.headers.get('content-type') };
      } catch (e) { lastErr = String(e); await sleep(120 * (attempt + 1)); }
    }
    return { u, ok: false, err: lastErr };
  }));
  for (const x of res) { wholeFetch3120.count++; if (x.ok) wholeFetch3120.bytes += x.bytes; else { wholeFetch3120.badCount++; if (wholeFetch3120.bad.length < 8) wholeFetch3120.bad.push(x); } }
}
check('v3.12.0 783 条整句 mp3 全部可访问：content-type=audio/mpeg、≥ 1000 B、ID3 或 MPEG 帧头合法、无 0 字节 / 404', wholeFetch3120.count === 783 && wholeFetch3120.badCount === 0 && wholeFetch3120.bytes > 5000000, JSON.stringify({ count: wholeFetch3120.count, badCount: wholeFetch3120.badCount, bad: wholeFetch3120.bad, MB: +(wholeFetch3120.bytes / 1048576).toFixed(2) }));
check('v3.12.0 数学页（1920×937）固定题库 + 整句语音全程无脚本错误、无外部请求', env3120.logs.errors.length === 0 && env3120.logs.external.length === 0, JSON.stringify({ e: env3120.logs.errors.slice(0, 4), x: env3120.logs.external.slice(0, 3) }));
env3120.context.close();

/* ---------- v3.12.1 英语单词领读裁掉首尾静音（缩短中英文间隔）+ 数学语音播放增益 +4 dB ---------- */
const src3121 = {
  appSrc: await fetchText3114(BASE + 'app.src.js'),
  appJs: await fetchText3114(BASE + 'app.js'),
  voice: await fetchText3114(BASE + 'math/assets/js/02-voice.js'),
  sw: await fetchText3114(BASE + 'sw.js'),
  pkg: await fetchText3114(BASE + 'package.json'),
};
const trimJson3121 = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/starbud-english-tv/scripts/audio-trim.json'), 'utf8'));
const trimKeys3121 = Object.keys(trimJson3121);
const trimCountInSrc3121 = (src3121.appSrc.match(/"[a-z0-9_-]+\.mp3": \[[0-9.]+, [0-9.]+\]/g) || []).length;
const trimCountInAppJs3121 = (src3121.appJs.match(/"f_(zh|word)_[a-z0-9-]+\.mp3"/g) || []).length;
const v3121Src = {
  trimTableOk: trimKeys3121.length === 745 && trimCountInSrc3121 === 745 && trimCountInAppJs3121 === 745 && trimKeys3121.every(k => src3121.appSrc.includes('"' + k + '": [')) && src3121.appSrc.includes('"f_zh_one.mp3": [0.165, 0.51]') && src3121.appSrc.includes('"f_word_one.mp3": [0.225, 0.68]'),
  trimLogicOk: src3121.appSrc.includes('const trim = clip && clip.file ? AUDIO_TRIM[clip.file] : null;') && src3121.appSrc.includes('player.currentTime >= trim[1]') && src3121.appSrc.includes('player.currentTime = trim[0]') && src3121.appSrc.includes('player.onloadedmetadata') && src3121.appJs.includes('AUDIO_TRIM') && src3121.appJs.includes('currentTime >= trim[1]') && !src3121.appJs.includes('?.'),
  gapOk: src3121.appSrc.includes('await wait(260)') && src3121.appSrc.includes('await wait(440)'),
  gainOk: src3121.voice.includes('var VOICE_GAIN = 1.6;') && src3121.voice.includes('function applyVoiceGain(ctx, buf)') && src3121.voice.includes('buf = applyVoiceGain(ctx, buf)') && src3121.voice.includes('pk * g > 0.97'),
  verOk: src3121.sw.includes("SW_VERSION = 'v3.12.1-2026-12-29'") && src3121.pkg.includes('"version": "3.12.1"'),
};
check('v3.12.1 源码检查：app.src.js 内嵌 AUDIO_TRIM 745 条首尾静音裁剪表（f_zh_* 中文释义 / f_word_* 英文单词，与 scripts/audio-trim.json 一致），playFile 从开始秒播到结束秒即停（onloadedmetadata 兜底定位）；app.js 已重建且无 ?.；sayPair 等待 260ms / 440ms；02-voice.js 新增 VOICE_GAIN = 1.6 与 applyVoiceGain（按峰值 0.97 封顶）；sw / package 版本 v3.12.1', Object.values(v3121Src).every(Boolean), JSON.stringify(Object.assign({ trimKeys: trimKeys3121.length, trimCountInSrc: trimCountInSrc3121, trimCountInAppJs: trimCountInAppJs3121 }, v3121Src)));

/* 英语单词领读实测：点 one（中文「一」0.345s 裁剪后 → 等 260ms → one → 等 440ms → one） */
const t3121 = await newPage({ width: 1920, height: 1080 });
const p3121 = t3121.page;
await p3121.goto(BASE + '#/wordcat/numbers', { waitUntil: 'load' });
await p3121.waitForSelector('.wordcat-screen', { timeout: 8000 });
await sleep(450);
await p3121.evaluate(() => { window.__played.length = 0; });
await p3121.locator('.word-card[data-id="one"]').focus();
const t0_3121 = Date.now();
await p3121.keyboard.press('Enter');
const zhStartCur3121 = await p3121.waitForFunction(() => {
  const p = document.getElementById('player');
  const f = (p.currentSrc || p.src || '').split('/').pop();
  return f === 'f_zh_one.mp3' && !p.paused && p.currentTime > 0.05 ? p.currentTime : null;
}, null, { timeout: 3000 }).then(h => h.jsonValue()).catch(() => -1);
const en1Lag3121 = await p3121.waitForFunction(() => window.__played.filter(f => f === 'f_word_one.mp3').length >= 1, null, { timeout: 5000 }).then(() => Date.now() - t0_3121).catch(() => -1);
const done3121 = await p3121.waitForFunction(() => { const c = document.querySelector('.word-card[data-id="one"]'); return c && c.classList.contains('seen') && !c.classList.contains('is-playing'); }, null, { timeout: 12000 }).then(() => true).catch(() => false);
const totalLag3121 = Date.now() - t0_3121;
await sleep(120);
const after3121 = await p3121.evaluate(() => ({ seq: window.__played.slice(), state: document.querySelector('.word-card[data-id="one"] .word-state')?.textContent, toast: document.getElementById('toast')?.classList.contains('show') }));
check('v3.12.1 英语单词领读间隔：点「one」后 f_zh_one 从裁剪起点（0.165s）起播、约 0.9s 内开始第一遍英文（原约 1.5~1.6s），整段 1.5~3.4s（原约 4.5s）播完，顺序仍 f_zh_one → f_word_one × 2、✓ 听过了、无错误提示', zhStartCur3121 >= 0.12 && zhStartCur3121 <= 0.52 && en1Lag3121 >= 250 && en1Lag3121 <= 1250 && done3121 && totalLag3121 >= 1500 && totalLag3121 <= 3400 && after3121.seq.join(',') === 'f_zh_one.mp3,f_word_one.mp3,f_word_one.mp3' && after3121.state.includes('听过了') && !after3121.toast, JSON.stringify({ zhStartCur: zhStartCur3121, en1Lag: en1Lag3121, totalLag: totalLag3121, done: done3121, after: after3121 }));

/* 数学语音增益实测：解码两条样例看峰值（wce9e0b06 原峰值 0.6728 → 封顶 0.97；v300 旧片段原 0.3615 × 1.6 = 0.5784） */
const t3121m = await newPage({ width: 1920, height: 937 });
const p3121m = t3121m.page;
await p3121m.goto(BASE + 'math/index.html', { waitUntil: 'load' });
await sleep(600);
const gain3121 = await p3121m.evaluate(() => new Promise((resolve) => {
  const out = { voiceGain: (typeof VOICE_GAIN === 'number') ? VOICE_GAIN : null, hasFn: typeof applyVoiceGain === 'function', peaks: [] };
  if (!out.hasFn || !out.voiceGain) { resolve(out); return; }
  const want = ['./assets/voice/whole/wce9e0b06.mp3', './assets/voice/v300.mp3'];
  function peakOf(buf) { let pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > pk) pk = v; } } return pk; }
  let idx = 0;
  function next() {
    if (idx >= want.length) { resolve(out); return; }
    const src = want[idx];
    const timer = setTimeout(() => { out.timeout = src; resolve(out); }, 8000);
    getVoiceBuffer(src, voiceGen, function (buf) {
      clearTimeout(timer);
      if (!buf) { out.err = 'no buf ' + src; resolve(out); return; }
      const rec = { src: src, peak: Math.round(peakOf(buf) * 10000) / 10000, dur: Math.round(buf.duration * 1000) / 1000 };
      out.peaks.push(rec);
      if (src.indexOf('wce9e0b06') >= 0) {
        getVoiceBuffer(src, voiceGen, function (buf2) {
          rec.cachedPeak = buf2 ? Math.round(peakOf(buf2) * 10000) / 10000 : null;
          idx++; next();
        });
      } else { idx++; next(); }
    });
  }
  next();
}));
const pkWhole3121 = gain3121.peaks[0] || {};
const pkSeg3121 = gain3121.peaks[1] || {};
check('v3.12.1 数学语音音量增益：VOICE_GAIN === 1.6，解码 wce9e0b06 整句峰值 0.97（原 0.6728，按 0.97 封顶不破音）、旧片段 v300 峰值约 0.568（原 0.355 × 1.6，+4 dB）、重复取缓存峰值不变（不叠乘），整句裁剪后时长仍约 2 秒级', gain3121.voiceGain === 1.6 && gain3121.hasFn === true && Math.abs((pkWhole3121.peak || 0) - 0.97) < 0.015 && pkWhole3121.cachedPeak === pkWhole3121.peak && pkWhole3121.dur > 1.0 && (pkSeg3121.peak || 0) >= 0.54 && (pkSeg3121.peak || 0) <= 0.60, JSON.stringify(gain3121));
check('v3.12.1 英语单词页与数学页全程无脚本错误、无外部请求', t3121.logs.errors.length === 0 && t3121.logs.external.length === 0 && t3121m.logs.errors.length === 0 && t3121m.logs.external.length === 0, JSON.stringify({ e1: t3121.logs.errors.slice(0, 3), x1: t3121.logs.external.slice(0, 2), e2: t3121m.logs.errors.slice(0, 3), x2: t3121m.logs.external.slice(0, 2) }));
t3121.context.close();
t3121m.context.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n==== 共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length} ====`);
if (failed.length) { failed.forEach(f => console.log('FAILED:', f.name, '::', f.detail)); process.exitCode = 1; }
