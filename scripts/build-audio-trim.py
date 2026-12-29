#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""测量英语单词朗读音频（f_zh_* 中文释义 / f_word_* 英文单词）的首尾静音，生成 AUDIO_TRIM 表。
用法：python3 scripts/build-audio-trim.py [--dry]
  - 用 macOS 自带 afconvert 解码为 16bit 单声道 WAV，numpy 按 5ms 帧能量判断语音起止；
  - 语音起点前留 0.015s、终点后留 0.05s（与数学语音裁剪余量一致），写入 app.src.js 的
    /* AUDIO_TRIM_BEGIN */ … /* AUDIO_TRIM_END */ 标记块（勿手改）。
"""
import glob
import json
import os
import re
import subprocess
import sys
import tempfile
import wave

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'app.src.js')
AUDIO = os.path.join(ROOT, 'audio')
PAD_HEAD = 0.015
PAD_TAIL = 0.05
WIN = 0.005          # 5ms 一帧
REL_THR = 0.025      # 帧 RMS 阈值 = 整段峰值 × 2.5%


def decode(path, tmp_wav):
    subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16', '-c', '1', path, tmp_wav],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with wave.open(tmp_wav, 'rb') as w:
        sr = w.getframerate()
        n = w.getnframes()
        raw = w.readframes(n)
    x = np.frombuffer(raw, dtype='<i2').astype(np.float64) / 32768.0
    return x, sr


def trim_points(path, tmp_wav):
    x, sr = decode(path, tmp_wav)
    dur = len(x) / sr
    peak = float(np.max(np.abs(x))) if len(x) else 0.0
    if peak < 0.01 or dur < 0.2:
        return None
    thr = peak * REL_THR
    win = int(sr * WIN)
    n_frames = len(x) // win
    active = []
    for i in range(n_frames):
        seg = x[i * win:(i + 1) * win]
        rms = float(np.sqrt(np.mean(seg * seg)))
        if rms > thr:
            active.append(i)
    if not active:
        return None
    first = active[0] * win
    last = (active[-1] + 1) * win
    start = max(0.0, first / sr - PAD_HEAD)
    end = min(dur, last / sr + PAD_TAIL)
    if end - start < 0.15:
        return None
    # 起点比原文件提前量不足 30ms 且终点也没省下 80ms 的就不用裁剪
    if start < 0.03 and dur - end < 0.08:
        return None
    return round(start, 3), round(end, 3), dur, peak


def main():
    dry = '--dry' in sys.argv
    files = sorted(glob.glob(os.path.join(AUDIO, 'f_zh_*.mp3'))) + sorted(glob.glob(os.path.join(AUDIO, 'f_word_*.mp3')))
    files = [f for f in files if os.path.basename(f) != 'README.md']
    tmp_wav = os.path.join(tempfile.gettempdir(), 'starbud_trim_probe.wav')
    entries = {}
    skipped = []
    stats = []
    for f in files:
        r = trim_points(f, tmp_wav)
        name = os.path.basename(f)
        if not r:
            skipped.append(name)
            continue
        start, end, dur, peak = r
        entries[name] = [start, end]
        stats.append((name, start, end, dur, dur - end))
    print(f'files={len(files)} trimmed={len(entries)} skipped={len(skipped)}')
    if skipped:
        print('skipped:', skipped[:20])
    if stats:
        starts = np.array([s[1] for s in stats])
        tails = np.array([s[4] for s in stats])
        lens = np.array([s[2] - s[1] for s in stats])
        print('start med %.3f (%.3f~%.3f) | orig tail med %.3f | trimmed dur med %.2f' % (
            np.median(starts), starts.min(), starts.max(), np.median(tails), np.median(lens)))
    out_json = os.path.join(ROOT, 'scripts', 'audio-trim.json')
    if dry:
        print('dry run, not writing')
        return
    with open(out_json, 'w', encoding='utf-8') as fp:
        json.dump(entries, fp, ensure_ascii=False, indent=0, sort_keys=True)
        fp.write('\n')

    # 写入 app.src.js 标记块：每行 4 条，控制行宽
    src = open(SRC, encoding='utf-8').read()
    keys = list(entries.keys())
    lines = []
    lines.append('/* AUDIO_TRIM_BEGIN —— 自动生成：python3 scripts/build-audio-trim.py（勿手改）')
    lines.append('   英语单词朗读音频（f_zh_* 中文释义 / f_word_* 英文单词）的首尾静音裁剪表：文件名 → [开始秒, 结束秒]。')
    lines.append('   v3.12.1：原 mp3 自带约 0.17~0.23s 首静音 + 0.37~0.63s 尾静音，直接顺序播会让「中文 → 英文」实际停顿 1.1 秒；')
    lines.append('   playFile() 播这些文件时跳到开始秒、播到结束秒即停，停顿只由 sayPair 的等待时间决定。 */')
    lines.append('const AUDIO_TRIM = {')
    for i in range(0, len(keys), 4):
        chunk = keys[i:i + 4]
        parts = []
        for k in chunk:
            s, e = entries[k]
            parts.append('%s: [%s, %s]' % (json.dumps(k), ('%.3f' % s).rstrip('0').rstrip('.'), ('%.3f' % e).rstrip('0').rstrip('.')))
        lines.append('  ' + ', '.join(parts) + (',' if i + 4 < len(keys) else ''))
    lines.append('};')
    lines.append('/* AUDIO_TRIM_END */')
    block = '\n'.join(lines)
    pat = re.compile(r'/\* AUDIO_TRIM_BEGIN.*?/\* AUDIO_TRIM_END \*/', re.S)
    if not pat.search(src):
        print('ERROR: AUDIO_TRIM markers not found in app.src.js; add them first', file=sys.stderr)
        sys.exit(1)
    new_src = pat.sub(lambda m: block, src, count=1)
    with open(SRC, 'w', encoding='utf-8') as fp:
        fp.write(new_src)
    print('wrote', os.path.relpath(out_json, ROOT), 'entries', len(entries), 'and updated app.src.js block bytes', len(block))


if __name__ == '__main__':
    main()
