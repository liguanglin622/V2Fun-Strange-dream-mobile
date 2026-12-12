#!/bin/bash
# 双击启动本地预览服务器，并在浏览器打开页面
cd "$(dirname "$0")" || exit 1

PORT=8099
if lsof -i :$PORT >/dev/null 2>&1; then
  PORT=8100
fi

echo "房间异想 · 本地预览"
echo "http://127.0.0.1:$PORT"
echo "按 Ctrl+C 结束服务"

python3 -m http.server $PORT >/dev/null 2>&1 &
SERVER_PID=$!
sleep 0.8
open "http://127.0.0.1:$PORT/"

trap "kill $SERVER_PID 2>/dev/null" EXIT
wait $SERVER_PID
