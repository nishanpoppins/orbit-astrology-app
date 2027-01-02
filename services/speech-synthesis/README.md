# Orbit speech synthesis (local)

Malayalam TTS with AI4Bharat **Indic Parler-TTS**
(`ai4bharat/indic-parler-tts`, via `parler_tts` + transformers). No paid APIs.

The service never downloads weights: if the model is not present locally,
`/synthesize` returns `503 {"error": "model_not_downloaded", ...}` with
setup instructions.

## Setup

```bash
cd services/speech-synthesis
pip install -r requirements.txt
pip install -r requirements-models.txt   # torch, transformers, parler-tts

# one-time weight download (explicit, by you):
huggingface-cli download ai4bharat/indic-parler-tts

uvicorn app:app --host 127.0.0.1 --port 8102
```

Weights are found in `MODEL_DIRECTORY` (if set) or the Hugging Face cache.
A GPU is strongly recommended; CPU synthesis works but is slow.

## API

- `GET /health` → `{status, model_loaded, provider, model, speakers, sample_rate}`
- `POST /synthesize` with JSON `{text, speaker, speed}`
  - `speaker`: `Anjali` (default), `Anju`, or `Harish`
  - `speed`: 0.5–2.0 (default 1.0). Parler-TTS has no native speed control,
    so speed is a resampling time-scale and shifts pitch — documented, not hidden.
  - → `audio/wav` PCM16 mono, with `X-Sample-Rate` and `X-Speaker` headers

## Text normalisation

`text_normaliser.py` turns written text into spoken Malayalam before
synthesis, then `split_sentences()` chunks it sentence by sentence
(150 ms silence between sentences):

| Input | Spoken |
|---|---|
| `06:30 AM` | രാവിലെ ആറര |
| `05:15 PM` | വൈകിട്ട് അഞ്ചേകാൽ |
| `12 May 1996` | മേയ് പന്ത്രണ്ട്, ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റിയാറ് |
| `50%` | അമ്പത് ശതമാനം |
| `₹1,500` | ആയിരത്തി അഞ്ഞൂറ് രൂപ |

Times use രാവിലെ / ഉച്ചയ്ക്ക് / വൈകിട്ട് / രാത്രി with കാൽ / അര / മുക്കാൽ
fractions; numbers use Malayalam words with Indian lakh/crore grouping.
