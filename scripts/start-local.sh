#!/usr/bin/env bash
# Start Orbit local voice services: stt:8101 tts:8102 intelligence:8103
# astrology:8104 voice:8080. PID files + logs under .orbit-run/.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
RUN="$ROOT/.orbit-run"; mkdir -p "$RUN/logs"
[ -f services/.env ] && set -a && . services/.env && set +a
export MODEL_DIRECTORY="${MODEL_DIRECTORY:-$ROOT/models}"

start_py() { # name dir port
  local name="$1" dir="services/$2" port="$3"
  if [ ! -d "$dir" ]; then echo "SKIP $name: $dir not present"; return; fi
  local py="$dir/.venv/bin/python"; [ -x "$py" ] || py="python3"
  local entry=""
  for f in main.py app.py server.py; do [ -f "$dir/$f" ] && entry="$f" && break; done
  if [ -z "$entry" ]; then echo "SKIP $name: no main.py/app.py/server.py in $dir"; return; fi
  PORT="$port" nohup "$py" "$dir/$entry" >"$RUN/logs/$name.log" 2>&1 &
  echo $! > "$RUN/$name.pid"; echo "started $name (pid $!, port $port)"
}

start_py stt speech-recognition 8101
start_py tts speech-synthesis 8102
start_py intelligence intelligence 8103
start_py astrology astrology 8104

if [ -d services/orbit-voice ]; then
  BIN="services/orbit-voice/target/release/orbit-voice"
  [ -x "$BIN" ] || BIN="$(ls services/orbit-voice/target/release/* 2>/dev/null | grep -v '\.' | head -1)"
  if [ -n "${BIN:-}" ] && [ -x "$BIN" ]; then
    VOICE_SERVER_PORT=8080 nohup "$BIN" >"$RUN/logs/voice.log" 2>&1 &
    echo $! > "$RUN/voice.pid"; echo "started voice (pid $!, port 8080)"
  else
    echo "SKIP voice: no release binary — run scripts/setup.sh (cargo build)"
  fi
else
  echo "SKIP voice: services/orbit-voice not present"
fi

sleep 2
python3 scripts/healthcheck.py || true
