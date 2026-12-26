#!/bin/zsh
# 双击本文件即可启动「星芽英语 TV」本地预览服务（端口 8099），关闭终端窗口即停止服务。
cd "$(dirname "$0")/../starbud-english-tv" || exit 1
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "本机局域网IP")
echo "星芽英语 TV 本地服务已启动："
echo "  电脑浏览器： http://127.0.0.1:8099/"
echo "  同一 Wi-Fi 的电视 / 手机： http://${IP}:8099/"
echo "（保持本窗口开启；按 Ctrl+C 或关闭窗口停止服务）"
exec python3 -m http.server 8099 --bind 0.0.0.0
