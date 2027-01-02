# Third-Party Notices

Orbit's self-hosted voice stack uses only free, open-source components.
No paid APIs are used (`ALLOW_PAID_APIS=false`, `ALLOW_CLOUD_INFERENCE=false`).

| Component | Use | Licence |
|---|---|---|
| rustvani | Rust voice pipeline building blocks | BSD-2-Clause |
| Silero VAD | Voice activity detection | MIT |
| IndicConformer (`ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large`) | Malayalam speech-to-text | MIT (gated download — see below) |
| Indic Parler-TTS (`ai4bharat/indic-parler-tts`) | Malayalam text-to-speech | Apache-2.0 (gated download — see below) |
| Qwen3 (`qwen3:4b` via Ollama) | Local language model | Apache-2.0 |
| Ollama | Local LLM runtime | MIT |
| faster-whisper | STT fallback | MIT |
| Whisper (OpenAI) | STT fallback model family | MIT |

## Licence verification (2 January 2027)

- **IndicConformer Malayalam** — verified via web search of the
  Hugging Face model listing and derivative model cards citing the
  source card: licence **MIT**. The upstream repo is gated: you must
  log in to Hugging Face and accept the conditions before downloading.
  Gating is an access step, not a licence change.
- **Indic Parler-TTS** — verified via web search of the Hugging Face
  model card / licence file: licence **Apache-2.0** ("This model is
  permissively licensed under the Apache 2.0 license"). Also gated:
  accept the conditions on Hugging Face before downloading.

Model weights are downloaded by the user with
`scripts/download_models.py` and are not redistributed in this repo.
Accepting gated-access conditions is always the user's own action;
nothing here bypasses it.
