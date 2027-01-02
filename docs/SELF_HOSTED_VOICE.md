# Orbit Self-Hosted Voice

Thara can run entirely on your own computer: Malayalam speech
recognition, a local language model, astrology calculations and
Malayalam speech synthesis — **zero paid APIs, no cloud inference**.
If the local server is not running, Orbit says so honestly and offers
the on-device Thara (device speech + rule engine) as an explicit,
labelled choice. It never pretends local AI is running when it isn't.

## Architecture

```
Phone / browser (Orbit PWA)
  │  POST /api/voice/session {pairing_code, profile} -> {token}
  │  WS   /api/voice/live?token=…   PCM16 16kHz mic frames up,
  │                                 JSON events + PCM16 audio down
  ▼
voice server (Rust, :8080) ── VAD (Silero) · turn-taking · interruption
  ├── stt (:8101)          IndicConformer Malayalam (faster-whisper fallback)
  ├── intelligence (:8103) Ollama qwen3:4b, tool-calling
  ├── astrology (:8104)    deterministic calculations (never the LLM)
  └── tts (:8102)          Indic Parler-TTS (Anjali / Anju / Harish)
```

Astrology facts always come from the calculation service; the LLM
only phrases them. Visual panels (Rahukalam, dasha, Moon, chart,
Porutham) are driven by `visual.update` events from the server.

## Hardware

| Tier | Machine | Experience |
|---|---|---|
| Lite | 4-core CPU, 8 GB RAM, no GPU | Works; sentence-level TTS, replies take a few seconds |
| Balanced | 8-core CPU, 16 GB RAM, or Apple Silicon M1+ | Comfortable conversation |
| Quality | NVIDIA GPU 8 GB+ VRAM, 16 GB RAM | Fastest STT/TTS/LLM; best voices |

Disk: ~8–10 GB for models (IndicConformer + Indic Parler-TTS + qwen3:4b).

## Install

Prerequisites: Python 3.10+, Rust (rustup), Ollama
(https://ollama.com/download), and a Hugging Face account.

1. Accept the gated-access conditions (free, one click each) at
   - https://huggingface.co/ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large
   - https://huggingface.co/ai4bharat/indic-parler-tts
   Create a **read** token at https://huggingface.co/settings/tokens
   and export it as `HF_TOKEN`.
2. Run setup:
   - Linux/macOS: `bash scripts/setup.sh`
   - Windows: `powershell -File scripts/setup.ps1`
   It checks OS/CPU/RAM/GPU, creates Python venvs, builds the Rust
   voice backend, offers `ollama pull qwen3:4b`, downloads models
   into `models/`, creates `services/.env`, and health-checks.
3. Edit `services/.env`: set `VOICE_PAIRING_CODE` to your own code.
4. Start: `bash scripts/start-local.sh` (Windows:
   `powershell -File scripts/start-local.ps1`). Stop:
   `bash scripts/stop-local.sh`.
   Docker alternative: `docker compose up` (add
   `--profile ollama` to containerise Ollama too).
5. In Orbit: Profile → Voice & Language → **Local voice server**:
   enable it, set the server URL (default `http://127.0.0.1:8080`),
   enter the pairing code, pick a speaker, tap **Test connection**.
6. Open Orbit Live. It connects to your server first and shows
   connecting / connected / disconnected honestly.

npm shortcuts: `npm run orbit:setup`, `npm run orbit:start`,
`npm run orbit:doctor` (healthcheck).

## Pairing & LAN mode (Mode B)

- **Mode A (same device):** server URL `http://127.0.0.1:8080`.
- **Mode B (phone + computer on same Wi-Fi):** run the server on
  your computer, set the app's server URL to
  `http://<computer-LAN-IP>:8080`, and enter the pairing code.
  The pairing code is exchanged for a short-lived session token;
  keep it private and never expose port 8080 to the internet.
  Browsers require a secure context for microphone access on LAN
  origins — serve the PWA over HTTPS or use the installed app.

## Offline verification checklist

After setup and model download, disconnect from the internet and check:

- [ ] `python3 scripts/healthcheck.py` — all endpoints OK
- [ ] Orbit Live connects and shows "connected"
- [ ] Malayalam question → transcript caption appears
- [ ] Spoken Malayalam reply plays; interrupting stops it instantly
- [ ] Rahukalam / dasha question shows the visual panel
- [ ] No network traffic leaves the LAN (router/firewall log)

## Privacy

- Audio is processed on your machine/LAN only; `STORE_RAW_AUDIO=false`
  by default and `OFFLINE_MODE=true` blocks cloud inference.
- The pairing code never leaves your devices except to your server.
- Birth profile data is sent only to your configured local server.

## Limitations (honest)

- TTS is **sentence-level**: each sentence is synthesised then played,
  so first audio waits for the first sentence, not the first word.
- STT is **buffered per utterance** (VAD-segmented), not word-streaming;
  partial captions may arrive in chunks.
- CPU-only machines will feel slower, especially Indic Parler-TTS.
- GPU performance was **not tested** in the development environment
  (no GPU available there); Quality-tier numbers are estimates.
- Benchmarks: `python3 scripts/benchmark.py` reports NOT RUN for any
  service that is down — it never invents numbers.
