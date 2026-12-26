// 从已审计的 Magic English Buddy 固定版本导出 L1 课程与配套音频。
// 用法: node scripts/export-from-upstream.mjs ../magic-english-buddy-tv
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '..');
const upstream = path.resolve(process.argv[2] || path.join(outDir, '..', 'magic-english-buddy-tv'));
const upstreamSrc = path.join(upstream, 'src');

const QUESTION_ZH = {
  'What color is the apple?': '苹果是什么颜色？',
  'Who found the apple?': '谁发现了苹果？',
  'How was the rabbit?': '兔子心情怎么样？',
  'What color is the cat?': '小猫是什么颜色？',
  'What does the cat like to play with?': '小猫喜欢玩什么？',
  'What color is the sky?': '天空是什么颜色？',
  'What color is the sun?': '太阳是什么颜色？',
  'How is mom?': '妈妈是什么样的？',
  'How is dad?': '爸爸是什么样的？',
  'What do I do first?': '我先做什么？',
  'Where do I go?': '我去哪里？',
  'How many apples?': '有几个苹果？',
  'How many bananas?': '有几根香蕉？',
  'What color is the dog?': '小狗是什么颜色？',
  'What can the dog do?': '小狗会做什么？',
  'How are the flowers?': '花儿是什么样的？',
  'How are the trees?': '树木是什么样的？',
  'What color is the car?': '小汽车是什么颜色？',
  'What toy do I have?': '我有什么玩具？',
  'How is the moon?': '月亮是什么样的？',
  'What do the stars do?': '星星在做什么？',
  'What color is the grass?': '小草是什么颜色？',
  'Which animal says "meow"?': '哪种动物“喵喵”叫？',
  'Which animal says "woof"?': '哪种动物“汪汪”叫？',
  'How many eyes do you have?': '你有几只眼睛？',
  'How many fingers do you have?': '你有几根手指？',
  'How is Dad?': '爸爸是什么样的？',
  'How is Mom?': '妈妈是什么样的？',
  'What is the opposite of "big"?': '和 big（大）相反的是？',
  'What is the opposite of "happy"?': '和 happy（开心）相反的是？',
  'What is the opposite of "hot"?': '和 hot（热）相反的是？',
  'What does the cat do?': '小猫在做什么？',
  'What does the fish do?': '小鱼在做什么？',
  'What does the bird do?': '小鸟在做什么？',
  'What color is the ball?': '球是什么颜色？',
  'What do I like to eat?': '我喜欢吃什么？',
  "What is my sister's name?": '我妹妹叫什么名字？',
  'How old is Lily?': 'Lily 几岁了？',
  'Who is the Forest Guardian?': '谁是森林守护者？',
  "What color are the owl's eyes?": '猫头鹰的眼睛是什么颜色？',
  "What color are the owl's feathers?": '猫头鹰的羽毛是什么颜色？',
  'Where should you go next?': '接下来应该去哪里？',
};

const LESSON_EMOJI = {
  l1_001: '🍎', l1_002: '🐱', l1_003: '🌈', l1_004: '👪', l1_005: '☀️',
  l1_006: '🔢', l1_007: '🐶', l1_008: '🌳', l1_009: '🧸', l1_010: '🌙',
  l1_b01: '🎨', l1_b02: '🐾', l1_b03: '🧮', l1_b04: '💛', l1_b05: '🧩',
  l1_c01: '⚡', l1_c02: '🧠', l1_c03: '🐝', l1_c04: '🎧', l1_boss: '🦉',
};

const manifest = JSON.parse(
  fs.readFileSync(path.join(upstreamSrc, 'data/audio/manifest.json'), 'utf8')
);

function audioFor(text, keepWords = false) {
  const clip = manifest.clips[text];
  if (!clip) return null;
  return keepWords
    ? { file: clip.file, duration: clip.duration, words: clip.words }
    : { file: clip.file, duration: clip.duration };
}

const viteEntry = path.join(upstream, 'node_modules/vite/dist/node/index.js');
const { createServer } = await import(pathToFileURL(viteEntry).href);
const server = await createServer({
  root: upstream,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { '@': upstreamSrc } },
});

try {
  const { allStories } = await server.ssrLoadModule('/src/data/index.ts');
  const l1 = allStories.filter(story => story.level === 1);
  const usedFiles = new Set();
  const track = clip => {
    if (clip?.file) usedFiles.add(clip.file);
    return clip;
  };

  const lessons = l1.map(story => {
    const paragraphs = story.content.map(paragraph => ({
      text: paragraph.text,
      translation: paragraph.translation,
      audio: track(audioFor(paragraph.text, true)),
    }));
    const quiz = story.quiz.map(question => {
      if (question.type === 'image_choice') {
        const options = question.options.map(option => ({
          value: option.value,
          text: option.text,
          image: option.image || '',
          audio: track(audioFor(option.text)),
        }));
        return {
          id: question.id,
          type: 'image_choice',
          question: question.question,
          questionZh: QUESTION_ZH[question.question] || '',
          audio: track(audioFor(question.question)),
          options,
          answer: question.correctAnswer,
        };
      }
      if (question.type === 'word_builder') {
        const promptZh = (question.question || '').replace(/^拼出单词[：:]\s*/, '').trim();
        return {
          id: question.id,
          type: 'word_builder',
          question: question.question,
          questionZh: promptZh,
          target: question.correctAnswer,
          letters: [...(question.correctAnswer || '')],
          audio: track(audioFor(question.correctAnswer)),
          answer: question.correctAnswer,
        };
      }
      throw new Error(`Unsupported L1 quiz type: ${question.type}`);
    });
    return {
      id: story.id,
      title: story.title,
      titleCn: story.titleCn,
      emoji: LESSON_EMOJI[story.id] || '🌟',
      paragraphs,
      quiz,
    };
  });

  const audioDir = path.join(outDir, 'audio');
  fs.mkdirSync(audioDir, { recursive: true });
  for (const old of fs.readdirSync(audioDir)) {
    if (old.endsWith('.mp3')) fs.unlinkSync(path.join(audioDir, old));
  }
  for (const file of usedFiles) {
    fs.copyFileSync(path.join(upstream, 'public/audio', file), path.join(audioDir, file));
  }

  const payload = {
    version: 1,
    locale: 'zh-CN',
    source: {
      project: 'xckevin/magic-english-buddy',
      commit: 'ff265bb1aa86fc42a7189d05fa2a6f6a2ce1bf47',
      license: 'CC BY-NC-SA 4.0（仅限非商业）',
    },
    lessons,
  };
  fs.writeFileSync(path.join(outDir, 'data/lessons.json'), JSON.stringify(payload, null, 2) + '\n');

  const precache = [
    './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
    './data/lessons.json', './icons/icon-192.png', './icons/icon-512.png', './icons/icon.svg',
    './audio/README.md',
    ...Array.from(usedFiles).sort().map(file => `./audio/${file}`),
  ];
  fs.writeFileSync(path.join(outDir, 'precache.json'), JSON.stringify(precache, null, 2) + '\n');

  const bytes = Array.from(usedFiles).reduce(
    (sum, file) => sum + fs.statSync(path.join(audioDir, file)).size, 0
  );
  console.log(JSON.stringify({
    lessons: lessons.length,
    paragraphs: lessons.reduce((n, l) => n + l.paragraphs.length, 0),
    questions: lessons.reduce((n, l) => n + l.quiz.length, 0),
    audioFiles: usedFiles.size,
    audioMB: +(bytes / 1048576).toFixed(2),
  }));
} finally {
  await server.close();
}
