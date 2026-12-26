#!/usr/bin/env node
/* 为句子故事「看图选一选」生成简单中文题干 + 中文题干语音（zh-CN-XiaoxiaoNeural，96kbps MP3）
 * 背景：零基础孩子听不懂英文题干，改为中文提问（如“红色是哪个？”），答对的图片放到题目上，选项只留英文文字。
 * 用法：node scripts/build-quiz-zh.mjs [--force]   （需要 python3 + edge-tts 与联网，仅重新合成时需要）
 * 产物：audio/q_zh_<题目id>.mp3、data/quiz-zh.json；并更新 precache.json（同时 build-foundations 也会自动收录 audio 目录里的 mp3）
 */
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import os from 'node:os';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const AUDIO_DIR = path.join(ROOT, 'audio');
const MAP_FILE = path.join(ROOT, 'data', 'quiz-zh.json');
const FORCE = process.argv.includes('--force');
const VOICE = 'zh-CN-XiaoxiaoNeural';
const RATE = '-6%';
const PYTHON = process.env.PYTHON || 'python3';

const COLOR_ZH = { red: '红色', blue: '蓝色', green: '绿色', yellow: '黄色', white: '白色', black: '黑色', brown: '棕色', orange: '橙色', purple: '紫色' };
function promptZh(q) {
  if (COLOR_ZH[q.answer]) return `${COLOR_ZH[q.answer]}是哪个？`;
  return q.questionZh || q.question || '';
}

const lessons = JSON.parse(readFileSync(path.join(ROOT, 'data', 'lessons.json'), 'utf8')).lessons;
const map = {};
const todo = [];
for (const lesson of lessons) {
  for (const q of lesson.quiz) {
    if (q.type !== 'image_choice') continue;
    const file = `q_zh_${q.id}.mp3`;
    const text = promptZh(q);
    map[q.id] = { file, text };
    const out = path.join(AUDIO_DIR, file);
    if (FORCE || !existsSync(out) || statSync(out).size <= 1200) todo.push({ file, text, out });
  }
}
writeFileSync(MAP_FILE, JSON.stringify(map, null, 2) + '\n');

/* edge-tts 默认 48kbps；复制到临时目录改成 96kbps（与自编字母/单词音频一致），不改用户全局包 */
const TMP = mkdtempSync(path.join(os.tmpdir(), 'starbud-quizzh-'));
let HQ_PYTHONPATH = null;
try {
  const pkgPath = execFileSync(PYTHON, ['-c', 'import edge_tts, os; print(os.path.dirname(edge_tts.__file__))'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const dst = path.join(TMP, 'pypkg', 'edge_tts');
  mkdirSync(path.dirname(dst), { recursive: true });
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

let made = 0; let failed = 0;
for (const item of todo) {
  const tmpOut = item.out + '.part';
  let ok = false;
  for (let attempt = 1; attempt <= 2 && !ok; attempt += 1) {
    try { await synth(item.text, tmpOut); ok = true; } catch (e) { if (attempt === 2) console.error('FAILED', item.file, e.message); }
  }
  if (ok) { cpSync(tmpOut, item.out); try { rmSync(tmpOut, { force: true }); } catch {} made += 1; } else failed += 1;
}
try { rmSync(TMP, { recursive: true, force: true }); } catch {}

/* 同步 precache.json */
const precacheFile = path.join(ROOT, 'precache.json');
const old = JSON.parse(readFileSync(precacheFile, 'utf8'));
const isQz = u => /^\.\/audio\/q_zh_.+\.mp3$/.test(u);
const base = old.filter(u => !isQz(u));
const addMap = './data/quiz-zh.json';
if (!base.includes(addMap)) base.push(addMap);
const files = Object.values(map).map(v => `./audio/${v.file}`).filter(u => existsSync(path.join(ROOT, u))).sort();
writeFileSync(precacheFile, JSON.stringify([...base, ...files], null, 2) + '\n');
console.log(JSON.stringify({ questions: Object.keys(map).length, made, skipped: Object.keys(map).length - todo.length, failed, precacheEntries: base.length + files.length }));
if (failed) process.exitCode = 1;
