#!/bin/sh
# Shell supervisor: short-lived Python prepare, then app + nginx (+ oauth).
# Avoids a long-lived Python parent (~40MiB) that only waited on children.
set -eu

APP_PID=""
NGINX_PID=""
OAUTH_PID=""
OAUTH_PORT=4180

cleanup() {
  for pid in "$NGINX_PID" "$APP_PID" "$OAUTH_PID"; do
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  for pid in "$NGINX_PID" "$APP_PID" "$OAUTH_PID"; do
    if [ -n "$pid" ]; then
      wait "$pid" 2>/dev/null || true
    fi
  done
}

port_open() {
  python -c "import socket; s=socket.socket(); s.settimeout(0.2); raise SystemExit(0 if s.connect_ex(('127.0.0.1', int('$1')))==0 else 1)"
}

wait_port() {
  port="$1"
  label="$2"
  max="$3"
  pid="$4"
  i=0
  while [ "$i" -lt "$max" ]; do
    if port_open "$port"; then
      echo "dashboard: ${label} ready on :${port}"
      return 0
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "dashboard: ${label} exited before listen on ${port}" >&2
      return 1
    fi
    i=$((i + 1))
    sleep 0.1
  done
  echo "dashboard: ${label} did not listen on ${port}" >&2
  return 1
}

trap 'cleanup; exit 0' INT TERM

echo "dashboard: preparing edge (uid=$(id -u))"
python -m raft.services.dashboard.prepare
# shellcheck disable=SC1091
. /tmp/raft-dashboard.env

if [ "$AUTH_MODE" = "oauth" ]; then
  echo "dashboard: starting oauth2-proxy"
  oauth2-proxy --config=/tmp/raft-dashboard-oauth2-proxy.cfg &
  OAUTH_PID=$!
  wait_port "$OAUTH_PORT" "oauth2-proxy" 300 "$OAUTH_PID" || {
    cleanup
    exit 1
  }
fi

echo "dashboard: starting uvicorn on 127.0.0.1:${APP_PORT}"
python -m raft.services.dashboard.app_server "$APP_PORT" &
APP_PID=$!
wait_port "$APP_PORT" "app" 1200 "$APP_PID" || {
  cleanup
  exit 1
}

echo "dashboard: starting nginx on conf ${NGINX_CONF}"
nginx -c "$NGINX_CONF" -g "daemon off;" &
NGINX_PID=$!

while true; do
  for pid in "$APP_PID" "$NGINX_PID" "$OAUTH_PID"; do
    [ -z "$pid" ] && continue
    if ! kill -0 "$pid" 2>/dev/null; then
      code=0
      wait "$pid" || code=$?
      echo "dashboard: child pid=${pid} exited code=${code}"
      cleanup
      exit "$code"
    fi
  done
  sleep 0.5
done
