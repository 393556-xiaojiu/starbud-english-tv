#!/usr/bin/env node
/* 为句子故事「看图选一选 / 拼一拼单词」答对后的英文朗读生成语音（en-US-AvaNeural，96kbps MP3）
 * 背景（v3.8.0）：答对后除了“太棒了，答对啦！”，再用慢速英文把正确答案读一遍，加深读音印象。
 * 用法：node scripts/build-answer-audio.mjs [--force]   （需要 python3 + edge-tts 与联网，仅重新合成时需要）
 * 产物：audio/qa_<answer>.mp3（36 个答案，按 lessons.json 的 image_choice 答案去重）；
 *      拼一拼单词的 3 个答案（cat / dog / sun）复用题目自带的英文单词音频 question.audio，不重复合成。
 *      并更新 precache.json（同时 build-foundations 也会自动收录 audio 目录里的 mp3）
 */
import { readFileSync, writeFileSync, existsSync, statSync, mkdtempSync, cpSync, rmSync, renameSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const AUDIO_DIR = path.join(ROOT, 'audio');
const FORCE = process.argv.includes('--force');
const VOICE = 'en-US-AvaNeural';
const RATE = '-10%';
const PYTHON = process.env.PYTHON || 'python3';

const lessons = JSON.parse(readFileSync(path.join(ROOT, 'data', 'lessons.json'), 'utf8')).lessons;
const answers = new Map();
for (const lesson of lessons) {
  for (const q of lesson.quiz) {
    if (q.type !== 'image_choice') continue;
    const option = q.options.find(o => o.value === q.answer) || { text: q.answer };
    if (!answers.has(q.answer)) answers.set(q.answer, { file: `qa_${q.answer}.mp3`, text: option.text || q.answer });
  }
}

const todo = [];
for (const [key, item] of answers) {
  const out = path.join(AUDIO_DIR, item.file);
  if (FORCE || !existsSync(out) || statSync(out).size <= 1200) todo.push({ ...item, out });
}
console.log(`答案语音：共 ${answers.size} 个答案，需生成 ${todo.length} 个`);

/* edge-tts 默认 48kbps；复制到临时目录改成 96kbps（与自编字母/单词音频一致），不改用户全局包 */
const TMP = mkdtempSync(path.join(os.tmpdir(), 'starbud-qans-'));
let HQ_PYTHONPATH = null;
try {
  const pkgPath = execFileSync(PYTHON, ['-c', 'import edge_tts, os; print(os.path.dirname(edge_tts.__file__))'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const dst = path.join(TMP, 'pypkg', 'edge_tts');
  cpSync(pkgPath, dst, { recursive: true });
  const com = path.join(dst, 'communicate.py');
  const src = readFileSync(com, 'utf8');
  if (src.includes('audio-24khz-48kbitrate-mono-mp3')) {
    writeFileSync(com, src.replaceAll('audio-24khz-48kbitrate-mono-mp3', 'audio-24khz-96kbitrate-mono-mp3'));
  }
  HQ_PYTHONPATH = path.join(TMP, 'pypkg');
} catch { /* 回退 48kbps */ }

function synth(text, out) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    if (HQ_PYTHONPATH) env.PYTHONPATH = [HQ_PYTHONPATH, env.PYTHONPATH].filter(Boolean).join(path.delimiter);
    const child = spawn(PYTHON, ['-m', 'edge_tts', '--voice', VOICE, `--rate=${RATE}`, '--text', text, '--write-media', out], { stdio: ['ignore', 'pipe', 'pipe'], env });
    let err = '';
    child.stderr.on('data', d => { err += d.toString(); });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0 && existsSync(out) && statSync(out).size > 1200) resolve();
      else reject(new Error(`edge-tts exit=${code} ${err.slice(-300)}`));
    });
  });
}

let made = 0;
let failed = 0;
for (const item of todo) {
  const tmpOut = item.out + '.part';
  let ok = false;
  for (let attempt = 1; attempt <= 2 && !ok; attempt += 1) {
    try {
      await synth(item.text, tmpOut);
      renameSync(tmpOut, item.out);
      ok = true;
      made += 1;
    } catch (e) {
      try { rmSync(tmpOut, { force: true }); } catch { /* ignore */ }
      if (attempt === 2) { console.error('FAILED', item.file, e.message); failed += 1; }
    }
  }
}
try { rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }

/* 同步 precache.json：替换旧的 ./audio/qa_*.mp3 条目 */
const precacheFile = path.join(ROOT, 'precache.json');
const old = JSON.parse(readFileSync(precacheFile, 'utf8'));
const isAnswer = u => /^\.\/audio\/qa_.+\.mp3$/.test(u);
const base = old.filter(u => !isAnswer(u));
const files = [...answers.values()].map(v => `./audio/${v.file}`).filter(u => existsSync(path.join(ROOT, u))).sort();
writeFileSync(precacheFile, JSON.stringify([...base, ...files], null, 2) + '\n');
console.log(JSON.stringify({ answers: answers.size, made, skipped: answers.size - todo.length, failed, precacheEntries: base.length + files.length }));
if (failed) process.exitCode = 1;
