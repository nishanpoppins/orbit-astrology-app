# orbit-voice — Orbit voice backend (Rust)

Local-only, **zero paid APIs** voice server for Orbit. The phone/browser
client talks WebSocket to this service; this service talks plain HTTP to
three local bridge services (STT, intelligence/LLM+tools, TTS) that run on
the same machine or LAN. Nothing here calls a cloud API, and the build
physically excludes every paid RustVani service (see below).

```
client ──WS JSON + PCM16──▶ orbit-voice ──HTTP──▶ STT          :8101/transcribe
                              │  ▲                 intelligence :8103/chat  (LLM + astrology tools, NDJSON/SSE)
                              │  └─ VAD endpoint   TTS          :8102/synthesize
                              └──── sentence TTS queue, barge-in, turn IDs
```

## Run

```bash
export VOICE_PAIRING_CODE=123456        # required, choose your own
cargo run --release                     # listens on 0.0.0.0:8080
# or: docker build -t orbit-voice . && docker run -p 8080:8080 -e VOICE_PAIRING_CODE=123456 orbit-voice
```

Config is env-only; see `.env.example`. Defaults: `VOICE_SERVER_PORT=8080`,
`STT_URL=http://127.0.0.1:8101/transcribe`, `TTS_URL=http://127.0.0.1:8102/synthesize`,
`INTELLIGENCE_URL=http://127.0.0.1:8103/chat`, `OLLAMA_URL=http://127.0.0.1:11434`,
`ASTROLOGY_URL=http://127.0.0.1:8103`, `OFFLINE_MODE=true`,
`ALLOW_PAID_APIS=false`, `STORE_RAW_AUDIO=false`, `LOG_TRANSCRIPTS=false`.

Safety rails, enforced at startup / per request:

- `ALLOW_PAID_APIS=true` → **refuses to start**.
- `OFFLINE_MODE=true` → every bridge URL must be localhost or private LAN
  (127/8, 10/8, 172.16/12, 192.168/16, link-local, `*.local`, IPv6 loopback/ULA);
  a public URL refuses startup.
- Raw audio is **never written to disk** (`STORE_RAW_AUDIO=true` is ignored
  with a warning). Transcripts are not logged unless `LOG_TRANSCRIPTS=true`.
- Pairing-code session creation is rate-limited per IP (default 10/min);
  issued tokens are short-lived (default 120 s) and **single-use**.

## Endpoints

| Endpoint | Description |
|---|---|
| `GET /api/voice/health` | JSON: overall status, offline/paid flags, per-bridge reachability (`stt`, `tts`, `intelligence`, `ollama`, `astrology`; probes `GET {origin}/health`, any HTTP reply = reachable) |
| `POST /api/voice/session` | Body `{pairing_code, profile}` → `{token, expires_at, expires_in_secs, ws_path}`. 401 wrong code, 429 rate-limited, 503 if `VOICE_PAIRING_CODE` unset |
| `WS /api/voice/live?token=…` | Validates + consumes the token, then the protocol below. 15 s to send `session.start` (first audio/text auto-starts), max session 30 min (configurable), 30 s server pings |

## Protocol

JSON text frames + binary audio frames. Every turn-scoped server event
carries `session_id` and a uuid `turn_id`.

Client → server:

| Message | Payload |
|---|---|
| `session.start` | `{profile, language, voice, speed}` |
| binary frame | `audio.input`: PCM16, 16 kHz, mono |
| `text.input` | `{text}` — typed fallback, skips STT |
| `session.hold` / `session.resume` | pause listening (interrupts speech) / resume |
| `interrupt` | stop the current assistant turn now |
| `session.end` | close gracefully |

Server → client:

| Message | Payload |
|---|---|
| `session.started` | `{input_sample_rate:16000, output_sample_rate:24000, language, voice, vad, offline_mode}` |
| `transcript.partial` | `{text}` — only if a bridge emits partials; batch STT does not |
| `transcript.final` | `{text, language?, confidence?, source?:"text"}` |
| `assistant.thinking` | LLM/tools running |
| `tool.started` / `tool.completed` | `{name, data?}` forwarded from intelligence |
| `visual.update` | `{kind, data}` forwarded from intelligence (e.g. Rahukalam card) |
| `assistant.speaking` | `{text, sample_rate}` per sentence, just before its audio |
| binary frame | `audio.output`: PCM16 mono at `output_sample_rate`, ~40 ms chunks |
| `assistant.interrupted` | `{reason: explicit\|barge_in\|hold\|text_input\|session_end}` |
| `assistant.completed` | `{text}` full reply |
| `session.held` / `session.resumed` / `session.ended` | acknowledgements |
| `error` | `{code, message}` — `stt_unavailable`, `tts_unavailable`, `intelligence_unavailable`, `invalid_message`, `empty_text`, `start_timeout`, `session_timeout`, … |

Per utterance: VAD endpoint → WAV POST to STT → `transcript.final` →
streaming intelligence (tokens + tool/visual events) → sentences split as
tokens arrive → each sentence POSTed to TTS in order → `audio.output`
frames streamed. **Interruption** (explicit `interrupt`, `text.input`,
hold, or VAD-detected new speech while the assistant is busy = barge-in)
aborts the turn task, bumps a generation counter so already-queued stale
audio/events are dropped by the writer, emits `assistant.interrupted`, and
returns to listening. Client should still mute/echo-cancel its mic during
playback; server barge-in cannot tell echo from speech.

## Bridge contracts (what the local services must implement)

- **STT** `POST {STT_URL}` — raw WAV body (PCM16 16 kHz mono),
  headers `x-sample-rate: 16000`, `x-language`. Reply JSON
  `{text, language?, confidence?}` (or `{transcript}`) or plain text.
- **Intelligence** `POST {INTELLIGENCE_URL}` — JSON
  `{text, profile, language, voice, speed, session_id, turn_id, history:[{role,text}]}`.
  Reply NDJSON or SSE lines, each one of:
  `{"type":"token","text":"…"}` · `{"type":"tool.started","name":"…","data":{…}}` ·
  `{"type":"tool.completed","name":"…","data":{…}}` ·
  `{"type":"visual.update","kind":"rahukalam","data":{…}}` ·
  `{"type":"final","text":"…"}` · `{"type":"error","message":"…"}` ·
  `data: [DONE]`. A single non-streaming JSON `{text}` reply also works.
- **TTS** `POST {TTS_URL}` — JSON `{text, speaker, voice, speed, language}`.
  Reply WAV (any rate, mono or stereo), raw PCM16 (rate from `x-sample-rate`
  header or `TTS_SAMPLE_RATE`, default 24000), or JSON
  `{audio_base64, sample_rate}`.

## RustVani usage — the honest version

Pinned `rustvani = "=0.4.0-dev.27"`, `default-features = false`,
`features = ["transport-websocket"]` only. That keeps **out** of the build:
`stt-sarvam`, `tts-sarvam`, `llm-openai`, `llm-sarvam`, `tts-deepgram`,
`stt-deepgram`, `stt-60db`, `translate-sarvam`, `db-postgres`, `dhara`
(verified against the crate's `Cargo.toml` feature table in
`~/.cargo/registry`). APIs below were read from the actual crate source,
not invented:

Genuinely used from RustVani:

- **`SileroVadNative`** (`rustvani::SileroVadNative::new(16000)`,
  `.infer(&[u8]) -> Result<f32>` on 512-sample/1024-byte windows; pure-Rust
  Silero, weights embedded in the crate, no ONNX/`vad-silero-ort` feature
  needed) — one instance per session, drives endpoint detection.
- **`vad::state::StateMachine` + `VadParams` + `VadState`**
  (`next_window` drain loop, `advance(confidence, window)`) — RustVani's
  start/stop state machine with its measured defaults
  (confidence 0.5, start 0.2 s, stop 0.8 s, min volume 0.2).
  If Silero ever fails to load, an energy-VAD fallback takes over and
  `session.started.vad` says `"energy"` instead of `"silero-native"`.
- **`utils::sentence_splitter::find_sentence_end`** — abbreviation-aware
  (Dr., IPC., ellipsis, danda) sentence boundaries for streaming TTS.
- **`rustvani::axum`** — RustVani re-exports the exact axum 0.7 it was built
  against; the router/WebSocket types come from there so versions cannot
  drift (axum 0.7 is also declared directly for clarity).

Custom (not RustVani), and why:

- **The WebSocket session loop** is custom axum, not
  `transport::WebSocketTransport::run_socket`. That transport speaks raw
  16 kHz PCM + RAVI control text into a `FrameProcessor` pipeline
  (`Pipeline`/`PipelineTask`); it has no pairing tokens, no Orbit JSON
  protocol, no turn IDs, no tool/visual events, no typed fallback, and its
  STT/LLM/TTS processors are the paid-service handlers we must exclude.
  Forcing Orbit's protocol through it would mean writing a custom
  `FrameSerializer` plus custom processors for every bridge — more code,
  less clarity, same result. The pipeline/frame types were read and
  deliberately not used.
- STT / intelligence / TTS HTTP bridges, auth, rate limiting, WAV codec:
  custom, small, in `src/bridges.rs`, `src/auth.rs`, `src/wav.rs`.

Known RustVani quirks found while reading the source:

- Its `build.rs` tries to download smart-turn + Silero-ONNX weights into
  `~/.rustvani/cache` at build time even with those features off. Failure
  only warns; the native VAD weights are bundled and embedded, so runtime
  needs no downloads. Docker builder therefore installs `curl`.
- `SileroVadNative` has no public state-reset; recurrent state decays over
  subsequent windows after hold/resume.

## Tests

```bash
cargo test            # 20 unit tests: token expiry/single-use, offline URL
                      # validation, sentence splitting (incl. Malayalam),
                      # protocol serde, VAD silence, WAV, stream parsing
cargo build --release
```

Verified end-to-end against mock local bridges (health, bad/good pairing,
token single-use, Malayalam text turn with tool + visual events, sentence
TTS audio, hold/resume/end, explicit interrupt discarding stale TTS audio).
Not yet verified with a real human voice sample for VAD speech endpointing,
or against the real STT/TTS/intelligence services — those are the next
integration step.

## Layout

```
src/main.rs       tracing + config + serve
src/config.rs     env config, offline/paid validation
src/server.rs     axum routes, WS session loop, turn pipeline, barge-in
src/protocol.rs   client/server message serde
src/vad.rs        RustVani Silero endpoint detector (+ energy fallback)
src/sentences.rs  streaming sentence extraction (RustVani splitter)
src/bridges.rs    STT / intelligence / TTS HTTP clients + health probes
src/auth.rs       single-use tokens, pairing compare, rate limiter
src/wav.rs        PCM16 WAV encode/decode
```
