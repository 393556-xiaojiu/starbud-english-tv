/* 小九英语启蒙（原星芽英语 TV）—— 零基础英语启蒙，遥控器/方向键优先的 10 英尺界面 */
(() => {
  'use strict';

  const STORAGE_KEY = 'starbud-english-tv-v1';
  const WORD_EMOJI = { cat: '🐱', dog: '🐶', sun: '☀️' };
  /* 句子故事「看图选一选」：零基础先看中文提问 + 题面大图，选项只留英文单词 */
  const QUIZ_COLOR_ZH = { red: '红色', blue: '蓝色', green: '绿色', yellow: '黄色', white: '白色', black: '黑色', brown: '棕色', orange: '橙色', purple: '紫色' };
  function quizPromptZh(question) {
    const zh = QUIZ_COLOR_ZH[question.answer];
    if (zh) return `${zh}是哪个？`;
    return question.questionZh || question.question || '';
  }
  function imageChoiceAnswerOption(question) {
    return question.options.find(option => option.value === question.answer) || question.options[0];
  }
  const scene = document.getElementById('scene');
  const stage = document.getElementById('stage');
  const player = document.getElementById('player');
  const toastEl = document.getElementById('toast');

  const state = {
    data: null,
    progress: {},
    found: { letters: {}, words: {} },
    route: { name: 'home', id: null },
    lesson: null,
    quiz: null,
    lastResult: null,
    wquiz: null,
    lastWResult: null,
    /* v3.11.0 单词游戏屋：state.games 为持久化的各游戏最好成绩；state.game 为当前对局（含 phase: pick / play / result） */
    games: { mole: { best: 0, played: 0, correct: 0, bestCombo: 0 }, cannon: { best: 0, played: 0, correct: 0, bestCombo: 0 } },
    game: null,
    lastGameResult: null,
    wordPage: 0,
    /* v3.11.10：跳回分类页后要提示的一句话（如听过的词不足 3 个不能开小测） */
    pendingToast: '',
    autoplayLetterId: null,
    play: { mode: null, paraIndex: -1 },
    autoplayLessonId: null,
  };

  /* ---------------- 基础工具 ---------------- */
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ESC_MAP[ch]);

  /* 单词小测每轮题量：每类抽 10 题（不足 10 个词时全部出题） */
  const QUIZ_SIZE = 10;
  const quizTotal = cat => Math.min(QUIZ_SIZE, cat.words.length);
  /* 句子故事听读页（整篇 / 单句）朗读速度（v3.8.0）：放慢到 0.8 倍并保持音调，零基础孩子听得清、跟得上 */
  const STORY_RATE = 0.8;
  /* 大图表情：优先用本地图片（Twemoji SVG + 自绘 x: SVG + 水果/身体实物照片 p: 透明底 PNG，绕开电视旧内核 >128px 彩色表情空白的问题），未收录时退回原生表情字符 */
  function bigEmoji(e) {
    const map = window.STARBUD_EMOJI || {};
    const file = map[e];
    if (!file) return /^(x|p):/.test(String(e)) ? '' : esc(e);
    return `<span class="em-pic"><img class="em-img" src="icons/emoji/${encodeURIComponent(file)}" alt="" draggable="false" /><span class="em-sr">${esc(e)}</span></span>`;
  }
  const pad2 = n => String(n).padStart(2, '0');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  /* 舞台等比适配：以「视觉视口」为准（电视浏览器首屏可能临时把页面放大 / 改缩放，
     只看 innerWidth 会把舞台算大两倍、只露出中间一块）；加载后补算几次以跟上浏览器缩放稳定。 */
  function fitStage() {
    const vv = window.visualViewport;
    const w = (vv && vv.width) || window.innerWidth || 1920;
    const h = (vv && vv.height) || window.innerHeight || 1080;
    const scale = Math.min(w / 1920, h / 1080);
    stage.style.setProperty('--stage-scale', String(Math.max(0.2, scale)));
  }

  let toastTimer = 0;
  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  function hideToast() {
    clearTimeout(toastTimer);
    toastEl?.classList.remove('show');
  }

  /* ---------------- 进度存取 ---------------- */
  // 存储结构：{ version: 2, progress: { 课程进度 }, foundations: { letters: { id: {seen, seenAt} }, words: { catId: {seen:[], bestStars, attempts, total} } } }
  // 兼容旧版：只含 progress 的记录仍可读取；内容损坏时回退为空进度。
  function loadStore() {
    const empty = { progress: {}, letters: {}, words: {}, games: {} };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!parsed || typeof parsed !== 'object') return empty;

      const source = parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {};
      for (const [id, item] of Object.entries(source)) {
        if (!item || typeof item !== 'object') continue;
        empty.progress[id] = {
          completed: Boolean(item.completed),
          bestStars: Number.isFinite(Number(item.bestStars)) ? Math.max(0, Number(item.bestStars)) : 0,
          total: Number.isFinite(Number(item.total)) ? Math.max(0, Number(item.total)) : 0,
          attempts: Number.isFinite(Number(item.attempts)) ? Math.max(0, Number(item.attempts)) : 0,
          completedAt: typeof item.completedAt === 'string' ? item.completedAt : '',
        };
      }

      const found = parsed.foundations && typeof parsed.foundations === 'object' ? parsed.foundations : {};
      const rawLetters = found.letters && typeof found.letters === 'object' ? found.letters : {};
      for (const [id, item] of Object.entries(rawLetters)) {
        if (!item || typeof item !== 'object' || !item.seen) continue;
        empty.letters[id] = { seen: true, seenAt: typeof item.seenAt === 'string' ? item.seenAt : '' };
      }
      const rawWords = found.words && typeof found.words === 'object' ? found.words : {};
      for (const [catId, item] of Object.entries(rawWords)) {
        if (!item || typeof item !== 'object') continue;
        const seen = Array.isArray(item.seen) ? [...new Set(item.seen.filter(v => typeof v === 'string'))] : [];
        empty.words[catId] = {
          seen,
          bestStars: Number.isFinite(Number(item.bestStars)) ? Math.max(0, Number(item.bestStars)) : 0,
          attempts: Number.isFinite(Number(item.attempts)) ? Math.max(0, Number(item.attempts)) : 0,
          total: Number.isFinite(Number(item.total)) ? Math.max(0, Number(item.total)) : 0,
        };
      }

      /* v3.11.0 单词游戏屋成绩（mole / cannon）：最高一次答对题数、已玩局数、累计答对、最高连击；缺失或损坏时按 0 处理 */
      const rawGames = parsed.games && typeof parsed.games === 'object' ? parsed.games : {};
      for (const kind of ['mole', 'cannon']) {
        const g = rawGames[kind];
        if (!g || typeof g !== 'object') continue;
        const safe = v => (Number.isFinite(Number(v)) ? Math.min(9999, Math.max(0, Math.floor(Number(v)))) : 0);
        empty.games[kind] = { best: Math.min(10, safe(g.best)), played: safe(g.played), correct: safe(g.correct), bestCombo: safe(g.bestCombo) };
      }
      return empty;
    } catch {
      return empty;
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        progress: state.progress,
        foundations: { letters: state.found.letters, words: state.found.words },
        games: state.games,
      }));
    } catch {
      /* 电视浏览器禁用存储时，本次会话仍可继续学习 */
    }
  }

  function getStats() {
    const lessons = state.data.lessons;
    let completed = 0;
    let totalStars = 0;
    for (const lesson of lessons) {
      const item = state.progress[lesson.id];
      if (!item) continue;
      if (item.completed) completed += 1;
      totalStars += Math.min(lesson.quiz.length, item.bestStars || 0);
    }
    return { completed, totalStars, total: lessons.length };
  }

  function getRecommendedLesson() {
    const lessons = state.data.lessons;
    const next = lessons.find(lesson => !state.progress[lesson.id]?.completed);
    if (next) return next;
    return [...lessons].sort((a, b) => {
      const ra = (state.progress[a.id]?.bestStars || 0) / Math.max(1, a.quiz.length);
      const rb = (state.progress[b.id]?.bestStars || 0) / Math.max(1, b.quiz.length);
      return ra - rb;
    })[0] || lessons[0];
  }

  function findLesson(id) {
    return state.data?.lessons.find(lesson => lesson.id === id) || null;
  }

  /* ---------------- 零基础启蒙（字母 / 单词）数据工具 ---------------- */
  function findCat(id) {
    return state.data?.foundations.categories.find(cat => cat.id === id) || null;
  }
  function findLetter(id) {
    return state.data?.foundations.letters.find(letter => letter.id === id) || null;
  }
  function getWordRecord(catId, total = 0) {
    const rec = state.found.words[catId];
    return {
      seen: Array.isArray(rec?.seen) ? rec.seen : [],
      bestStars: Math.max(0, Number(rec?.bestStars) || 0),
      attempts: Math.max(0, Number(rec?.attempts) || 0),
      total: total || Math.max(0, Number(rec?.total) || 0),
    };
  }
  function getFoundationStats() {
    const f = state.data.foundations;
    const seenLetters = f.letters.filter(letter => state.found.letters[letter.id]?.seen).length;
    let seenWords = 0;
    let totalWords = 0;
    let wordStars = 0;
    for (const cat of f.categories) {
      const ids = new Set(cat.words.map(word => word.id));
      const rec = getWordRecord(cat.id, cat.words.length);
      seenWords += rec.seen.filter(id => ids.has(id)).length;
      totalWords += cat.words.length;
      wordStars += Math.min(quizTotal(cat), rec.bestStars);
    }
    return {
      seenLetters,
      totalLetters: f.letters.length,
      seenWords,
      totalWords,
      catCount: f.categories.length,
      wordStars,
      letterStars: seenLetters,
      totalStars: seenLetters + wordStars + getStats().totalStars,
    };
  }
  // 首页“从这里继续”的推荐路径：先字母 → 再常用单词（按分类顺序）→ 最后句子故事
  function getNextStep() {
    const f = state.data.foundations;
    const fs = getFoundationStats();
    if (fs.seenLetters < f.letters.length) {
      const index = f.letters.findIndex(letter => !state.found.letters[letter.id]?.seen);
      const letter = f.letters[index];
      return {
        action: 'open-letter', id: letter.id, emoji: '🔤',
        kicker: `第 1 站 · 字母乐园 · ${index + 1} / 26`,
        title: `认识字母 ${letter.upper}${letter.lower} · ${letter.word}`,
        zh: letter.wordZh,
      };
    }
    for (const cat of f.categories) {
      const rec = getWordRecord(cat.id, cat.words.length);
      const unseen = cat.words.find(word => !rec.seen.includes(word.id));
      if (unseen) {
        return {
          action: 'open-wordcat', id: cat.id, emoji: cat.emoji,
          kicker: '第 2 站 · 常用单词',
          title: `${cat.zh} ${cat.en} · ${unseen.en}`,
          zh: unseen.zh,
        };
      }
    }
    const recLesson = getRecommendedLesson();
    const lessonIndex = state.data.lessons.findIndex(lesson => lesson.id === recLesson.id);
    const recDone = Boolean(state.progress[recLesson.id]?.completed);
    return {
      action: 'open-lesson', id: recLesson.id, emoji: '📖',
      kicker: `第 3 站 · 句子故事 · ${recDone ? '复习' : '第 ' + (lessonIndex + 1) + ' 课'}`,
      title: recLesson.title,
      zh: recLesson.titleCn,
    };
  }

  /* ---------------- 音频播放 ---------------- */
  let audioToken = 0;
  let activeCancel = null;
  let sfxCtx = null;

  /* AUDIO_TRIM_BEGIN —— 自动生成：python3 scripts/build-audio-trim.py（勿手改）
   英语单词朗读音频（f_zh_* 中文释义 / f_word_* 英文单词）的首尾静音裁剪表：文件名 → [开始秒, 结束秒]。
   v3.12.1：原 mp3 自带约 0.17~0.23s 首静音 + 0.37~0.63s 尾静音，直接顺序播会让「中文 → 英文」实际停顿 1.1 秒；
   playFile() 播这些文件时跳到开始秒、播到结束秒即停，停顿只由 sayPair 的等待时间决定。 */
const AUDIO_TRIM = {
  "f_zh_ambulance.mp3": [0.165, 0.95], "f_zh_anchor.mp3": [0.165, 0.755], "f_zh_ankle.mp3": [0.16, 0.745], "f_zh_ant.mp3": [0.15, 0.725],
  "f_zh_apple.mp3": [0.17, 0.795], "f_zh_apricot.mp3": [0.17, 0.77], "f_zh_arm.mp3": [0.18, 0.84], "f_zh_artist.mp3": [0.21, 0.75],
  "f_zh_astronaut.mp3": [0.155, 0.895], "f_zh_aunt.mp3": [0.17, 0.705], "f_zh_avocado.mp3": [0.145, 0.965], "f_zh_baby.mp3": [0.17, 0.66],
  "f_zh_back.mp3": [0.17, 0.54], "f_zh_bacon.mp3": [0.165, 0.735], "f_zh_bagel.mp3": [0.165, 0.77], "f_zh_baguette.mp3": [0.225, 0.755],
  "f_zh_ball.mp3": [0.155, 0.56], "f_zh_banana.mp3": [0.18, 0.79], "f_zh_barber.mp3": [0.155, 0.95], "f_zh_bear.mp3": [0.17, 0.62],
  "f_zh_beard.mp3": [0.21, 0.775], "f_zh_bee.mp3": [0.15, 0.74], "f_zh_beige.mp3": [0.14, 0.755], "f_zh_belly.mp3": [0.165, 0.7],
  "f_zh_bento.mp3": [0.16, 0.705], "f_zh_big-truck.mp3": [0.165, 0.95], "f_zh_bike.mp3": [0.16, 0.965], "f_zh_bird.mp3": [0.19, 0.815],
  "f_zh_black.mp3": [0.195, 0.775], "f_zh_blackberry.mp3": [0.195, 0.775], "f_zh_blood.mp3": [0.175, 0.82], "f_zh_blue.mp3": [0.16, 0.78],
  "f_zh_blueberry.mp3": [0.16, 0.73], "f_zh_boat.mp3": [0.175, 0.82], "f_zh_bone.mp3": [0.165, 0.715], "f_zh_brain.mp3": [0.165, 0.735],
  "f_zh_bread.mp3": [0.145, 0.71], "f_zh_bride.mp3": [0.185, 0.815], "f_zh_bridge.mp3": [0.165, 0.795], "f_zh_brother.mp3": [0.165, 0.685],
  "f_zh_brown.mp3": [0.17, 0.775], "f_zh_bubble-tea.mp3": [0.16, 1.18], "f_zh_builder.mp3": [0.165, 1.06], "f_zh_bus-stop.mp3": [0.16, 0.915],
  "f_zh_bus.mp3": [0.165, 0.975], "f_zh_butter.mp3": [0.22, 0.765], "f_zh_butterfly.mp3": [0.21, 0.785], "f_zh_cable-car.mp3": [0.16, 0.78],
  "f_zh_cake.mp3": [0.16, 0.715], "f_zh_camel.mp3": [0.16, 0.71], "f_zh_candy.mp3": [0.16, 0.76], "f_zh_canoe.mp3": [0.165, 0.91],
  "f_zh_cantaloupe.mp3": [0.185, 0.9], "f_zh_car.mp3": [0.175, 1.01], "f_zh_cat.mp3": [0.15, 0.495], "f_zh_cheek.mp3": [0.155, 0.75],
  "f_zh_cheese.mp3": [0.155, 0.71], "f_zh_cherry.mp3": [0.17, 0.795], "f_zh_chest.mp3": [0.175, 0.6], "f_zh_chestnut.mp3": [0.16, 0.73],
  "f_zh_chicken-leg.mp3": [0.155, 0.785], "f_zh_chicken.mp3": [0.155, 0.51], "f_zh_chin.mp3": [0.18, 0.74], "f_zh_chocolate.mp3": [0.16, 0.885],
  "f_zh_cleaner.mp3": [0.16, 0.945], "f_zh_clown.mp3": [0.18, 0.825], "f_zh_coach.mp3": [0.165, 1.185], "f_zh_coconut.mp3": [0.175, 0.71],
  "f_zh_coffee.mp3": [0.185, 0.735], "f_zh_cook.mp3": [0.17, 0.8], "f_zh_cookie.mp3": [0.145, 0.795], "f_zh_cousin.mp3": [0.165, 0.74],
  "f_zh_cow.mp3": [0.15, 0.735], "f_zh_crab.mp3": [0.16, 0.765], "f_zh_crocodile.mp3": [0.175, 0.74], "f_zh_croissant.mp3": [0.145, 0.885],
  "f_zh_cruise-ship.mp3": [0.17, 0.74], "f_zh_cupcake.mp3": [0.175, 1.1], "f_zh_curry.mp3": [0.16, 0.73], "f_zh_cyan.mp3": [0.16, 0.79],
  "f_zh_dad.mp3": [0.165, 0.69], "f_zh_dancer.mp3": [0.16, 0.87], "f_zh_date.mp3": [0.175, 0.745], "f_zh_daughter.mp3": [0.14, 0.595],
  "f_zh_deer.mp3": [0.16, 0.49], "f_zh_dentist.mp3": [0.17, 0.78], "f_zh_detective.mp3": [0.17, 0.78], "f_zh_doctor.mp3": [0.165, 0.715],
  "f_zh_dog.mp3": [0.165, 0.485], "f_zh_dolphin.mp3": [0.18, 0.77], "f_zh_donut.mp3": [0.16, 0.99], "f_zh_dragon-fruit.mp3": [0.235, 0.945],
  "f_zh_driver.mp3": [0.165, 0.78], "f_zh_duck.mp3": [0.175, 0.755], "f_zh_dumpling.mp3": [0.16, 0.72], "f_zh_durian.mp3": [0.16, 0.75],
  "f_zh_eagle.mp3": [0.16, 0.705], "f_zh_ear.mp3": [0.165, 0.7], "f_zh_egg.mp3": [0.165, 0.71], "f_zh_eight.mp3": [0.165, 0.525],
  "f_zh_eighteen.mp3": [0.18, 0.76], "f_zh_elbow.mp3": [0.18, 0.82], "f_zh_elephant.mp3": [0.165, 0.75], "f_zh_eleven.mp3": [0.18, 0.795],
  "f_zh_engineer.mp3": [0.16, 0.975], "f_zh_eye.mp3": [0.16, 0.75], "f_zh_eyebrow.mp3": [0.15, 0.715], "f_zh_eyelash.mp3": [0.16, 0.76],
  "f_zh_eyelid.mp3": [0.16, 0.805], "f_zh_face.mp3": [0.155, 0.545], "f_zh_fairy.mp3": [0.175, 1.01], "f_zh_family.mp3": [0.165, 0.73],
  "f_zh_farmer.mp3": [0.15, 0.745], "f_zh_fifteen.mp3": [0.18, 0.82], "f_zh_fifty.mp3": [0.155, 0.77], "f_zh_fig.mp3": [0.165, 0.95],
  "f_zh_finger.mp3": [0.18, 0.85], "f_zh_fire-engine.mp3": [0.18, 1.015], "f_zh_firefighter.mp3": [0.175, 1.01], "f_zh_fish.mp3": [0.155, 0.475],
  "f_zh_fist.mp3": [0.155, 0.755], "f_zh_five.mp3": [0.155, 0.515], "f_zh_foot.mp3": [0.16, 0.52], "f_zh_forehead.mp3": [0.165, 0.71],
  "f_zh_forty-eight.mp3": [0.175, 0.91], "f_zh_forty-five.mp3": [0.18, 0.975], "f_zh_forty-four.mp3": [0.17, 0.99], "f_zh_forty-nine.mp3": [0.18, 0.95],
  "f_zh_forty-one.mp3": [0.17, 0.91], "f_zh_forty-seven.mp3": [0.17, 0.975], "f_zh_forty-six.mp3": [0.18, 0.92], "f_zh_forty-three.mp3": [0.17, 0.955],
  "f_zh_forty-two.mp3": [0.175, 0.91], "f_zh_forty.mp3": [0.17, 0.845], "f_zh_four.mp3": [0.16, 0.595], "f_zh_fourteen.mp3": [0.18, 0.815],
  "f_zh_fox.mp3": [0.21, 0.75], "f_zh_french-fries.mp3": [0.17, 0.81], "f_zh_friend.mp3": [0.16, 0.715], "f_zh_frog.mp3": [0.17, 0.755],
  "f_zh_fuel-pump.mp3": [0.165, 0.94], "f_zh_giraffe.mp3": [0.165, 0.97], "f_zh_goat.mp3": [0.18, 0.84], "f_zh_gold.mp3": [0.155, 0.77],
  "f_zh_grandma.mp3": [0.155, 0.705], "f_zh_grandpa.mp3": [0.165, 0.725], "f_zh_grapefruit.mp3": [0.19, 0.76], "f_zh_grapes.mp3": [0.185, 0.725],
  "f_zh_gray.mp3": [0.195, 0.76], "f_zh_green-apple.mp3": [0.16, 0.985], "f_zh_green.mp3": [0.16, 0.765], "f_zh_guava.mp3": [0.225, 0.975],
  "f_zh_hair.mp3": [0.16, 0.715], "f_zh_hamburger.mp3": [0.195, 0.905], "f_zh_hamster.mp3": [0.16, 0.825], "f_zh_hand.mp3": [0.18, 0.605],
  "f_zh_hat.mp3": [0.155, 0.715], "f_zh_head.mp3": [0.16, 0.52], "f_zh_heart.mp3": [0.195, 0.755], "f_zh_hedgehog.mp3": [0.16, 0.72],
  "f_zh_heel.mp3": [0.16, 0.89], "f_zh_helicopter.mp3": [0.17, 0.95], "f_zh_high-speed-train.mp3": [0.165, 0.795], "f_zh_hip.mp3": [0.18, 0.54],
  "f_zh_honey.mp3": [0.255, 0.765], "f_zh_horse.mp3": [0.15, 0.485], "f_zh_hot-dog.mp3": [0.18, 0.765], "f_zh_ice-cream.mp3": [0.16, 1.005],
  "f_zh_jackfruit.mp3": [0.185, 0.88], "f_zh_jeep.mp3": [0.17, 0.915], "f_zh_joint.mp3": [0.165, 0.77], "f_zh_judge.mp3": [0.225, 0.74],
  "f_zh_juice.mp3": [0.165, 0.765], "f_zh_jujube.mp3": [0.165, 0.49], "f_zh_kangaroo.mp3": [0.17, 0.8], "f_zh_kite.mp3": [0.245, 0.73],
  "f_zh_kiwi.mp3": [0.14, 0.885], "f_zh_knee.mp3": [0.185, 0.77], "f_zh_koala.mp3": [0.185, 0.69], "f_zh_kumquat.mp3": [0.155, 0.775],
  "f_zh_ladybug.mp3": [0.175, 0.815], "f_zh_leg.mp3": [0.16, 0.575], "f_zh_lemon.mp3": [0.14, 0.77], "f_zh_lion.mp3": [0.18, 0.79],
  "f_zh_lip.mp3": [0.155, 0.78], "f_zh_lollipop.mp3": [0.16, 0.925], "f_zh_longan.mp3": [0.155, 0.79], "f_zh_loquat.mp3": [0.17, 0.765],
  "f_zh_lung.mp3": [0.28, 0.565], "f_zh_lychee.mp3": [0.16, 0.75], "f_zh_mail-carrier.mp3": [0.17, 0.905], "f_zh_mango.mp3": [0.155, 0.735],
  "f_zh_mangosteen.mp3": [0.18, 0.865], "f_zh_meat.mp3": [0.175, 0.525], "f_zh_mechanic.mp3": [0.18, 0.935], "f_zh_melon.mp3": [0.16, 0.78],
  "f_zh_mermaid.mp3": [0.145, 0.89], "f_zh_milk.mp3": [0.145, 0.755], "f_zh_mom.mp3": [0.155, 0.695], "f_zh_monkey.mp3": [0.195, 0.745],
  "f_zh_monorail.mp3": [0.165, 1.15], "f_zh_moped.mp3": [0.165, 0.925], "f_zh_motorboat.mp3": [0.155, 0.805], "f_zh_motorcycle.mp3": [0.145, 0.93],
  "f_zh_mountain-train.mp3": [0.165, 1.215], "f_zh_mouse.mp3": [0.16, 0.79], "f_zh_mouth.mp3": [0.17, 0.695], "f_zh_mulberry.mp3": [0.18, 0.815],
  "f_zh_muscle.mp3": [0.165, 0.7], "f_zh_nail.mp3": [0.175, 0.73], "f_zh_neck.mp3": [0.17, 0.725], "f_zh_nectarine.mp3": [0.165, 0.76],
  "f_zh_neighbor.mp3": [0.16, 0.74], "f_zh_nine.mp3": [0.15, 0.515], "f_zh_nineteen.mp3": [0.18, 0.82], "f_zh_noodles.mp3": [0.15, 0.765],
  "f_zh_nose.mp3": [0.165, 0.725], "f_zh_nurse.mp3": [0.22, 0.79], "f_zh_octopus.mp3": [0.165, 0.755], "f_zh_olive.mp3": [0.165, 0.74],
  "f_zh_one.mp3": [0.165, 0.51], "f_zh_orange-color.mp3": [0.17, 0.795], "f_zh_orange.mp3": [0.16, 0.745], "f_zh_owl.mp3": [0.155, 0.92],
  "f_zh_palm.mp3": [0.18, 0.81], "f_zh_pancake.mp3": [0.18, 0.83], "f_zh_panda.mp3": [0.175, 0.77], "f_zh_papaya.mp3": [0.155, 0.675],
  "f_zh_parrot.mp3": [0.17, 0.75], "f_zh_passion-fruit.mp3": [0.165, 0.985], "f_zh_peach.mp3": [0.165, 0.75], "f_zh_peanut.mp3": [0.21, 0.76],
  "f_zh_pear.mp3": [0.155, 0.48], "f_zh_penguin.mp3": [0.145, 0.72], "f_zh_persimmon.mp3": [0.18, 0.78], "f_zh_pie.mp3": [0.165, 0.545],
  "f_zh_pig.mp3": [0.17, 0.53], "f_zh_pilot.mp3": [0.235, 1.01], "f_zh_pineapple.mp3": [0.17, 0.705], "f_zh_pink.mp3": [0.235, 0.775],
  "f_zh_pizza.mp3": [0.18, 0.74], "f_zh_plane.mp3": [0.25, 0.78], "f_zh_plum.mp3": [0.155, 0.71], "f_zh_police-car.mp3": [0.155, 0.77],
  "f_zh_police-officer.mp3": [0.145, 0.755], "f_zh_pomegranate.mp3": [0.175, 0.79], "f_zh_pomelo.mp3": [0.19, 0.74], "f_zh_popcorn.mp3": [0.17, 0.9],
  "f_zh_pretzel.mp3": [0.165, 1.01], "f_zh_prince.mp3": [0.165, 0.785], "f_zh_princess.mp3": [0.16, 0.765], "f_zh_pudding.mp3": [0.165, 0.69],
  "f_zh_purple.mp3": [0.16, 0.745], "f_zh_queen.mp3": [0.135, 0.65], "f_zh_rabbit.mp3": [0.16, 0.74], "f_zh_race-car.mp3": [0.18, 0.845],
  "f_zh_railway.mp3": [0.16, 0.8], "f_zh_raspberry.mp3": [0.18, 0.8], "f_zh_red.mp3": [0.195, 0.785], "f_zh_rib.mp3": [0.165, 0.765],
  "f_zh_rice-ball.mp3": [0.225, 0.81], "f_zh_rice.mp3": [0.145, 0.725], "f_zh_rickshaw.mp3": [0.18, 1.025], "f_zh_road.mp3": [0.16, 0.675],
  "f_zh_rocket.mp3": [0.22, 0.775], "f_zh_roller-skates.mp3": [0.16, 0.99], "f_zh_rooster.mp3": [0.16, 0.745], "f_zh_ropeway.mp3": [0.17, 0.765],
  "f_zh_rowboat.mp3": [0.195, 0.81], "f_zh_salad.mp3": [0.18, 0.755], "f_zh_salt.mp3": [0.16, 0.545], "f_zh_sandwich.mp3": [0.18, 0.975],
  "f_zh_santa.mp3": [0.18, 1.19], "f_zh_satellite.mp3": [0.165, 0.75], "f_zh_scientist.mp3": [0.19, 0.925], "f_zh_scooter.mp3": [0.195, 0.955],
  "f_zh_seven.mp3": [0.15, 0.57], "f_zh_seventeen.mp3": [0.18, 0.825], "f_zh_shark.mp3": [0.18, 0.825], "f_zh_sheep.mp3": [0.145, 0.76],
  "f_zh_ship.mp3": [0.155, 0.8], "f_zh_shoulder.mp3": [0.165, 0.74], "f_zh_shrimp.mp3": [0.175, 0.57], "f_zh_silver.mp3": [0.16, 0.77],
  "f_zh_singer.mp3": [0.165, 0.765], "f_zh_sister.mp3": [0.16, 0.715], "f_zh_six.mp3": [0.16, 0.525], "f_zh_sixteen.mp3": [0.18, 0.815],
  "f_zh_skateboard.mp3": [0.21, 0.765], "f_zh_skin.mp3": [0.17, 0.8], "f_zh_small-plane.mp3": [0.175, 0.97], "f_zh_snail.mp3": [0.165, 0.725],
  "f_zh_snake.mp3": [0.175, 0.625], "f_zh_soda.mp3": [0.16, 0.81], "f_zh_son.mp3": [0.17, 0.74], "f_zh_soup.mp3": [0.16, 0.495],
  "f_zh_speedboat.mp3": [0.18, 0.8], "f_zh_spider.mp3": [0.175, 0.73], "f_zh_spine.mp3": [0.155, 0.73], "f_zh_squirrel.mp3": [0.18, 0.83],
  "f_zh_starfruit.mp3": [0.16, 0.775], "f_zh_steak.mp3": [0.14, 0.735], "f_zh_steam-train.mp3": [0.165, 1.165], "f_zh_strawberry.mp3": [0.15, 0.71],
  "f_zh_student.mp3": [0.175, 0.785], "f_zh_subway.mp3": [0.165, 0.795], "f_zh_sun.mp3": [0.16, 0.755], "f_zh_superhero.mp3": [0.165, 1.135],
  "f_zh_sushi.mp3": [0.18, 0.84], "f_zh_taco.mp3": [0.16, 1.35], "f_zh_tangerine.mp3": [0.16, 0.755], "f_zh_taxi.mp3": [0.17, 0.925],
  "f_zh_tea.mp3": [0.165, 0.545], "f_zh_teacher.mp3": [0.16, 0.775], "f_zh_ten.mp3": [0.175, 0.625], "f_zh_thirteen.mp3": [0.18, 0.78],
  "f_zh_thirty-eight.mp3": [0.18, 0.935], "f_zh_thirty-five.mp3": [0.175, 0.98], "f_zh_thirty-four.mp3": [0.175, 0.975], "f_zh_thirty-nine.mp3": [0.175, 0.995],
  "f_zh_thirty-one.mp3": [0.18, 0.935], "f_zh_thirty-seven.mp3": [0.18, 0.975], "f_zh_thirty-six.mp3": [0.18, 0.92], "f_zh_thirty-three.mp3": [0.175, 0.965],
  "f_zh_thirty-two.mp3": [0.18, 0.92], "f_zh_thirty.mp3": [0.18, 0.875], "f_zh_three.mp3": [0.175, 0.59], "f_zh_throat.mp3": [0.185, 0.745],
  "f_zh_thumb.mp3": [0.145, 0.75], "f_zh_tiger.mp3": [0.16, 0.77], "f_zh_toe.mp3": [0.16, 0.78], "f_zh_tomato.mp3": [0.18, 1.015],
  "f_zh_tongue.mp3": [0.18, 0.82], "f_zh_tooth.mp3": [0.165, 0.82], "f_zh_tractor.mp3": [0.16, 0.935], "f_zh_traffic-light.mp3": [0.195, 0.875],
  "f_zh_train-station.mp3": [0.225, 0.945], "f_zh_train.mp3": [0.21, 0.79], "f_zh_tram.mp3": [0.18, 1.21], "f_zh_tree.mp3": [0.165, 0.775],
  "f_zh_truck.mp3": [0.165, 0.785], "f_zh_turtle.mp3": [0.16, 0.67], "f_zh_twelve.mp3": [0.18, 0.745], "f_zh_twenty-eight.mp3": [0.17, 0.84],
  "f_zh_twenty-five.mp3": [0.165, 0.89], "f_zh_twenty-four.mp3": [0.17, 0.9], "f_zh_twenty-nine.mp3": [0.17, 0.935], "f_zh_twenty-one.mp3": [0.17, 0.86],
  "f_zh_twenty-seven.mp3": [0.175, 0.915], "f_zh_twenty-six.mp3": [0.17, 0.91], "f_zh_twenty-three.mp3": [0.17, 0.885], "f_zh_twenty-two.mp3": [0.175, 0.835],
  "f_zh_twenty.mp3": [0.17, 0.79], "f_zh_two.mp3": [0.175, 0.54], "f_zh_ufo.mp3": [0.255, 0.815], "f_zh_umbrella.mp3": [0.16, 0.755],
  "f_zh_uncle.mp3": [0.18, 0.795], "f_zh_van.mp3": [0.18, 1.03], "f_zh_vet.mp3": [0.18, 0.81], "f_zh_waffle.mp3": [0.215, 0.975],
  "f_zh_waist.mp3": [0.175, 0.535], "f_zh_water.mp3": [0.18, 0.61], "f_zh_watermelon.mp3": [0.175, 0.75], "f_zh_wax-apple.mp3": [0.155, 0.725],
  "f_zh_whale.mp3": [0.155, 0.76], "f_zh_white.mp3": [0.165, 0.78], "f_zh_wizard.mp3": [0.155, 0.965], "f_zh_wolf.mp3": [0.155, 0.49],
  "f_zh_worker.mp3": [0.165, 0.705], "f_zh_wrist.mp3": [0.175, 0.77], "f_zh_yellow.mp3": [0.215, 0.775], "f_zh_yo-yo.mp3": [0.16, 0.97],
  "f_zh_zebra.mp3": [0.17, 0.705], "f_word_ambulance.mp3": [0.22, 1.1], "f_word_anchor.mp3": [0.215, 0.795], "f_word_ankle.mp3": [0.215, 0.79],
  "f_word_ant.mp3": [0.215, 0.655], "f_word_apple.mp3": [0.215, 0.735], "f_word_apricot.mp3": [0.205, 0.8], "f_word_arm.mp3": [0.215, 0.765],
  "f_word_artist.mp3": [0.21, 0.74], "f_word_astronaut.mp3": [0.215, 0.855], "f_word_aunt.mp3": [0.215, 0.655], "f_word_avocado.mp3": [0.215, 1.01],
  "f_word_baby.mp3": [0.235, 0.74], "f_word_back.mp3": [0.245, 0.675], "f_word_bacon.mp3": [0.22, 0.805], "f_word_bagel.mp3": [0.235, 0.76],
  "f_word_baguette.mp3": [0.215, 0.675], "f_word_ball.mp3": [0.23, 0.655], "f_word_banana.mp3": [0.225, 0.785], "f_word_barber.mp3": [0.24, 0.765],
  "f_word_bear.mp3": [0.23, 0.63], "f_word_beard.mp3": [0.24, 0.63], "f_word_bee.mp3": [0.23, 0.615], "f_word_beige.mp3": [0.235, 0.7],
  "f_word_belly.mp3": [0.235, 0.695], "f_word_bento.mp3": [0.225, 0.815], "f_word_big-truck.mp3": [0.235, 0.895], "f_word_bike.mp3": [0.235, 0.685],
  "f_word_bird.mp3": [0.225, 0.68], "f_word_black.mp3": [0.235, 0.675], "f_word_blackberry.mp3": [0.235, 0.995], "f_word_blood.mp3": [0.235, 0.69],
  "f_word_blue.mp3": [0.235, 0.665], "f_word_blueberry.mp3": [0.25, 0.995], "f_word_boat.mp3": [0.215, 0.56], "f_word_bone.mp3": [0.235, 0.755],
  "f_word_brain.mp3": [0.24, 0.755], "f_word_bread.mp3": [0.245, 0.685], "f_word_bride.mp3": [0.24, 0.735], "f_word_bridge.mp3": [0.245, 0.725],
  "f_word_brother.mp3": [0.23, 0.695], "f_word_brown.mp3": [0.25, 0.77], "f_word_bubble-tea.mp3": [0.23, 0.87], "f_word_builder.mp3": [0.23, 0.695],
  "f_word_bus-stop.mp3": [0.225, 0.805], "f_word_bus.mp3": [0.235, 0.685], "f_word_butter.mp3": [0.235, 0.64], "f_word_butterfly.mp3": [0.235, 0.945],
  "f_word_cable-car.mp3": [0.27, 1.015], "f_word_cake.mp3": [0.205, 0.625], "f_word_camel.mp3": [0.215, 0.76], "f_word_candy.mp3": [0.215, 0.77],
  "f_word_canoe.mp3": [0.21, 0.77], "f_word_cantaloupe.mp3": [0.215, 0.825], "f_word_car.mp3": [0.205, 0.625], "f_word_cat.mp3": [0.255, 0.515],
  "f_word_cheek.mp3": [0.23, 0.79], "f_word_cheese.mp3": [0.235, 0.93], "f_word_cherry.mp3": [0.235, 0.73], "f_word_chest.mp3": [0.225, 0.715],
  "f_word_chestnut.mp3": [0.235, 0.785], "f_word_chicken-leg.mp3": [0.235, 0.915], "f_word_chicken.mp3": [0.225, 0.78], "f_word_chin.mp3": [0.235, 0.7],
  "f_word_chocolate.mp3": [0.255, 0.75], "f_word_cleaner.mp3": [0.215, 0.775], "f_word_clown.mp3": [0.225, 0.735], "f_word_coach.mp3": [0.22, 0.76],
  "f_word_coconut.mp3": [0.215, 0.735], "f_word_coffee.mp3": [0.25, 0.775], "f_word_cook.mp3": [0.21, 0.66], "f_word_cookie.mp3": [0.21, 0.725],
  "f_word_cousin.mp3": [0.215, 0.775], "f_word_cow.mp3": [0.21, 0.665], "f_word_crab.mp3": [0.24, 0.635], "f_word_crocodile.mp3": [0.255, 0.93],
  "f_word_croissant.mp3": [0.22, 0.81], "f_word_cruise-ship.mp3": [0.245, 0.85], "f_word_cupcake.mp3": [0.21, 0.795], "f_word_curry.mp3": [0.23, 0.695],
  "f_word_cyan.mp3": [0.27, 0.865], "f_word_dad.mp3": [0.235, 0.645], "f_word_dancer.mp3": [0.23, 0.815], "f_word_date.mp3": [0.23, 0.495],
  "f_word_daughter.mp3": [0.215, 0.665], "f_word_deer.mp3": [0.225, 0.685], "f_word_dentist.mp3": [0.215, 0.82], "f_word_detective.mp3": [0.21, 0.825],
  "f_word_doctor.mp3": [0.225, 0.765], "f_word_dog.mp3": [0.23, 0.755], "f_word_dolphin.mp3": [0.225, 0.855], "f_word_donut.mp3": [0.225, 0.65],
  "f_word_dragon-fruit.mp3": [0.23, 1.105], "f_word_driver.mp3": [0.24, 0.81], "f_word_duck.mp3": [0.225, 0.665], "f_word_dumpling.mp3": [0.225, 0.86],
  "f_word_durian.mp3": [0.225, 0.78], "f_word_eagle.mp3": [0.205, 0.67], "f_word_ear.mp3": [0.215, 0.6], "f_word_egg.mp3": [0.225, 0.615],
  "f_word_eight.mp3": [0.22, 0.58], "f_word_eighteen.mp3": [0.205, 0.9], "f_word_elbow.mp3": [0.225, 0.76], "f_word_elephant.mp3": [0.205, 0.845],
  "f_word_eleven.mp3": [0.21, 0.88], "f_word_engineer.mp3": [0.225, 0.91], "f_word_eye.mp3": [0.23, 0.55], "f_word_eyebrow.mp3": [0.235, 0.865],
  "f_word_eyelash.mp3": [0.225, 0.87], "f_word_eyelid.mp3": [0.225, 0.675], "f_word_face.mp3": [0.31, 0.785], "f_word_fairy.mp3": [0.29, 0.755],
  "f_word_family.mp3": [0.3, 0.845], "f_word_farmer.mp3": [0.295, 0.785], "f_word_fifteen.mp3": [0.275, 0.97], "f_word_fifty.mp3": [0.3, 0.81],
  "f_word_fig.mp3": [0.31, 0.695], "f_word_finger.mp3": [0.275, 0.765], "f_word_fire-engine.mp3": [0.3, 1.135], "f_word_firefighter.mp3": [0.29, 1.03],
  "f_word_fish.mp3": [0.28, 0.815], "f_word_fist.mp3": [0.28, 0.735], "f_word_five.mp3": [0.31, 0.8], "f_word_foot.mp3": [0.275, 0.62],
  "f_word_forehead.mp3": [0.27, 0.7], "f_word_forty-eight.mp3": [0.28, 0.775], "f_word_forty-five.mp3": [0.28, 1.035], "f_word_forty-four.mp3": [0.28, 0.97],
  "f_word_forty-nine.mp3": [0.28, 1.05], "f_word_forty-one.mp3": [0.28, 0.945], "f_word_forty-seven.mp3": [0.285, 1.085], "f_word_forty-six.mp3": [0.28, 1.09],
  "f_word_forty-three.mp3": [0.285, 1.025], "f_word_forty-two.mp3": [0.28, 1.015], "f_word_forty.mp3": [0.28, 0.725], "f_word_four.mp3": [0.29, 0.705],
  "f_word_fourteen.mp3": [0.28, 0.975], "f_word_fox.mp3": [0.295, 0.79], "f_word_french-fries.mp3": [0.3, 1.175], "f_word_friend.mp3": [0.285, 0.695],
  "f_word_frog.mp3": [0.305, 0.765], "f_word_fuel-pump.mp3": [0.265, 0.835], "f_word_giraffe.mp3": [0.215, 0.65], "f_word_goat.mp3": [0.215, 0.61],
  "f_word_gold.mp3": [0.205, 0.705], "f_word_grandma.mp3": [0.255, 0.845], "f_word_grandpa.mp3": [0.25, 0.825], "f_word_grapefruit.mp3": [0.25, 0.825],
  "f_word_grapes.mp3": [0.245, 0.775], "f_word_gray.mp3": [0.245, 0.735], "f_word_green-apple.mp3": [0.225, 1.01], "f_word_green.mp3": [0.22, 0.75],
  "f_word_guava.mp3": [0.215, 0.77], "f_word_hair.mp3": [0.27, 0.595], "f_word_hamburger.mp3": [0.295, 0.97], "f_word_hamster.mp3": [0.3, 0.88],
  "f_word_hand.mp3": [0.29, 0.745], "f_word_hat.mp3": [0.27, 0.54], "f_word_head.mp3": [0.255, 0.605], "f_word_heart.mp3": [0.26, 0.665],
  "f_word_hedgehog.mp3": [0.26, 0.925], "f_word_heel.mp3": [0.295, 0.675], "f_word_helicopter.mp3": [0.275, 1.01], "f_word_high-speed-train.mp3": [0.27, 1.37],
  "f_word_hip.mp3": [0.255, 0.465], "f_word_honey.mp3": [0.305, 0.725], "f_word_horse.mp3": [0.28, 0.775], "f_word_hot-dog.mp3": [0.26, 0.985],
  "f_word_ice-cream.mp3": [0.24, 1.025], "f_word_jackfruit.mp3": [0.23, 0.8], "f_word_jeep.mp3": [0.225, 0.745], "f_word_joint.mp3": [0.22, 0.745],
  "f_word_judge.mp3": [0.26, 0.83], "f_word_juice.mp3": [0.235, 0.83], "f_word_jujube.mp3": [0.22, 0.805], "f_word_kangaroo.mp3": [0.21, 0.925],
  "f_word_kite.mp3": [0.21, 0.535], "f_word_kiwi.mp3": [0.245, 0.775], "f_word_knee.mp3": [0.215, 0.705], "f_word_koala.mp3": [0.21, 0.815],
  "f_word_kumquat.mp3": [0.215, 0.79], "f_word_ladybug.mp3": [0.21, 0.97], "f_word_leg.mp3": [0.225, 0.635], "f_word_lemon.mp3": [0.225, 0.785],
  "f_word_lion.mp3": [0.225, 0.835], "f_word_lip.mp3": [0.21, 0.49], "f_word_lollipop.mp3": [0.205, 0.905], "f_word_longan.mp3": [0.215, 0.835],
  "f_word_loquat.mp3": [0.21, 0.77], "f_word_lung.mp3": [0.22, 0.705], "f_word_lychee.mp3": [0.225, 0.85], "f_word_mail-carrier.mp3": [0.21, 1.11],
  "f_word_mango.mp3": [0.215, 0.865], "f_word_mangosteen.mp3": [0.215, 1.005], "f_word_meat.mp3": [0.215, 0.665], "f_word_mechanic.mp3": [0.215, 0.915],
  "f_word_melon.mp3": [0.215, 0.805], "f_word_mermaid.mp3": [0.215, 0.795], "f_word_milk.mp3": [0.21, 0.665], "f_word_mom.mp3": [0.21, 0.81],
  "f_word_monkey.mp3": [0.21, 0.78], "f_word_monorail.mp3": [0.215, 0.92], "f_word_moped.mp3": [0.21, 0.855], "f_word_motorboat.mp3": [0.205, 0.83],
  "f_word_motorcycle.mp3": [0.21, 1.16], "f_word_mountain-train.mp3": [0.21, 1.165], "f_word_mouse.mp3": [0.21, 0.87], "f_word_mouth.mp3": [0.21, 0.7],
  "f_word_mulberry.mp3": [0.21, 0.91], "f_word_muscle.mp3": [0.225, 0.88], "f_word_nail.mp3": [0.215, 0.725], "f_word_neck.mp3": [0.205, 0.71],
  "f_word_nectarine.mp3": [0.215, 0.945], "f_word_neighbor.mp3": [0.215, 0.815], "f_word_nine.mp3": [0.215, 0.805], "f_word_nineteen.mp3": [0.215, 1.03],
  "f_word_noodles.mp3": [0.205, 0.905], "f_word_nose.mp3": [0.225, 0.92], "f_word_nurse.mp3": [0.21, 0.775], "f_word_octopus.mp3": [0.21, 0.96],
  "f_word_olive.mp3": [0.21, 0.65], "f_word_one.mp3": [0.225, 0.68], "f_word_orange.mp3": [0.23, 0.84], "f_word_owl.mp3": [0.215, 0.74],
  "f_word_palm.mp3": [0.26, 0.855], "f_word_pancake.mp3": [0.215, 0.91], "f_word_panda.mp3": [0.255, 0.765], "f_word_papaya.mp3": [0.24, 0.85],
  "f_word_parrot.mp3": [0.265, 0.755], "f_word_passion-fruit.mp3": [0.265, 1], "f_word_peach.mp3": [0.24, 0.765], "f_word_peanut.mp3": [0.255, 0.715],
  "f_word_pear.mp3": [0.25, 0.595], "f_word_penguin.mp3": [0.245, 0.835], "f_word_persimmon.mp3": [0.225, 0.865], "f_word_pie.mp3": [0.27, 0.68],
  "f_word_pig.mp3": [0.255, 0.6], "f_word_pilot.mp3": [0.255, 0.66], "f_word_pineapple.mp3": [0.25, 0.93], "f_word_pink.mp3": [0.245, 0.655],
  "f_word_pizza.mp3": [0.215, 0.775], "f_word_plane.mp3": [0.28, 0.755], "f_word_plum.mp3": [0.27, 0.675], "f_word_police-car.mp3": [0.26, 0.98],
  "f_word_police-officer.mp3": [0.265, 1.225], "f_word_pomegranate.mp3": [0.26, 0.94], "f_word_pomelo.mp3": [0.265, 0.875], "f_word_popcorn.mp3": [0.245, 0.86],
  "f_word_pretzel.mp3": [0.25, 0.83], "f_word_prince.mp3": [0.235, 0.765], "f_word_princess.mp3": [0.24, 0.875], "f_word_pudding.mp3": [0.26, 0.72],
  "f_word_purple.mp3": [0.245, 0.775], "f_word_queen.mp3": [0.225, 0.86], "f_word_rabbit.mp3": [0.215, 0.72], "f_word_race-car.mp3": [0.205, 0.975],
  "f_word_railway.mp3": [0.215, 0.885], "f_word_raspberry.mp3": [0.2, 0.98], "f_word_red.mp3": [0.225, 0.7], "f_word_rib.mp3": [0.215, 0.615],
  "f_word_rice-ball.mp3": [0.215, 0.965], "f_word_rice.mp3": [0.21, 0.765], "f_word_rickshaw.mp3": [0.205, 0.785], "f_word_road.mp3": [0.225, 0.725],
  "f_word_rocket.mp3": [0.225, 0.74], "f_word_roller-skates.mp3": [0.2, 1.175], "f_word_rooster.mp3": [0.215, 0.88], "f_word_ropeway.mp3": [0.21, 0.845],
  "f_word_rowboat.mp3": [0.205, 0.81], "f_word_salad.mp3": [0.27, 0.765], "f_word_salt.mp3": [0.27, 0.6], "f_word_sandwich.mp3": [0.255, 0.935],
  "f_word_santa.mp3": [0.235, 0.815], "f_word_satellite.mp3": [0.27, 0.86], "f_word_scientist.mp3": [0.28, 1.01], "f_word_scooter.mp3": [0.23, 0.83],
  "f_word_seven.mp3": [0.255, 0.825], "f_word_seventeen.mp3": [0.24, 1.11], "f_word_shark.mp3": [0.245, 0.77], "f_word_sheep.mp3": [0.23, 0.765],
  "f_word_ship.mp3": [0.24, 0.58], "f_word_shoulder.mp3": [0.245, 0.785], "f_word_shrimp.mp3": [0.225, 0.63], "f_word_silver.mp3": [0.23, 0.805],
  "f_word_singer.mp3": [0.27, 0.73], "f_word_sister.mp3": [0.25, 0.805], "f_word_six.mp3": [0.24, 0.775], "f_word_sixteen.mp3": [0.235, 1],
  "f_word_skateboard.mp3": [0.23, 0.94], "f_word_skin.mp3": [0.265, 0.8], "f_word_small-plane.mp3": [0.255, 1.17], "f_word_snail.mp3": [0.25, 0.785],
  "f_word_snake.mp3": [0.235, 0.805], "f_word_soda.mp3": [0.25, 0.805], "f_word_son.mp3": [0.255, 0.785], "f_word_soup.mp3": [0.225, 0.74],
  "f_word_speedboat.mp3": [0.245, 0.91], "f_word_spider.mp3": [0.27, 0.84], "f_word_spine.mp3": [0.25, 0.945], "f_word_squirrel.mp3": [0.25, 0.945],
  "f_word_starfruit.mp3": [0.27, 0.945], "f_word_steak.mp3": [0.24, 0.695], "f_word_steam-train.mp3": [0.25, 1.225], "f_word_strawberry.mp3": [0.255, 1.04],
  "f_word_student.mp3": [0.235, 0.94], "f_word_subway.mp3": [0.295, 0.885], "f_word_sun.mp3": [0.255, 0.785], "f_word_superhero.mp3": [0.245, 1.175],
  "f_word_sushi.mp3": [0.235, 0.905], "f_word_taco.mp3": [0.275, 0.865], "f_word_tangerine.mp3": [0.235, 0.975], "f_word_taxi.mp3": [0.255, 0.825],
  "f_word_tea.mp3": [0.225, 0.625], "f_word_teacher.mp3": [0.215, 0.76], "f_word_ten.mp3": [0.22, 0.67], "f_word_thirteen.mp3": [0.24, 0.92],
  "f_word_thirty-eight.mp3": [0.255, 0.77], "f_word_thirty-five.mp3": [0.255, 1.035], "f_word_thirty-four.mp3": [0.24, 0.96], "f_word_thirty-nine.mp3": [0.255, 1.035],
  "f_word_thirty-one.mp3": [0.24, 0.95], "f_word_thirty-seven.mp3": [0.25, 1.075], "f_word_thirty-six.mp3": [0.255, 1.11], "f_word_thirty-three.mp3": [0.28, 1.05],
  "f_word_thirty-two.mp3": [0.24, 1.02], "f_word_thirty.mp3": [0.27, 0.74], "f_word_three.mp3": [0.265, 0.76], "f_word_throat.mp3": [0.29, 0.7],
  "f_word_thumb.mp3": [0.28, 0.75], "f_word_tiger.mp3": [0.27, 0.79], "f_word_toe.mp3": [0.23, 0.66], "f_word_tomato.mp3": [0.21, 0.93],
  "f_word_tongue.mp3": [0.215, 0.73], "f_word_tooth.mp3": [0.215, 0.675], "f_word_tractor.mp3": [0.27, 0.785], "f_word_traffic-light.mp3": [0.29, 1.045],
  "f_word_train-station.mp3": [0.225, 1.14], "f_word_train.mp3": [0.22, 0.775], "f_word_tram.mp3": [0.22, 0.745], "f_word_tree.mp3": [0.23, 0.695],
  "f_word_truck.mp3": [0.215, 0.675], "f_word_turtle.mp3": [0.215, 0.72], "f_word_twelve.mp3": [0.215, 0.7], "f_word_twenty-eight.mp3": [0.22, 0.8],
  "f_word_twenty-five.mp3": [0.21, 0.95], "f_word_twenty-four.mp3": [0.225, 1.02], "f_word_twenty-nine.mp3": [0.215, 1.09], "f_word_twenty-one.mp3": [0.215, 0.975],
  "f_word_twenty-seven.mp3": [0.215, 1.11], "f_word_twenty-six.mp3": [0.205, 1.095], "f_word_twenty-three.mp3": [0.24, 1.03], "f_word_twenty-two.mp3": [0.205, 1.07],
  "f_word_twenty.mp3": [0.225, 0.8], "f_word_two.mp3": [0.215, 0.675], "f_word_ufo.mp3": [0.21, 0.93], "f_word_umbrella.mp3": [0.21, 0.93],
  "f_word_uncle.mp3": [0.215, 0.745], "f_word_van.mp3": [0.225, 0.76], "f_word_vet.mp3": [0.215, 0.665], "f_word_waffle.mp3": [0.215, 0.835],
  "f_word_waist.mp3": [0.21, 0.735], "f_word_water.mp3": [0.215, 0.705], "f_word_watermelon.mp3": [0.215, 1.045], "f_word_wax-apple.mp3": [0.22, 1.125],
  "f_word_whale.mp3": [0.22, 0.725], "f_word_white.mp3": [0.215, 0.685], "f_word_wizard.mp3": [0.215, 0.72], "f_word_wolf.mp3": [0.215, 0.575],
  "f_word_worker.mp3": [0.21, 0.74], "f_word_wrist.mp3": [0.205, 0.725], "f_word_yellow.mp3": [0.22, 0.785], "f_word_yo-yo.mp3": [0.225, 0.92],
  "f_word_zebra.mp3": [0.215, 0.835]
};
/* AUDIO_TRIM_END */

  function stopHard() {
    audioToken += 1;
    if (activeCancel) {
      const cancel = activeCancel;
      activeCancel = null;
      cancel(false);
    }
    /* v3.11.10：只暂停，不再 removeAttribute('src') + load()。
       旧电视 WebView（Chrome 66）在空 src 上 load() 之后紧接着设置新 src + load() + play() 存在竞态：
       进入分类页后第一次点单词时 play() 偶发被前一次 load 打断 / 拒绝，表现为“第一次点不读，
       点别的词再回来才读”。保留媒体元素已加载的状态（只 pause）后，下次换源播放一次成功。 */
    try {
      player.pause();
    } catch { /* ignore */ }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }
  }

  function newToken() {
    stopHard();
    return ++audioToken;
  }

  function playFile(clip, token, onTime, rate = 1) {
    return new Promise(resolve => {
      if (token !== audioToken) return resolve({ ok: false, cancelled: true });
      if (!clip?.file) return resolve({ ok: false, cancelled: false });
      /* v3.12.1：f_zh_* / f_word_* 按 AUDIO_TRIM 裁掉首尾静音（从开始秒播到结束秒即算播完），
         中英文之间的停顿不再被 mp3 自带的尾静音 / 首静音拉长，只由 sayPair 的等待时间决定 */
      const trim = clip && clip.file ? AUDIO_TRIM[clip.file] : null;
      let settled = false;
      let raf = 0;
      let retryTimer = 0;
      let attempts = 0;
      const finish = ok => {
        if (settled) return;
        settled = true;
        cancelAnimationFrame(raf);
        clearTimeout(retryTimer);
        player.onended = null;
        player.onerror = null;
        player.onloadedmetadata = null;
        if (activeCancel === cancel) activeCancel = null;
        resolve({ ok, cancelled: token !== audioToken });
      };
      const cancel = () => finish(false);
      activeCancel = cancel;
      const loop = () => {
        if (settled) return;
        if (trim && player.currentTime >= trim[1]) {
          try { player.pause(); } catch { /* ignore */ }
          finish(true);
          return;
        }
        if (onTime) onTime(player.currentTime);
        raf = requestAnimationFrame(loop);
      };
      /* v3.11.10：旧电视 WebView 首次换源播放偶发 play() 被中断 / 拒绝（AbortError / NotAllowedError）：
         失败后等 120ms 重新设置音源再试一次，仍失败才交给 say() 回退系统朗读 */
      const start = () => {
        if (settled || token !== audioToken) return;
        attempts += 1;
        const retry = () => {
          if (settled || token !== audioToken) return;
          if (attempts < 2) {
            clearTimeout(retryTimer);
            retryTimer = setTimeout(start, 120);
          } else {
            finish(false);
          }
        };
        try {
          player.onended = () => finish(true);
          player.onerror = retry;
          /* v3.12.1：元数据到达后再确认一次起播位置（有的内核在 load() 前设置 currentTime 会被清零） */
          player.onloadedmetadata = () => {
            if (!trim || settled || token !== audioToken) return;
            if (Math.abs(player.currentTime - trim[0]) > 0.03) {
              try { player.currentTime = trim[0]; } catch { /* ignore */ }
            }
          };
          /* v3.8.0：按需放慢语速（句子故事 0.8 倍），保持原音调不发尖 */
          const speed = Math.max(0.5, Math.min(2, Number(rate) || 1));
          player.defaultPlaybackRate = speed;
          player.playbackRate = speed;
          if ('preservesPitch' in player) player.preservesPitch = true;
          else if ('webkitPreservesPitch' in player) player.webkitPreservesPitch = true;
          player.src = `audio/${clip.file}`;
          try { player.currentTime = 0; } catch { /* ignore */ }
          try { player.load(); } catch { /* ignore */ }
          if (trim) {
            try { player.currentTime = trim[0]; } catch { /* ignore */ }
          }
          let playResult;
          try {
            playResult = player.play();
          } catch (err) {
            playResult = Promise.reject(err);
          }
          Promise.resolve(playResult).then(() => {
            if (settled || token !== audioToken) return;
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(loop);
          }).catch(retry);
        } catch (err) {
          retry();
        }
      };
      start();
    });
  }

  function speakText(text, token, lang = 'en-US', rate = 1) {
    return new Promise(resolve => {
      if (token !== audioToken) return resolve({ ok: false, cancelled: true });
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        return resolve({ ok: false, cancelled: false });
      }
      let settled = false;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = (lang.startsWith('zh') ? 0.78 : 0.72) * Math.max(0.6, Math.min(1, Number(rate) || 1));
      utterance.pitch = 1;
      const finish = ok => {
        if (settled) return;
        settled = true;
        if (activeCancel === cancel) activeCancel = null;
        resolve({ ok, cancelled: token !== audioToken });
      };
      const cancel = () => finish(false);
      activeCancel = cancel;
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
      } catch {
        finish(false);
      }
    });
  }

  async function say(clip, text, onTime, token, lang = 'en-US', rate = 1) {
    const fileResult = await playFile(clip, token, onTime, rate);
    if (fileResult.ok || fileResult.cancelled || token !== audioToken) return fileResult;
    return speakText(text, token, lang, rate);
  }

  /* 先中文（懂意思），再英文（记发音）；repeatEn=true 时英文读两遍；句间留停顿，别催孩子。
     v3.12.1：f_zh_* / f_word_* 的首尾静音已按 AUDIO_TRIM 裁掉，这里的 260ms / 440ms 就是实际停顿
     （再加裁剪余量 0.065s：中文→英文约 0.33s，英文→英文约 0.51s；改动前实际约 1.1s / 1.04s）。 */
  async function sayPair(zhClip, zhText, enClip, enText, token, repeatEn = false) {
    const rZh = await say({ file: zhClip }, zhText, null, token, 'zh-CN');
    if (token !== audioToken || rZh.cancelled) return { ok: false, cancelled: true };
    if (!rZh.ok) return rZh;
    await wait(260);
    if (token !== audioToken) return { ok: false, cancelled: true };
    const rounds = repeatEn ? 2 : 1;
    for (let i = 0; i < rounds; i += 1) {
      if (i > 0) {
        await wait(440);
        if (token !== audioToken) return { ok: false, cancelled: true };
      }
      const rEn = await say({ file: enClip }, enText, null, token, 'en-US');
      if (token !== audioToken || rEn.cancelled) return { ok: false, cancelled: true };
      if (!rEn.ok) return rEn;
    }
    return { ok: true, cancelled: false };
  }

  function sfx(kind) {
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      sfxCtx = sfxCtx || new Ctor();
      if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      const now = sfxCtx.currentTime;
      const notes = kind === 'correct'
        ? [[660, 0, 0.12], [880, 0.1, 0.18]]
        : kind === 'complete'
          ? [[523.25, 0, 0.14], [659.25, 0.12, 0.14], [783.99, 0.24, 0.14], [1046.5, 0.36, 0.3]]
          : kind === 'tap'
            ? [[520, 0, 0.045]]
            : [[233.08, 0, 0.22], [185, 0.12, 0.22]];
      const master = kind === 'wrong' ? 0.07 : kind === 'tap' ? 0.05 : 0.12;
      for (const [freq, offset, duration] of notes) {
        const osc = sfxCtx.createOscillator();
        const gain = sfxCtx.createGain();
        osc.type = kind === 'wrong' ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(master, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
        osc.connect(gain).connect(sfxCtx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + duration + 0.03);
      }
    } catch { /* 音效失败不影响学习 */ }
  }

  /* ---------------- 答对喝彩（v3.8.0） ---------------- */
  /* 答对时从屏幕左下 / 右下两个礼花筒喷出彩纸，约 2 秒后自动移除；纯 CSS transform 动画，低开销 */
  const CHEER_COLORS = ['#FFD84D', '#FF7A6B', '#32C7A0', '#8C7BFF', '#6FD6FF', '#FF9F43', '#FF8FC7'];
  let cheerTimer = 0;
  function celebrate() {
    if (!scene) return;
    scene.querySelectorAll('.cheer-layer').forEach(node => node.remove());
    clearTimeout(cheerTimer);
    const perSide = 16;
    const burst = side => {
      let html = '';
      for (let i = 0; i < perSide; i += 1) {
        const dir = side === 'l' ? 1 : -1;
        const dx = dir * (150 + ((i * 53) % 360));
        const dy = -(280 + ((i * 71) % 300));
        const rot = dir * (180 + ((i * 97) % 540));
        const w = 12 + (i % 3) * 5;
        const h = i % 4 === 0 ? w : w * 2;
        const color = CHEER_COLORS[i % CHEER_COLORS.length];
        const delay = ((i * 3) % 7) * 0.03;
        const dur = 1.15 + ((i * 5) % 5) * 0.12;
        const mx = Math.round(dx * 0.62);
        const my = Math.round(dy);
        const ex = Math.round(dx);
        const ey = Math.round(dy + 500);
        const r1 = Math.round(rot * 0.55);
        html += `<i class="cheer-p${i % 5 === 0 ? ' round' : ''}" style="--mx:${mx}px;--my:${my}px;--ex:${ex}px;--ey:${ey}px;--r1:${r1}deg;--r2:${rot}deg;--clr:${color};--w:${w}px;--h:${h}px;--d:${delay.toFixed(2)}s;--t:${dur.toFixed(2)}s"></i>`;
      }
      return `<span class="cheer-side ${side}" aria-hidden="true">${html}</span>`;
    };
    const layer = document.createElement('div');
    layer.className = 'cheer-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = `
      <img class="cheer-popper l" src="icons/emoji/1f389.svg" alt="" draggable="false" />
      <img class="cheer-popper r" src="icons/emoji/1f389.svg" alt="" draggable="false" />
      ${burst('l')}${burst('r')}`;
    scene.appendChild(layer);
    cheerTimer = setTimeout(() => layer.remove(), 2300);
  }

  /* 句子故事练习：答对后用慢速英文把正确答案读一遍（看图选一选用 qa_<answer>.mp3，拼单词用题目自带的单词音频） */
  function playQuizAnswerAudio(question) {
    if (!question) return;
    let clip = null;
    let text = '';
    if (question.type === 'image_choice') {
      const option = imageChoiceAnswerOption(question);
      text = option.text || question.answer;
      clip = { file: `qa_${question.answer}.mp3` };
    } else if (question.type === 'word_builder') {
      text = question.answer;
      clip = question.audio || null;
    } else {
      return;
    }
    const token = newToken();
    say(clip, text, null, token, 'en-US');
  }

  /* ---------------- 首页 ---------------- */
  function renderHome() {
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.play = { mode: null, paraIndex: -1 };
    state.route = { name: 'stories', id: null };

    const lessons = state.data.lessons;
    const stats = getStats();
    const rec = getRecommendedLesson();
    const recIndex = lessons.findIndex(lesson => lesson.id === rec.id);
    const recDone = Boolean(state.progress[rec.id]?.completed);
    let kicker;
    if (stats.completed === 0) kicker = '从第 1 课开始';
    else if (recDone) kicker = `复习 · 第 ${recIndex + 1} 课`;
    else kicker = `继续学习 · 第 ${recIndex + 1} 课`;

    const cards = lessons.map((lesson, index) => {
      const item = state.progress[lesson.id];
      const done = Boolean(item?.completed);
      const isRec = lesson.id === rec.id;
      let status;
      if (isRec) status = recDone ? '▶ 复习这一课' : '▶ 从这里开始';
      else if (done) status = `✓ 已学完 · ⭐ ${Math.min(item.bestStars || 0, lesson.quiz.length)}`;
      else status = `${lesson.paragraphs.length} 句 · ${lesson.quiz.length} 题`;
      return `
        <button class="lesson-card focusable tint-${index % 5} ${done ? 'done' : ''} ${isRec ? 'recommended' : ''}"
          data-action="open-lesson" data-id="${esc(lesson.id)}"
          aria-label="第 ${index + 1} 课 ${esc(lesson.title)} ${esc(lesson.titleCn)}${done ? '，已学完' : ''}">
          ${isRec ? `<span class="card-ribbon">${recDone ? '复习' : (stats.completed === 0 ? '开始' : '继续')}</span>` : ''}
          <span class="lc-top">
            <span class="lc-num">第 ${index + 1} 课</span>
            <span class="lc-emoji" aria-hidden="true">${esc(lesson.emoji)}</span>
          </span>
          <span class="lc-title">${esc(lesson.title)}</span>
          <span class="lc-cn">${esc(lesson.titleCn)}</span>
          <span class="lc-status">${esc(status)}</span>
        </button>`;
    }).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen home-screen">
        <header class="brandbar">
          <div class="brand-left">
            <button class="back-btn focusable" data-action="home">← 首页</button>
            <div class="brand">
              <span class="brand-mark" aria-hidden="true"><img src="icons/icon-192.png" alt="" draggable="false" /></span>
              <div class="brand-text"><strong>小九英语启蒙</strong><small>XIAOJIU ENGLISH · TV</small></div>
            </div>
          </div>
          <div class="brand-stats">
            <span class="pill">⭐ <b>${stats.totalStars}</b> 颗星</span>
            <span class="pill">📚 <b>${stats.completed}</b> / ${stats.total} 课</span>
          </div>
        </header>
        <div class="home-layout">
          <section class="home-left">
            <p class="eyebrow">HELLO, LITTLE EXPLORER</p>
            <h1 class="hero-title">听一听，选一选，<br><span>英语开口并不难。</span></h1>
            <p class="hero-lead">20 节零基础启蒙课：看图、听音、跟读、闯关。<br>每天 5 分钟，和猫头鹰博士一起进步。</p>
            <div class="buddy-row">
              <div class="buddy-avatar" aria-hidden="true">🦉</div>
              <div class="buddy-bubble">你好呀！我是猫头鹰博士。用方向键选课，按 <b>OK</b> 就开始啦！</div>
            </div>
            <button class="cta focusable" data-action="open-lesson" data-id="${esc(rec.id)}" data-autofocus>
              <span class="cta-icon" aria-hidden="true">▶</span>
              <span class="cta-text">
                <small>${esc(kicker)}</small>
                <strong>${esc(rec.title)} <em>${esc(rec.titleCn)}</em></strong>
              </span>
              <span class="cta-arrow" aria-hidden="true">→</span>
            </button>
            <div class="stat-row">
              <div class="stat"><small>已学完</small><strong>${stats.completed}<em> / ${stats.total} 课</em></strong></div>
              <div class="stat"><small>收集星星</small><strong>⭐ ${stats.totalStars}<em> 颗</em></strong></div>
            </div>
            <p class="attrib">课程与配音来自开源项目 Magic English Buddy（CC BY-NC-SA 4.0，仅限非商业使用）</p>
          </section>
          <section class="map-panel" aria-label="课程地图">
            <div class="map-head">
              <div><h2>课程地图</h2><p>L1 萌芽之森 · 零基础启蒙</p></div>
              <span class="map-count">共 ${lessons.length} 课</span>
            </div>
            <div class="lesson-grid">${cards}</div>
          </section>
        </div>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------------- 听读页 ---------------- */
  function paragraphInner(paragraph) {
    const words = paragraph.audio?.words;
    if (Array.isArray(words) && words.length) {
      return words.map((word, index) => `<span class="w" data-i="${index}">${esc(word.word)}</span>`).join(' ');
    }
    return esc(paragraph.text);
  }

  function renderLesson(lessonId, opts = {}) {
    stopHard();
    scene.classList.remove('hide-zh');
    const lesson = findLesson(lessonId);
    if (!lesson) { location.hash = '#/home'; return; }
    const index = state.data.lessons.findIndex(item => item.id === lesson.id);
    state.lesson = lesson;
    state.quiz = null;
    state.route = { name: 'lesson', id: lesson.id };
    state.play = { mode: null, paraIndex: -1 };

    const paras = lesson.paragraphs;
    const dense = paras.length > 4;
    const layout = dense ? 'cols-3 dense' : 'cols-2';
    const best = Math.min(state.progress[lesson.id]?.bestStars || 0, lesson.quiz.length);
    const paraHtml = paras.map((paragraph, i) => `
      <button class="para-card focusable ${paras.length <= 2 ? 'tall' : ''}" data-action="play-para" data-index="${i}"
        data-para-card="${i}" aria-label="播放第 ${i + 1} 句：${esc(paragraph.text)}">
        <span class="para-top">
          <span class="para-no">${pad2(i + 1)}</span>
          <span class="para-play"><i aria-hidden="true">🔊</i> 听这句</span>
        </span>
        <span class="para-en" lang="en">${paragraphInner(paragraph)}</span>
        <span class="para-zh">${esc(paragraph.translation)}</span>
      </button>`).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen lesson-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="home">← 课程地图</button>
          <div class="lesson-title">
            <span class="chip">第 ${index + 1} 课 · 听读</span>
            <h1>${esc(lesson.title)} <em>${esc(lesson.titleCn)}</em></h1>
          </div>
          <div class="top-pills">
            <span class="pill">⭐ 最佳 ${best} / ${lesson.quiz.length}</span>
            <span class="pill ghost">听一听 · 慢速跟读</span>
          </div>
        </header>
        <main class="lesson-main">
          <div class="para-grid ${layout}">${paraHtml}</div>
        </main>
        <footer class="lesson-actions">
          <div class="lesson-tip">按 <b>OK</b> 听这一句（慢速），跟着读一读</div>
          <button class="btn btn-primary focusable" data-action="play-all" data-autofocus>▶ 播放整篇</button>
          <button class="btn btn-ghost focusable" data-action="toggle-zh">中 / EN 隐藏中文</button>
          <button class="btn btn-accent focusable" data-action="start-quiz">开始练习 →</button>
        </footer>
      </div>`;

    focusBySelector('[data-autofocus]');
    if (opts.autoplay) {
      playLesson(paras.map((_, i) => i), 'all');
    }
  }

  function syncPlayUI() {
    const btn = scene.querySelector('[data-action="play-all"]');
    if (!btn) return;
    const playingAll = state.play.mode === 'all';
    btn.innerHTML = playingAll ? '⏹ 停止播放' : '▶ 播放整篇';
    btn.classList.toggle('is-playing', playingAll);
  }

  function clearPlayingClasses() {
    scene.querySelectorAll('.para-card.playing').forEach(card => card.classList.remove('playing'));
    scene.querySelectorAll('.w.active').forEach(word => word.classList.remove('active'));
  }

  function highlightWord(paraIndex, time) {
    const card = scene.querySelector(`[data-para-card="${paraIndex}"]`);
    if (!card) return;
    const words = state.lesson?.paragraphs?.[paraIndex]?.audio?.words || [];
    let activeIndex = -1;
    for (const word of words) {
      if (time >= word.start && time < word.end) { activeIndex = word.index; break; }
    }
    const current = card.querySelector('.w.active');
    if (current && Number(current.dataset.i) === activeIndex) return;
    card.querySelectorAll('.w.active').forEach(word => word.classList.remove('active'));
    if (activeIndex >= 0) card.querySelector(`.w[data-i="${activeIndex}"]`)?.classList.add('active');
  }

  async function playLesson(indices, mode) {
    if (!indices.length) return;
    const token = newToken();
    state.play = { mode, paraIndex: -1 };
    syncPlayUI();
    let playedAny = false;

    for (const idx of indices) {
      if (token !== audioToken) return;
      const paragraph = state.lesson?.paragraphs?.[idx];
      if (!paragraph) break;
      state.play.paraIndex = idx;
      scene.querySelectorAll('.para-card.playing').forEach(card => card.classList.remove('playing'));
      scene.querySelectorAll('.w.active').forEach(word => word.classList.remove('active'));
      scene.querySelector(`[data-para-card="${idx}"]`)?.classList.add('playing');
      const result = await say(paragraph.audio, paragraph.text, time => highlightWord(idx, time), token, 'en-US', STORY_RATE);
      if (token !== audioToken) return;
      if (!result.ok) break;
      playedAny = true;
      await wait(180);
      if (token !== audioToken) return;
    }

    if (token !== audioToken) return;
    clearPlayingClasses();
    state.play = { mode: null, paraIndex: -1 };
    syncPlayUI();
    if (!playedAny) {
      showToast('电视浏览器暂时无法播放声音，请检查音量或换用 Chrome / Edge 浏览器');
      return;
    }
    if (mode === 'all' && state.route.name === 'lesson') {
      focusBySelector('[data-action="start-quiz"]');
    }
  }

  function togglePlayAll() {
    if (state.play.mode === 'all') {
      stopHard();
      clearPlayingClasses();
      state.play = { mode: null, paraIndex: -1 };
      syncPlayUI();
      focusBySelector('[data-action="play-all"]');
      return;
    }
    const indices = state.lesson.paragraphs.map((_, i) => i);
    playLesson(indices, 'all');
  }

  function toggleTranslation(button) {
    const hidden = scene.classList.toggle('hide-zh');
    button.innerHTML = hidden ? '中 / EN 显示中文' : '中 / EN 隐藏中文';
    showToast(hidden ? '已隐藏中文，试着只听英语吧' : '已显示中文');
  }

  /* ---------------- 练习 ---------------- */
  function shuffledLetters(letters, answer) {
    const order = [...letters];
    if (order.length < 2) return order;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order.join('') !== answer) break;
    }
    return order;
  }

  function makeQuiz(lesson) {
    const quiz = {
      lessonId: lesson.id,
      index: 0,
      answers: [],
      feedback: null,
      built: [],
      order: null,
    };
    prepareQuestion(quiz, lesson);
    return quiz;
  }

  function prepareQuestion(quiz, lesson) {
    const question = lesson.quiz[quiz.index];
    quiz.feedback = null;
    quiz.built = [];
    quiz.order = question.type === 'word_builder'
      ? shuffledLetters(question.letters, question.answer)
      : null;
  }

  function quizFeedbackText(question, feedback) {
    if (question.type === 'image_choice') {
      const correctOption = question.options.find(option => option.value === question.answer);
      const label = correctOption ? correctOption.text : question.answer;
      return feedback.correct ? `+1 ⭐ · 正确答案：${label}` : `正确答案是「${label}」`;
    }
    const spelled = question.answer.toUpperCase().split('').join(' · ');
    return feedback.correct ? `${spelled}，拼对啦！+1 ⭐` : `正确拼写是 ${spelled}`;
  }

  function quizScreenHtml(lesson, quiz, opts = {}) {
    const total = lesson.quiz.length;
    const index = quiz.index;
    const question = lesson.quiz[index];
    const fb = quiz.feedback;
    const isImage = question.type === 'image_choice';
    const isLast = index === total - 1;
    const lessonIndex = state.data.lessons.findIndex(item => item.id === lesson.id);
    const dots = lesson.quiz.map((_, i) => {
      const answered = quiz.answers[i];
      const cls = i === index ? 'active' : answered?.correct ? 'ok' : answered ? 'bad' : '';
      return `<span class="qp-dot ${cls}"></span>`;
    }).join('');

    let head = '';
    let body = '';
    if (isImage) {
      const answerOption = imageChoiceAnswerOption(question);
      head = `
        <span class="quiz-type">👀 看图选一选</span>
        <div class="quiz-prompt">
          <span class="quiz-pic" aria-hidden="true">${bigEmoji(answerOption.image)}</span>
          <h1 class="quiz-q">${esc(quizPromptZh(question))}</h1>
        </div>
        <button class="listen-btn focusable" data-action="replay-question">🔊 再听一遍</button>`;
      body = `
        <div class="options-grid text-only">
          ${question.options.map((option, i) => {
            let cls = '';
            let badge = '';
            if (fb) {
              if (option.value === question.answer) { cls = 'correct'; badge = '<span class="opt-badge ok">✓</span>'; }
              else if (option.value === fb.given) { cls = 'wrong'; badge = '<span class="opt-badge bad">×</span>'; }
              else cls = 'dim';
            }
            return `
              <button class="opt-card focusable ${cls}" data-action="quiz-answer" data-value="${esc(option.value)}"
                data-option-index="${i}" ${fb ? 'disabled' : ''} aria-label="${esc(option.text)}">
                ${badge}
                <span class="opt-text" lang="en">${esc(option.text)}</span>
              </button>`;
          }).join('')}
        </div>`;
    } else {
      const used = new Set(quiz.built.map(item => item.tileIndex));
      const slots = question.answer.split('').map((_, i) => {
        const item = quiz.built[i];
        let cls = item ? 'filled' : '';
        if (fb) cls += fb.correct ? ' ok' : ' bad';
        return `<span class="letter-slot ${cls}">${item ? esc(item.letter.toUpperCase()) : ''}</span>`;
      }).join('');
      head = `
        <span class="quiz-type">🧩 拼一拼单词</span>
        <h1 class="quiz-q">拼出单词：${esc(question.questionZh)}</h1>
        <div class="wb-hint-row">
          <span class="wb-emoji" aria-hidden="true">${WORD_EMOJI[question.answer] || '🔤'}</span>
          <button class="listen-btn focusable" data-action="replay-question">🔊 听一听要拼的单词</button>
        </div>`;
      body = `
        <div class="wb-area">
          <div class="letter-slots" aria-label="已选择的字母">${slots}</div>
          <div class="letter-tiles">
            ${quiz.order.map((letter, ti) => `
              <button class="tile focusable ${used.has(ti) ? 'used' : ''}" data-action="tile" data-tile-index="${ti}"
                ${used.has(ti) || fb ? 'disabled' : ''} aria-label="字母 ${esc(letter.toUpperCase())}">${esc(letter.toUpperCase())}</button>`).join('')}
          </div>
          <div class="wb-actions">
            <button class="btn btn-ghost focusable" data-action="delete-letter" ${quiz.built.length === 0 || fb ? 'disabled' : ''}>⌫ 删除</button>
            <button class="btn btn-ghost focusable" data-action="clear-letters" ${quiz.built.length === 0 || fb ? 'disabled' : ''}>🔄 重置</button>
            <button class="btn btn-accent focusable" data-action="submit-word" ${quiz.built.length !== question.answer.length || fb ? 'disabled' : ''}>✓ 确认</button>
          </div>
        </div>`;
    }

    const footer = fb
      ? `
        <div class="feedback ${fb.correct ? 'ok' : 'bad'}" role="status">
          <span class="fb-icon" aria-hidden="true">${fb.correct ? '🎉' : '💪'}</span>
          <div class="fb-text">
            <strong>${fb.correct ? '太棒了，答对啦！' : '没关系，记住它就赚到啦！'}</strong>
            <span>${esc(quizFeedbackText(question, fb))}</span>
          </div>
          <button class="btn next-btn focusable" data-action="next-question" data-autofocus>${isLast ? '看看成绩 →' : '下一题 →'}</button>
        </div>`
      : `<div class="quiz-tip">${isImage ? '按方向键选一个答案，按 <b>OK</b> 确认' : '按 <b>OK</b> 选字母，选好后按「确认」'}</div>`;

    return `
      <div class="screen quiz-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="back-to-lesson">← 回去听读</button>
          <div class="quiz-progress">
            <span class="chip">第 ${lessonIndex + 1} 课 · 练习</span>
            <div class="qp-dots">${dots}</div>
            <span class="qp-count">第 ${index + 1} / ${total} 题</span>
          </div>
          <div class="top-pills"><span class="pill">🌟 答对 <b>${quiz.answers.filter(a => a.correct).length}</b> 题</span></div>
        </header>
        <main class="quiz-main ${isImage ? 'is-image' : 'is-word'}">
          <div class="quiz-head">${head}</div>
          ${body}
        </main>
        <footer class="quiz-footer">${footer}</footer>
      </div>`;
  }

  function renderQuiz(opts = {}) {
    if (!state.quiz || !state.lesson) return;
    state.route = { name: 'quiz', id: state.quiz.lessonId };
    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = quizScreenHtml(state.lesson, state.quiz, opts);
    const question = state.lesson.quiz[state.quiz.index];
    if (state.quiz.feedback) {
      focusBySelector('[data-action="next-question"]');
    } else if (question.type === 'word_builder') {
      if (opts.focusSel) focusBySelector(opts.focusSel);
      else focusTileOrSubmit();
    } else {
      focusBySelector('[data-option-index="0"]');
      if (opts.autoplay) playQuizPrompt();
    }
  }

  function focusTileOrSubmit() {
    const firstTile = scene.querySelector('.tile:not([disabled])');
    if (firstTile) { focusEl(firstTile); return; }
    const submit = scene.querySelector('[data-action="submit-word"]:not([disabled])');
    if (submit) focusEl(submit);
    else focusBySelector('[data-action="next-question"]');
  }

  function playQuizPrompt() {
    const lesson = state.lesson;
    const quiz = state.quiz;
    if (!lesson || !quiz) return;
    const question = lesson.quiz[quiz.index];
    const isImage = question.type === 'image_choice';
    const zhMap = state.data?.quizZh || {};
    const zhEntry = isImage ? zhMap[question.id] : null;
    const zhText = isImage ? (zhEntry?.text || quizPromptZh(question)) : '';
    const clip = isImage ? (zhEntry?.file ? { file: zhEntry.file } : null) : question.audio;
    const text = isImage ? zhText : (question.type === 'word_builder' ? question.answer : question.question);
    const token = newToken();
    say(clip, text, null, token, isImage ? 'zh-CN' : 'en-US').then(result => {
      if (token === audioToken && !result.ok) {
        showToast('电视浏览器暂时无法播放声音，请检查音量');
      }
    });
  }

  function commitAnswer(given, correct) {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback) return;
    quiz.feedback = { correct, given };
    quiz.answers.push({ correct });
    stopHard();
    sfx(correct ? 'correct' : 'wrong');
    renderQuiz();
    if (correct) {
      celebrate();
      playQuizAnswerAudio(state.lesson?.quiz[quiz.index]);
    }
  }

  function answerChoice(value) {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback) return;
    const question = state.lesson.quiz[quiz.index];
    if (question.type !== 'image_choice') return;
    commitAnswer(value, value === question.answer);
  }

  function pickTile(tileIndex) {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback) return;
    const question = state.lesson.quiz[quiz.index];
    if (question.type !== 'word_builder') return;
    if (quiz.built.some(item => item.tileIndex === tileIndex)) return;
    quiz.built.push({ tileIndex, letter: quiz.order[tileIndex] });
    sfx('tap');
    if (quiz.built.length === question.answer.length) {
      renderQuiz({ focusSel: '[data-action="submit-word"]' });
    } else {
      const used = new Set(quiz.built.map(item => item.tileIndex));
      const nextIndex = quiz.order.findIndex((_, i) => !used.has(i));
      renderQuiz({ focusSel: nextIndex >= 0 ? `[data-tile-index="${nextIndex}"]` : '[data-action="submit-word"]' });
    }
  }

  function deleteLetter() {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback || quiz.built.length === 0) return;
    const removed = quiz.built.pop();
    renderQuiz({ focusSel: `[data-tile-index="${removed.tileIndex}"]` });
  }

  function clearLetters() {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback || quiz.built.length === 0) return;
    quiz.built = [];
    renderQuiz();
  }

  function submitWord() {
    const quiz = state.quiz;
    if (!quiz || quiz.feedback) return;
    const question = state.lesson.quiz[quiz.index];
    if (question.type !== 'word_builder') return;
    if (quiz.built.length !== question.answer.length) return;
    const given = quiz.built.map(item => item.letter).join('');
    commitAnswer(given, given.toLowerCase() === question.answer.toLowerCase());
  }

  function nextQuestion() {
    const quiz = state.quiz;
    if (!quiz || !quiz.feedback) return;
    const lesson = state.lesson;
    if (quiz.index + 1 >= lesson.quiz.length) { finishQuiz(); return; }
    quiz.index += 1;
    prepareQuestion(quiz, lesson);
    renderQuiz({ autoplay: true });
  }

  function finishQuiz() {
    const lesson = state.lesson;
    const quiz = state.quiz;
    if (!lesson || !quiz) return;
    const total = lesson.quiz.length;
    const correct = quiz.answers.filter(answer => answer.correct).length;
    const prev = state.progress[lesson.id];
    const prevBest = Math.min(total, prev?.bestStars || 0);
    const bestStars = Math.max(prevBest, correct);
    const isNewBest = correct > prevBest;
    state.progress[lesson.id] = {
      completed: true,
      bestStars,
      total,
      attempts: (prev?.attempts || 0) + 1,
      completedAt: new Date().toISOString(),
    };
    saveProgress();
    state.lastResult = { lessonId: lesson.id, correct, total, stars: correct, bestStars, isNewBest };
    sfx('complete');
    location.hash = `#/result/${lesson.id}`;
  }

  function backToLesson() {
    const quiz = state.quiz;
    location.hash = quiz ? `#/lesson/${quiz.lessonId}` : '#/home';
  }

  /* ---------------- 成绩页 ---------------- */
  function renderResult(lessonId) {
    stopHard();
    scene.classList.remove('hide-zh');
    const lesson = findLesson(lessonId);
    if (!lesson) { location.hash = '#/home'; return; }
    const lessons = state.data.lessons;
    const lessonIndex = lessons.findIndex(item => item.id === lessonId);
    const nextLesson = lessons[lessonIndex + 1] || null;
    let result = state.lastResult && state.lastResult.lessonId === lessonId ? state.lastResult : null;
    if (!result) {
      const saved = state.progress[lessonId];
      const stars = Math.min(lesson.quiz.length, saved?.bestStars || 0);
      result = { lessonId, correct: stars, total: lesson.quiz.length, stars, bestStars: stars, isNewBest: false, replay: true };
    }
    state.lesson = lesson;
    state.quiz = null;
    state.route = { name: 'result', id: lessonId };

    const starsHtml = Array.from({ length: result.total }, (_, i) =>
      `<span class="result-star ${i < result.stars ? 'on' : ''}">★</span>`).join('');
    const confettiColors = ['#FFD84D', '#FF7A6B', '#32C7A0', '#8C7BFF', '#6FD6FF', '#FF9F43'];
    const confetti = Array.from({ length: 26 }, (_, i) => {
      const left = (i * 37 + 13) % 100;
      const delay = ((i * 17) % 20) / 10;
      const duration = 2.4 + ((i * 7) % 16) / 10;
      const color = confettiColors[i % confettiColors.length];
      const size = 12 + (i % 4) * 5;
      return `<i style="left:${left}%;background:${color};width:${size}px;height:${size * (i % 2 ? 1 : 2)}px;animation-delay:${delay}s;animation-duration:${duration}s"></i>`;
    }).join('');

    const heading = result.correct === 0 ? '完成啦，再听一遍会更棒！' : '太棒了，闯关成功！';
    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen result-screen">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div class="result-card">
          <div class="result-mascot" aria-hidden="true">🦉</div>
          <p class="eyebrow">LESSON COMPLETE · 第 ${lessonIndex + 1} 课</p>
          <h1 class="result-title">${heading}</h1>
          <p class="result-sub">${esc(lesson.title)} <em>${esc(lesson.titleCn)}</em></p>
          <div class="result-stars" aria-label="答对 ${result.stars} 题，共 ${result.total} 题">${starsHtml}</div>
          <p class="result-score">答对 <b>${result.correct}</b> / ${result.total} 题${result.isNewBest && result.correct > 0 ? ' · 新纪录！' : ''}</p>
          <div class="result-actions">
            ${nextLesson
              ? `<button class="btn btn-primary focusable" data-action="open-lesson" data-id="${esc(nextLesson.id)}" data-autofocus>下一课：${esc(nextLesson.title)} →</button>`
              : `<button class="btn btn-primary focusable" data-action="home" data-autofocus>20 课全部完成，回课程地图 →</button>`}
            <button class="btn btn-ghost focusable" data-action="retry-quiz" data-id="${esc(lesson.id)}">🔄 再练一次</button>
            <button class="btn btn-ghost focusable" data-action="home">🏠 课程地图</button>
          </div>
          <p class="result-next">${nextLesson
            ? `下一课：第 ${lessonIndex + 2} 课 · ${esc(nextLesson.title)} ${esc(nextLesson.titleCn)}`
            : 'L1 萌芽之森全部学完，给你一个大大的赞！'}</p>
        </div>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------------- 首页：四个学习章节（v3.9.0 起加入数学乐园） ---------------- */
  function renderLobby() {
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.play = { mode: null, paraIndex: -1 };
    state.route = { name: 'home', id: null };

    const fs = getFoundationStats();
    const st = getStats();
    const step = getNextStep();
    const pct = (a, b) => Math.round((a / Math.max(1, b)) * 100);

    /* v3.9.0 数学乐园（math/ 子页面）：读取同一份本机存档里的累计答对与星星 */
    let mathInfo = { stars: 0, correct: 0 };
    try {
      const rawMath = localStorage.getItem('xiaojiu-math-v1');
      const parsedMath = rawMath && JSON.parse(rawMath);
      if (parsedMath) {
        mathInfo.stars = Number(parsedMath.stars) || 0;
        if (parsedMath.correct && typeof parsedMath.correct === 'object') {
          mathInfo.correct = Object.keys(parsedMath.correct).reduce((sum, k) => sum + (Number(parsedMath.correct[k]) || 0), 0);
        }
      }
    } catch (err) {}

    const chapters = [
      {
        cls: 'ch-letters', action: 'goto-letters', emoji: '🔤', anim: 'float',
        kicker: '第 1 站 · 零基础', name: '字母乐园', sub: 'A–Z · 26 个字母',
        desc: '听字母发音，看动画例词，一个字母一个小伙伴',
        value: pct(fs.seenLetters, fs.totalLetters), count: `已认识 ${fs.seenLetters} / ${fs.totalLetters}`,
        foot: fs.seenLetters === fs.totalLetters ? '全部认识啦 · 去复习 →' : '去认识字母 →',
      },
      {
        cls: 'ch-words', action: 'goto-words', emoji: '🐻', anim: 'sway',
        kicker: '第 2 站 · 看图听音', name: '常用单词', sub: `${fs.catCount} 类 · ${fs.totalWords} 个单词`,
        desc: '动物、水果、颜色、交通…大图动画 + 先中文后英文 + 听一听选图片',
        value: pct(fs.seenWords, fs.totalWords), count: `已听 ${fs.seenWords} / ${fs.totalWords}`,
        foot: fs.wordStars > 0 ? `小测 ⭐ ${fs.wordStars} · 去听单词 →` : '去听单词 →',
      },
      {
        cls: 'ch-stories', action: 'goto-stories', emoji: '📖', anim: 'bounce',
        kicker: '第 3 站 · 进阶挑战', name: '句子故事', sub: '20 节 · L1 萌芽之森',
        desc: '听整篇、跟读、看图选答案、拼单词，学会句子',
        value: pct(st.completed, st.total), count: `已学完 ${st.completed} / ${st.total} 课`,
        foot: '去听故事 →',
      },
      {
        cls: 'ch-math', action: 'goto-math', emoji: '🔢', anim: 'float',
        kicker: '第 4 站 · 动脑筋', name: '数学乐园', sub: '10 个游戏 · 一年级数学',
        desc: '凑十法、数一数、立体图形、找规律，600+ 道题随机出',
        value: Math.min(100, pct(mathInfo.correct, 600)), count: `累计答对 ${mathInfo.correct} 题 · ⭐ ${mathInfo.stars}`,
        foot: '去玩数学 →',
      },
    ];
    const cards = chapters.map(ch => `
      <button class="chapter-card focusable ${ch.cls}" data-action="${ch.action}" aria-label="${esc(ch.kicker)} ${esc(ch.name)} ${esc(ch.count)}">
        <span class="ch-top">
          <span class="ch-kicker">${esc(ch.kicker)}</span>
          <span class="ch-emoji anim-${ch.anim}" aria-hidden="true">${ch.emoji}</span>
        </span>
        <span class="ch-name">${esc(ch.name)}</span>
        <span class="ch-en">${esc(ch.sub)}</span>
        <span class="ch-desc">${esc(ch.desc)}</span>
        <span class="ch-progress">
          <span class="ch-bar"><i style="width:${ch.value}%"></i></span>
          <span class="ch-count">${esc(ch.count)}</span>
        </span>
        <span class="ch-foot">${esc(ch.foot)}</span>
      </button>`).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen lobby-screen">
        <header class="brandbar">
          <div class="brand">
            <span class="brand-mark" aria-hidden="true"><img src="icons/icon-192.png" alt="" draggable="false" /></span>
            <div class="brand-text"><strong>小九英语启蒙</strong><small>XIAOJIU ENGLISH · TV</small></div>
          </div>
          <div class="brand-stats">
            <span class="pill">⭐ <b>${fs.totalStars}</b> 颗星</span>
            <span class="pill">🔤 <b>${fs.seenLetters}</b> / ${fs.totalLetters} 字母</span>
            <span class="pill">🐻 <b>${fs.seenWords}</b> / ${fs.totalWords} 单词</span>
          </div>
        </header>
        <div class="home-layout">
          <section class="home-left">
            <p class="eyebrow">HELLO, LITTLE EXPLORER</p>
            <h1 class="hero-title">先认字母，<br><span>再学单词。</span></h1>
            <p class="hero-lead">零基础也不怕：26 个字母配动画例词，${fs.totalWords} 个常用单词看图听音，学会后再听句子故事。每天 5 分钟，一步一步来。</p>
            <div class="buddy-row">
              <div class="buddy-avatar" aria-hidden="true">🦉</div>
              <div class="buddy-bubble">你好呀！我是猫头鹰博士。按 <b>OK</b> 从字母开始，不着急，慢慢来！</div>
            </div>
            <button class="cta focusable" data-action="${step.action}" data-id="${esc(step.id)}" data-autofocus>
              <span class="cta-icon" aria-hidden="true">▶</span>
              <span class="cta-text">
                <small>${esc(step.kicker)}</small>
                <strong>${esc(step.title)} <em>${esc(step.zh)}</em></strong>
              </span>
              <span class="cta-arrow" aria-hidden="true">→</span>
            </button>
            <button class="games-entry focusable" data-action="goto-games" aria-label="单词游戏屋：单词打地鼠、单词大炮打气球">
              <span class="ge-icon" aria-hidden="true">🎮</span>
              <span class="ge-text">
                <strong>单词游戏屋</strong>
                <small>🔨 打地鼠 · 🎈 大炮打气球 · 听音选词</small>
              </span>
              <span class="ge-arrow" aria-hidden="true">→</span>
            </button>
            <div class="stat-row three">
              <div class="stat"><small>认识字母</small><strong>${fs.seenLetters}<em> / ${fs.totalLetters}</em></strong></div>
              <div class="stat"><small>听过单词</small><strong>${fs.seenWords}<em> / ${fs.totalWords}</em></strong></div>
              <div class="stat"><small>句子故事</small><strong>${st.completed}<em> / ${st.total}</em></strong></div>
            </div>
            <p class="attrib">字母与单词为本项目自编；句子故事与配音来自 Magic English Buddy（CC BY-NC-SA 4.0，仅限非商业）</p>
          </section>
          <section class="chapter-panel" aria-label="学习路线">
            <div class="chapter-head">
              <div><h2>今天想学什么？</h2><p>学习路线：字母 → 单词 → 句子 → 数学，一步一步来</p></div>
              <span class="map-count">${chapters.length} 个章节</span>
            </div>
            <div class="chapter-grid">${cards}</div>
          </section>
        </div>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------------- 第 1 站：字母乐园 ---------------- */
  function renderLetters() {
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.route = { name: 'letters', id: null };

    const f = state.data.foundations;
    const seenMap = state.found.letters;
    const done = f.letters.filter(letter => seenMap[letter.id]?.seen).length;
    const firstUnseen = f.letters.find(letter => !seenMap[letter.id]?.seen) || null;
    const focusId = firstUnseen ? firstUnseen.id : f.letters[0].id;
    const tiles = f.letters.map((letter, i) => {
      const doneOne = Boolean(seenMap[letter.id]?.seen);
      return `
        <button class="ltile focusable ${doneOne ? 'done' : ''}" data-action="open-letter" data-id="${letter.id}"
          ${letter.id === focusId ? 'data-autofocus' : ''}
          aria-label="字母 ${letter.upper} ${letter.lower}，${esc(letter.word)} ${esc(letter.wordZh)}${doneOne ? '，已认识' : ''}">
          <span class="lt-badge">${doneOne ? '✓' : pad2(i + 1)}</span>
          <span class="lt-pair"><b>${letter.upper}</b><i>${letter.lower}</i></span>
          <span class="lt-word"><span aria-hidden="true">${letter.emoji}</span> ${esc(letter.word)}</span>
        </button>`;
    }).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen letters-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="home">← 首页</button>
          <div class="lesson-title">
            <span class="chip">第 1 站 · 字母乐园</span>
            <h1>认识 26 个字母 <em>听一听，读一读</em></h1>
          </div>
          <div class="top-pills">
            <span class="pill">已认识 <b>${done}</b> / 26</span>
          </div>
        </header>
        <main class="letters-main">
          <div class="letters-grid">${tiles}</div>
        </main>
        <footer class="lesson-actions">
          <div class="lesson-tip">方向键选字母，按 <b>OK</b> 进去听：字母名 → 例词 → 中文</div>
          <button class="btn btn-primary focusable" data-action="open-letter" data-id="${focusId}">
            ${firstUnseen ? `▶ 从 ${firstUnseen.upper}${firstUnseen.lower} 开始` : '🔁 从 A 再复习一遍'}
          </button>
        </footer>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  async function playLetterAudio(letter) {
    if (!letter) return;
    const token = newToken();
    const glyph = scene.querySelector('.letter-glyph');
    glyph?.classList.add('speaking');
    const popPicture = () => {
      const pic = scene.querySelector('.le-pic');
      if (!pic) return;
      pic.classList.remove('pop');
      void pic.offsetWidth;
      pic.classList.add('pop');
      setTimeout(() => pic.classList.remove('pop'), 700);
    };
    const fail = () => {
      glyph?.classList.remove('speaking');
      showToast('电视浏览器暂时无法播放声音，请检查音量');
    };
    /* 顺序：字母名 → 例词英文 → 中文意思（如 A → apple → 苹果） */
    const r1 = await say({ file: letter.letterAudio }, letter.upper, null, token, 'en-US');
    if (token !== audioToken) return;
    if (!r1.ok) { fail(); return; }
    await wait(220);
    if (token !== audioToken) return;
    const r2 = await say({ file: letter.wordAudio }, letter.word, null, token, 'en-US');
    if (token !== audioToken) return;
    if (!r2.ok) { fail(); return; }
    popPicture();
    await wait(280);
    if (token !== audioToken) return;
    const r3 = await say({ file: letter.zhAudio }, letter.wordZh, null, token, 'zh-CN');
    if (token !== audioToken) return;
    glyph?.classList.remove('speaking');
    if (!r3.ok) showToast('电视浏览器暂时无法播放声音，请检查音量');
  }

  function renderLetter(letterId) {
    const f = state.data.foundations;
    const letter = findLetter(letterId);
    if (!letter) { location.replace('#/letters'); return; }
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.route = { name: 'letter', id: letterId };

    const wasSeen = Boolean(state.found.letters[letterId]?.seen);
    if (!wasSeen) {
      state.found.letters[letterId] = { seen: true, seenAt: new Date().toISOString() };
      saveProgress();
    }
    const idx = f.letters.findIndex(item => item.id === letterId);
    const prev = f.letters[idx - 1] || null;
    const next = f.letters[idx + 1] || null;
    const seenCount = f.letters.filter(item => state.found.letters[item.id]?.seen).length;
    const strip = f.letters.map((item, i) => {
      const cls = i === idx ? 'current' : state.found.letters[item.id]?.seen ? 'seen' : '';
      return `<span class="ls-item ${cls}">${item.upper}</span>`;
    }).join('');

    const nextAction = next
      ? `data-action="open-letter" data-id="${next.id}"`
      : 'data-action="goto-words"';
    const nextLabel = next ? `下一个字母 ${next.upper}${next.lower} →` : '学完啦 · 去学单词 →';

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen letter-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="letters">← 字母表</button>
          <div class="lesson-title">
            <span class="chip">第 1 站 · 字母乐园 · ${idx + 1} / 26</span>
            <h1>字母 ${letter.upper}${letter.lower} <em>${esc(letter.word)} · ${esc(letter.wordZh)}</em></h1>
          </div>
          <div class="top-pills">
            <span class="pill">已认识 <b>${seenCount}</b> / 26</span>
          </div>
        </header>
        <main class="letter-main">
          <div class="letter-card">
            <div class="letter-glyph" aria-label="字母 ${letter.upper} ${letter.lower}">
              <span class="lg-upper">${letter.upper}</span><span class="lg-lower">${letter.lower}</span>
            </div>
            <div class="letter-plus" aria-hidden="true">+</div>
            <div class="letter-example">
              <div class="le-pic"><span class="le-emoji anim-${letter.anim}" aria-hidden="true">${bigEmoji(letter.emoji)}</span></div>
              <div class="le-word" lang="en">${esc(letter.word)}</div>
              ${letter.ipa ? `<div class="le-ipa" lang="en"><span>/${esc(letter.ipa)}/</span></div>` : ''}
              <div class="le-zh">${esc(letter.wordZh)}</div>
            </div>
          </div>
          <div class="letter-strip" aria-hidden="true">${strip}</div>
        </main>
        <footer class="lesson-actions">
          <button class="btn btn-ghost focusable" data-action="open-letter" data-id="${prev ? prev.id : ''}" ${prev ? '' : 'disabled'}>← 上一个字母</button>
          <button class="btn btn-primary focusable" data-action="play-letter" data-autofocus>🔊 听一听</button>
          <div class="lesson-tip">${esc(letter.tip)}<br><b>听一听</b>：${letter.upper} → ${esc(letter.word)} → ${esc(letter.wordZh)}</div>
          <button class="btn btn-accent focusable" ${nextAction}>${esc(nextLabel)}</button>
        </footer>
      </div>`;
    focusBySelector('[data-autofocus]');

    if (!wasSeen && seenCount === f.letters.length) {
      setTimeout(() => {
        if (state.route.name === 'letter') showToast('🎉 26 个字母全部认识啦！按右方向键去“下一个字母”，或点“去学单词”');
      }, 500);
    }
    playLetterAudio(letter);
  }

  /* ---------------- 第 2 站：常用单词 ---------------- */
  function renderWords() {
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.route = { name: 'words', id: null };

    const f = state.data.foundations;
    const fs = getFoundationStats();
    const catSeen = cat => {
      const ids = new Set(cat.words.map(word => word.id));
      return getWordRecord(cat.id, cat.words.length).seen.filter(id => ids.has(id)).length;
    };
    const recCat = f.categories.find(cat => catSeen(cat) < cat.words.length)
      || f.categories.find(cat => getWordRecord(cat.id, cat.words.length).bestStars < quizTotal(cat))
      || f.categories[0];

    const cards = f.categories.map(cat => {
      const seen = catSeen(cat);
      const rec = getWordRecord(cat.id, cat.words.length);
      const value = Math.round((seen / cat.words.length) * 100);
      return `
        <button class="cat-card focusable cat-tint-${cat.tint}" data-action="open-wordcat" data-id="${cat.id}"
          ${cat.id === recCat.id ? 'data-autofocus' : ''}
          aria-label="${esc(cat.zh)} ${esc(cat.en)}，已听 ${seen} / ${cat.words.length} 个单词">
          <span class="cc-top">
            <span class="cc-kicker">第 ${cat.tint + 1} 类</span>
            <span class="cc-emoji anim-${cat.tint % 2 === 0 ? 'float' : 'sway'}" aria-hidden="true">${cat.emoji}</span>
          </span>
          <span class="cc-name">${esc(cat.zh)} <em>${esc(cat.en)}</em></span>
          <span class="cc-desc">${cat.words.length} 个常用词 · 先中文后英文</span>
          <span class="cc-progress">
            <span class="ch-bar"><i style="width:${value}%"></i></span>
            <span class="ch-count">已听 ${seen} / ${cat.words.length}</span>
          </span>
          <span class="cc-foot">${rec.bestStars > 0 ? `⭐ 小测最好 ${Math.min(rec.bestStars, quizTotal(cat))} / ${quizTotal(cat)}` : '去听单词 →'}</span>
        </button>`;
    }).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen words-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="home">← 首页</button>
          <div class="lesson-title">
            <span class="chip">第 2 站 · 常用单词</span>
            <h1>基础常用单词 <em>先中文后英文 · ${f.categories.length} 类 ${fs.totalWords} 词</em></h1>
          </div>
          <div class="top-pills">
            <span class="pill">已听 <b>${fs.seenWords}</b> / ${fs.totalWords}</span>
          </div>
        </header>
        <main class="words-main">
          <div class="cat-grid">${cards}</div>
        </main>
        <footer class="lesson-actions">
          <div class="lesson-tip">方向键选一类，按 <b>OK</b> 进去听单词：先读中文，再读两遍英文</div>
        </footer>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  function updateWordCatPill(cat) {
    const pill = scene.querySelector('[data-wc-pill]');
    if (!pill) return;
    const ids = new Set(cat.words.map(word => word.id));
    const seen = getWordRecord(cat.id, cat.words.length).seen.filter(id => ids.has(id)).length;
    pill.innerHTML = `已听 <b>${seen}</b> / ${cat.words.length}`;
  }

  function playWord(catId, wordId, cardEl) {
    const cat = findCat(catId);
    const word = cat?.words.find(item => item.id === wordId);
    if (!cat || !word) return;
    const rec = getWordRecord(catId, cat.words.length);
    const wasNew = !rec.seen.includes(wordId);
    if (wasNew) {
      rec.seen = [...rec.seen, wordId];
      state.found.words[catId] = rec;
      saveProgress();
    }

    const token = newToken();
    scene.querySelectorAll('.word-card.is-playing').forEach(el => el.classList.remove('is-playing'));
    const target = cardEl || scene.querySelector(`.word-card[data-id="${wordId}"]`);
    if (target) {
      target.classList.add('is-playing');
      if (wasNew) target.classList.add('seen');
      const stateEl = target.querySelector('.word-state');
      if (stateEl) stateEl.textContent = `🔊 正在读：${word.zh} → ${word.en}`;
    }
    if (wasNew) updateWordCatPill(cat);

    /* 顺序：中文意思 → 英文 → 英文（读两遍加深印象） */
    sayPair(word.zhAudio, word.zh, word.audio, word.en, token, true).then(result => {
      if (token !== audioToken || result.cancelled) return;
      if (target?.isConnected) {
        target.classList.remove('is-playing');
        const stateEl = target.querySelector('.word-state');
        if (stateEl) stateEl.textContent = result.ok ? '✓ 听过了' : '🔊 再按一次重听';
      }
      if (!result.ok) {
        showToast('电视浏览器暂时无法播放声音，请检查音量');
        return;
      }
      if (wasNew && rec.seen.length === cat.words.length && state.route.name === 'wordcat' && state.route.id === catId) {
        showToast(`🎉 ${cat.zh}单词都听完啦！按右方向键去“听一听 · 选图片”练一练`);
      }
    }).catch(() => {
      /* v3.11.10：播放链路异常兜底，别让卡片一直停在“正在读” */
      if (token !== audioToken) return;
      if (target?.isConnected) {
        target.classList.remove('is-playing');
        const stateEl = target.querySelector('.word-state');
        if (stateEl) stateEl.textContent = '🔊 再按一次重听';
      }
      showToast('电视浏览器暂时无法播放声音，请检查音量');
    });
  }

  /* 单词分类页：每页 10 张卡（5 列 × 2 行），共 50 词时 5 页；用翻页按钮或左右方向键在行尾/行首自动翻页 */
  const WORDS_PER_PAGE = 10;
  const WORD_GRID_COLS = 5;

  function wordCardHtml(cat, word, seen, autofocus) {
    const len = word.en.length;
    const enSize = len > 12 ? 25 : len > 9 ? 30 : 36;
    return `
      <button class="word-card focusable ${seen ? 'seen' : ''}" data-action="play-word" data-cat="${cat.id}" data-id="${word.id}"
        ${autofocus ? 'data-autofocus' : ''}
        aria-label="${esc(word.en)} ${esc(word.zh)}${seen ? '，已听过' : ''}，按 OK 先听中文再听英文">
        <span class="word-pic">
          <span class="word-shadow" aria-hidden="true"></span>
          <span class="word-emoji anim-${word.anim}" aria-hidden="true">${bigEmoji(word.emoji)}</span>
        </span>
        <span class="word-en" lang="en" style="font-size:${enSize}px">${esc(word.en)}</span>
        ${word.ipa ? `<span class="word-ipa" lang="en">/${esc(word.ipa)}/</span>` : ''}
        <span class="word-zh">${esc(word.zh)}</span>
        <span class="word-state">${seen ? '✓ 听过了' : '🔊 按 OK 听中文和英文'}</span>
      </button>`;
  }

  function wordPageView(cat, page) {
    const total = cat.words.length;
    const pageCount = Math.max(1, Math.ceil(total / WORDS_PER_PAGE));
    const cur = Math.max(0, Math.min(pageCount - 1, page));
    const from = cur * WORDS_PER_PAGE + 1;
    const to = Math.min(total, (cur + 1) * WORDS_PER_PAGE);
    return {
      pageCount, cur, from, to,
      words: cat.words.slice(cur * WORDS_PER_PAGE, (cur + 1) * WORDS_PER_PAGE),
      pager: `
        <button class="pager-btn focusable" data-action="word-page" data-dir="-1" ${cur === 0 ? 'disabled' : ''} aria-label="上一页">◀ 上一页</button>
        <span class="pager-info">第 <b>${cur + 1}</b> / ${pageCount} 页 · 第 ${from}–${to} 个词</span>
        <button class="pager-btn focusable" data-action="word-page" data-dir="1" ${cur === pageCount - 1 ? 'disabled' : ''} aria-label="下一页">下一页 ▶</button>`,
    };
  }

  function showWordPage(catId, page, focusWordId) {
    const cat = findCat(catId);
    const grid = scene.querySelector('.word-grid');
    const pager = scene.querySelector('.word-pager');
    if (!cat || !grid || !pager) return;
    const rec = getWordRecord(cat.id, cat.words.length);
    const seenSet = new Set(rec.seen);
    const view = wordPageView(cat, page);
    state.wordPage = view.cur;
    grid.innerHTML = view.words.map(word => wordCardHtml(cat, word, seenSet.has(word.id), false)).join('');
    pager.innerHTML = view.pager;
    const target = (focusWordId && grid.querySelector(`.word-card[data-id="${focusWordId}"]`))
      || view.words.map(word => grid.querySelector(`.word-card[data-id="${word.id}"]`)).find(el => el && !el.classList.contains('seen'))
      || grid.querySelector('.word-card');
    if (target) focusEl(target);
  }

  function renderWordCat(catId) {
    stopHard();
    scene.classList.remove('hide-zh');
    const cat = findCat(catId);
    if (!cat) { location.replace('#/words'); return; }
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.route = { name: 'wordcat', id: catId };

    const rec = getWordRecord(cat.id, cat.words.length);
    const seenSet = new Set(rec.seen);
    const seenCount = cat.words.filter(word => seenSet.has(word.id)).length;
    const firstUnseenIdx = cat.words.findIndex(word => !seenSet.has(word.id));
    const firstUnseen = cat.words[firstUnseenIdx < 0 ? 0 : firstUnseenIdx];
    /* 从第一个没听过的词所在页开始（全部听完则回到第 1 页） */
    const startPage = firstUnseenIdx < 0 ? 0 : Math.floor(firstUnseenIdx / WORDS_PER_PAGE);
    state.wordPage = startPage;
    const view = wordPageView(cat, startPage);
    const cards = view.words.map(word => wordCardHtml(cat, word, seenSet.has(word.id), word.id === firstUnseen.id)).join('');
    const qTotal = quizTotal(cat);

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen wordcat-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="words">← 单词书</button>
          <div class="lesson-title">
            <span class="chip">第 2 站 · 常用单词 · 第 ${cat.tint + 1} 类</span>
            <h1>${cat.emoji} ${esc(cat.zh)} <em>${esc(cat.en)} · 共 ${cat.words.length} 词</em></h1>
          </div>
          <div class="top-pills">
            <span class="pill" data-wc-pill>已听 <b>${seenCount}</b> / ${cat.words.length}</span>
            <span class="pill ghost">⭐ 小测 ${Math.min(rec.bestStars, qTotal)} / ${qTotal}</span>
          </div>
        </header>
        <div class="word-pager">${view.pager}</div>
        <main class="word-main">
          <div class="word-grid">${cards}</div>
        </main>
        <footer class="lesson-actions">
          <div class="lesson-tip">每页 10 个词，<b>◀ ▶</b> 可翻页；按 <b>OK</b> 先读中文再读两遍英文；小测只考听过的词</div>
          <button class="btn btn-accent focusable" data-action="start-wordquiz" data-id="${cat.id}">🧩 听一听 · 选图片 →</button>
        </footer>
      </div>`;
    focusBySelector('[data-autofocus]');
    if (state.pendingToast) {
      const notice = state.pendingToast;
      state.pendingToast = '';
      showToast(notice);
    }
  }

  /* ---------------- 第 2 站：听一听 · 选图片（单词小测） ---------------- */
  function shuffleList(list) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* v3.11.10：小测只考已经听过的词（原来从整类 50 词随机抽题 + 干扰项也取整类，
     才听完 1–10 也会抽到 sixteen / forty-five / thirty 这种没学过的词）；
     至少听过 3 个词才能出三选一（每题 3 个选项都来自已听词，不拿没学过的词凑数） */
  const WQUIZ_MIN_SEEN = 3;

  function wQuizSeenWords(catId) {
    const cat = findCat(catId);
    if (!cat) return [];
    const seenSet = new Set(getWordRecord(catId, cat.words.length).seen);
    return cat.words.filter(word => seenSet.has(word.id));
  }

  function makeWQuiz(catId) {
    const cat = findCat(catId);
    if (!cat) return null;
    const seenWords = wQuizSeenWords(catId);
    if (seenWords.length < WQUIZ_MIN_SEEN) return null;
    /* v3.11.16：题目顺序每轮都打乱——原来已听词 ≤ 10 个时题目按词表顺序出（one→two→…→six），
       孩子按顺序往下点就能全对；现在不论听了几词都先 shuffleList 打乱，超过 10 个再取前 10 题，
       避免一次测 50 题太久；干扰项只从已听词里挑 */
    const pool = shuffleList(seenWords).slice(0, QUIZ_SIZE);
    const questions = pool.map(word => {
      const distractors = shuffleList(seenWords.filter(item => item.id !== word.id)).slice(0, 2);
      return { word, options: shuffleList([word, ...distractors]) };
    });
    return { catId, index: 0, questions, answers: [], feedback: null };
  }

  function playWQAudio() {
    const quiz = state.wquiz;
    if (!quiz) return;
    const q = quiz.questions[quiz.index];
    if (!q) return;
    const token = newToken();
    /* 小测只读英文：读中文等于直接把答案说出来了，中文释义等选完再显示 */
    say({ file: q.word.audio }, q.word.en, null, token, 'en-US').then(result => {
      if (token === audioToken && !result.ok && !result.cancelled) {
        showToast('电视浏览器暂时无法播放声音，请检查音量');
      }
    });
  }

  function renderWordQuiz(opts = {}) {
    const quiz = state.wquiz;
    if (!quiz) return;
    const cat = findCat(quiz.catId);
    if (!cat) return;
    state.route = { name: 'wordquiz', id: quiz.catId };
    const q = quiz.questions[quiz.index];
    const total = quiz.questions.length;
    const fb = quiz.feedback;
    const isLast = quiz.index === total - 1;
    /* v3.11.11：数字类小测答题前选项不显示中文——题面是英文单词 one，选项再写「一」等于把答案
       直接摆在屏幕上（认字的孩子把 one 对到「一」就能选对，不用听发音）；选完（对 / 错）后照常
       显示中文释义，其他分类（图 + 中文 加深印象）保持 v3.10.0 原样 */
    const showOptZh = quiz.catId !== 'numbers' || Boolean(fb);

    const dots = quiz.questions.map((_, i) => {
      const answered = quiz.answers[i];
      const cls = i === quiz.index ? 'active' : answered?.correct ? 'ok' : answered ? 'bad' : '';
      return `<span class="qp-dot ${cls}"></span>`;
    }).join('');

    /* 题目（小测）里的选项图保持静止、不加 anim-* 动画：3 张 170px 大图同时做无限 CSS 动画很吃电视内存 / CPU；
       首页章节图标、单词书分类图标、字母页例词、单词卡仍带动画 */
    const options = q.options.map((opt, i) => {
      let cls = '';
      let badge = '';
      if (fb) {
        if (opt.id === q.word.id) { cls = 'correct'; badge = '<span class="opt-badge ok">✓</span>'; }
        else if (opt.id === fb.given) { cls = 'wrong'; badge = '<span class="opt-badge bad">×</span>'; }
        else cls = 'dim';
      }
      return `
        <button class="opt-card wq-opt focusable ${cls}" data-action="wq-answer" data-id="${opt.id}" data-option-index="${i}" ${fb ? 'disabled' : ''} aria-label="图 ${i + 1}">
          ${badge}
          <span class="wq-emoji" aria-hidden="true">${bigEmoji(opt.emoji)}</span>
          <span class="wq-word">${showOptZh ? esc(opt.zh) : ''}</span>
        </button>`;
    }).join('');

    const footer = fb
      ? `
        <div class="feedback ${fb.correct ? 'ok' : 'bad'}" role="status">
          <span class="fb-icon" aria-hidden="true">${fb.correct ? '🎉' : '💪'}</span>
          <div class="fb-text">
            <strong>${fb.correct ? '太棒了，选对啦！' : '没关系，再听一次就记住啦！'}</strong>
            <span>${fb.correct ? `+1 ⭐ · ${bigEmoji(q.word.emoji)} ${esc(q.word.en)} · ${esc(q.word.zh)}` : `正确答案是「${bigEmoji(q.word.emoji)} ${esc(q.word.en)} · ${esc(q.word.zh)}」`}</span>
          </div>
          <button class="btn next-btn focusable" data-action="wq-next" data-autofocus>${isLast ? '看看成绩 →' : '下一题 →'}</button>
        </div>`
      : `<div class="quiz-tip">听英文，用 <b>← →</b> 选出对应的图片，按 <b>OK</b> 确认</div>`;

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen quiz-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="open-wordcat" data-id="${cat.id}">← 回去听单词</button>
          <div class="quiz-progress">
            <span class="chip">第 2 站 · ${esc(cat.zh)} · 听一听 · 选图片</span>
            <div class="qp-dots">${dots}</div>
            <span class="qp-count">第 ${quiz.index + 1} / ${total} 题</span>
          </div>
          <div class="top-pills"><span class="pill">🌟 答对 <b>${quiz.answers.filter(a => a.correct).length}</b> 题</span></div>
        </header>
        <main class="quiz-main is-image">
          <div class="quiz-head">
            <span class="quiz-type">👂 听一听 · 选图片</span>
            <h1 class="quiz-q" aria-label="${fb ? `答对啦，${esc(q.word.zh)} ${esc(q.word.en)}` : `听英文 ${esc(q.word.en)}，选出对应的图片`}">${fb ? `<span class="qq-zh">${esc(q.word.zh)}</span><span class="qq-sep" aria-hidden="true">·</span>` : ''}<em class="qq-en" lang="en">${esc(q.word.en)}</em></h1>
            <p class="quiz-qzh">${fb ? `${esc(q.word.en)} 就是「${esc(q.word.zh)}」` : '听英文单词，选出对应的图片'}</p>
            <button class="listen-btn focusable" data-action="wq-replay">🔊 再听一遍（英文）</button>
          </div>
          <div class="options-grid wq-options">${options}</div>
        </main>
        <footer class="quiz-footer">${footer}</footer>
      </div>`;

    if (fb) focusBySelector('[data-action="wq-next"]');
    else {
      focusBySelector('[data-option-index="0"]');
      if (opts.autoplay) playWQAudio();
    }
  }

  function commitWAnswer(id) {
    const quiz = state.wquiz;
    if (!quiz || quiz.feedback) return;
    const q = quiz.questions[quiz.index];
    const correct = id === q.word.id;
    quiz.feedback = { correct, given: id };
    quiz.answers.push({ correct });
    stopHard();
    sfx(correct ? 'correct' : 'wrong');
    renderWordQuiz();
    if (correct) celebrate();
  }

  function finishWordQuiz() {
    const quiz = state.wquiz;
    const cat = findCat(quiz?.catId);
    if (!cat || !quiz) return;
    /* v3.11.10：小测题数 = 已听词数（最多 10 题），满分星数仍按 quizTotal(cat)（10 星）累计，
       听更多词后小测题数跟着变多，攒满 10 星 */
    const qCount = quiz.questions.length;
    const starMax = quizTotal(cat);
    const correct = quiz.answers.filter(a => a.correct).length;
    const rec = getWordRecord(cat.id, cat.words.length);
    const prevBest = Math.min(starMax, rec.bestStars);
    const bestStars = Math.max(prevBest, Math.min(starMax, correct));
    state.found.words[cat.id] = { seen: rec.seen, bestStars, attempts: rec.attempts + 1, total: starMax };
    saveProgress();
    state.lastWResult = { catId: cat.id, correct, total: qCount, stars: Math.min(starMax, correct), bestStars, isNewBest: correct > prevBest };
    sfx('complete');
    location.hash = `#/wordresult/${cat.id}`;
  }

  function nextWQuestion() {
    const quiz = state.wquiz;
    if (!quiz || !quiz.feedback) return;
    if (quiz.index + 1 >= quiz.questions.length) { finishWordQuiz(); return; }
    quiz.index += 1;
    quiz.feedback = null;
    renderWordQuiz({ autoplay: true });
  }

  function renderWordResult(catId) {
    stopHard();
    scene.classList.remove('hide-zh');
    const cat = findCat(catId);
    if (!cat) { location.replace('#/words'); return; }
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    state.route = { name: 'wordresult', id: catId };

    const f = state.data.foundations;
    const maxStars = quizTotal(cat);
    const saved = getWordRecord(catId, maxStars);
    const result = state.lastWResult && state.lastWResult.catId === catId
      ? state.lastWResult
      : { catId, correct: Math.min(maxStars, saved.bestStars), total: maxStars, stars: Math.min(maxStars, saved.bestStars), bestStars: saved.bestStars, isNewBest: false };
    /* 刚做完的一轮按实际题数展示星数（如只听了 3 个词就是 3 / 3 题），重开成绩页按存档最好成绩（x / 10） */
    const total = Math.max(1, Math.min(maxStars, Number(result.total) || maxStars));
    const ci = f.categories.findIndex(item => item.id === catId);
    const nextCat = f.categories[ci + 1] || null;

    const starsHtml = Array.from({ length: total }, (_, i) =>
      `<span class="result-star ${i < result.stars ? 'on' : ''}">★</span>`).join('');
    const confettiColors = ['#FFD84D', '#FF7A6B', '#32C7A0', '#8C7BFF', '#6FD6FF', '#FF9F43'];
    const confetti = Array.from({ length: 26 }, (_, i) => {
      const left = (i * 37 + 13) % 100;
      const delay = ((i * 17) % 20) / 10;
      const duration = 2.4 + ((i * 7) % 16) / 10;
      const color = confettiColors[i % confettiColors.length];
      const size = 12 + (i % 4) * 5;
      return `<i style="left:${left}%;background:${color};width:${size}px;height:${size * (i % 2 ? 1 : 2)}px;animation-delay:${delay}s;animation-duration:${duration}s"></i>`;
    }).join('');

    const heading = result.correct === total
      ? '全对！听力小达人！'
      : result.correct === 0
        ? '完成啦，再听一遍会更棒！'
        : '太棒了，闯关成功！';

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen result-screen">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div class="result-card">
          <div class="result-mascot" aria-hidden="true">🦉</div>
          <p class="eyebrow">WORD QUIZ COMPLETE · 第 ${ci + 1} 类</p>
          <h1 class="result-title">${heading}</h1>
          <p class="result-sub">${cat.emoji} ${esc(cat.zh)} <em>${esc(cat.en)}</em></p>
          <div class="result-stars" aria-label="答对 ${result.stars} 题，共 ${total} 题">${starsHtml}</div>
          <p class="result-score">答对 <b>${result.correct}</b> / ${total} 题${result.isNewBest && result.correct > 0 ? ' · 新纪录！' : ''}</p>
          <div class="result-actions result-actions-wq">
            <div class="result-actions-row">
              ${nextCat
                ? `<button class="btn btn-primary focusable" data-action="open-wordcat" data-id="${nextCat.id}" data-autofocus>下一类：${nextCat.emoji} ${esc(nextCat.zh)} ${esc(nextCat.en)} →</button>`
                : `<button class="btn btn-primary focusable" data-action="goto-words" data-autofocus>8 类单词全练过啦，回单词书 →</button>`}
            </div>
            <div class="result-actions-row">
              <button class="btn btn-ghost focusable" data-action="start-wordquiz" data-id="${cat.id}">🔄 再练一次</button>
              <button class="btn btn-ghost focusable" data-action="open-wordcat" data-id="${cat.id}">📖 再听一遍单词</button>
              <button class="btn btn-ghost focusable" data-action="home">🏠 返回主页</button>
            </div>
          </div>
          <p class="result-next">${nextCat
            ? `下一类：${nextCat.emoji} ${esc(nextCat.zh)} ${esc(nextCat.en)} · 共 ${nextCat.words.length} 个词`
            : '8 类常用单词都练过啦，真了不起！'}</p>
        </div>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------------- 第 5 站：单词游戏屋（v3.11.0：单词打地鼠 + 单词大炮打气球；v3.11.3：单词模式显示「图 + 英文 + 中文」，两款游戏都用整类词库出题） ---------------- */
  const GAME_SIZE = 10;
  const GAME_KINDS = ['mole', 'cannon'];
  const GAME_DEFS = {
    mole: {
      name: '单词打地鼠', en: 'WHACK-A-WORD', emoji: '🔨', cls: 'game-mole',
      desc: '小地鼠一只只从洞里钻出来，听英文发音，用方向键找到对应的图片或单词，按 OK 一锤砸下去！',
      pickTip: '听英文发音，砸中对应的图片或单词；10 题一局，砸错不要紧，可以再砸',
      actionVerb: '砸中',
      tags: ['🔊 听英文发音', '🖼️ 看图 · 看词选', '🔨 答错还能再砸'],
    },
    cannon: {
      name: '单词大炮打气球', en: 'WORD CANNON', emoji: '🎈', cls: 'game-cannon',
      desc: '气球飘在天空中，听英文发音，用方向键瞄准写着对应图片或单词的气球，按 OK 开炮打爆它！',
      pickTip: '听英文发音，瞄准对应的图片或单词开炮；10 题一局，打错不要紧，可以再打',
      actionVerb: '打爆',
      tags: ['🔊 听英文发音', '🎯 方向键瞄准气球', '🎈 答错还能再打'],
    },
  };
  /* 4 个气球的摆放位置（相对天空区域的百分比），对应 slots 0–3 */
  const BALLOON_POS = [
    { left: 3, top: 24 },
    { left: 26, top: 2 },
    { left: 51, top: 6 },
    { left: 75, top: 20 },
  ];

  function getGameRecord(kind) {
    const g = state.games?.[kind] || {};
    return {
      best: Math.min(GAME_SIZE, Math.max(0, Number(g.best) || 0)),
      played: Math.max(0, Number(g.played) || 0),
      correct: Math.max(0, Number(g.correct) || 0),
      bestCombo: Math.max(0, Number(g.bestCombo) || 0),
    };
  }

  /* 出题词库（v3.11.3）：始终用整类全部单词出题（50 个里随机抽 10 题、同一局不重复），
     不再只限「已听过的词」——以前只听了几十个词时，两款游戏都只会反复出现那几个词；已听进度只作展示用 */
  function gamePoolInfo(cat) {
    const rec = getWordRecord(cat.id, cat.words.length);
    const seenSet = new Set(rec.seen);
    const seen = cat.words.filter(word => seenSet.has(word.id));
    return { words: cat.words, fromSeen: false, seenCount: seen.length };
  }

  /* 4 选 1 选项：1 个正确 + 3 个干扰项；优先挑图 / 词都不同的干扰项，不够再放宽 */
  function gameOptionsFor(target, pool) {
    const others = pool.filter(word => word.id !== target.id && word.en !== target.en);
    const distinct = others.filter(word => word.emoji !== target.emoji);
    const picked = shuffleList(distinct).slice(0, 3);
    if (picked.length < 3) {
      for (const word of shuffleList(others)) {
        if (picked.length >= 3) break;
        if (!picked.includes(word)) picked.push(word);
      }
    }
    return shuffleList([target, ...picked]);
  }

  function makeGame(kind, catId) {
    const def = GAME_DEFS[kind];
    if (!def) return null;
    const cat = catId ? findCat(catId) : null;
    if (catId && !cat) return null;
    if (!cat) {
      /* 还没选分类：先建一个「选词库」占位对局，选好分类后再 makeGame(kind, catId) 真正出题 */
      return {
        kind, catId: null, phase: 'pick', poolCount: 0, fromSeen: false,
        index: 0, questions: [], answers: [], combo: 0, bestCombo: 0,
        wrongThisRound: false, feedback: null, locked: false, firing: false, timer: 0,
      };
    }
    const poolInfo = gamePoolInfo(cat);
    const pool = poolInfo.words;
    /* 抽 10 题目标词（词库不足 10 个时循环补足，且不让同一个词紧接着出现两次） */
    const targets = [];
    let guard = 0;
    while (targets.length < GAME_SIZE && guard < 200) {
      guard += 1;
      for (const word of shuffleList(pool)) {
        if (targets.length >= GAME_SIZE) break;
        const last = targets[targets.length - 1];
        if (last && last.id === word.id && pool.length > 1) continue;
        targets.push(word);
      }
    }
    const questions = targets.map((target, i) => {
      /* 偶数题看图（大图 + 中文），奇数题看词（只给英文单词）：听的都是英文发音，一半练「音 → 图」，一半练「音 → 形」 */
      const mode = i % 2 === 0 ? 'pic' : 'word';
      const options = gameOptionsFor(target, pool);
      const slots = kind === 'mole'
        ? shuffleList([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, options.length)
        : shuffleList([0, 1, 2, 3]).slice(0, options.length);
      return { target, mode, options, slots };
    });
    return {
      kind, catId, phase: 'play', poolCount: pool.length, fromSeen: poolInfo.fromSeen,
      index: 0, questions, answers: [], combo: 0, bestCombo: 0,
      wrongThisRound: false, feedback: null, locked: false, firing: false, timer: 0,
    };
  }

  function playGamePrompt() {
    const g = state.game;
    if (!g || g.phase !== 'play') return;
    const q = g.questions[g.index];
    if (!q) return;
    const token = newToken();
    say({ file: q.target.audio }, q.target.en, null, token, 'en-US').then(result => {
      if (token === audioToken && !result.ok && !result.cancelled) {
        showToast('电视浏览器暂时无法播放声音，请检查音量');
      }
    });
  }

  /* 地鼠 / 气球里显示的内容（v3.11.4）：
     大炮打气球（cannon）：所有题目、所有类别（pic 看图听音 / word 单词气球）都固定显示
       「透明底大图 + 英文单词 + 中文名字」，三者始终可见，听英文时一起加深印象，不再等答对才补英文；
     打地鼠（mole）：pic 模式 = 透明底大图 + 中文（答对后 .gopt-reveal 补出英文）；
       word 模式 = 透明底大图 + 英文单词 + 中文名字（始终都显示）。 */
  function gameOptionInner(opt, mode, kind) {
    if (kind === 'mole' && mode === 'pic') {
      return `<span class="gopt-pic" aria-hidden="true">${bigEmoji(opt.emoji)}</span><span class="gopt-zh">${esc(opt.zh)}</span><span class="gopt-reveal" lang="en">${esc(opt.en)}</span>`;
    }
    const len = String(opt.en).length;
    const size = kind === 'mole' ? (len > 11 ? 30 : len > 8 ? 34 : 38) : (len > 11 ? 29 : len > 8 ? 33 : 38);
    return `<span class="gopt-pic gopt-pic-w" aria-hidden="true">${bigEmoji(opt.emoji)}</span><span class="gopt-en" lang="en" style="font-size:${size}px">${esc(opt.en)}</span><span class="gopt-zh gopt-zh-w">${esc(opt.zh)}</span>`;
  }

  function updateGamePills() {
    const g = state.game;
    if (!g) return;
    const firstTry = g.answers.filter(a => a.correct).length;
    const set = (sel, html) => { const el = scene.querySelector(sel); if (el) el.innerHTML = html; };
    set('[data-game-correct]', `⭐ 答对 <b>${firstTry}</b>`);
    set('[data-game-combo]', `🔥 连击 <b>×${g.combo}</b>`);
    set('[data-game-count]', `第 <b>${g.index + 1}</b> / ${g.questions.length} 题`);
  }

  /* 判定一次选择：打地鼠由 OK 直接触发；大炮由炮弹飞到气球后触发（fireCannon → commitGameHit）
     打错的地鼠 / 气球加 data-dead="1" 不能再选（保留焦点不跳走）；答对后选中的那个保持可聚焦、焦点留在原处，
     其余标灰并标 data-dead，答对后整题由 g.locked 锁定不会重复计分。 */
  function commitGameHit(optIdx) {
    const g = state.game;
    if (!g || g.phase !== 'play' || g.feedback || g.locked) return;
    const q = g.questions[g.index];
    const opt = q?.options?.[optIdx];
    if (!opt) return;
    const askedIndex = g.index;
    const actionName = g.kind === 'mole' ? 'game-hit' : 'cannon-fire';
    const btn = scene.querySelector(`[data-action="${actionName}"][data-opt="${optIdx}"]`);
    if (btn && btn.dataset.dead === '1') return;
    const correct = opt.id === q.target.id;
    if (correct) {
      g.locked = true;
      g.combo = g.wrongThisRound ? 0 : g.combo + 1;
      if (g.combo > g.bestCombo) g.bestCombo = g.combo;
      g.answers.push({ correct: !g.wrongThisRound });
      g.feedback = { correct: true, given: optIdx };
      /* 选中的亮起并补全「图 ↔ 词 / 词 ↔ 中文」，其余变暗并不可再选 */
      scene.querySelectorAll('[data-action="game-hit"], [data-action="cannon-fire"]').forEach(el => {
        const chosen = Number(el.dataset.opt) === optIdx;
        el.classList.add(chosen ? 'is-correct' : 'is-dim');
        if (!chosen) el.dataset.dead = '1';
      });
      const modeEl = scene.querySelector('[data-game-mode]');
      if (modeEl) modeEl.innerHTML = `🎉 答对啦！<b lang="en">${esc(q.target.en)}</b><span class="game-answer-zh">${esc(q.target.zh)}</span>`;
      updateGamePills();
      sfx('correct');
      celebrate();
      /* 答对后 0.42 秒再把英文单词放慢（0.85 倍）读一遍，加深印象 */
      const word = q.target;
      const token = newToken();
      wait(420).then(() => {
        if (token !== audioToken || state.game !== g) return;
        say({ file: word.audio }, word.en, null, token, 'en-US', 0.85);
      });
      if (g.timer) clearTimeout(g.timer);
      g.timer = setTimeout(() => {
        if (state.game !== g || g.index !== askedIndex || !g.feedback?.correct) return;
        advanceGame();
      }, 1900);
    } else {
      g.wrongThisRound = true;
      g.combo = 0;
      sfx('wrong');
      if (btn) {
        btn.classList.add('is-wrong');
        btn.dataset.dead = '1';
      }
      updateGamePills();
    }
  }

  /* 大炮炮管转向选中的气球（按炮管转轴与气球中心的连线计算角度） */
  function aimCannon(optIdx) {
    const barrel = scene.querySelector('.cannon-barrel');
    const pivot = scene.querySelector('.cannon-pivot');
    const btn = scene.querySelector(`[data-action="cannon-fire"][data-opt="${optIdx}"]`);
    if (!barrel || !pivot || !btn) return;
    const p = pivot.getBoundingClientRect();
    const t = btn.getBoundingClientRect();
    const dx = (t.left + t.width / 2) - (p.left + p.width / 2);
    const dy = (t.top + t.height * 0.42) - (p.top + p.height / 2);
    const deg = Math.atan2(dx, -dy) * 180 / Math.PI;
    barrel.style.transform = `rotate(${Math.max(-72, Math.min(72, deg)).toFixed(1)}deg)`;
  }

  function fireCannon(optIdx) {
    const g = state.game;
    if (!g || g.phase !== 'play' || g.kind !== 'cannon' || g.feedback || g.locked || g.firing) return;
    const btn = scene.querySelector(`[data-action="cannon-fire"][data-opt="${optIdx}"]`);
    if (!btn || btn.dataset.dead === '1') return;
    g.firing = true;
    aimCannon(optIdx);
    const ball = scene.querySelector('.cannon-ball');
    const muzzle = scene.querySelector('.cannon-muzzle');
    const sky = scene.querySelector('.cannon-sky');
    if (ball && muzzle && sky) {
      const s = sky.getBoundingClientRect();
      const scale = sky.offsetWidth ? s.width / sky.offsetWidth : 1;
      const m = muzzle.getBoundingClientRect();
      const t = btn.getBoundingClientRect();
      const x0 = (m.left + m.width / 2 - s.left) / scale;
      const y0 = (m.top + m.height / 2 - s.top) / scale;
      const x1 = (t.left + t.width / 2 - s.left) / scale;
      const y1 = (t.top + t.height * 0.42 - s.top) / scale;
      ball.style.transition = 'none';
      ball.style.transform = 'translate(0px, 0px)';
      ball.style.left = `${x0.toFixed(1)}px`;
      ball.style.top = `${y0.toFixed(1)}px`;
      ball.style.opacity = '1';
      void ball.offsetWidth;
      ball.style.transition = 'transform 0.3s cubic-bezier(0.3, 0.2, 0.6, 1), opacity 0.12s linear 0.24s';
      ball.style.transform = `translate(${(x1 - x0).toFixed(1)}px, ${(y1 - y0).toFixed(1)}px)`;
    }
    const cannon = scene.querySelector('.cannon');
    if (cannon) cannon.classList.add('is-firing');
    sfx('tap');
    wait(320).then(() => {
      if (state.game !== g) return;
      g.firing = false;
      if (ball) { ball.style.transition = 'none'; ball.style.opacity = '0'; ball.style.transform = 'translate(0px, 0px)'; }
      if (cannon) cannon.classList.remove('is-firing');
      commitGameHit(optIdx);
    });
  }

  function advanceGame() {
    const g = state.game;
    if (!g || g.phase !== 'play' || !g.feedback?.correct) return;
    g.timer = 0;
    g.feedback = null;
    g.locked = false;
    g.firing = false;
    g.wrongThisRound = false;
    if (g.index + 1 >= g.questions.length) { finishGame(); return; }
    g.index += 1;
    renderGamePlay({ autoplay: true });
  }

  function finishGame() {
    const g = state.game;
    if (!g) return;
    stopHard();
    if (g.timer) { clearTimeout(g.timer); g.timer = 0; }
    const total = g.questions.length;
    const solved = g.answers.length;
    const firstTry = g.answers.filter(a => a.correct).length;
    const rec = getGameRecord(g.kind);
    const prevBest = Math.min(total, rec.best);
    const best = Math.max(prevBest, firstTry);
    state.games[g.kind] = {
      best,
      played: rec.played + 1,
      correct: rec.correct + solved,
      bestCombo: Math.max(rec.bestCombo, g.bestCombo),
    };
    saveProgress();
    state.lastGameResult = {
      kind: g.kind, catId: g.catId, total, solved, firstTry,
      bestCombo: g.bestCombo, best, isNewBest: firstTry > prevBest,
    };
    g.phase = 'result';
    sfx('complete');
    renderGameResult();
  }

  /* ---------- 第 5 站：单词游戏屋首页（两款游戏入口） ---------- */
  function renderGames() {
    stopHard();
    scene.classList.remove('hide-zh');
    state.lesson = null;
    state.quiz = null;
    state.wquiz = null;
    if (state.game && state.game.timer) clearTimeout(state.game.timer);
    state.game = null;
    state.play = { mode: null, paraIndex: -1 };
    state.route = { name: 'games', id: null };

    let totalPlayed = 0;
    const cards = GAME_KINDS.map((kind, i) => {
      const def = GAME_DEFS[kind];
      const rec = getGameRecord(kind);
      totalPlayed += rec.played;
      const value = Math.round((rec.best / GAME_SIZE) * 100);
      return `
        <button class="game-card ${def.cls} focusable" data-action="goto-game" data-id="${kind}" ${i === 0 ? 'data-autofocus' : ''}
          aria-label="${esc(def.name)}，最高一次答对 ${rec.best} / ${GAME_SIZE} 题${rec.played ? '，已玩 ' + rec.played + ' 局' : ''}">
          <span class="gcard-top">
            <span class="gcard-kicker">听音辨词 · ${GAME_SIZE} 题一局</span>
            <span class="gcard-emoji anim-${i === 0 ? 'wiggle' : 'float'}" aria-hidden="true">${def.emoji}</span>
          </span>
          <span class="gcard-name">${esc(def.name)}</span>
          <span class="gcard-en">${esc(def.en)}</span>
          <span class="gcard-desc">${esc(def.desc)}</span>
          <span class="gcard-tags">${def.tags.map(tag => `<span class="gcard-tag">${tag}</span>`).join('')}</span>
          <span class="gcard-progress">
            <span class="ch-bar"><i style="width:${value}%"></i></span>
            <span class="gcard-count">最高一次答对 ⭐ ${rec.best} / ${GAME_SIZE}${rec.played ? ` · 已玩 ${rec.played} 局` : ' · 还没玩过，快来试试吧'}</span>
          </span>
          <span class="gcard-foot">${rec.played ? '再玩一局 →' : '开始玩 →'}</span>
        </button>`;
    }).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen games-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="home">← 首页</button>
          <div class="lesson-title">
            <span class="chip">第 5 站 · 玩中学</span>
            <h1>单词游戏屋 <em>听发音 · ${GAME_SIZE} 题一局 · 边玩边记单词</em></h1>
          </div>
          <div class="top-pills"><span class="pill">🎮 已玩 <b>${totalPlayed}</b> 局</span></div>
        </header>
        <main class="games-main">
          <div class="game-cards">${cards}</div>
        </main>
        <footer class="lesson-actions">
          <div class="lesson-tip">选一个游戏按 <b>OK</b> 进去 → 先选一类单词 → 听英文发音，砸地鼠或开大炮打气球。答错不扣分、没有时间限制，慢慢听、慢慢选。</div>
        </footer>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------- 开局前：选一类单词 ---------- */
  function renderGamePick() {
    stopHard();
    scene.classList.remove('hide-zh');
    const g = state.game;
    if (!g) return;
    g.phase = 'pick';
    const def = GAME_DEFS[g.kind];
    if (!def) return;
    state.route = { name: g.kind, id: null };
    const f = state.data.foundations;
    const seenInCat = cat => {
      const ids = new Set(cat.words.map(word => word.id));
      return getWordRecord(cat.id, cat.words.length).seen.filter(id => ids.has(id)).length;
    };
    /* 默认焦点（v3.11.3）：已听单词最多的那个分类（都没听过就是第一个分类）；出题一律用整类全部单词 */
    const recCat = [...f.categories].sort((a, b) => seenInCat(b) - seenInCat(a))[0] || f.categories[0];

    const cards = f.categories.map(cat => {
      const info = gamePoolInfo(cat);
      const seen = seenInCat(cat);
      return `
        <button class="gcat-card focusable cat-tint-${cat.tint}" data-action="start-game" data-kind="${g.kind}" data-cat="${cat.id}"
          ${cat.id === recCat.id ? 'data-autofocus' : ''}
          aria-label="${esc(cat.zh)} ${esc(cat.en)}，整类 ${cat.words.length} 个词出题">
          <span class="gcat-emoji" aria-hidden="true">${cat.emoji}</span>
          <span class="gcat-name">${esc(cat.zh)}</span>
          <span class="gcat-en">${esc(cat.en)}</span>
          <span class="gcat-note">整类 ${info.words.length} 个词</span>
          <span class="gcat-progress">已听 ${seen} / ${cat.words.length}</span>
        </button>`;
    }).join('');

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen games-screen pick-screen">
        <header class="topbar">
          <button class="back-btn focusable" data-action="goto-games">← 游戏屋</button>
          <div class="lesson-title">
            <span class="chip">第 5 站 · ${esc(def.name)}</span>
            <h1>${def.emoji} ${esc(def.name)} <em>先选一类单词</em></h1>
          </div>
          <div class="top-pills"><span class="pill">🏆 最高 ⭐ <b>${getGameRecord(g.kind).best}</b> / ${GAME_SIZE}</span></div>
        </header>
        <main class="games-main pick-main">
          <p class="pick-lead">听英文发音，${esc(def.actionVerb)}对应的图片或单词。每一类都用整类全部单词随机出题（一局 10 题，同一局不重复），没学过的词也能边玩边认识。</p>
          <div class="gcat-grid">${cards}</div>
        </main>
        <footer class="lesson-actions"><div class="lesson-tip">${esc(def.pickTip)}</div></footer>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------- 游戏中：打地鼠 / 大炮打气球 ---------- */
  function renderGamePlay(opts = {}) {
    stopHard();
    scene.classList.remove('hide-zh');
    const g = state.game;
    if (!g || g.phase !== 'play') return;
    const def = GAME_DEFS[g.kind];
    const cat = findCat(g.catId);
    if (!def || !cat) return;
    state.route = { name: g.kind, id: g.catId };
    const q = g.questions[g.index];
    const total = g.questions.length;
    const firstTry = g.answers.filter(a => a.correct).length;
    const dots = g.questions.map((_, i) => {
      const a = g.answers[i];
      const cls = i === g.index ? 'active' : a ? (a.correct ? 'ok' : 'bad') : '';
      return `<span class="qp-dot ${cls}"></span>`;
    }).join('');
    const promptText = `👂 听一听 · ${def.actionVerb}对应的${q.mode === 'pic' ? (g.kind === 'cannon' ? '图片气球' : '图片') : (g.kind === 'cannon' ? '单词气球' : '英文单词')}`;

    let autofocusUsed = false;
    let boardHtml = '';
    if (g.kind === 'mole') {
      const slotOpt = new Array(9).fill(-1);
      q.slots.forEach((slot, optIdx) => { slotOpt[slot] = optIdx; });
      const cells = [];
      for (let slot = 0; slot < 9; slot += 1) {
        const optIdx = slotOpt[slot];
        if (optIdx < 0) { cells.push('<span class="mole-hole empty" aria-hidden="true"></span>'); continue; }
        const opt = q.options[optIdx];
        const delay = (slot % 3) * 0.08 + Math.floor(slot / 3) * 0.06;
        const af = !autofocusUsed ? 'data-autofocus' : '';
        if (!autofocusUsed) autofocusUsed = true;
        cells.push(`
          <button class="mole-hole mole-slot focusable" data-action="game-hit" data-opt="${optIdx}" data-slot="${slot}"
            style="--pop-delay:${delay.toFixed(2)}s" ${af} aria-label="地鼠 ${optIdx + 1}：${q.mode === 'pic' ? esc(opt.zh) : esc(opt.en)}">
            <span class="mole-face">${gameOptionInner(opt, q.mode, 'mole')}<span class="mole-badge" aria-hidden="true"></span></span>
            <span class="mole-mound" aria-hidden="true"></span>
          </button>`);
      }
      boardHtml = `
        <div class="mole-board" data-answer="${q.options.findIndex(o => o.id === q.target.id)}" data-qmode="${q.mode}" data-word="${esc(q.target.en)}">
          ${cells.join('')}
        </div>`;
    } else {
      const balloons = q.options.map((opt, optIdx) => {
        const pos = BALLOON_POS[q.slots[optIdx] ?? 0] || BALLOON_POS[0];
        const af = !autofocusUsed ? 'data-autofocus' : '';
        if (!autofocusUsed) autofocusUsed = true;
        return `
          <button class="balloon focusable" data-action="cannon-fire" data-opt="${optIdx}" data-slot="${q.slots[optIdx]}" style="left:${pos.left}%;top:${pos.top}%;--sway-delay:${(optIdx * 0.6).toFixed(1)}s"
            ${af} aria-label="气球 ${optIdx + 1}：${esc(opt.en)} ${esc(opt.zh)}">
            <span class="balloon-float">
              <span class="balloon-body b-${q.slots[optIdx]}">${gameOptionInner(opt, q.mode, 'cannon')}<span class="balloon-badge" aria-hidden="true"></span></span>
              <span class="balloon-string" aria-hidden="true"></span>
            </span>
          </button>`;
      }).join('');
      boardHtml = `
        <div class="cannon-sky" data-answer="${q.options.findIndex(o => o.id === q.target.id)}" data-qmode="${q.mode}" data-word="${esc(q.target.en)}">
          ${balloons}
          <span class="cannon-ball" aria-hidden="true"></span>
          <div class="cannon" aria-hidden="true">
            <span class="cannon-pivot"></span>
            <span class="cannon-barrel"><span class="cannon-muzzle"></span></span>
            <span class="cannon-body"></span>
          </div>
        </div>`;
    }

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen games-screen game-screen ${g.kind === 'mole' ? 'mole-screen' : 'cannon-screen'}">
        <header class="topbar">
          <button class="back-btn focusable" data-action="goto-games">← 游戏屋</button>
          <div class="quiz-progress">
            <span class="chip">第 5 站 · ${esc(def.name)} · ${cat.emoji} ${esc(cat.zh)}</span>
            <div class="qp-dots">${dots}</div>
            <span class="qp-count" data-game-count>第 <b>${g.index + 1}</b> / ${total} 题</span>
          </div>
          <div class="top-pills">
            <span class="pill" data-game-combo>🔥 连击 <b>×${g.combo}</b></span>
            <span class="pill" data-game-correct>⭐ 答对 <b>${firstTry}</b></span>
          </div>
        </header>
        <main class="game-main">
          <div class="game-prompt">
            <button class="listen-btn game-listen focusable" data-action="game-replay">🔊 再听一遍</button>
            <div class="game-prompt-text">
              <span class="game-mode" data-game-mode>${promptText}</span>
              <span class="game-sub">单词来自「${esc(cat.zh)}」整类 ${g.poolCount} 个词随机出题 · 答错不扣分，可以再试</span>
            </div>
          </div>
          <div class="game-board">${boardHtml}</div>
        </main>
      </div>`;

    if (g.kind === 'cannon') {
      scene.querySelectorAll('.balloon').forEach(el => {
        el.addEventListener('focus', () => aimCannon(Number(el.dataset.opt)));
      });
    }
    focusBySelector('[data-autofocus]');
    if (opts.autoplay) playGamePrompt();
  }

  /* ---------- 游戏成绩页 ---------- */
  function renderGameResult() {
    stopHard();
    scene.classList.remove('hide-zh');
    const g = state.game;
    const res = state.lastGameResult;
    const def = res ? GAME_DEFS[res.kind] : null;
    const cat = res ? findCat(res.catId) : null;
    if (!g || !res || !def || !cat) { location.hash = '#/games'; return; }
    state.route = { name: 'gameresult', id: res.kind };
    const total = res.total;
    const starsHtml = Array.from({ length: total }, (_, i) => `<span class="result-star ${i < res.firstTry ? 'on' : ''}">★</span>`).join('');
    const confettiColors = ['#FFD84D', '#FF7A6B', '#32C7A0', '#8C7BFF', '#6FD6FF', '#FF9F43'];
    const confetti = Array.from({ length: 26 }, (_, i) => {
      const left = (i * 37 + 13) % 100;
      const delay = ((i * 17) % 20) / 10;
      const duration = 2.4 + ((i * 7) % 16) / 10;
      const color = confettiColors[i % confettiColors.length];
      const size = 12 + (i % 4) * 5;
      return `<i style="left:${left}%;background:${color};width:${size}px;height:${size * (i % 2 ? 1 : 2)}px;animation-delay:${delay}s;animation-duration:${duration}s"></i>`;
    }).join('');
    const heading = res.firstTry === total
      ? (res.kind === 'mole' ? '全对！打地鼠大王！' : '全对！神炮手！')
      : res.firstTry === 0
        ? '完成啦，再玩一次会更棒！'
        : '太棒了，闯关成功！';
    const rec = getGameRecord(res.kind);
    const otherKind = res.kind === 'mole' ? 'cannon' : 'mole';
    const otherDef = GAME_DEFS[otherKind];

    if (window.Annot) window.Annot.autoClear();
    scene.innerHTML = `
      <div class="screen result-screen">
        <div class="confetti" aria-hidden="true">${confetti}</div>
        <div class="result-card">
          <div class="result-mascot" aria-hidden="true">${def.emoji}</div>
          <p class="eyebrow">WORD GAMES COMPLETE · ${esc(def.en)}</p>
          <h1 class="result-title">${heading}</h1>
          <p class="result-sub">${def.emoji} ${esc(def.name)} <em>· ${cat.emoji} ${esc(cat.zh)} ${esc(cat.en)}</em></p>
          <div class="result-stars" aria-label="一次答对 ${res.firstTry} 题，共 ${total} 题">${starsHtml}</div>
          <p class="result-score">一次答对 <b>${res.firstTry}</b> / ${total} 题 · 最高连击 ×${res.bestCombo}${res.isNewBest && res.firstTry > 0 ? ' · 新纪录！' : ''}</p>
          <div class="result-actions result-actions-wq">
            <div class="result-actions-row">
              <button class="btn btn-primary focusable" data-action="restart-game" data-autofocus>🔄 再玩一局（${cat.emoji} ${esc(cat.zh)}）</button>
            </div>
            <div class="result-actions-row">
              <button class="btn btn-ghost focusable" data-action="change-cat">🗂 换一类单词</button>
              <button class="btn btn-ghost focusable" data-action="goto-game" data-id="${otherKind}">${otherDef.emoji} 去玩${esc(otherDef.name)}</button>
              <button class="btn btn-ghost focusable" data-action="home">🏠 返回主页</button>
            </div>
          </div>
          <p class="result-next">单词游戏屋 · ${esc(def.name)} 最高 ⭐ ${rec.best} / ${GAME_SIZE} · 已玩 ${rec.played} 局</p>
        </div>
      </div>`;
    focusBySelector('[data-autofocus]');
  }

  /* ---------------- 路由 ---------------- */
  function parseRoute() {
    const raw = location.hash.replace(/^#\/?/, '');
    const [name = 'home', id = null] = raw.split('/').filter(Boolean);
    return { name, id };
  }

  const ROUTE_NAMES = ['home', 'stories', 'letters', 'letter', 'words', 'wordcat', 'wordquiz', 'wordresult', 'games', 'mole', 'cannon', 'gameresult', 'lesson', 'quiz', 'result'];

  function handleRoute() {
    if (!state.data) return;
    hideToast();
    const { name, id } = parseRoute();
    if (!ROUTE_NAMES.includes(name)) {
      location.replace('#/home');
      return;
    }
    scene.classList.remove('hide-zh');
    /* 离开游戏相关页面时清掉当前对局（同时取消待跳下一题的定时器），避免后台继续推进 / 误触发 */
    if (!['mole', 'cannon', 'gameresult'].includes(name) && state.game) {
      if (state.game.timer) clearTimeout(state.game.timer);
      state.game = null;
    }

    if (name === 'home') { renderLobby(); return; }
    if (name === 'stories') { renderHome(); return; }
    if (name === 'letters') { renderLetters(); return; }
    if (name === 'letter') { renderLetter(id); return; }
    if (name === 'words') { renderWords(); return; }
    if (name === 'wordcat') {
      if (!findCat(id)) { location.replace('#/words'); return; }
      renderWordCat(id);
      return;
    }
    if (name === 'wordquiz') {
      if (!findCat(id)) { location.replace('#/words'); return; }
      /* v3.11.10：只考听过的词；听过的不足 3 个出不了三选一，回分类页提示先去听单词 */
      state.wquiz = makeWQuiz(id);
      if (!state.wquiz) {
        state.pendingToast = '先点单词听一听（至少 3 个），再来「听一听 · 选图片」吧';
        location.replace(`#/wordcat/${id}`);
        return;
      }
      renderWordQuiz({ autoplay: true });
      return;
    }
    if (name === 'wordresult') { renderWordResult(id); return; }

    /* v3.11.0 第 5 站 · 单词游戏屋： #/games 游戏屋 → #/<游戏> 选词库 → #/<游戏>/<分类> 开局 → 成绩页 */
    if (name === 'games') { renderGames(); return; }
    if (name === 'mole' || name === 'cannon') {
      if (id) {
        if (!findCat(id)) { location.replace(`#/${name}`); return; }
        state.game = makeGame(name, id);
        if (!state.game) { location.replace(`#/${name}`); return; }
        renderGamePlay({ autoplay: true });
      } else {
        state.game = makeGame(name, null);
        if (!state.game) { location.replace('#/games'); return; }
        renderGamePick();
      }
      return;
    }
    if (name === 'gameresult') {
      if (state.game && state.lastGameResult && state.lastGameResult.kind === id) { renderGameResult(); return; }
      location.replace('#/games');
      return;
    }

    // 以下为「句子故事」相关路由
    const lesson = findLesson(id);
    if (!lesson) { location.replace('#/stories'); return; }
    if (name === 'lesson') {
      const autoplay = state.autoplayLessonId === id;
      state.autoplayLessonId = null;
      renderLesson(id, { autoplay });
      return;
    }
    if (name === 'quiz') {
      state.lesson = lesson;
      state.quiz = makeQuiz(lesson);
      state.route = { name: 'quiz', id };
      renderQuiz({ autoplay: true });
      return;
    }
    renderResult(id);
  }

  // 遥控器“返回”键：按层级退回上一级
  function goBack() {
    const route = state.route;
    switch (route.name) {
      case 'home': return;
      case 'stories':
      case 'letters':
      case 'words':
        location.hash = '#/home';
        return;
      case 'letter':
        location.hash = '#/letters';
        return;
      case 'wordcat':
        location.hash = '#/words';
        return;
      case 'wordquiz':
      case 'wordresult':
        location.hash = `#/wordcat/${route.id}`;
        return;
      case 'games':
        location.hash = '#/home';
        return;
      case 'mole':
      case 'cannon':
      case 'gameresult':
        location.hash = '#/games';
        return;
      case 'lesson':
      case 'result':
        location.hash = '#/stories';
        return;
      case 'quiz':
        if (state.quiz) backToLesson();
        return;
      default:
        location.hash = '#/home';
    }
  }

  function startQuiz() {
    if (!state.lesson) return;
    const id = state.lesson.id;
    stopHard();
    location.hash = `#/quiz/${id}`;
  }

  /* ---------------- 焦点与遥控器导航 ---------------- */
  function getFocusables() {
    return Array.from(scene.querySelectorAll('.focusable:not([disabled])')).filter(el => {
      const rect = el.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2;
    });
  }

  function focusEl(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  }

  function focusBySelector(selector) {
    const el = scene.querySelector(selector);
    if (el) { focusEl(el); return; }
    const first = getFocusables()[0];
    if (first) focusEl(first);
  }

  function focusFirst() {
    const target = scene.querySelector('[data-autofocus]:not([disabled])') || getFocusables()[0];
    if (target) focusEl(target);
  }

  function pickDirection(from, candidates, key) {
    const a = from.getBoundingClientRect();
    const acx = a.left + a.width / 2;
    const acy = a.top + a.height / 2;
    let best = null;
    let bestScore = Infinity;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    // 在字母 / 单词 / 分类 / 选项网格内左右移动时不“跳出”网格（走到行尾就停住，避免误触底栏按钮）
    const grid = from.closest('.letters-grid, .word-grid, .cat-grid, .wq-options');
    const pool = grid && horizontal ? candidates.filter(el => grid.contains(el)) : candidates;
    if (pool.length === 0) return null;

    for (const candidate of pool) {
      const b = candidate.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) continue;
      const bcx = b.left + b.width / 2;
      const bcy = b.top + b.height / 2;
      const dx = bcx - acx;
      const dy = bcy - acy;
      let score;
      if (horizontal) {
        const dir = key === 'ArrowRight' ? 1 : -1;
        const primary = dx * dir;
        if (primary <= 6) continue;
        const overlapY = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        const minH = Math.min(a.height, b.height);
        const sameRow = overlapY > minH * 0.35;
        score = primary + (sameRow ? Math.abs(dy) * 0.35 : Math.abs(dy) * 2.2);
      } else {
        const dir = key === 'ArrowDown' ? 1 : -1;
        const primary = dy * dir;
        if (primary <= 6) continue;
        const overlapX = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
        const minW = Math.min(a.width, b.width);
        const aligned = overlapX > minW * 0.25;
        score = primary + Math.abs(dx) * (aligned ? 0.3 : 1.7);
      }
      if (score < bestScore) { bestScore = score; best = candidate; }
    }
    return best;
  }

  /* 单词游戏屋对局的方向键导航：
     - 打地鼠：按 3×3 洞口（data-slot 0–8）上下左右找最近的、还能选的地鼠；最上一行再按 ↑ 到「再听一遍」
     - 大炮：气球按 data-slot 0–3 从左到右横排，←→ 找左右相邻、还能选的气球；按 ↑ 到「再听一遍」
     返回：下一个焦点元素；null 表示留在原地（到边界了）；undefined 表示当前焦点不在题目区，交给通用逻辑 */
  function gameNavDirection(current, key) {
    const board = scene.querySelector('.mole-board, .cannon-sky');
    const listen = scene.querySelector('[data-action="game-replay"]');
    if (!board) return undefined;
    const inBoard = board.contains(current);
    const onListen = Boolean(listen && current === listen);
    /* 顶栏「← 游戏屋」等不在题目区的焦点不出手，交给通用方向键逻辑 */
    if (!inBoard && !onListen) return undefined;
    const opts = Array.from(board.querySelectorAll('.focusable')).filter(el => {
      if (el.dataset.dead === '1') return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    });
    if (opts.length === 0) return null;
    const isMole = board.classList.contains('mole-board');
    const slotOf = el => Number(el.dataset.slot);
    const sorted = [...opts].sort((a, b) => slotOf(a) - slotOf(b));
    const nearestByX = (els, cx) => els.reduce((best, el) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - cx);
      return d < best.d ? { el, d } : best;
    }, { el: null, d: Infinity }).el;

    if (onListen) {
      if (key !== 'ArrowDown') return null;
      const lr = listen.getBoundingClientRect();
      return nearestByX(sorted, lr.left + lr.width / 2) || sorted[0];
    }

    const cur = slotOf(current);
    if (isMole) {
      const row = Math.floor(cur / 3);
      const col = cur % 3;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const dir = key === 'ArrowLeft' ? -1 : 1;
        const sameRow = opts.filter(el => Math.floor(slotOf(el) / 3) === row && ((slotOf(el) % 3) - col) * dir > 0);
        sameRow.sort((a, b) => Math.abs((slotOf(a) % 3) - col) - Math.abs((slotOf(b) % 3) - col));
        return sameRow[0] || null;
      }
      const dir = key === 'ArrowUp' ? -1 : 1;
      const vertical = opts.filter(el => (Math.floor(slotOf(el) / 3) - row) * dir > 0);
      if (vertical.length === 0) {
        if (key === 'ArrowUp' && listen) return listen;
        return null;
      }
      /* 同列优先，否则列距近的优先，再比行距 */
      vertical.sort((a, b) => {
        const sa = slotOf(a); const sb = slotOf(b);
        const da = (Math.floor(sa / 3) - row) * dir + Math.abs((sa % 3) - col) * 0.65;
        const db = (Math.floor(sb / 3) - row) * dir + Math.abs((sb % 3) - col) * 0.65;
        return da - db;
      });
      return vertical[0];
    }

    /* 大炮打气球 */
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dir = key === 'ArrowLeft' ? -1 : 1;
      const side = sorted.filter(el => (slotOf(el) - cur) * dir > 0);
      return dir < 0 ? (side[side.length - 1] || null) : (side[0] || null);
    }
    if (key === 'ArrowUp' && listen) return listen;
    return null;
  }

  function handleKeydown(event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const key = event.key;
    if (key === 'Escape' || key === 'Backspace') {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      event.preventDefault();
      goBack();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    event.preventDefault();
    const active = document.activeElement;
    const current = active && active.closest ? active.closest('.focusable') : null;
    const candidates = getFocusables().filter(el => el !== current && !el.disabled);
    if (!current) { focusFirst(); return; }
    /* 单词游戏屋对局中：方向键只在题目区（地鼠 / 气球 + 再听一遍）内移动 */
    if (state.route.name === 'mole' || state.route.name === 'cannon') {
      const gameNav = gameNavDirection(current, key);
      if (gameNav === null) return;
      if (gameNav) { focusEl(gameNav); return; }
    }
    const next = pickDirection(current, candidates, key);
    if (next) { focusEl(next); return; }
    /* 单词页 5×2 网格：在行尾按 → / 行首按 ← 时自动翻到上一页 / 下一页，并落在新页同一行的第一张 / 最后一张 */
    if (state.route.name === 'wordcat' && current.classList.contains('word-card') && (key === 'ArrowLeft' || key === 'ArrowRight')) {
      const cards = Array.from(scene.querySelectorAll('.word-grid .word-card'));
      const idx = cards.indexOf(current);
      const cat = findCat(state.route.id);
      if (idx < 0 || !cat) return;
      const col = idx % WORD_GRID_COLS;
      const row = Math.floor(idx / WORD_GRID_COLS);
      const pageCount = Math.max(1, Math.ceil(cat.words.length / WORDS_PER_PAGE));
      const targetPage = state.wordPage + (key === 'ArrowRight' ? 1 : -1);
      const atEdge = key === 'ArrowRight' ? col === WORD_GRID_COLS - 1 : col === 0;
      if (!atEdge || targetPage < 0 || targetPage >= pageCount) return;
      const rawIdx = targetPage * WORDS_PER_PAGE + row * WORD_GRID_COLS + (key === 'ArrowRight' ? 0 : WORD_GRID_COLS - 1);
      const lastIdx = Math.min(cat.words.length - 1, (targetPage + 1) * WORDS_PER_PAGE - 1);
      const targetWord = cat.words[Math.min(rawIdx, lastIdx)];
      showWordPage(cat.id, targetPage, targetWord?.id);
    }
  }

  /* ---------------- 点击代理 ---------------- */
  function handleClick(event) {
    const button = event.target.closest ? event.target.closest('[data-action]') : null;
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    switch (action) {
      case 'home':
        location.hash = '#/home';
        break;
      case 'goto-stories':
        location.hash = '#/stories';
        break;
      case 'goto-letters':
      case 'letters':
        location.hash = '#/letters';
        break;
      case 'goto-words':
      case 'words':
        location.hash = '#/words';
        break;
      case 'goto-math':
        location.href = 'math/index.html';
        break;
      case 'goto-games':
        if (location.hash === '#/games') renderGames();
        else location.hash = '#/games';
        break;
      case 'goto-game': {
        const kind = button.dataset.id;
        if (!GAME_KINDS.includes(kind)) break;
        const target = `#/${kind}`;
        if (location.hash === target) { state.game = makeGame(kind, null); renderGamePick(); }
        else location.hash = target;
        break;
      }
      case 'start-game': {
        const kind = button.dataset.kind;
        const catId = button.dataset.cat;
        if (!GAME_KINDS.includes(kind) || !findCat(catId)) break;
        const target = `#/${kind}/${catId}`;
        if (location.hash === target) {
          state.game = makeGame(kind, catId);
          if (state.game) renderGamePlay({ autoplay: true });
        } else location.hash = target;
        break;
      }
      case 'game-replay':
        playGamePrompt();
        break;
      case 'game-hit':
        commitGameHit(Number(button.dataset.opt));
        break;
      case 'cannon-fire':
        fireCannon(Number(button.dataset.opt));
        break;
      case 'restart-game': {
        const kind = state.game?.kind || state.lastGameResult?.kind;
        const catId = state.game?.catId || state.lastGameResult?.catId;
        if (!GAME_KINDS.includes(kind) || !findCat(catId)) break;
        const target = `#/${kind}/${catId}`;
        if (location.hash === target) {
          state.game = makeGame(kind, catId);
          if (state.game) renderGamePlay({ autoplay: true });
        } else location.hash = target;
        break;
      }
      case 'change-cat': {
        const kind = state.game?.kind || state.lastGameResult?.kind;
        if (!GAME_KINDS.includes(kind)) break;
        const target = `#/${kind}`;
        if (location.hash === target) { state.game = makeGame(kind, null); renderGamePick(); }
        else location.hash = target;
        break;
      }
      case 'open-letter': {
        const id = button.dataset.id;
        if (!findLetter(id)) return;
        state.autoplayLetterId = id;
        location.hash = `#/letter/${id}`;
        break;
      }
      case 'play-letter':
        playLetterAudio(findLetter(state.route.id));
        break;
      case 'open-wordcat': {
        const id = button.dataset.id;
        if (!findCat(id)) return;
        location.hash = `#/wordcat/${id}`;
        break;
      }
      case 'play-word':
        playWord(button.dataset.cat, button.dataset.id, button.closest('.word-card'));
        break;
      case 'word-page': {
        const dir = Number(button.dataset.dir) || 0;
        if (state.route.name === 'wordcat' && dir) showWordPage(state.route.id, state.wordPage + dir, null);
        break;
      }
      case 'start-wordquiz': {
        const id = button.dataset.id;
        if (!findCat(id)) return;
        /* v3.11.10：小测只考听过的词，听过的不足 3 个时先回单词卡听几个词 */
        if (wQuizSeenWords(id).length < WQUIZ_MIN_SEEN) {
          showToast('先点单词听一听（至少 3 个），再来「听一听 · 选图片」吧');
          break;
        }
        location.hash = `#/wordquiz/${id}`;
        break;
      }
      case 'wq-replay':
        playWQAudio();
        break;
      case 'wq-answer':
        commitWAnswer(button.dataset.id);
        break;
      case 'wq-next':
        nextWQuestion();
        break;
      case 'open-lesson': {
        const id = button.dataset.id;
        if (!findLesson(id)) return;
        state.autoplayLessonId = id;
        location.hash = `#/lesson/${id}`;
        break;
      }
      case 'play-all':
        togglePlayAll();
        break;
      case 'play-para': {
        const index = Number(button.dataset.index);
        if (state.route.name === 'lesson') playLesson([index], 'one');
        break;
      }
      case 'toggle-zh':
        toggleTranslation(button);
        break;
      case 'start-quiz':
        startQuiz();
        break;
      case 'back-to-lesson':
        backToLesson();
        break;
      case 'replay-question':
        playQuizPrompt();
        break;
      case 'quiz-answer':
        answerChoice(button.dataset.value);
        break;
      case 'tile':
        pickTile(Number(button.dataset.tileIndex));
        break;
      case 'delete-letter':
        deleteLetter();
        break;
      case 'clear-letters':
        clearLetters();
        break;
      case 'submit-word':
        submitWord();
        break;
      case 'next-question':
        nextQuestion();
        break;
      case 'retry-quiz': {
        const id = button.dataset.id;
        if (!findLesson(id)) return;
        location.hash = `#/quiz/${id}`;
        break;
      }
      default:
        break;
    }
  }

  /* ---------------- 启动 ---------------- */
  async function boot() {
    fitStage();
    window.addEventListener('resize', fitStage);
    window.addEventListener('orientationchange', fitStage);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitStage);
      window.visualViewport.addEventListener('scroll', fitStage);
    }
    [80, 320, 900, 2000].forEach(ms => setTimeout(fitStage, ms));
    document.addEventListener('keydown', handleKeydown);
    scene.addEventListener('click', handleClick);
    window.addEventListener('hashchange', handleRoute);

    try {
      const quizZhPromise = fetch('data/quiz-zh.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
      const [lessonsRes, foundationsRes, quizZhData] = await Promise.all([
        fetch('data/lessons.json', { cache: 'no-cache' }),
        fetch('data/foundations.json', { cache: 'no-cache' }),
        quizZhPromise,
      ]);
      if (!lessonsRes.ok) throw new Error(`课程数据 HTTP ${lessonsRes.status}`);
      if (!foundationsRes.ok) throw new Error(`字母单词数据 HTTP ${foundationsRes.status}`);
      const lessonsData = await lessonsRes.json();
      const foundationsData = await foundationsRes.json();
      if (!lessonsData || !Array.isArray(lessonsData.lessons) || lessonsData.lessons.length === 0) throw new Error('课程数据为空');
      if (!foundationsData || !Array.isArray(foundationsData.letters) || !Array.isArray(foundationsData.categories)) throw new Error('字母单词数据为空');
      state.data = { lessons: lessonsData.lessons, foundations: foundationsData, quizZh: quizZhData || {} };
      const store = loadStore();
      state.progress = store.progress;
      state.found = { letters: store.letters, words: store.words };
      state.games = {
        mole: { best: 0, played: 0, correct: 0, bestCombo: 0, ...(store.games?.mole || {}) },
        cannon: { best: 0, played: 0, correct: 0, bestCombo: 0, ...(store.games?.cannon || {}) },
      };
      handleRoute();
    } catch (error) {
      if (window.Annot) window.Annot.autoClear();
      scene.innerHTML = `
        <div class="boot-screen error">
          <div class="boot-orb" aria-hidden="true"><img src="icons/icon-192.png" alt="" draggable="false" /></div>
          <h1>课程没有加载成功</h1>
          <p>请通过本地网页服务器打开（不要直接双击 index.html），然后刷新重试。</p>
          <p class="boot-detail">${esc(error?.message || '未知错误')}</p>
        </div>`;
    }

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      /* v3.11.17：新版本 Service Worker 接管后自动刷新一次，避免电视常驻页面一直跑旧缓存；
         只在「本来已有旧 SW 在管、随后被新 SW 接管」时刷新，首次安装不刷新，8 秒内只刷新一次防循环 */
      try {
        const sw = navigator.serviceWorker;
        const hadCtrl = !!sw.controller;
        let swReloading = false;
        sw.addEventListener('controllerchange', () => {
          if (!hadCtrl || swReloading) return;
          swReloading = true;
          try {
            const last = Number(sessionStorage.getItem('swReloadAt') || 0);
            if (Date.now() - last < 8000) return;
            sessionStorage.setItem('swReloadAt', String(Date.now()));
          } catch (e) { /* ignore */ }
          location.reload();
        });
      } catch (e) { /* ignore */ }
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  boot();
})();
