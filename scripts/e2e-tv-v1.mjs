// 星芽英语 TV 端到端验证脚本（Playwright + 系统 Chrome，模拟电视遥控器按键）
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.TV_BASE || 'http://127.0.0.1:8099/';
const ROOT = '/Users/chan/WorkBuddy/spaces/2026_12_21_15-50-24';
const OUT = path.join(ROOT, 'audit', 'starbud-shots');
fs.mkdirSync(OUT, { recursive: true });
const lessons = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/starbud-english-tv/data/lessons.json'), 'utf8')).lessons;
const lessonById = new Map(lessons.map(l => [l.id, l]));

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  :: ' + detail : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch({
  headless: true,
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--autoplay-policy=no-user-gesture-required'],
});

async function newPage(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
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
  return a ? { action: a.dataset?.action || null, id: a.dataset?.id || null, idx: a.dataset?.index ?? null, val: a.dataset?.value ?? null, text: (a.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60), outline: getComputedStyle(a).outlineWidth, inScene: Boolean(a.closest('#scene')) } : null;
});

async function shot(page, name) {
  await page.screenshot({ path: path.join(OUT, name + '.png') });
}

/* ================= 1920×1080 主流程 ================= */
const { context, page, logs } = await newPage({ width: 1920, height: 1080 });
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.home-screen', { timeout: 8000 });
await page.waitForFunction(() => document.querySelectorAll('.lesson-card').length === 20, null, { timeout: 5000 });
await sleep(600);

check('首页渲染 20 张课程卡片', await page.locator('.lesson-card').count() === 20);
const stageScale = await page.evaluate(() => getComputedStyle(document.getElementById('stage')).getPropertyValue('--stage-scale').trim());
check('1920×1080 舞台缩放为 1', stageScale === '1' || stageScale === '', '--stage-scale=' + stageScale);
const homeInfo = await page.evaluate(() => {
  const cta = document.querySelector('.cta');
  return {
    title: document.title,
    ctaText: cta?.innerText.replace(/\s+/g, ' ').trim(),
    recId: cta?.dataset.id,
    recCardRecommended: document.querySelector('.lesson-card.recommended')?.dataset.id,
    ribbon: document.querySelector('.lesson-card.recommended .card-ribbon')?.textContent,
    sceneH: document.getElementById('scene').scrollHeight,
    docW: document.documentElement.scrollWidth,
  };
});
check('首页默认推荐第 1 课 l1_001', homeInfo.recId === 'l1_001' && homeInfo.recCardRecommended === 'l1_001', JSON.stringify(homeInfo));
check('首页无横向/纵向溢出', homeInfo.sceneH <= 1080 && homeInfo.docW <= 1920, `sceneH=${homeInfo.sceneH} docW=${homeInfo.docW}`);
const homeActive = await active(page);
check('首页默认焦点在主按钮并带金色焦点环', homeActive.action === 'open-lesson' && homeActive.id === 'l1_001' && homeActive.outline === '6px', JSON.stringify(homeActive));
await shot(page, '01-home-1920');

// 方向键导航：右 → 进入课程网格；下/左/上 移动；回到主按钮
await page.keyboard.press('ArrowRight');
const afterRight = await active(page);
check('方向键→ 从主按钮跳到课程卡片', afterRight.action === 'open-lesson' && afterRight.inScene, JSON.stringify(afterRight));
await page.keyboard.press('ArrowDown');
const afterDown = await active(page);
check('方向键↓ 在课程网格中下移一行', afterDown.action === 'open-lesson' && afterDown.id !== afterRight.id, JSON.stringify(afterDown));
await page.keyboard.press('ArrowLeft');
const afterLeft = await active(page);
check('方向键← 在网格中横移', afterLeft.action === 'open-lesson' && afterLeft.id !== afterDown.id, JSON.stringify(afterLeft));
await shot(page, '02-home-grid-focus-1920');
// 移回主按钮：重新加载页面恢复初始焦点
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.home-screen');
await page.waitForFunction(() => document.querySelectorAll('.lesson-card').length === 20);

// Enter 打开第 1 课
await page.keyboard.press('Enter');
await page.waitForSelector('.lesson-screen', { timeout: 5000 });
check('Enter 打开第 1 课听读页', page.url().endsWith('#/lesson/l1_001'), page.url());
check('听读页 4 个段落卡片', await page.locator('.para-card').count() === 4);
const lessonActive = await active(page);
check('听读页默认焦点在“播放整篇”', lessonActive.action === 'play-all', JSON.stringify(lessonActive));
await sleep(700);
const playState = await page.evaluate(() => {
  const p = document.getElementById('player');
  return { paused: p.paused, t: p.currentTime, src: p.currentSrc.split('/').pop(), btn: document.querySelector('[data-action="play-all"]')?.textContent, playingCards: document.querySelectorAll('.para-card.playing').length, activeWords: document.querySelectorAll('.w.active').length, toast: document.getElementById('toast')?.textContent };
});
check('进入听读页自动播放整篇（音频在走 / 有逐词高亮）', (!playState.paused && playState.t > 0) || playState.parent === 1 || playState.activeWords > 0, JSON.stringify(playState));
await sleep(900);
const wordHighlight = await page.evaluate(() => ({ activeWords: document.querySelectorAll('.w.active').length, playingCards: document.querySelectorAll('.para-card.playing').length, t: document.getElementById('player').currentTime }));
check('播放中段落高亮 + 单词逐词高亮', wordHighlight.playingCards === 1 && wordHighlight.activeWords >= 1, JSON.stringify(wordHighlight));
await shot(page, '03-lesson-playing-1920');

// 点击“停止播放”按钮（键盘：向下移到操作栏再找；这里直接聚焦并 Enter）
await page.locator('[data-action="play-all"]').focus();
await page.keyboard.press('Enter');
await sleep(250);
const stopped = await page.evaluate(() => ({ btn: document.querySelector('[data-action="play-all"]')?.textContent, playing: document.querySelectorAll('.para-card.playing').length, paused: document.getElementById('player').paused }));
check('再按 OK 停止播放并复位按钮', stopped.btn.includes('播放整篇') && stopped.playing === 0 && stopped.paused, JSON.stringify(stopped));

// 单句播放：聚焦第 2 段按 Enter
await page.locator('[data-para-card="1"]').focus();
await page.keyboard.press('Enter');
await sleep(600);
const single = await page.evaluate(() => ({ playing: document.querySelectorAll('.para-card.playing').length, playingIdx: document.querySelector('.para-card.playing')?.dataset.paraCard, t: document.getElementById('player').currentTime, btn: document.querySelector('[data-action="play-all"]')?.textContent }));
check('单句播放：仅第 2 段高亮且在播放', single.playing === 1 && single.playingIdx === '1' && single.t > 0, JSON.stringify(single));
await page.locator('[data-action="play-all"]').focus();
await page.keyboard.press('Enter'); // 正在播放 all 状态时是停止；这里 mode 是 one，所以会开始整篇 —— 先让播放自然走，随后直接进入下一步
await sleep(300);

// 中文隐藏 / 显示
await page.locator('[data-action="toggle-zh"]').focus();
await page.keyboard.press('Enter');
await sleep(200);
const zhHidden = await page.evaluate(() => ({ cls: document.getElementById('scene').classList.contains('hide-zh'), display: getComputedStyle(document.querySelector('.para-zh')).display, btn: document.querySelector('[data-action="toggle-zh"]').textContent, toast: document.getElementById('toast').textContent }));
check('隐藏中文：.para-zh 不显示且按钮切换为“显示中文”', zhHidden.cls && zhHidden.display === 'none' && zhHidden.btn.includes('显示中文'), JSON.stringify(zhHidden));
await shot(page, '04-lesson-hide-zh-1920');
await page.keyboard.press('Enter');
await sleep(200);
const zhShown = await page.evaluate(() => ({ cls: document.getElementById('scene').classList.contains('hide-zh'), display: getComputedStyle(document.querySelector('.para-zh')).display, btn: document.querySelector('[data-action="toggle-zh"]').textContent }));
check('再次按 OK 恢复显示中文', !zhShown.cls && zhShown.display !== 'none' && zhShown.btn.includes('隐藏中文'), JSON.stringify(zhShown));

// 键盘空间导航：从 toggle-zh 按 → 应到 start-quiz
await page.locator('[data-action="toggle-zh"]').focus();
await page.keyboard.press('ArrowRight');
const navQuiz = await active(page);
check('方向键→ 从“隐藏中文”移动到“开始练习”', navQuiz.action === 'start-quiz', JSON.stringify(navQuiz));

/* ---------- 练习：l1_001（3 道 image_choice，答对 2 错 1） ---------- */
const plan001 = [true, true, false]; // 依次：对、对、错
await page.keyboard.press('Enter');
await page.waitForSelector('.quiz-screen', { timeout: 5000 });
check('进入练习页 #/quiz/l1_001', page.url().endsWith('#/quiz/l1_001'), page.url());
check('hide-zh 不会残留到练习页', !(await page.evaluate(() => document.getElementById('scene').classList.contains('hide-zh'))));
const q1 = lessonById.get('l1_001').quiz[0];
check('第 1 题渲染 3 个选项卡片', await page.locator('.opt-card').count() === 3);
const opt0Focus = await active(page);
check('选项 1 默认获得焦点', opt0Focus.action === 'quiz-answer' && opt0Focus.val === q1.options[0].value, JSON.stringify(opt0Focus));
const optGeom = await page.evaluate(() => Array.from(document.querySelectorAll('.opt-card')).map(el => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), fs: getComputedStyle(el.querySelector('.opt-text')).fontSize, x: Math.round(r.x), y: Math.round(r.y) }; }));
check('选项卡片为电视尺寸（高≥300px、字号≥56px）', optGeom.every(o => o.h >= 300 && parseFloat(o.fs) >= 56), JSON.stringify(optGeom));
await shot(page, '05-quiz-image-1920');

for (let qi = 0; qi < plan001.length; qi += 1) {
  const lesson = lessonById.get('l1_001');
  const q = lesson.quiz[qi];
  const wantCorrect = plan001[qi];
  const answerIdx = q.options.findIndex(o => o.value === q.answer);
  const wrongIdx = q.options.findIndex(o => o.value !== q.answer);
  const targetIdx = wantCorrect ? answerIdx : wrongIdx;
  // 当前焦点应在选项 0
  const cur = await active(page);
  const curIdx = cur.val ? q.options.findIndex(o => o.value === cur.val) : -1;
  if (curIdx < 0) { check(`第 ${qi + 1} 题初始焦点在选项上`, false, JSON.stringify(cur)); break; }
  const key = targetIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(targetIdx - curIdx); k += 1) await page.keyboard.press(key);
  const moved = await active(page);
  check(`第 ${qi + 1} 题方向键移到目标选项`, moved.val === q.options[targetIdx].value, `${cur.val} -> ${moved.val}`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback', { timeout: 3000 });
  const fb = await page.evaluate(() => ({
    cls: document.querySelector('.feedback').className,
    text: document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim(),
    correctCards: Array.from(document.querySelectorAll('.opt-card.correct')).map(e => e.dataset.value),
    wrongCards: Array.from(document.querySelectorAll('.opt-card.wrong')).map(e => e.dataset.value),
    dimCards: document.querySelectorAll('.opt-card.dim').length,
    disabled: Array.from(document.querySelectorAll('.opt-card')).every(b => b.disabled),
    active: document.activeElement?.dataset?.action,
    dots: Array.from(document.querySelectorAll('.qp-dot')).map(d => d.className.replace('qp-dot', '').trim() || '-'),
  }));
  if (qi === 0) await shot(page, '06-quiz-feedback-correct-1920');
  if (!wantCorrect) await shot(page, '06b-quiz-feedback-wrong-1920');
  if (wantCorrect) {
    check(`第 ${qi + 1} 题答对：绿框 + 反馈“太棒了”`, fb.cls.includes('ok') && fb.correctCards.length === 1 && fb.correctCards[0] === q.answer && fb.text.includes('太棒了') && fb.disabled, JSON.stringify(fb));
  } else {
    check(`第 ${qi + 1} 题答错：正确项绿框标出、错选红框、提示正确答案`, fb.cls.includes('bad') && fb.correctCards[0] === q.answer && fb.wrongCards[0] === q.options[wrongIdx].value && fb.dimCards === 1 && fb.text.includes('正确答案是') && fb.disabled, JSON.stringify(fb));
  }
  check(`第 ${qi + 1} 题反馈后焦点在“下一题/看成绩”`, fb.active === 'next-question', JSON.stringify(fb.active));
  await page.keyboard.press('Enter');
  if (qi < plan001.length - 1) {
    await page.waitForFunction(i => document.querySelector('.qp-count')?.textContent.includes(`第 ${i} / 3 题`), qi + 2, { timeout: 3000 });
  }
}
await page.waitForSelector('.result-screen', { timeout: 5000 });
check('完成 3 题后跳转成绩页', page.url().endsWith('#/result/l1_001'), page.url());
await sleep(300);
const res1 = await page.evaluate(() => ({
  score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(),
  starsOn: document.querySelectorAll('.result-star.on').length,
  starsAll: document.querySelectorAll('.result-star').length,
  title: document.querySelector('.result-title')?.textContent,
  active: document.activeElement?.dataset?.action,
  activeId: document.activeElement?.dataset?.id,
  next: document.querySelector('.result-next')?.textContent,
}));
check('成绩页显示 答对 2 / 3、点亮 2 颗星', res1.score.includes('答对 2 / 3') && res1.starsOn === 2 && res1.starsAll === 3, JSON.stringify(res1));
check('成绩页默认焦点在“下一课：l1_002”', res1.active === 'open-lesson' && res1.activeId === 'l1_002', JSON.stringify(res1));
const saved1 = await page.evaluate(() => JSON.parse(localStorage.getItem('starbud-english-tv-v1') || '{}').progress || {});
check('进度已写入 localStorage（completed / bestStars=2 / attempts=1）', saved1.l1_001?.completed === true && saved1.l1_001?.bestStars === 2 && saved1.l1_001?.attempts === 1, JSON.stringify(saved1));
await shot(page, '07-result-1920');

// 下一课 → 返回（Escape）→ 首页推荐应变为 l1_002，l1_001 卡片显示已学完
await page.keyboard.press('Enter');
await page.waitForSelector('.lesson-screen');
check('成绩页按 OK 打开下一课 l1_002', page.url().endsWith('#/lesson/l1_002'), page.url());
await page.keyboard.press('Escape');
await page.waitForSelector('.home-screen');
await sleep(200);
const home2 = await page.evaluate(() => ({
  ctaId: document.querySelector('.cta')?.dataset.id,
  ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(),
  card1: document.querySelector('.lesson-card[data-id="l1_001"]')?.innerText.replace(/\s+/g, ' ').trim(),
  card1Done: document.querySelector('.lesson-card[data-id="l1_001"]')?.classList.contains('done'),
  card2Rec: document.querySelector('.lesson-card[data-id="l1_002"]')?.classList.contains('recommended'),
  pill: document.querySelector('.brand-stats')?.innerText.replace(/\s+/g, ' ').trim(),
}));
check('Escape 从听读页返回首页', page.url().endsWith('#/home'), page.url());
check('首页推荐自动切到第 2 课 l1_002（继续学习）', home2.ctaId === 'l1_002' && home2.card2Rec && home2.ctaText.includes('第 2 课'), JSON.stringify(home2));
check('第 1 课卡片变成已完成并显示 ⭐ 2', home2.card1Done && home2.card1.includes('已学完') && home2.card1.includes('⭐ 2'), home2.card1);
check('顶部统计更新为 1 / 20 课、2 颗星', home2.pill.includes('2') && home2.pill.includes('1 / 20'), home2.pill);
await shot(page, '08-home-after-progress-1920');

// 刷新后进度保持
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('.home-screen');
const home3 = await page.evaluate(() => ({ ctaId: document.querySelector('.cta')?.dataset.id, pill: document.querySelector('.brand-stats')?.innerText.replace(/\s+/g, ' ').trim() }));
check('刷新页面后进度仍然保持', home3.ctaId === 'l1_002' && home3.pill.includes('1 / 20'), JSON.stringify(home3));

/* ---------- 复习入口：已完成的推荐课应显示“复习” ---------- */
// 完成 l1_002（2 题全对）→ 之后推荐应停在 l1_002（复习）
await page.evaluate(() => { location.hash = '#/quiz/l1_002'; });
await page.waitForSelector('.quiz-screen', { timeout: 5000 });
const plan002 = [true, true];
for (let qi = 0; qi < plan002.length; qi += 1) {
  const q = lessonById.get('l1_002').quiz[qi];
  const answerIdx = q.options.findIndex(o => o.value === q.answer);
  await page.waitForSelector('.opt-card');
  const cur = await active(page);
  const curIdx = q.options.findIndex(o => o.value === cur.val);
  const key = answerIdx >= curIdx ? 'ArrowRight' : 'ArrowLeft';
  for (let k = 0; k < Math.abs(answerIdx - curIdx); k += 1) await page.keyboard.press(key);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback');
  await page.keyboard.press('Enter');
  await sleep(150);
}
await page.waitForSelector('.result-screen');
const res2 = await page.evaluate(() => ({ url: location.hash, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length, title: document.querySelector('.result-title')?.textContent }));
check('l1_002 全对：成绩页 2 / 2、新纪录提示', res2.url === '#/result/l1_002' && res2.score.includes('答对 2 / 2') && res2.score.includes('新纪录') && res2.starsOn === 2, JSON.stringify(res2));
await page.keyboard.press('Escape');
await page.waitForSelector('.home-screen');
const home4 = await page.evaluate(() => ({ ctaId: document.querySelector('.cta')?.dataset.id, ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(), ribbon: document.querySelector('.lesson-card.recommended .card-ribbon')?.textContent, status: document.querySelector('.lesson-card.recommended .lc-status')?.textContent }));
check('连续学完两课后首页推荐自动前进到第 3 课 l1_003（继续学习）', home4.ctaId === 'l1_003' && home4.ribbon === '继续' && home4.ctaText.includes('第 3 课'), JSON.stringify(home4));

/* ---------- 拼词题：l1_c03（cat / dog / sun，3 题） ---------- */
await page.evaluate(() => { location.hash = '#/lesson/l1_c03'; });
await page.waitForSelector('.lesson-screen');
check('2 段短课使用 tall 大卡布局（每段可读性更好）', await page.locator('.para-card.tall').count() === 2);
await page.locator('[data-action="play-all"]').focus();
await page.keyboard.press('Enter'); // 停止可能正在播放的整篇
await page.locator('[data-action="start-quiz"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.word-builder, .letter-tiles, .tile');
await page.waitForSelector('.letter-tiles');
check('进入拼词练习 #/quiz/l1_c03', page.url().endsWith('#/quiz/l1_c03'), page.url());
await shot(page, '09-word-builder-1920');

async function tilesState() {
  return page.evaluate(() => ({
    tiles: Array.from(document.querySelectorAll('.tile')).map(t => ({ i: Number(t.dataset.tileIndex), letter: t.textContent.trim().toLowerCase(), used: t.classList.contains('used'), disabled: t.disabled })),
    slots: Array.from(document.querySelectorAll('.letter-slot')).map(s => ({ text: s.textContent.trim(), cls: s.className.replace('letter-slot', '').trim() })),
    focusTile: document.activeElement?.dataset?.tileIndex !== undefined ? Number(document.activeElement.dataset.tileIndex) : null,
    focusAction: document.activeElement?.dataset?.action || null,
    feedback: document.querySelector('.feedback') ? { cls: document.querySelector('.feedback').className, text: document.querySelector('.feedback').innerText.replace(/\s+/g, ' ').trim() } : null,
    submitDisabled: document.querySelector('[data-action="submit-word"]')?.disabled,
  }));
}
const wbPlan = [true, false, true]; // cat 对、dog 错、sun 对
for (let qi = 0; qi < 3; qi += 1) {
  const q = lessonById.get('l1_c03').quiz[qi];
  const desired = wbPlan[qi] ? q.answer : [...q.answer].reverse().join('');
  let st = await tilesState();
  check(`拼词第 ${qi + 1} 题（${q.answer}）字母瓦片已打乱且都可用`, st.tiles.length === 3 && st.tiles.every(t => !t.used && !t.disabled) && st.tiles.map(t => t.letter).sort().join('') === q.letters.slice().sort().join(''), JSON.stringify(st.tiles));
  check(`拼词第 ${qi + 1} 题初始焦点在字母瓦片`, st.focusTile !== null, JSON.stringify({ focusTile: st.focusTile, focusAction: st.focusAction }));
  if (qi === 1) {
    // 先试“删除”和“重置”
    const firstLetter = st.tiles[st.focusTile].letter;
    await page.keyboard.press('Enter');
    st = await tilesState();
    check('按 OK 选中字母后填入第 1 个槽位', st.slots[0].text.toLowerCase() === firstLetter && st.submitDisabled === true, JSON.stringify(st.slots));
    await page.locator('[data-action="delete-letter"]').click();
    st = await tilesState();
    check('“删除”撤销上一个字母', st.slots[0].text === '' && st.slots[1].text === '', JSON.stringify(st.slots));
    await page.keyboard.press('Enter');
    st = await tilesState();
    await page.locator('[data-action="clear-letters"]').click();
    st = await tilesState();
    check('“重置”清空全部已选字母', st.slots.every(s => s.text === '') && st.slots.some(s => s.cls === ''), JSON.stringify(st.slots));
    check('重置后焦点回到可用字母瓦片', st.focusTile !== null, JSON.stringify({ focusTile: st.focusTile, focusAction: st.focusAction }));
  }
  for (const ch of desired) {
    st = await tilesState();
    if (st.focusTile === null) { check(`拼词（${q.answer}）选字母时焦点在瓦片上`, false, JSON.stringify(st)); break; }
    const usedSet = new Set(st.tiles.filter(t => t.used).map(t => t.i));
    const wantIdx = st.tiles.find(t => t.letter === ch && !usedSet.has(t.i) && !t.used)?.i ?? st.tiles.find(t => t.letter === ch && !usedSet.has(t.i))?.i;
    const diff = wantIdx - st.focusTile;
    const key = diff >= 0 ? 'ArrowRight' : 'ArrowLeft';
    for (let k = 0; k < Math.abs(diff); k += 1) await page.keyboard.press(key);
    const now = await active(page);
    if (qi === 0) check('方向键在字母瓦片间移动并聚焦到目标字母', now.text.toLowerCase() === ch, JSON.stringify({ want: ch, focus: now.text, idx: now.idx }));
    await page.keyboard.press('Enter');
  }
  st = await tilesState();
  check(`拼词（${q.answer}）选满 ${q.answer.length} 个字母后焦点自动到“确认”且确认可用`, st.focusAction === 'submit-word' && st.submitDisabled === false, JSON.stringify({ focusAction: st.focusAction, submitDisabled: st.submitDisabled, slots: st.slots }));
  if (qi === 0) await shot(page, '10-word-builder-filled-1920');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.feedback');
  st = await tilesState();
  const spelled = q.answer.toUpperCase().split('').join(' · ');
  if (wbPlan[qi]) {
    check(`拼词（${q.answer}）拼对：槽位变绿 + 反馈 ${spelled}`, st.feedback.cls.includes('ok') && st.feedback.text.includes(spelled) && st.feedback.text.includes('拼对啦') && st.slots.every(s => s.cls.includes('ok')), JSON.stringify(st.feedback));
  } else {
    check(`拼词（${q.answer}）拼错：槽位变红 + 给出正确拼写 ${spelled}`, st.feedback.cls.includes('bad') && st.feedback.text.includes('正确拼写是 ' + spelled) && st.slots.every(s => s.cls.includes('bad')), JSON.stringify(st.feedback));
  }
  if (qi === 1) await shot(page, '11-word-builder-wrong-1920');
  await page.keyboard.press('Enter');
  await sleep(200);
}
await page.waitForSelector('.result-screen');
await sleep(250);
const res3 = await page.evaluate(() => ({ url: location.hash, score: document.querySelector('.result-score')?.innerText.replace(/\s+/g, ' ').trim(), starsOn: document.querySelectorAll('.result-star.on').length }));
check('拼词课完成：成绩页 答对 2 / 3', res3.url === '#/result/l1_c03' && res3.score.includes('答对 2 / 3') && res3.starsOn === 2, JSON.stringify(res3));
await shot(page, '12-result-word-1920');

// 结果页“再练一次” → 回到练习第 1 题
await page.locator('[data-action="retry-quiz"]').focus();
await page.keyboard.press('Enter');
await page.waitForSelector('.letter-tiles');
check('结果页“再练一次”重开练习', page.url().endsWith('#/quiz/l1_c03'));
// Escape 从练习返回听读页；Backspace 从听读页返回首页
await page.keyboard.press('Escape');
await page.waitForSelector('.lesson-screen');
check('练习页按 Escape 返回听读页', page.url().endsWith('#/lesson/l1_c03'), page.url());
await page.keyboard.press('Backspace');
await page.waitForSelector('.home-screen');
check('听读页按 Backspace 返回首页', page.url().endsWith('#/home'), page.url());

// 非法路由重定向
await page.evaluate(() => { location.hash = '#/lesson/not_exist'; });
await sleep(300);
check('非法课程路由被重定向回首页', page.url().endsWith('#/home'), page.url());
await page.evaluate(() => { location.hash = '#/weird/path'; });
await sleep(300);
check('未知路由被替换为首页', page.url().endsWith('#/home'), page.url());

/* ---------- 离线（Service Worker）验证 ---------- */
const swControlled = await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 10000 }).then(() => true).catch(() => false);
await sleep(600);
const swInfo = await page.evaluate(async () => {
  const keys = await caches.keys();
  const cache = await caches.open(keys.find(k => k.startsWith('starbud-en-tv-')) || 'none');
  const reqs = await cache.keys();
  return { controlled: Boolean(navigator.serviceWorker.controller), keys, count: reqs.length, hasAudio: reqs.some(r => r.url.endsWith('.mp3')), hasData: reqs.some(r => r.url.endsWith('data/lessons.json')) };
});
console.log('SW:', JSON.stringify(swInfo));
check('Service Worker 已接管页面', swInfo.controlled === true, JSON.stringify(swInfo));
check('离线缓存包含全部 118 项预缓存资源（10 个页面/数据/图标 + 108 条音频）', swInfo.count === 118 && swInfo.hasAudio && swInfo.hasData, `count=${swInfo.count}`);
await context.setOffline(true);
await page.goto(BASE + '#/home', { waitUntil: 'load' });
await page.waitForSelector('.home-screen', { timeout: 5000 }).catch(() => {});
const offline = await page.evaluate(() => ({ home: Boolean(document.querySelector('.home-screen')), cards: document.querySelectorAll('.lesson-card').length, cta: document.querySelector('.cta')?.dataset.id }));
check('断网后刷新仍能打开首页（离线可用）', offline.home && offline.cards === 20 && offline.cta === 'l1_003', JSON.stringify(offline));
await context.setOffline(false);

check('全程无外部网络请求（仅访问本地 127.0.0.1）', logs.external.length === 0, JSON.stringify(logs.external.slice(0, 5)));
check('全程无页面脚本错误/控制台 error', logs.errors.length === 0, JSON.stringify(logs.errors.slice(0, 6)));
check('全程无本地资源请求失败', logs.failed.length === 0, JSON.stringify(logs.failed.slice(0, 6)));
await shot(page, '13-home-final-1920');
await context.close();

/* ================= 1280×720 布局验证 ================= */
const v2 = await newPage({ width: 1280, height: 720 });
const p2 = v2.page;
await p2.goto(BASE, { waitUntil: 'load' });
await p2.waitForSelector('.home-screen');
await sleep(500);
const v2home = await p2.evaluate(() => {
  const stage = document.getElementById('stage');
  const r = stage.getBoundingClientRect();
  const cta = document.querySelector('.cta')?.getBoundingClientRect();
  const grid = document.querySelector('.lesson-grid')?.getBoundingClientRect();
  return { scale: getComputedStyle(stage).getPropertyValue('--stage-scale').trim(), w: Math.round(r.width), h: Math.round(r.height), scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, ctaH: Math.round(cta.height), cardFs: getComputedStyle(document.querySelector('.lesson-card .lc-title')).fontSize, gridBottom: Math.round(grid.bottom) };
});
check('1280×720 下舞台等比缩放（scale≈0.667）且无滚动溢出', Math.abs(parseFloat(v2home.scale) - (1280 / 1920)) < 0.001 && v2home.scrollW <= 1280 && v2home.scrollH <= 720, JSON.stringify(v2home));
check('1280×720 下主按钮高度 ≥ 80px（远距离可点）、课程标题字号 ≥ 20px', v2home.ctaH >= 80 && parseFloat(v2home.cardFs) >= 20, `ctaH=${v2home.ctaH} cardFs=${v2home.cardFs}`);
await shot(p2, '14-home-1280');
await p2.keyboard.press('Enter');
await p2.waitForSelector('.lesson-screen');
await sleep(300);
await shot(p2, '15-lesson-1280');
const v2lesson = await p2.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, footer: document.querySelector('.lesson-actions')?.getBoundingClientRect().bottom, paraFs: getComputedStyle(document.querySelector('.para-en')).fontSize }));
check('1280×720 听读页不溢出且操作栏在屏内', v2lesson.scrollW <= 1280 && v2lesson.scrollH <= 720 && v2lesson.footer <= 720, JSON.stringify(v2lesson));
await p2.locator('[data-action="start-quiz"]').focus();
await p2.keyboard.press('Enter');
await p2.waitForSelector('.quiz-screen');
await sleep(300);
await shot(p2, '16-quiz-1280');
const v2quiz = await p2.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, optH: Math.round(document.querySelector('.opt-card').getBoundingClientRect().height) }));
check('1280×720 练习页不溢出、选项卡高度 ≥ 200px', v2quiz.scrollW <= 1280 && v2quiz.scrollH <= 720 && v2quiz.optH >= 200, JSON.stringify(v2quiz));
check('1280×720 模式无外部请求、无脚本错误', v2.logs.external.length === 0 && v2.logs.errors.length === 0, JSON.stringify({ ext: v2.logs.external, err: v2.logs.errors }));
await v2.context.close();

/* ================= 全部完成后的复习推荐 + 损坏进度容错 ================= */
const v3 = await newPage({ width: 1920, height: 1080 });
await v3.page.goto(BASE, { waitUntil: 'load' });
await v3.page.waitForSelector('.home-screen');
await v3.page.evaluate((list) => {
  const progress = {};
  list.forEach((l, i) => {
    progress[l.id] = { completed: true, bestStars: i === 4 ? 0 : l.quizLength, total: l.quizLength, attempts: 1, completedAt: '2026-12-25T00:00:00.000Z' };
  });
  localStorage.setItem('starbud-english-tv-v1', JSON.stringify({ version: 1, progress }));
}, lessons.map(l => ({ id: l.id, quizLength: l.quiz.length })));
await v3.page.reload({ waitUntil: 'load' });
await v3.page.waitForSelector('.home-screen');
await sleep(500);
const allDone = await v3.page.evaluate(() => ({ ctaId: document.querySelector('.cta')?.dataset.id, ribbon: document.querySelector('.lesson-card.recommended .card-ribbon')?.textContent, status: document.querySelector('.lesson-card.recommended .lc-status')?.textContent, ctaText: document.querySelector('.cta')?.innerText.replace(/\s+/g, ' ').trim(), pill: document.querySelector('.brand-stats')?.innerText.replace(/\s+/g, ' ').trim() }));
check('20 课全部完成后推荐最弱的一课 l1_005 并标记“复习这一课”', allDone.ctaId === 'l1_005' && allDone.ribbon === '复习' && allDone.status.includes('复习') && allDone.ctaText.includes('复习 · 第 5 课') && allDone.pill.includes('20 / 20'), JSON.stringify(allDone));
await shot(v3.page, '17-home-all-done-1920');

// 损坏的 localStorage 不应让应用崩溃
await v3.page.evaluate(() => localStorage.setItem('starbud-english-tv-v1', '{broken json!!'));
await v3.page.reload({ waitUntil: 'load' });
await v3.page.waitForSelector('.home-screen');
await sleep(300);
const afterBroken = await v3.page.evaluate(() => ({ cards: document.querySelectorAll('.lesson-card').length, ctaId: document.querySelector('.cta')?.dataset.id, pill: document.querySelector('.brand-stats')?.innerText.replace(/\s+/g, ' ').trim() }));
check('localStorage 内容损坏时自动回退为空进度且不报错', afterBroken.cards === 20 && afterBroken.ctaId === 'l1_001' && afterBroken.pill.includes('0 / 20') && v3.logs.errors.length === 0, JSON.stringify({ afterBroken, err: v3.logs.errors }));
await v3.context.close();

await browser.close();
const failed = results.filter(r => !r.ok);
console.log(`\n==== 共 ${results.length} 项，通过 ${results.length - failed.length}，失败 ${failed.length} ====`);
if (failed.length) { failed.forEach(f => console.log('FAILED:', f.name, '::', f.detail)); process.exitCode = 1; }
