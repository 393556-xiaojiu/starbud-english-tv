#!/usr/bin/env node
/* 把 app.src.js 转译为兼容电视端旧内核（Chrome / Android WebView 66+）的 app.js
 * 用法：node scripts/build-compat.mjs
 * 说明：app.src.js 是唯一源码；app.js 是生成物（保留 async/await、箭头函数等 Chrome 66 已支持的语法，
 *       只把 Chrome 66 不认识的 ?? / ?. 等降级）。改代码请改 app.src.js 后重新运行本脚本。 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { transformSync } from 'esbuild';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SRC = path.join(ROOT, 'app.src.js');
const OUT = path.join(ROOT, 'app.js');
/* Chrome 66 = 本机小米电视 Android 9 的系统 WebView 版本，也是 TVBro 等电视浏览器实际使用的内核 */
const TARGETS = ['chrome66'];

const src = readFileSync(SRC, 'utf8');
const result = transformSync(src, {
  loader: 'js',
  target: TARGETS,
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'warning',
  banner:
    '/* 自动生成：由 app.src.js 经 esbuild 转译（目标 chrome66，兼容旧电视内核）。请勿直接修改本文件；改代码请编辑 app.src.js 后运行 node scripts/build-compat.mjs */',
});
writeFileSync(OUT, result.code);
console.log(`已生成 app.js：${src.length} -> ${result.code.length} 字符，target=${TARGETS.join(',')}`);
