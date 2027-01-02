#!/usr/bin/env bash
# Orbit self-hosted voice setup (Linux/macOS). Zero paid APIs.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "== System =="
echo "OS: $(uname -s) $(uname -m)"
if [ "$(uname -s)" = "Darwin" ]; then
  echo "CPU: $(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo unknown)"
  echo "RAM: $(( $(sysctl -n hw.memsize) / 1073741824 )) GB"
  system_profiler SPDisplaysDataType 2>/dev/null | grep -E "Chipset Model|Metal" || echo "GPU: unknown"
else
  echo "CPU: $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2- || echo unknown)"
  echo "RAM: $(free -g 2>/dev/null | awk '/Mem:/{print $2" GB"}' || echo unknown)"
  command -v nvidia-smi >/dev/null && nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || echo "GPU: none detected (CPU mode)"
fi

PY="$(command -v python3 || true)"
[ -z "$PY" ] && { echo "python3 not found — install Python 3.10+ first."; exit 1; }
echo "Python: $($PY --version)"

echo "== Python venvs (light deps only) =="
for svc in speech-recognition speech-synthesis intelligence astrology; do
  if [ -d "services/$svc" ]; then
    [ -d "services/$svc/.venv" ] || "$PY" -m venv "services/$svc/.venv"
    "services/$svc/.venv/bin/pip" install -q --upgrade pip
    if [ -f "services/$svc/requirements.txt" ]; then
      "services/$svc/.venv/bin/pip" install -q -r "services/$svc/requirements.txt" \
        || echo "WARN: pip install failed for $svc (see output above)"
    else
      echo "note: services/$svc/requirements.txt not present yet — venv only"
    fi
  else
    echo "note: services/$svc not present yet — skipping"
  fi
done
[ -d scripts/.venv ] || "$PY" -m venv scripts/.venv
scripts/.venv/bin/pip install -q --upgrade pip huggingface_hub requests

echo "== Rust voice backend =="
if [ -f services/orbit-voice/Cargo.toml ]; then
  if command -v cargo >/dev/null; then
    (cd services/orbit-voice && cargo build --release) || echo "WARN: cargo build failed"
  else
    echo "cargo not found — install Rust from https://rustup.rs then re-run"
  fi
else
  echo "note: services/orbit-voice not present yet — skipping cargo build"
fi

echo "== Ollama (local LLM, free) =="
if command -v ollama >/dev/null; then
  echo "ollama found: $(ollama --version 2>/dev/null | head -1)"
  printf "Pull qwen3:4b now (~2.5 GB)? [y/N] "
  read -r ans
  [ "$ans" = "y" ] || [ "$ans" = "Y" ] && ollama pull qwen3:4b
else
  echo "ollama not found — install from https://ollama.com/download (free, local)"
  echo "then: ollama pull qwen3:4b"
fi

echo "== Models (gated on Hugging Face — accept conditions first) =="
printf "Download IndicConformer + Indic Parler-TTS now? [y/N] "
read -r ans
if [ "$ans" = "y" ] || [ "$ans" = "Y" ]; then
  scripts/.venv/bin/python scripts/download_models.py || echo "Model download incomplete — see instructions above"
fi

[ -f services/.env ] || { cp services/.env.example services/.env 2>/dev/null && echo "Created services/.env — set VOICE_PAIRING_CODE"; }

echo "== Health checks (services may not be running yet) =="
"$PY" scripts/healthcheck.py || echo "Some services down — start them with scripts/start-local.sh"
echo "Setup done. Start: bash scripts/start-local.sh"
