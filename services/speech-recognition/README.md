# Orbit speech recognition (local)

Malayalam ASR with AI4Bharat **IndicConformer**
(`ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large`, via transformers,
`trust_remote_code=True` as the model requires) and a **faster-whisper**
fallback for English / mixed speech. No paid APIs.

The service never downloads weights and never invents a transcript: if the
model is not present locally, `/transcribe` returns
`503 {"error": "model_not_downloaded", "instructions": ...}`.

## Setup

```bash
cd services/speech-recognition
pip install -r requirements.txt
pip install -r requirements-models.txt   # torch, transformers, faster-whisper

# one-time weight download (explicit, by you):
huggingface-cli download ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large
huggingface-cli download Systran/faster-whisper-small   # optional fallback

uvicorn app:app --host 127.0.0.1 --port 8101
```

Weights are found in `MODEL_DIRECTORY` (if set) or the Hugging Face cache
(`HF_HOME` / `~/.cache/huggingface`). `WHISPER_MODEL` selects the whisper
size (default `small`) or a local directory; a bare size is only used when
already cached, so nothing downloads implicitly.

## API

- `GET /health` → `{status, model_loaded, provider, model,
  indicconformer_available, whisper_model, whisper_available}`
  (`model_loaded` becomes true after the first transcription — loading is lazy)
- `POST /transcribe?language=ml|en|mixed&correct=true`
  - body: raw PCM16 16 kHz mono, or multipart form with a `file` WAV upload
    (any sample rate / channel count; converted to 16 kHz mono), or a raw
    `audio/wav` body
  - → `{text, language, provider, latency_ms}`
  - `language=ml` uses IndicConformer; `en`/`mixed` use faster-whisper.
    If the preferred model is absent but the other is present, the other is
    used and `provider` says which one actually ran.

## Vocabulary correction

`vocabulary.py` applies conservative astrology-vocabulary correction to the
transcript: the 27 Kerala nakshatras, 12 rashis, navagrahas, Kerala's 14
districts and Jyothisham terms (ജന്മനക്ഷത്രം, രാഹുകാലം, പഞ്ചാംഗം, …).
Only exact known variants, split compounds (രാഹു കാലം → രാഹുകാലം),
exact Manglish forms, or a unique dictionary word within a small edit
distance are replaced. Dates, numbers and common words are never changed.
Disable per request with `correct=false`.
