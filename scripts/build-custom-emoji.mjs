#!/usr/bin/env node
/* 生成“系统表情里没有对应图案”的自定义本地 SVG 图标（与 Twemoji 同尺寸 512 画布、扁平可爱风）
 * 产物：icons/emoji/x-<name>.svg（x-num-11…50、x-people-*、x-color-*）
 * 应用在 data/foundations.json 里用 "x:<name>" 作为 emoji 键，build-emoji-assets.mjs 会把它登记进 emoji-map.js。
 * v3.7.0 起水果（x-fruit-*）与身体（x-body-*）改用实物照片 icons/emoji/p-*.png（emoji 键 "p:..."），
 *   下面 fruits / body 的旧自绘代码仅留作历史参考，不再写入文件；脚本会把残留的 x-fruit-*.svg / x-body-*.svg 清掉。
 * 用法：node scripts/build-custom-emoji.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT_DIR = path.join(ROOT, 'icons', 'emoji');

const wrap = inner => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${inner}</svg>\n`;
const leaf = (x, y, rot, fill = '#5BBF5A', vein = '#3F9E45', scale = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${scale})"><path d="M0 0 C 20 -34 62 -46 96 -30 C 82 10 42 26 0 0 Z" fill="${fill}"/><path d="M6 -2 C 34 -12 60 -22 86 -30" stroke="${vein}" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;
const stem = (d, color = '#7A4B2A', w = 16) =>
  `<path d="${d}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
const hi = (cx, cy, rx, ry, rot = -28, o = 0.32) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="#FFFFFF" opacity="${o}"/>`;
const blush = (cx, cy, r, o = 0.3, color = '#FF8A8A') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="${o}"/>`;

/* ---------------- 数字 11–50：仿 Twemoji 键帽（蓝底白字圆角方块） ---------------- */
function numIcon(n) {
  const s = String(n);
  const size = s.length >= 2 ? 236 : 252;
  const y = s.length >= 2 ? 270 : 262;
  return wrap(`<rect width="512" height="512" rx="56" fill="#3B88C3"/><text x="256" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, 'Helvetica Neue', sans-serif" font-weight="700" font-size="${size}" fill="#F5F8FA">${s}</text>`);
}

/* ---------------- 水果（29 个自定义；其余 21 个用 Twemoji） ---------------- */
const fruits = {
  pear: () => wrap(
    stem('M256 136 C 252 108 256 88 268 72') +
    leaf(268, 92, -30, '#63B95A') +
    `<path d="M256 86 C 302 86 334 130 334 186 C 334 238 384 278 384 350 C 384 420 330 462 256 462 C 182 462 128 420 128 350 C 128 278 178 238 178 186 C 178 130 210 86 256 86 Z" fill="#CFE36B"/>` +
    `<path d="M256 86 C 302 86 334 130 334 186 C 334 238 384 278 384 350 C 384 420 330 462 256 462 C 286 420 296 372 292 316 C 288 256 286 178 256 86 Z" fill="#B8D253" opacity="0.55"/>` +
    hi(292, 376, 46, 70, -12, 0.3) + blush(196, 352, 30, 0.28)
  ),
  plum: () => wrap(
    stem('M256 148 C 254 122 258 102 270 86') +
    leaf(268, 104, -24, '#63B95A') +
    `<circle cx="256" cy="304" r="152" fill="#8D5BB8"/>` +
    `<path d="M256 154 C 286 210 288 394 256 454" stroke="#6E4399" stroke-width="12" fill="none" stroke-linecap="round"/>` +
    hi(300, 236, 56, 76, -26, 0.28) + `<circle cx="256" cy="304" r="152" fill="none" stroke="#74489F" stroke-width="10" opacity="0.35"/>`
  ),
  pomegranate: () => wrap(
    `<path d="M214 184 L 202 112 L 236 142 L 256 96 L 276 142 L 310 112 L 298 184 Z" fill="#C9302C"/>` +
    `<circle cx="256" cy="314" r="152" fill="#E5473F"/>` +
    `<circle cx="256" cy="314" r="152" fill="none" stroke="#C2312C" stroke-width="10" opacity="0.35"/>` +
    `<g fill="#FF7B6E" opacity="0.75"><circle cx="214" cy="286" r="13"/><circle cx="256" cy="266" r="13"/><circle cx="298" cy="286" r="13"/><circle cx="234" cy="330" r="13"/><circle cx="280" cy="330" r="13"/><circle cx="256" cy="368" r="13"/></g>` +
    hi(312, 236, 40, 60, -28, 0.3)
  ),
  persimmon: () => wrap(
    `<ellipse cx="256" cy="318" rx="164" ry="140" fill="#F58A2E"/>` +
    `<ellipse cx="256" cy="318" rx="164" ry="140" fill="none" stroke="#DB7018" stroke-width="10" opacity="0.35"/>` +
    `<g fill="#6BAE4B"><ellipse cx="256" cy="196" rx="74" ry="24"/><ellipse cx="256" cy="196" rx="24" ry="74"/><ellipse cx="256" cy="196" rx="56" ry="24" transform="rotate(45 256 196)"/><ellipse cx="256" cy="196" rx="56" ry="24" transform="rotate(-45 256 196)"/></g>` +
    stem('M256 190 C 256 168 262 150 274 138', '#6B4A2A', 14) +
    hi(300, 268, 52, 34, -18, 0.32) + blush(182, 330, 28, 0.25)
  ),
  fig: () => wrap(
    stem('M256 126 L 256 84', '#5E7F3D', 16) +
    leaf(256, 110, -20, '#63B95A') +
    `<path d="M256 96 C 324 164 374 252 374 336 C 374 418 322 464 256 464 C 190 464 138 418 138 336 C 138 252 188 164 256 96 Z" fill="#7C4D9E"/>` +
    `<path d="M256 96 C 286 164 304 250 304 340 C 304 410 286 448 256 464 C 276 420 276 360 270 300 C 264 228 256 160 256 96 Z" fill="#653B87" opacity="0.55"/>` +
    `<path d="M178 340 C 190 400 220 432 256 444 C 292 432 322 400 334 340" stroke="#A275C4" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.6"/>` +
    hi(204, 286, 34, 64, 14, 0.28)
  ),
  papaya: () => wrap(
    `<ellipse cx="256" cy="300" rx="134" ry="200" fill="#6FBF4A"/>` +
    `<ellipse cx="256" cy="300" rx="112" ry="180" fill="#FFB13B"/>` +
    `<ellipse cx="256" cy="300" rx="86" ry="156" fill="#FF9A2E" opacity="0.75"/>` +
    `<ellipse cx="256" cy="300" rx="52" ry="120" fill="#FFC65C"/>` +
    `<g fill="#3E2A20"><circle cx="256" cy="212" r="12"/><circle cx="256" cy="258" r="12"/><circle cx="256" cy="304" r="12"/><circle cx="256" cy="350" r="12"/><circle cx="256" cy="394" r="12"/><circle cx="232" cy="238" r="10"/><circle cx="280" cy="238" r="10"/><circle cx="232" cy="282" r="10"/><circle cx="280" cy="282" r="10"/><circle cx="232" cy="326" r="10"/><circle cx="280" cy="326" r="10"/><circle cx="234" cy="372" r="10"/><circle cx="278" cy="372" r="10"/></g>` +
    hi(210, 190, 28, 56, 18, 0.3)
  ),
  dragonfruit: () => wrap(
    `<g fill="#F06AA8"><path d="M140 190 C 96 160 78 132 84 104 C 118 116 150 148 170 178 Z"/><path d="M372 190 C 416 160 434 132 428 104 C 394 116 362 148 342 178 Z"/><path d="M108 318 C 66 330 42 354 42 384 C 78 382 112 366 138 342 Z"/><path d="M404 318 C 446 330 470 354 470 384 C 434 382 400 366 374 342 Z"/><path d="M256 122 C 232 86 240 56 264 36 C 286 66 288 96 282 130 Z"/></g>` +
    `<ellipse cx="256" cy="308" rx="148" ry="164" fill="#E83E8C"/>` +
    `<g fill="#7AC943"><path d="M180 178 C 160 146 168 116 192 102 C 204 134 204 160 198 186 Z"/><path d="M332 178 C 352 146 344 116 320 102 C 308 134 308 160 314 186 Z"/><ellipse cx="256" cy="204" rx="20" ry="42"/><ellipse cx="152" cy="296" rx="18" ry="38" transform="rotate(-40 152 296)"/><ellipse cx="360" cy="296" rx="18" ry="38" transform="rotate(40 360 296)"/></g>` +
    hi(300, 356, 44, 70, -22, 0.26)
  ),
  lychee: () => wrap(
    stem('M256 150 C 256 118 262 98 276 82', '#7A4B2A', 16) +
    leaf(276, 100, -28, '#5BBF5A') +
    `<circle cx="256" cy="306" r="152" fill="#E44A44"/>` +
    `<g fill="none" stroke="#C43530" stroke-width="8" opacity="0.6"><circle cx="256" cy="306" r="152"/><path d="M256 154 C 214 220 214 392 256 458"/><path d="M256 154 C 298 220 298 392 256 458"/><path d="M104 306 C 170 272 342 272 408 306"/></g>` +
    `<g fill="#F77B6C" opacity="0.85"><circle cx="208" cy="260" r="11"/><circle cx="260" cy="232" r="11"/><circle cx="306" cy="274" r="11"/><circle cx="232" cy="334" r="11"/><circle cx="288" cy="356" r="11"/><circle cx="180" cy="346" r="11"/></g>` +
    hi(312, 234, 38, 54, -28, 0.28)
  ),
  durian: () => wrap(
    stem('M256 128 C 254 100 260 80 274 66', '#7A4B2A', 18) +
    (() => {
      let spikes = '';
      for (let i = 0; i < 18; i += 1) {
        const a = (i / 18) * Math.PI * 2;
        const x = 256 + Math.cos(a) * 150;
        const y = 306 + Math.sin(a) * 168;
        const deg = (a * 180) / Math.PI;
        spikes += `<path d="M-28 16 L 0 -48 L 28 16 Z" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(deg + 90).toFixed(1)})" fill="#D6C25E"/>`;
      }
      return `<ellipse cx="256" cy="306" rx="150" ry="168" fill="#A9983F"/>` + spikes + `<ellipse cx="256" cy="306" rx="132" ry="150" fill="#BFAD4C"/>` +
        `<g fill="none" stroke="#9A8A36" stroke-width="8" opacity="0.65"><path d="M256 156 C 210 230 210 384 256 456"/><path d="M256 156 C 302 230 302 384 256 456"/><path d="M124 306 C 180 246 332 246 388 306"/></g>`;
    })() + hi(300, 234, 36, 54, -26, 0.25)
  ),
  starfruit: () => {
    const pts = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 188 : 88;
      const a = (-90 + i * 36) * Math.PI / 180;
      pts.push(`${(256 + r * Math.cos(a)).toFixed(1)},${(316 + r * Math.sin(a)).toFixed(1)}`);
    }
    return wrap(
      `<polygon points="${pts.join(' ')}" fill="#F7C948" stroke="#F7C948" stroke-width="34" stroke-linejoin="round"/>` +
      `<polygon points="${pts.join(' ')}" fill="none" stroke="#E0A92C" stroke-width="6" stroke-linejoin="round" opacity="0.5"/>` +
      `<path d="M256 174 C 292 214 300 360 256 444" stroke="#E3AE32" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.6"/>` +
      hi(216, 268, 32, 64, 10, 0.3)
    );
  },
  raspberry: () => wrap(
    leaf(256, 140, -24, '#63B95A') + leaf(256, 140, -156, '#63B95A') +
    (() => {
      const pos = [[-66, 0], [0, 0], [66, 0], [-100, 70], [-33, 70], [34, 70], [100, 70], [-66, 142], [0, 142], [66, 142], [-33, 212], [34, 212], [0, 280]];
      let s = `<g fill="#E8477A">`;
      for (const [dx, dy] of pos) s += `<circle cx="${256 + dx}" cy="${206 + dy}" r="52"/>`;
      s += `</g><g fill="#F4709A" opacity="0.8">`;
      for (const [dx, dy] of pos) s += `<circle cx="${256 + dx - 12}" cy="${206 + dy - 14}" r="18"/>`;
      s += `</g>`;
      return s;
    })() + `<path d="M206 162 C 230 142 282 142 306 162 C 282 178 230 178 206 162 Z" fill="#4FA84E"/>`
  ),
  blackberry: () => wrap(
    leaf(256, 136, -24, '#63B95A') + leaf(256, 136, -156, '#63B95A') +
    (() => {
      const pos = [[-62, 0], [0, 0], [62, 0], [-94, 66], [-32, 66], [32, 66], [94, 66], [-62, 134], [0, 134], [62, 134], [-32, 200], [32, 200], [0, 264]];
      let s = `<g fill="#3D2352">`;
      for (const [dx, dy] of pos) s += `<circle cx="${256 + dx}" cy="${210 + dy}" r="50"/>`;
      s += `</g><g fill="#6A4A8A" opacity="0.85">`;
      for (const [dx, dy] of pos) s += `<circle cx="${256 + dx - 12}" cy="${210 + dy - 14}" r="17"/>`;
      s += `</g>`;
      return s;
    })() + `<path d="M206 162 C 230 142 282 142 306 162 C 282 178 230 178 206 162 Z" fill="#4FA84E"/>`
  ),
  grapefruit: () => wrap(
    `<circle cx="256" cy="304" r="164" fill="#F4B84A"/>` +
    `<circle cx="256" cy="304" r="146" fill="#FFF0D2"/>` +
    `<circle cx="256" cy="304" r="128" fill="#FF8FA0"/>` +
    `<g stroke="#FFF0D2" stroke-width="10" opacity="0.9"><path d="M256 176 L 256 432"/><path d="M128 304 L 384 304"/><path d="M166 214 L 346 394"/><path d="M346 214 L 166 394"/></g>` +
    `<circle cx="256" cy="304" r="22" fill="#FFF0D2"/>` +
    `<circle cx="256" cy="304" r="164" fill="none" stroke="#DB9A2E" stroke-width="10" opacity="0.4"/>` +
    hi(206, 232, 40, 60, 26, 0.28)
  ),
  cantaloupe: () => wrap(
    `<path d="M76 320 A 180 180 0 0 0 436 320 Z" fill="#6FBF4A"/>` +
    `<path d="M96 320 A 160 160 0 0 0 416 320 Z" fill="#FFE7B8"/>` +
    `<path d="M112 336 A 148 148 0 0 0 400 336 Z" fill="#FFA94D"/>` +
    `<ellipse cx="256" cy="366" rx="88" ry="52" fill="#FFD08A"/>` +
    `<g fill="#8A5A2B"><ellipse cx="228" cy="348" rx="10" ry="16" transform="rotate(-20 228 348)"/><ellipse cx="284" cy="348" rx="10" ry="16" transform="rotate(20 284 348)"/><ellipse cx="256" cy="378" rx="10" ry="16"/><ellipse cx="212" cy="382" rx="9" ry="14" transform="rotate(-30 212 382)"/><ellipse cx="300" cy="382" rx="9" ry="14" transform="rotate(30 300 382)"/></g>` +
    hi(170, 396, 28, 40, -30, 0.25)
  ),
  pomelo: () => wrap(
    stem('M256 136 C 252 108 258 88 272 72', '#7A4B2A', 16) +
    leaf(272, 92, -28, '#5BBF5A') +
    `<path d="M256 118 C 316 118 348 160 360 214 C 392 252 412 300 412 346 C 412 420 346 462 256 462 C 166 462 100 420 100 346 C 100 300 120 252 152 214 C 164 160 196 118 256 118 Z" fill="#E4D65E"/>` +
    `<path d="M256 118 C 316 118 348 160 360 214 C 392 252 412 300 412 346 C 412 420 346 462 256 462 C 300 424 316 372 312 312 C 308 244 300 170 256 118 Z" fill="#C9BC46" opacity="0.5"/>` +
    hi(300, 340, 46, 74, -14, 0.28) + `<circle cx="182" cy="356" r="16" fill="#B9AC40" opacity="0.45"/><circle cx="210" cy="404" r="10" fill="#B9AC40" opacity="0.45"/>`
  ),
  guava: () => wrap(
    stem('M256 150 C 254 124 258 104 270 88', '#7A4B2A', 14) +
    leaf(268, 104, -26, '#5BBF5A') +
    `<circle cx="256" cy="306" r="160" fill="#B7E08A"/>` +
    `<circle cx="288" cy="330" r="104" fill="#F7B2C4" opacity="0.65"/>` +
    `<circle cx="256" cy="306" r="160" fill="none" stroke="#96C468" stroke-width="10" opacity="0.4"/>` +
    `<g fill="#6BAE4B"><ellipse cx="256" cy="164" rx="46" ry="14"/><ellipse cx="256" cy="164" rx="14" ry="46"/><ellipse cx="256" cy="164" rx="36" ry="14" transform="rotate(45 256 164)"/><ellipse cx="256" cy="164" rx="36" ry="14" transform="rotate(-45 256 164)"/></g>` +
    hi(186, 250, 36, 54, 26, 0.3)
  ),
  passionfruit: () => wrap(
    stem('M256 152 C 254 124 258 104 268 88', '#6B8F3A', 14) +
    leaf(268, 104, -28, '#5BBF5A') +
    `<circle cx="256" cy="306" r="158" fill="#6D3B8C"/>` +
    `<circle cx="256" cy="306" r="158" fill="none" stroke="#542C70" stroke-width="10" opacity="0.45"/>` +
    `<circle cx="256" cy="306" r="106" fill="#FFD24D"/>` +
    `<circle cx="256" cy="306" r="80" fill="#FFB93B"/>` +
    `<g fill="#3E2A20"><circle cx="256" cy="252" r="12"/><circle cx="302" cy="282" r="12"/><circle cx="294" cy="336" r="12"/><circle cx="248" cy="354" r="12"/><circle cx="204" cy="322" r="12"/><circle cx="214" cy="268" r="12"/><circle cx="260" cy="300" r="12"/></g>` +
    hi(310, 220, 32, 48, -28, 0.26)
  ),
  mangosteen: () => wrap(
    stem('M256 160 C 256 130 262 110 274 96', '#7A4B2A', 16) +
    `<circle cx="256" cy="316" r="146" fill="#6B2D5C"/>` +
    `<g fill="#4E8F45"><ellipse cx="256" cy="192" rx="66" ry="22"/><ellipse cx="256" cy="192" rx="22" ry="66"/><ellipse cx="256" cy="192" rx="52" ry="22" transform="rotate(45 256 192)"/><ellipse cx="256" cy="192" rx="52" ry="22" transform="rotate(-45 256 192)"/></g>` +
    hi(312, 254, 40, 58, -28, 0.26) + `<path d="M180 372 C 214 412 298 412 332 372" stroke="#522144" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.5"/>`
  ),
  jackfruit: () => wrap(
    stem('M256 128 C 254 102 260 82 272 68', '#7A4B2A', 18) +
    leaf(270, 88, -26, '#5BBF5A') +
    (() => {
      let bumps = '';
      for (let row = 0; row < 7; row += 1) {
        for (let col = 0; col < 6; col += 1) {
          const x = 128 + col * 52 + (row % 2 ? 22 : 0);
          const y = 196 + row * 40;
          const inside = Math.pow((x - 256) / 140, 2) + Math.pow((y - 312) / 152, 2) < 1;
          if (!inside) continue;
          bumps += `<circle cx="${x}" cy="${y}" r="21" fill="#8FB53B"/><circle cx="${x - 6}" cy="${y - 7}" r="7" fill="#C3DD6B" opacity="0.8"/>`;
        }
      }
      return `<ellipse cx="256" cy="312" rx="146" ry="156" fill="#B4CE55"/>` + bumps + `<ellipse cx="256" cy="312" rx="146" ry="156" fill="none" stroke="#8FA93E" stroke-width="10" opacity="0.4"/>`;
    })()
  ),
  longan: () => wrap(
    stem('M256 118 L 200 356') + stem('M256 118 L 312 356') + stem('M256 118 L 256 248') +
    leaf(256, 112, -28, '#5BBF5A') + leaf(256, 112, -152, '#5BBF5A') +
    `<circle cx="256" cy="286" r="82" fill="#C99A63"/><circle cx="196" cy="378" r="76" fill="#B98A55"/><circle cx="316" cy="378" r="76" fill="#C99A63"/>` +
    `<g fill="none" stroke="#9E7444" stroke-width="8" opacity="0.55"><path d="M256 206 C 228 250 228 322 256 366"/><path d="M196 304 C 172 340 172 400 190 442"/><path d="M316 304 C 340 340 340 400 322 442"/></g>` +
    hi(232, 258, 26, 34, -24, 0.3) + hi(290, 352, 24, 30, -24, 0.28)
  ),
  jujube: () => wrap(
    stem('M256 152 C 254 126 260 106 272 92', '#7A4B2A', 16) +
    leaf(268, 108, -26, '#63B95A') +
    `<ellipse cx="256" cy="314" rx="122" ry="162" fill="#B33A3A"/>` +
    `<path d="M256 164 C 280 222 280 406 256 464" stroke="#8E2828" stroke-width="10" fill="none" stroke-linecap="round" opacity="0.6"/>` +
    hi(298, 254, 38, 60, -24, 0.3) + `<circle cx="196" cy="368" r="6" fill="#8E2828" opacity="0.45"/><circle cx="314" cy="372" r="6" fill="#8E2828" opacity="0.45"/>`
  ),
  loquat: () => wrap(
    stem('M256 114 L 196 326') + stem('M256 114 L 316 326') + stem('M256 114 L 256 240') +
    leaf(256, 108, -32, '#5BBF5A', '#3F9E45', 1.05) + leaf(256, 108, -148, '#5BBF5A', '#3F9E45', 1.05) +
    `<ellipse cx="256" cy="286" rx="82" ry="92" fill="#F49B33"/><ellipse cx="190" cy="386" rx="76" ry="84" fill="#EE8F25"/><ellipse cx="322" cy="386" rx="76" ry="84" fill="#F49B33"/>` +
    hi(232, 250, 26, 38, -24, 0.32) + hi(286, 352, 24, 34, -24, 0.28) +
    `<ellipse cx="188" cy="462" rx="18" ry="8" fill="#7A4B2A" opacity="0.7"/><ellipse cx="322" cy="462" rx="18" ry="8" fill="#7A4B2A" opacity="0.7"/>`
  ),
  waxapple: () => wrap(
    stem('M256 128 C 256 100 262 82 274 68', '#7A4B2A', 16) +
    leaf(272, 88, -26, '#5BBF5A') +
    `<path d="M256 104 C 306 104 326 160 338 236 C 352 318 380 388 328 438 C 296 466 216 466 184 438 C 132 388 160 318 174 236 C 186 160 206 104 256 104 Z" fill="#E85D75"/>` +
    `<path d="M256 104 C 292 104 310 150 320 220 C 332 300 350 370 316 424 C 298 448 268 456 256 460 C 290 414 290 350 280 280 C 270 200 260 140 256 104 Z" fill="#C94762" opacity="0.5"/>` +
    hi(200, 320, 30, 68, 12, 0.3) + `<g fill="#C94762" opacity="0.5"><circle cx="300" cy="398" r="9"/><circle cx="268" cy="424" r="7"/></g>`
  ),
  nectarine: () => wrap(
    stem('M256 148 C 254 122 260 102 272 88', '#7A4B2A', 16) +
    leaf(268, 104, -26, '#63B95A') +
    `<circle cx="256" cy="308" r="158" fill="#F26D5B"/>` +
    `<path d="M256 150 C 288 208 290 402 256 458" stroke="#D44F42" stroke-width="12" fill="none" stroke-linecap="round" opacity="0.65"/>` +
    hi(306, 244, 50, 68, -26, 0.34) + blush(190, 352, 32, 0.3, '#FFD0A8')
  ),
  kumquat: () => wrap(
    stem('M256 168 C 254 142 258 122 270 108', '#7A4B2A', 14) +
    leaf(268, 124, -26, '#5BBF5A', '#3F9E45', 1.1) +
    `<ellipse cx="256" cy="326" rx="114" ry="140" fill="#F59A23"/>` +
    `<ellipse cx="256" cy="326" rx="114" ry="140" fill="none" stroke="#DB8212" stroke-width="10" opacity="0.35"/>` +
    hi(292, 280, 34, 54, -24, 0.32)
  ),
  mulberry: () => wrap(
    stem('M256 146 C 256 118 260 98 272 84', '#7A4B2A', 14) +
    leaf(270, 98, -24, '#63B95A') +
    (() => {
      const pos = [[-50, 0], [0, 0], [50, 0], [-72, 62], [-24, 62], [24, 62], [72, 62], [-50, 124], [0, 124], [50, 124], [-24, 186], [24, 186], [0, 248]];
      let s = `<g fill="#5B2A6E">`;
      for (const [dx, dy] of pos) s += `<ellipse cx="${256 + dx}" cy="${224 + dy}" rx="42" ry="44"/>`;
      s += `</g><g fill="#8A55A3" opacity="0.85">`;
      for (const [dx, dy] of pos) s += `<ellipse cx="${256 + dx - 10}" cy="${224 + dy - 12}" rx="14" ry="15"/>`;
      s += `</g>`;
      return s;
    })()
  ),
  apricot: () => wrap(
    stem('M256 150 C 254 124 260 104 272 90', '#7A4B2A', 14) +
    leaf(268, 106, -26, '#63B95A') +
    `<circle cx="256" cy="310" r="154" fill="#FBB04C"/>` +
    `<path d="M256 156 C 284 214 284 400 256 458" stroke="#E2922C" stroke-width="12" fill="none" stroke-linecap="round" opacity="0.6"/>` +
    hi(304, 250, 46, 64, -26, 0.34) + blush(188, 350, 30, 0.32, '#FF8A6A')
  ),
  tangerine: () => wrap(
    stem('M256 168 C 254 138 258 116 270 100', '#7A4B2A', 14) +
    leaf(268, 118, -24, '#5BBF5A', '#3F9E45', 1.15) +
    `<ellipse cx="256" cy="322" rx="164" ry="136" fill="#F58220"/>` +
    `<ellipse cx="256" cy="322" rx="164" ry="136" fill="none" stroke="#D96A0E" stroke-width="10" opacity="0.4"/>` +
    `<circle cx="210" cy="322" r="6" fill="#D96A0E" opacity="0.5"/><circle cx="300" cy="346" r="6" fill="#D96A0E" opacity="0.5"/><circle cx="260" cy="392" r="6" fill="#D96A0E" opacity="0.5"/>` +
    hi(300, 272, 50, 34, -16, 0.3)
  ),
  date: () => wrap(
    stem('M256 146 C 254 120 258 100 268 86', '#7A4B2A', 14) +
    `<ellipse cx="256" cy="312" rx="104" ry="164" fill="#8B5A2B"/>` +
    `<g fill="none" stroke="#6F4520" stroke-width="8" opacity="0.55"><path d="M256 152 C 228 220 228 400 256 472"/><path d="M226 178 C 200 250 208 390 232 450"/><path d="M286 178 C 312 250 304 390 280 450"/></g>` +
    hi(296, 246, 28, 54, -18, 0.26)
  ),
};

/* ---------------- 人物头像（家人 / 职业 / 角色，14 个自定义） ---------------- */
const badgeIcon = {
  tooth: `<circle r="62" fill="#FFE6EF" stroke="#F3BCD0" stroke-width="8"/><path d="M-30 -22 C -18 -36 18 -36 30 -22 C 37 -2 27 34 14 34 C 6 34 4 16 0 16 C -4 16 -6 34 -14 34 C -27 34 -37 -2 -30 -22 Z" fill="#FFFFFF" stroke="#C98AA2" stroke-width="6"/>`,
  wrench: `<circle r="62" fill="#E1F0FF" stroke="#B4D2F2" stroke-width="8"/><path d="M-28 30 L 10 -8" stroke="#4F7CA8" stroke-width="15" stroke-linecap="round"/><path d="M2 -16 A 20 20 0 1 1 28 -26 L 18 -12 L 10 -8 L 6 -16 L 14 -22 Z" fill="#4F7CA8"/>`,
  envelope: `<circle r="62" fill="#FFE6E0" stroke="#F5BFB4" stroke-width="8"/><rect x="-34" y="-24" width="68" height="48" rx="8" fill="#FFFFFF" stroke="#D9776A" stroke-width="6"/><path d="M-32 -20 L 0 6 L 32 -20" fill="none" stroke="#D9776A" stroke-width="6" stroke-linejoin="round"/>`,
  wheel: `<circle r="62" fill="#FFF2CC" stroke="#F1D68B" stroke-width="8"/><circle r="32" fill="none" stroke="#3F4A63" stroke-width="12"/><circle r="8" fill="#3F4A63"/><path d="M-26 0 L 26 0 M0 -26 L 0 26 M-18 -18 L 18 18 M18 -18 L -18 18" stroke="#3F4A63" stroke-width="8" stroke-linecap="round"/>`,
  scissors: `<circle r="62" fill="#E6F7EC" stroke="#B5E2C8" stroke-width="8"/><g fill="none" stroke="#3E7D62" stroke-width="10" stroke-linecap="round"><circle cx="-18" cy="22" r="12"/><circle cx="18" cy="22" r="12"/><path d="M-12 12 L 22 -28"/><path d="M12 12 L -22 -28"/></g>`,
  broom: `<circle r="62" fill="#FFF0DA" stroke="#F2D3A4" stroke-width="8"/><path d="M18 -34 L -4 8" stroke="#9B6B3A" stroke-width="12" stroke-linecap="round"/><path d="M-26 4 L 14 0 L 22 34 L -34 34 Z" fill="#E9B44C" stroke="#C28E2E" stroke-width="6" stroke-linejoin="round"/><path d="M-20 14 L 18 12 M-23 24 L 20 22" stroke="#C28E2E" stroke-width="5"/>`,
  paw: `<circle r="62" fill="#FFF0DA" stroke="#F2D3A4" stroke-width="8"/><ellipse cx="0" cy="16" rx="22" ry="18" fill="#B5764A"/><circle cx="-28" cy="-8" r="10" fill="#B5764A"/><circle cx="-10" cy="-26" r="10" fill="#B5764A"/><circle cx="10" cy="-26" r="10" fill="#B5764A"/><circle cx="28" cy="-8" r="10" fill="#B5764A"/>`,
  house: `<circle r="62" fill="#E4F2FF" stroke="#B2D3F5" stroke-width="8"/><path d="M-34 -2 L 0 -34 L 34 -2 Z" fill="#E56B6F"/><rect x="-24" y="-2" width="48" height="36" rx="4" fill="#FFE9B8" stroke="#D9B46A" stroke-width="6"/><rect x="-7" y="12" width="14" height="22" rx="2" fill="#B5764A"/>`,
  heart: `<circle r="62" fill="#FFE6EF" stroke="#F3BCD0" stroke-width="8"/><path d="M0 26 C -34 2 -32 -26 -12 -28 C -4 -28 0 -22 0 -16 C 0 -22 4 -28 12 -28 C 32 -26 34 2 0 26 Z" fill="#FF6B8B"/>`,
};

function person(o = {}) {
  const skin = o.skin || '#FFD9B8';
  const skinShade = o.skinShade || '#F2C09D';
  const hair = o.hair || '#3F2B22';
  const top = o.top || '#5B8DEF';
  const topShade = o.topShade || '#4974CF';
  const dark = o.dark || '#2F2430';
  let s = '';
  /* 身体与脖子 */
  s += `<rect x="222" y="292" width="68" height="68" rx="24" fill="${skinShade}"/>`;
  s += `<path d="M76 512 C 76 402 152 342 256 342 C 360 342 436 402 436 512 Z" fill="${top}"/>`;
  s += `<path d="M212 344 C 222 384 240 400 256 404 C 272 400 290 384 298 344 L 282 340 C 274 366 266 378 256 382 C 246 378 238 366 230 340 Z" fill="${topShade}"/>`;
  /* 耳朵、头 */
  s += `<circle cx="150" cy="222" r="26" fill="${skinShade}"/><circle cx="362" cy="222" r="26" fill="${skinShade}"/>`;
  s += `<ellipse cx="256" cy="212" rx="108" ry="116" fill="${skin}"/>`;
  if (o.earrings) s += `<circle cx="146" cy="252" r="11" fill="#FFD84D"/><circle cx="366" cy="252" r="11" fill="#FFD84D"/>`;
  /* 发型 */
  const style = o.style || 'short';
  if (style === 'short' || style === 'bun' || style === 'pigtails') {
    s += `<path d="M146 216 C 140 118 194 80 256 80 C 322 80 374 120 366 216 C 354 172 326 144 288 138 C 262 160 212 164 176 150 C 162 170 152 190 146 216 Z" fill="${hair}"/>`;
  }
  if (style === 'bun') {
    s += `<circle cx="256" cy="80" r="42" fill="${hair}"/><rect x="218" y="106" width="76" height="15" rx="7" fill="${o.tie || '#F27D9E'}"/>`;
  }
  if (style === 'pigtails') {
    s += `<ellipse cx="126" cy="250" rx="34" ry="58" fill="${hair}"/><ellipse cx="386" cy="250" rx="34" ry="58" fill="${hair}"/><circle cx="148" cy="210" r="14" fill="${o.tie || '#F27D9E'}"/><circle cx="364" cy="210" r="14" fill="${o.tie || '#F27D9E'}"/>`;
  }
  if (style === 'long') {
    s += `<path d="M138 240 C 132 108 196 74 256 74 C 322 74 382 112 376 240 C 376 306 364 344 342 360 L 330 200 C 316 150 288 132 256 132 C 222 132 190 150 170 196 L 166 360 C 146 340 138 302 138 240 Z" fill="${hair}"/>`;
  }
  if (style === 'curly') {
    s += `<g fill="${hair}"><circle cx="186" cy="142" r="46"/><circle cx="228" cy="104" r="50"/><circle cx="288" cy="104" r="50"/><circle cx="328" cy="144" r="46"/><circle cx="160" cy="190" r="34"/><circle cx="354" cy="190" r="34"/></g>`;
  }
  if (style === 'gray') {
    s += `<path d="M150 222 C 146 124 194 84 256 84 C 320 84 368 124 364 222 C 350 178 322 156 282 150 C 260 162 220 166 190 156 C 172 172 158 194 150 222 Z" fill="${hair}"/>`;
    s += `<path d="M170 128 C 190 104 220 92 246 90 M280 92 C 304 98 326 112 342 132" stroke="#FFFFFF" stroke-width="8" stroke-linecap="round" fill="none" opacity="0.7"/>`;
  }
  /* 五官 */
  s += `<ellipse cx="216" cy="224" rx="12" ry="15" fill="${dark}"/><circle cx="212" cy="219" r="4" fill="#FFFFFF"/>`;
  s += `<ellipse cx="296" cy="224" rx="12" ry="15" fill="${dark}"/><circle cx="292" cy="219" r="4" fill="#FFFFFF"/>`;
  s += `<circle cx="180" cy="262" r="18" fill="#FF8A8A" opacity="0.35"/><circle cx="332" cy="262" r="18" fill="#FF8A8A" opacity="0.35"/>`;
  if (!o.mask) s += `<path d="M228 274 Q 256 298 284 274" stroke="#8A4634" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  if (o.freckles) s += `<g fill="#D98C5F" opacity="0.7"><circle cx="190" cy="252" r="5"/><circle cx="204" cy="262" r="4"/><circle cx="322" cy="252" r="5"/><circle cx="308" cy="262" r="4"/></g>`;
  if (o.glasses) s += `<g fill="none" stroke="${o.glassColor || '#39405C'}" stroke-width="9"><circle cx="216" cy="224" r="34"/><circle cx="296" cy="224" r="34"/><path d="M250 222 L 262 222"/><path d="M182 220 L 154 210"/><path d="M330 220 L 358 210"/></g>`;
  if (o.mustache) s += `<path d="M190 272 C 210 254 238 256 256 268 C 274 256 302 254 322 272 C 304 290 276 286 256 278 C 236 286 208 290 190 272 Z" fill="${hair}"/>`;
  if (o.beard) s += `<path d="M160 248 C 170 332 212 376 256 380 C 300 376 342 332 352 248 C 342 304 314 336 256 342 C 198 336 170 304 160 248 Z" fill="${hair}"/>`;
  if (o.mask) s += `<path d="M176 246 C 200 234 312 234 336 246 C 340 300 316 342 256 348 C 196 342 172 300 176 246 Z" fill="#EAF5FC" stroke="#B9D7EA" stroke-width="8"/><path d="M178 262 L 142 232 M334 262 L 370 232" stroke="#B9D7EA" stroke-width="10" stroke-linecap="round"/>`;
  /* 帽子 */
  if (o.hat === 'cap') {
    const cc = o.capColor || '#3F7BD9';
    s += `<path d="M148 186 C 148 100 202 64 256 64 C 314 64 364 104 364 186 Z" fill="${cc}"/><path d="M128 186 C 196 174 344 176 404 196 C 404 218 370 228 334 222 C 300 210 220 208 160 210 C 136 206 122 196 128 186 Z" fill="${o.capBrim || cc}" opacity="0.85"/><circle cx="256" cy="64" r="12" fill="${o.capBrim || cc}"/>`;
  }
  if (o.hat === 'hardhat') {
    s += `<path d="M150 182 C 150 104 198 62 256 62 C 314 62 362 104 362 182 Z" fill="#F2B31A"/><rect x="238" y="48" width="36" height="136" rx="18" fill="#FFD257"/><rect x="122" y="176" width="268" height="30" rx="15" fill="#E0A00E"/>`;
  }
  if (o.hat === 'bandana') {
    s += `<path d="M144 192 C 148 100 204 76 256 76 C 310 76 364 104 368 192 C 332 168 180 168 144 192 Z" fill="#E56B6F"/><circle cx="372" cy="160" r="20" fill="#D4555C"/><circle cx="396" cy="176" r="14" fill="#D4555C"/>`;
  }
  if (o.bowtie) s += `<g transform="translate(256 372)"><path d="M-44 -20 L 0 0 L -44 20 Z M44 -20 L 0 0 L 44 20 Z" fill="#E5484D"/><circle r="12" fill="#C93A3E"/></g>`;
  if (o.badge && badgeIcon[o.badge]) s += `<g transform="translate(402 406)">${badgeIcon[o.badge]}</g>`;
  return s;
}

function twoFriends() {
  const p1 = person({ skin: '#FFD9B8', hair: '#3F2B22', style: 'short', top: '#5B8DEF' });
  const p2 = person({ skin: '#F7C59A', hair: '#2F2430', style: 'pigtails', tie: '#FFD84D', top: '#F27D9E' });
  return `<g transform="translate(-104 34) scale(0.76)">${p1}</g><g transform="translate(150 58) scale(0.76)">${p2}</g>`;
}

const people = {
  uncle: () => wrap(person({ skin: '#F7C59A', hair: '#3F2B22', style: 'short', top: '#4C8DF6', topShade: '#3B76D8', mustache: true })),
  aunt: () => wrap(person({ skin: '#FFD9B8', hair: '#5B3B2B', style: 'bun', top: '#F27D9E', topShade: '#D96283', glasses: true, earrings: true, tie: '#FFD84D' })),
  cousin: () => wrap(person({ skin: '#FCE0C8', hair: '#4A2F23', style: 'short', top: '#58B36E', topShade: '#439455', hat: 'cap', capColor: '#E85D75', capBrim: '#C94A60' })),
  son: () => wrap(person({ skin: '#FFD9B8', hair: '#3F2B22', style: 'short', top: '#F4C044', topShade: '#DBA62A', freckles: true })),
  daughter: () => wrap(person({ skin: '#FFD9B8', hair: '#5B3B2B', style: 'pigtails', top: '#A07BE8', topShade: '#8662D0', tie: '#FFD84D' })),
  friend: () => wrap(twoFriends()),
  neighbor: () => wrap(person({ skin: '#FFD9B8', hair: '#C7C7D2', style: 'gray', top: '#7FB58A', topShade: '#679B72', glasses: true, badge: 'house' })),
  driver: () => wrap(person({ skin: '#F7C59A', hair: '#2F2430', style: 'short', top: '#5A6B8C', topShade: '#475672', hat: 'cap', capColor: '#2F5DA8', capBrim: '#244A87', badge: 'wheel' })),
  dentist: () => wrap(person({ skin: '#FFD9B8', hair: '#3F2B22', style: 'short', top: '#F7FAFD', topShade: '#DCE5F0', mask: true, badge: 'tooth' })),
  engineer: () => wrap(person({ skin: '#F7C59A', hair: '#2F2430', style: 'short', top: '#3D6FE0', topShade: '#2E59BC', hat: 'hardhat', badge: 'wrench' })),
  vet: () => wrap(person({ skin: '#FCE0C8', hair: '#5B3B2B', style: 'short', top: '#3FB59B', topShade: '#2F9580', glasses: true, badge: 'paw' })),
  mailcarrier: () => wrap(person({ skin: '#F7C59A', hair: '#3F2B22', style: 'short', top: '#3C7BD4', topShade: '#2D64B4', hat: 'cap', capColor: '#2F5DA8', capBrim: '#244A87', badge: 'envelope' })),
  barber: () => wrap(person({ skin: '#FFD9B8', hair: '#2F2430', style: 'short', top: '#7A5AE0', topShade: '#6447C4', badge: 'scissors', bowtie: true })),
  cleaner: () => wrap(person({ skin: '#F7C59A', hair: '#3F2B22', style: 'short', top: '#E59A3A', topShade: '#C98026', hat: 'bandana', badge: 'broom' })),
};

/* ---------------- 身体部位示意图（33 个自定义；其余 17 个用 Twemoji） ---------------- */
const B_SKIN = '#FFDFC4';
const B_SHADE = '#F1C3A3';
const B_HL = '#FF6B5A';
const B_HAIR = '#6B4A3A';
const b = k => (k ? B_HL : B_SKIN);

function bodyFront(hl = []) {
  const has = k => hl.includes(k);
  const legC = b(has('leg'));
  const footC = b(has('foot'));
  const armC = b(has('arm'));
  const handC = b(has('hand'));
  const torsoC = b(has('chest') || has('belly') || has('waist') || has('hip') || has('stomach'));
  let s = '';
  /* 腿与脚 */
  s += `<rect x="214" y="326" width="42" height="154" rx="21" fill="${legC}"/><rect x="256" y="326" width="42" height="154" rx="21" fill="${legC}"/>`;
  s += `<ellipse cx="206" cy="486" rx="50" ry="24" fill="${footC}"/><ellipse cx="306" cy="486" rx="50" ry="24" fill="${footC}"/>`;
  /* 手臂与手 */
  s += `<path d="M190 222 C 158 262 142 300 130 358" stroke="${armC}" stroke-width="42" stroke-linecap="round" fill="none"/>`;
  s += `<path d="M322 222 C 354 262 370 300 382 358" stroke="${armC}" stroke-width="42" stroke-linecap="round" fill="none"/>`;
  s += `<circle cx="126" cy="394" r="32" fill="${handC}"/><circle cx="386" cy="394" r="32" fill="${handC}"/>`;
  /* 躯干 */
  s += `<rect x="170" y="196" width="172" height="168" rx="48" fill="${torsoC}"/>`;
  if (has('chest')) s += `<ellipse cx="256" cy="246" rx="76" ry="40" fill="${B_HL}"/>`;
  if (has('stomach')) s += `<path d="M268 272 C 296 274 312 292 308 314 C 304 336 280 344 260 332 C 244 322 244 296 268 272 Z" fill="${B_HL}"/>`;
  if (has('belly')) s += `<ellipse cx="256" cy="322" rx="66" ry="32" fill="${B_HL}"/>`;
  if (has('waist')) s += `<rect x="180" y="298" width="152" height="30" rx="15" fill="${B_HL}"/>`;
  if (has('hip')) s += `<rect x="178" y="330" width="156" height="30" rx="15" fill="${B_HL}"/>`;
  if (has('shoulder')) s += `<ellipse cx="196" cy="214" rx="40" ry="24" fill="${B_HL}"/><ellipse cx="316" cy="214" rx="40" ry="24" fill="${B_HL}"/>`;
  /* 脖子 */
  s += `<rect x="234" y="160" width="44" height="42" rx="14" fill="${b(has('neck') || has('throat'))}"/>`;
  if (has('throat')) s += `<ellipse cx="256" cy="176" rx="17" ry="13" fill="${B_HL}"/>`;
  /* 头 */
  s += `<circle cx="256" cy="108" r="62" fill="${b(has('head'))}"/>`;
  s += `<path d="M196 92 C 204 52 242 42 262 42 C 296 42 320 64 318 90 C 302 70 278 64 254 66 C 232 68 210 76 196 92 Z" fill="${B_HAIR}"/>`;
  s += `<circle cx="236" cy="106" r="6" fill="#5A3B2E"/><circle cx="276" cy="106" r="6" fill="#5A3B2E"/>`;
  s += `<path d="M238 130 Q 256 144 274 130" stroke="#5A3B2E" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  /* 关节 / 局部高亮 */
  if (has('elbow')) s += `<circle cx="152" cy="284" r="24" fill="${B_HL}"/><circle cx="360" cy="284" r="24" fill="${B_HL}"/>`;
  if (has('wrist')) s += `<circle cx="133" cy="352" r="22" fill="${B_HL}"/><circle cx="379" cy="352" r="22" fill="${B_HL}"/>`;
  if (has('knee')) s += `<circle cx="235" cy="398" r="24" fill="${B_HL}"/><circle cx="277" cy="398" r="24" fill="${B_HL}"/>`;
  if (has('ankle')) s += `<circle cx="235" cy="452" r="22" fill="${B_HL}"/><circle cx="277" cy="452" r="22" fill="${B_HL}"/>`;
  if (has('heel')) s += `<ellipse cx="246" cy="488" rx="20" ry="16" fill="${B_HL}"/><ellipse cx="266" cy="488" rx="20" ry="16" fill="${B_HL}"/>`;
  if (has('toe')) s += `<circle cx="170" cy="484" r="18" fill="${B_HL}"/><circle cx="342" cy="484" r="18" fill="${B_HL}"/>`;
  if (has('joint')) s += `<circle cx="152" cy="284" r="22" fill="${B_HL}"/><circle cx="360" cy="284" r="22" fill="${B_HL}"/><circle cx="235" cy="398" r="22" fill="${B_HL}"/><circle cx="277" cy="398" r="22" fill="${B_HL}"/>`;
  if (has('skin')) s += `<path d="M190 222 C 158 262 142 300 130 358" stroke="${B_HL}" stroke-width="16" stroke-linecap="round" fill="none" opacity="0.95"/><path d="M100 300 L 100 326 M87 313 L 113 313" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>`;
  return wrap(s);
}

function bodyBack(hl = []) {
  const has = k => hl.includes(k);
  const torsoC = b(has('back'));
  let s = '';
  s += `<rect x="214" y="326" width="42" height="154" rx="21" fill="${B_SKIN}"/><rect x="256" y="326" width="42" height="154" rx="21" fill="${B_SKIN}"/>`;
  s += `<ellipse cx="206" cy="486" rx="50" ry="24" fill="${B_SKIN}"/><ellipse cx="306" cy="486" rx="50" ry="24" fill="${B_SKIN}"/>`;
  s += `<path d="M190 222 C 158 262 142 300 130 358" stroke="${B_SKIN}" stroke-width="42" stroke-linecap="round" fill="none"/><path d="M322 222 C 354 262 370 300 382 358" stroke="${B_SKIN}" stroke-width="42" stroke-linecap="round" fill="none"/>`;
  s += `<circle cx="126" cy="394" r="32" fill="${B_SKIN}"/><circle cx="386" cy="394" r="32" fill="${B_SKIN}"/>`;
  s += `<rect x="170" y="196" width="172" height="168" rx="48" fill="${torsoC}"/>`;
  if (has('rib')) s += `<g stroke="${B_HL}" stroke-width="15" fill="none" stroke-linecap="round"><path d="M188 236 C 218 220 294 220 324 236"/><path d="M186 264 C 218 248 294 248 326 264"/><path d="M188 292 C 218 276 294 276 324 292"/></g>`;
  if (has('spine')) s += `<rect x="244" y="204" width="24" height="152" rx="12" fill="${B_HL}"/><g fill="${B_SHADE}" opacity="0.8"><rect x="244" y="228" width="24" height="7"/><rect x="244" y="258" width="24" height="7"/><rect x="244" y="288" width="24" height="7"/><rect x="244" y="318" width="24" height="7"/></g>`;
  s += `<rect x="234" y="160" width="44" height="42" rx="14" fill="${B_SKIN}"/>`;
  s += `<circle cx="256" cy="108" r="62" fill="${B_SKIN}"/>`;
  s += `<path d="M192 124 C 186 54 228 40 256 40 C 290 40 326 58 320 124 C 302 104 286 98 256 98 C 226 98 208 104 192 124 Z" fill="${B_HAIR}"/>`;
  s += `<path d="M256 98 L 256 128" stroke="${B_SHADE}" stroke-width="7" stroke-linecap="round"/>`;
  return wrap(s);
}

function handOpen(hl = []) {
  const has = k => hl.includes(k);
  let s = '';
  const fingers = [[162, 186, 118], [212, 148, 156], [262, 158, 146], [312, 190, 114]];
  fingers.forEach(([x, y, h], i) => {
    const on = has('finger') && i === 0;
    s += `<rect x="${x}" y="${y}" width="44" height="${h + 96}" rx="22" fill="${on ? B_HL : B_SKIN}"/>`;
  });
  s += `<rect x="156" y="276" width="204" height="166" rx="56" fill="${has('palm') ? B_HL : B_SKIN}"/>`;
  s += `<rect x="66" y="296" width="46" height="126" rx="23" transform="rotate(-32 89 359)" fill="${has('thumb') ? B_HL : B_SKIN}"/>`;
  s += `<path d="M174 314 C 200 342 184 386 228 402 M298 320 C 318 360 310 400 280 420" stroke="${B_SHADE}" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  return wrap(s);
}

function fistSvg() {
  let s = '';
  s += `<rect x="156" y="212" width="48" height="150" rx="24" fill="${B_SKIN}"/><rect x="208" y="188" width="48" height="170" rx="24" fill="${B_SKIN}"/><rect x="260" y="188" width="48" height="170" rx="24" fill="${B_SKIN}"/><rect x="312" y="212" width="48" height="150" rx="24" fill="${B_SKIN}"/>`;
  s += `<rect x="150" y="258" width="216" height="186" rx="62" fill="${B_SKIN}"/>`;
  s += `<rect x="128" y="292" width="146" height="54" rx="27" transform="rotate(6 201 319)" fill="${B_HL}"/>`;
  s += `<g stroke="${B_SHADE}" stroke-width="8" stroke-linecap="round"><path d="M216 292 L 216 330"/><path d="M270 286 L 270 330"/><path d="M324 292 L 324 330"/></g>`;
  return wrap(s);
}

function faceMap(hl = []) {
  const has = k => hl.includes(k);
  let s = '';
  s += `<circle cx="86" cy="276" r="30" fill="${B_SKIN}"/><circle cx="426" cy="276" r="30" fill="${B_SKIN}"/>`;
  s += `<circle cx="256" cy="264" r="166" fill="${B_SKIN}"/>`;
  if (has('face')) s += `<circle cx="256" cy="264" r="160" fill="${B_HL}" opacity="0.16"/><circle cx="256" cy="264" r="160" fill="none" stroke="${B_HL}" stroke-width="18"/>`;
  s += `<path d="M94 250 C 98 118 180 66 256 66 C 336 66 418 118 418 250 C 398 178 348 140 256 144 C 170 140 114 178 94 250 Z" fill="${B_HAIR}"/>`;
  if (has('forehead')) s += `<ellipse cx="256" cy="176" rx="112" ry="26" fill="${B_HL}"/>`;
  /* 眉毛 */
  const browC = has('eyebrow') ? B_HL : B_HAIR;
  s += `<path d="M150 202 Q 188 180 226 196" stroke="${browC}" stroke-width="${has('eyebrow') ? 17 : 13}" fill="none" stroke-linecap="round"/>`;
  s += `<path d="M362 202 Q 324 180 286 196" stroke="${browC}" stroke-width="${has('eyebrow') ? 17 : 13}" fill="none" stroke-linecap="round"/>`;
  /* 眼睛 */
  s += `<ellipse cx="188" cy="250" rx="30" ry="34" fill="#FFFFFF" stroke="${B_SHADE}" stroke-width="6"/><ellipse cx="324" cy="250" rx="30" ry="34" fill="#FFFFFF" stroke="${B_SHADE}" stroke-width="6"/>`;
  if (has('eyelid')) {
    s += `<path d="M158 244 A 30 34 0 0 1 218 244" stroke="${B_HL}" stroke-width="16" fill="none" stroke-linecap="round"/><path d="M294 244 A 30 34 0 0 1 354 244" stroke="${B_HL}" stroke-width="16" fill="none" stroke-linecap="round"/>`;
  }
  s += `<circle cx="192" cy="256" r="14" fill="#4A332A"/><circle cx="328" cy="256" r="14" fill="#4A332A"/><circle cx="187" cy="250" r="5" fill="#FFFFFF"/><circle cx="323" cy="250" r="5" fill="#FFFFFF"/>`;
  /* 睫毛 */
  const lashC = has('eyelash') ? B_HL : B_HAIR;
  const lw = has('eyelash') ? 11 : 7;
  s += `<g stroke="${lashC}" stroke-width="${lw}" stroke-linecap="round" fill="none"><path d="M160 230 L 142 220"/><path d="M156 246 L 136 244"/><path d="M162 262 L 142 268"/><path d="M352 230 L 370 220"/><path d="M356 246 L 376 244"/><path d="M350 262 L 370 268"/></g>`;
  /* 脸颊 */
  s += `<circle cx="150" cy="312" r="36" fill="${has('cheek') ? B_HL : '#FFB3B3'}" opacity="${has('cheek') ? 1 : 0.45}"/><circle cx="362" cy="312" r="36" fill="${has('cheek') ? B_HL : '#FFB3B3'}" opacity="${has('cheek') ? 1 : 0.45}"/>`;
  /* 鼻子 */
  s += `<path d="M238 308 Q 256 324 274 308" stroke="#E0A37E" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  /* 嘴唇 */
  const lipFill = has('lip') ? B_HL : '#F28B8B';
  s += `<path d="M212 360 Q 234 342 256 352 Q 278 342 300 360 Q 256 392 212 360 Z" fill="${lipFill}"/><path d="M214 360 Q 256 372 298 360" stroke="${has('lip') ? '#FFFFFF' : '#D86E6E'}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  if (has('chin')) s += `<ellipse cx="256" cy="408" rx="56" ry="22" fill="${B_HL}"/>`;
  if (has('beard')) s += `<path d="M112 292 C 128 400 184 458 256 460 C 328 458 384 400 400 292 C 382 376 328 416 256 422 C 184 416 130 376 112 292 Z" fill="${B_HL}"/>`;
  return wrap(s);
}

const body = {
  head: () => bodyFront(['head']),
  face: () => faceMap(['face']),
  forehead: () => faceMap(['forehead']),
  eyebrow: () => faceMap(['eyebrow']),
  eyelash: () => faceMap(['eyelash']),
  eyelid: () => faceMap(['eyelid']),
  cheek: () => faceMap(['cheek']),
  chin: () => faceMap(['chin']),
  lip: () => faceMap(['lip']),
  beard: () => faceMap(['beard']),
  neck: () => bodyFront(['neck']),
  throat: () => bodyFront(['throat']),
  shoulder: () => bodyFront(['shoulder']),
  arm: () => bodyFront(['arm']),
  elbow: () => bodyFront(['elbow']),
  wrist: () => bodyFront(['wrist']),
  palm: () => handOpen(['palm']),
  finger: () => handOpen(['finger']),
  thumb: () => handOpen(['thumb']),
  fist: () => fistSvg(),
  chest: () => bodyFront(['chest']),
  belly: () => bodyFront(['belly']),
  waist: () => bodyFront(['waist']),
  hip: () => bodyFront(['hip']),
  back: () => bodyBack(['back']),
  spine: () => bodyBack(['spine']),
  rib: () => bodyBack(['rib']),
  knee: () => bodyFront(['knee']),
  ankle: () => bodyFront(['ankle']),
  heel: () => bodyFront(['heel']),
  toe: () => bodyFront(['toe']),
  skin: () => bodyFront(['skin']),
  joint: () => bodyFront(['joint']),
};

/* ---------------- 颜色（6 个自绘：白 / 灰 / 金 / 银 / 米 / 青；红黄蓝绿紫用 Twemoji 圆点、粉用樱花、橙黑白棕用 Twemoji 圆点） ---------------- */
/* 与 Twemoji 圆点同风格：满幅扁圆 + 细描边 + 左上柔光；白色与金色在系统表情里没有对应圆点，白色另加淡描边保证在浅色卡片上也看得清 */
const colorCircle = (fill, shade, extra = '') =>
  `<circle cx="256" cy="256" r="244" fill="${fill}"/>` +
  `<circle cx="256" cy="256" r="244" fill="none" stroke="${shade}" stroke-width="16"/>` + extra;
const colors = {
  white: () => colorCircle('#F7FAFC', '#A9B6C2',
    `<circle cx="256" cy="256" r="212" fill="none" stroke="#DDE6ED" stroke-width="12"/>` +
    hi(196, 176, 78, 46, -32, 0.95)),
  gray: () => colorCircle('#8E9AA6', '#6F7C88',
    hi(196, 176, 84, 50, -32, 0.26)),
  gold: () => colorCircle('#E9A91B', '#C2840A',
    `<circle cx="256" cy="256" r="204" fill="none" stroke="#FFD766" stroke-width="10" opacity="0.55"/>` +
    hi(190, 168, 86, 50, -32, 0.42) +
    `<path d="M356 92 L 374 132 L 414 150 L 374 168 L 356 208 L 338 168 L 298 150 L 338 132 Z" fill="#FFF4C2"/>` +
    `<path d="M412 228 L 422 250 L 444 260 L 422 270 L 412 292 L 402 270 L 380 260 L 402 250 Z" fill="#FFF4C2" opacity="0.9"/>`),
  /* v3.11.4 新增 3 色：银（冷灰 + 亮银内环 + 斜向反光）、米（暖奶油色 + 亮内环）、青（明亮水蓝 + 亮青内环） */
  silver: () => colorCircle('#B9C4D0', '#8895A5',
    `<circle cx="256" cy="256" r="206" fill="none" stroke="#E9F0F6" stroke-width="11" opacity="0.6"/>` +
    hi(196, 176, 84, 50, -32, 0.5) +
    hi(336, 352, 62, 30, -32, 0.2)),
  beige: () => colorCircle('#F2E3C9', '#D8BF98',
    `<circle cx="256" cy="256" r="206" fill="none" stroke="#FFF8EA" stroke-width="12" opacity="0.65"/>` +
    hi(196, 176, 84, 50, -32, 0.55)),
  cyan: () => colorCircle('#1FC3DC', '#0E9BB5',
    `<circle cx="256" cy="256" r="206" fill="none" stroke="#A8F0FA" stroke-width="11" opacity="0.6"/>` +
    hi(196, 176, 84, 50, -32, 0.4)),
};

/* ---------------- 组装写入 ---------------- */
const files = {};
for (let n = 11; n <= 50; n += 1) files[`num-${n}`] = numIcon(n);
/* v3.7.0：x-fruit-* / x-body-* 已由实物照片 p-*.png 取代，不再生成（fruits / body 对象留作历史参考） */
for (const [name, draw] of Object.entries(people)) files[`people-${name}`] = draw();
for (const [name, draw] of Object.entries(colors)) files[`color-${name}`] = wrap(draw());

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const f of fs.readdirSync(OUT_DIR)) {
  if (f.startsWith('x-') && f.endsWith('.svg') && !files[f.slice(2, -4)]) fs.rmSync(path.join(OUT_DIR, f));
}
for (const [name, svg] of Object.entries(files)) {
  fs.writeFileSync(path.join(OUT_DIR, `x-${name}.svg`), svg);
}
console.log(JSON.stringify({ generated: Object.keys(files).length, numbers: 40, people: Object.keys(people).length, colors: Object.keys(colors).length, legacyNotWritten: { fruits: Object.keys(fruits).length, body: Object.keys(body).length, note: 'v3.7.0 起改用 p-*.png 实物照片' }, svgDir: path.relative(ROOT, OUT_DIR) }));
