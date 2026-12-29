#!/usr/bin/env python3
"""批量合成数学乐园固定题库的整句语音（v3.12.0）

读 scripts/math-voice/voice-manifest.json（由 enumerate.mjs 生成），对每条 key 调 edge-tts：
    音色 zh-CN-XiaoxiaoNeural（女声老师版），语速 -5%，24kHz 48kbps 单声道 mp3
输出到 math/<entry.file>（即 math/assets/voice/whole/w<哈希>.mp3）。

特性：
  - 断点续跑：目标文件已存在且 ≥ 1000 字节且 MP3 帧头合法就跳过（可反复运行）；
  - 并发受控（默认 5，环境变量 SEM 可调；太高会被微软限流 502 / 连接被关）；
  - 每条最多重试 8 次（退避 0.6s * attempt，单次超时 TTS_TIMEOUT 默认 15s），先写 .part 再原子改名；
  - 代理：默认沿用环境变量 HTTPS_PROXY / HTTP_PROXY；也可用 EDGE_PROXY 显式指定（EDGE_PROXY="" 强制直连）；
  - 失败不删 .part（下一次重试直接覆盖重写；环境对高频删除有批量保护），有失败时退出码 1 并写 synth-failed.json；
  - 结束打印成功 / 跳过 / 失败数量与总字节。

用法：
    python3 scripts/math-voice/synth.py             # 合成全部缺失条目
    python3 scripts/math-voice/synth.py --limit 12  # 只合前 12 条（试跑测速）
    SEM=6 TTS_TIMEOUT=12 EDGE_PROXY="" python3 scripts/math-voice/synth.py
"""
import argparse
import asyncio
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
MANIFEST = os.path.join(HERE, "voice-manifest.json")
FAILED = os.path.join(HERE, "synth-failed.json")
VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "-5%"


def looks_like_mp3(path):
    try:
        if os.path.getsize(path) < 1000:
            return False
        with open(path, "rb") as f:
            head = f.read(3)
        return head == b"ID3" or (len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0)
    except OSError:
        return False


async def synth_one(edge_tts, entry, target, proxy, sem, stats, total):
    import random
    key = entry["key"]
    if looks_like_mp3(target):
        stats["skipped"] += 1
        return True
    tmp = target + ".part"
    last_err = ""
    try:
        timeout = float(os.environ.get("TTS_TIMEOUT", "15"))
    except ValueError:
        timeout = 15.0
    for attempt in range(1, 9):
        try:
            async with sem:
                comm = edge_tts.Communicate(key, VOICE, rate=RATE, proxy=proxy) if proxy else edge_tts.Communicate(key, VOICE, rate=RATE)
                await asyncio.wait_for(comm.save(tmp), timeout)
            if looks_like_mp3(tmp):
                os.replace(tmp, target)
                stats["done"] += 1
                stats["bytes"] += os.path.getsize(target)
                n = stats["done"] + stats["skipped"]
                if n % 20 == 0 or n == total:
                    el = time.time() - stats["t0"]
                    print(f"[{n}/{total}] done={stats['done']} skip={stats['skipped']} fail={stats['failed']} "
                          f"bytes={stats['bytes']} elapsed={el:.0f}s", flush=True)
                return True
            last_err = "bad/empty mp3 (size=%s)" % (os.path.getsize(tmp) if os.path.exists(tmp) else -1)
        except Exception as e:  # noqa: BLE001
            last_err = type(e).__name__ + ": " + str(e)[:160]
        # 注意：不在这里删除 .part（每次重试 edge-tts 会以 wb 覆盖重写；成功时 os.replace 原子改名；
        # 环境对高频 os.remove 有批量删除保护，删除 .part 会触发保护中止进程）
        await asyncio.sleep(0.6 * attempt + random.random() * 0.6)
    stats["failed"] += 1
    stats["failures"].append({"id": entry["id"], "key": key[:40], "err": last_err})
    print(f"[FAIL] {entry['id']} {key[:30]} :: {last_err}", flush=True)
    return False


async def run(limit):
    import edge_tts
    manifest = json.load(open(MANIFEST, encoding="utf-8"))
    entries = manifest["entries"]
    todo = []
    for e in entries:
        target = os.path.join(ROOT, "math", e["file"])
        if not looks_like_mp3(target):
            todo.append((e, target))
    have = len(entries) - len(todo)
    print(f"manifest: {len(entries)} entries, {have} already ok, {len(todo)} to synthesize, voice={VOICE} rate={RATE}", flush=True)
    chosen = todo[:limit] if limit > 0 else todo
    os.makedirs(os.path.join(ROOT, "math", "assets", "voice", "whole"), exist_ok=True)
    # 代理优先级：EDGE_PROXY（显式指定，"" 表示直连） > 环境 HTTPS_PROXY / HTTP_PROXY > 直连
    proxy = os.environ.get("EDGE_PROXY")
    if proxy is None:
        proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or os.environ.get("HTTP_PROXY") or os.environ.get("http_proxy") or ""
    sem = asyncio.Semaphore(int(os.environ.get("SEM", "5")))
    stats = {"done": 0, "skipped": have, "failed": 0, "bytes": 0, "failures": [], "t0": time.time()}
    total = have + len(chosen)
    results = await asyncio.gather(*[
        synth_one(edge_tts, e, t, proxy, sem, stats, total) for e, t in chosen
    ])
    el = time.time() - stats["t0"]
    ok = sum(1 for r in results if r)
    all_bytes = 0
    for e in entries:
        p = os.path.join(ROOT, "math", e["file"])
        if os.path.exists(p):
            all_bytes += os.path.getsize(p)
    summary = {
        "manifest": len(entries),
        "synthesized_now": ok,
        "failed": stats["failed"],
        "all_files_bytes": all_bytes,
        "all_files_MB": round(all_bytes / 1048576, 2),
        "elapsed_s": round(el, 1),
    }
    print("SUMMARY", json.dumps(summary, ensure_ascii=False), flush=True)
    if stats["failures"]:
        json.dump(stats["failures"], open(FAILED, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print("FAILED entries:", len(stats["failures"]), "→", FAILED, flush=True)
        return 1
    if os.path.exists(FAILED):
        os.remove(FAILED)
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    sys.exit(asyncio.run(run(args.limit)))


if __name__ == "__main__":
    main()
