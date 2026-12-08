#!/bin/bash
# 双击运行：启动本地服务器并打开圣诞树（需要系统自带的 python3）
cd "$(dirname "$0")" || exit 1

pause() {
  echo
  echo "（按任意键关闭这个窗口）"
  read -n 1 -s -r
}

PY="/usr/bin/python3"
[ -x "$PY" ] || PY="$(command -v python3 2>/dev/null)"
if [ -z "$PY" ]; then
  echo "❌ 没有找到 python3。"
  echo "   可以直接双击同目录下的「圣诞树.html」查看（不需要服务器，但没有手势功能）。"
  pause
  exit 1
fi

if [ ! -d dist ]; then
  echo "❌ 找不到 dist 目录。可以直接双击「圣诞树.html」查看。"
  pause
  exit 1
fi

PORT=$("$PY" - <<'PY'
import socket
for p in range(8080, 8090):
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", p)) != 0:
            print(p)
            break
PY
)

if [ -z "$PORT" ]; then
  echo "❌ 8080-8089 端口都被占用了，请关掉占用端口的程序再试。"
  pause
  exit 1
fi

"$PY" -m http.server "$PORT" --bind 127.0.0.1 --directory dist > /dev/null 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null' EXIT

sleep 1
echo "🌲 圣诞树： http://127.0.0.1:$PORT/"
echo "   如果没有自动打开浏览器，把上面这行地址复制到浏览器即可。"
echo "   关闭这个窗口（或按 Ctrl+C）即停止。"
open "http://127.0.0.1:$PORT/" 2>/dev/null

wait $SERVER_PID
