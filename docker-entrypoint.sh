#!/bin/sh
set -eu

# 如果配置目录下没有 env 文件，则复制示例文件
if [ ! -f /app/config/env ]; then
    cp /app/.env.example /app/config/env
    echo "已创建默认配置文件 /app/config/env，请根据需要修改配置"
fi

# 创建配置文件软链接
ln -sf /app/config/env /app/.env

# 确保 Nginx 图片缓存目录存在
mkdir -p /tmp/nginx-img-cache

NGINX_PID=""
NODE_PID=""
SHUTTING_DOWN=0

shutdown() {
    if [ "$SHUTTING_DOWN" -eq 1 ]; then
        return
    fi
    SHUTTING_DOWN=1
    [ -n "$NODE_PID" ] && kill -TERM "$NODE_PID" 2>/dev/null || true
    [ -n "$NGINX_PID" ] && kill -TERM "$NGINX_PID" 2>/dev/null || true
    [ -n "$NODE_PID" ] && wait "$NODE_PID" 2>/dev/null || true
    [ -n "$NGINX_PID" ] && wait "$NGINX_PID" 2>/dev/null || true
    exit 0
}

trap shutdown TERM INT

nginx -g 'daemon off;' &
NGINX_PID=$!

node dist/app.js &
NODE_PID=$!

# POSIX /bin/sh watchdog: exit if either process dies so Docker restarts container
EXIT_CODE=0
while true; do
    if ! kill -0 "$NGINX_PID" 2>/dev/null; then
        wait "$NGINX_PID" 2>/dev/null || EXIT_CODE=$?
        echo "nginx exited (code=${EXIT_CODE}), stopping node..." >&2
        kill -TERM "$NODE_PID" 2>/dev/null || true
        wait "$NODE_PID" 2>/dev/null || true
        [ "$EXIT_CODE" -eq 0 ] && EXIT_CODE=1
        exit "$EXIT_CODE"
    fi
    if ! kill -0 "$NODE_PID" 2>/dev/null; then
        wait "$NODE_PID" 2>/dev/null || EXIT_CODE=$?
        echo "node exited (code=${EXIT_CODE}), stopping nginx..." >&2
        kill -TERM "$NGINX_PID" 2>/dev/null || true
        wait "$NGINX_PID" 2>/dev/null || true
        [ "$EXIT_CODE" -eq 0 ] && EXIT_CODE=1
        exit "$EXIT_CODE"
    fi
    sleep 1 &
    wait $! || true
done
