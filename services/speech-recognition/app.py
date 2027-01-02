"""Orbit speech-recognition service (local, no paid APIs).

Malayalam: AI4Bharat IndicConformer
  ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large (via transformers)
English / mixed fallback: faster-whisper (WHISPER_MODEL, default "small")

Models are loaded lazily on first use and are NEVER downloaded implicitly:
the weights must already exist in MODEL_DIRECTORY or the local Hugging Face
cache. When they are absent the service answers HTTP 503 with setup
instructions instead of inventing a transcript.

Run:  uvicorn app:app --host 127.0.0.1 --port 8101
"""
from __future__ import annotations

import io
import os
import time
import wave
from pathlib import Path

import numpy as np
from fastapi import FastAPI, Query, Request
from fastapi.responses import JSONResponse

from vocabulary import correct_text

INDIC_MODEL_ID = os.environ.get(
    "INDICCONFORMER_MODEL",
    "ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "small")
SAMPLE_RATE = 16000

app = FastAPI(title="Orbit speech recognition")

_state: dict = {"indic": None, "whisper": None, "provider": None}


def _hf_cache_dir(model_id: str) -> Path:
    hub = Path(os.environ.get(
        "HF_HUB_CACHE",
        Path(os.environ.get("HF_HOME", Path.home() / ".cache" / "huggingface"))
        / "hub"))
    return hub / ("models--" + model_id.replace("/", "--"))


def _indic_model_path() -> Path | None:
    """Local path of IndicConformer weights, or None if not downloaded."""
    env_dir = os.environ.get("MODEL_DIRECTORY")
    if env_dir and Path(env_dir).is_dir() and any(Path(env_dir).iterdir()):
        return Path(env_dir)
    cache = _hf_cache_dir(INDIC_MODEL_ID)
    snapshots = cache / "snapshots"
    if snapshots.is_dir():
        for snap in sorted(snapshots.iterdir()):
            if snap.is_dir() and any(snap.iterdir()):
                return snap
    return None


def _whisper_model_path() -> str | None:
    """Local faster-whisper path/name if already present, else None.

    A bare model name would make faster-whisper download weights, so it is
    only used when the corresponding HF cache entry already exists.
    """
    if Path(WHISPER_MODEL).is_dir():
        return WHISPER_MODEL
    cache = _hf_cache_dir(f"Systran/faster-whisper-{WHISPER_MODEL}")
    if cache.is_dir():
        return WHISPER_MODEL
    return None


def _load_indic():
    if _state["indic"] is not None:
        return _state["indic"]
    path = _indic_model_path()
    if path is None:
        return None
    import torch  # heavy, optional: requirements-models.txt
    from transformers import AutoModel

    model = AutoModel.from_pretrained(str(path), trust_remote_code=True)
    model.eval()
    _state["indic"] = (model, torch)
    _state["provider"] = "indicconformer"
    return _state["indic"]


def _load_whisper():
    if _state["whisper"] is not None:
        return _state["whisper"]
    path = _whisper_model_path()
    if path is None:
        return None
    from faster_whisper import WhisperModel  # requirements-models.txt

    device = os.environ.get("WHISPER_DEVICE", "auto")
    _state["whisper"] = WhisperModel(path, device=device)
    return _state["whisper"]


def _model_not_downloaded() -> JSONResponse:
    return JSONResponse(status_code=503, content={
        "error": "model_not_downloaded",
        "instructions": (
            "Download the model weights once (this service never downloads "
            "them implicitly), then restart:\n"
            f"  huggingface-cli download {INDIC_MODEL_ID}\n"
            "or set MODEL_DIRECTORY to a local copy of the model. "
            "For the English/mixed fallback: "
            f"  huggingface-cli download Systran/faster-whisper-{WHISPER_MODEL}\n"
            "and install the heavy dependencies: "
            "pip install -r requirements-models.txt"),
    })


@app.get("/health")
def health() -> dict:
    indic_available = _indic_model_path() is not None
    whisper_available = _whisper_model_path() is not None
    loaded = _state["indic"] is not None or _state["whisper"] is not None
    provider = _state["provider"] or (
        "indicconformer" if indic_available
        else "faster-whisper" if whisper_available else None)
    return {
        "status": "ok" if (indic_available or whisper_available) else "no_model",
        "model_loaded": loaded,
        "provider": provider,
        "model": INDIC_MODEL_ID,
        "indicconformer_available": indic_available,
        "whisper_model": WHISPER_MODEL,
        "whisper_available": whisper_available,
    }


def _pcm16_to_float32(raw: bytes) -> np.ndarray:
    if len(raw) % 2:
        raw = raw[:-1]
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0


def _wav_to_float32(raw: bytes) -> np.ndarray:
    with wave.open(io.BytesIO(raw), "rb") as wav:
        channels, width, rate = wav.getnchannels(), wav.getsampwidth(), wav.getframerate()
        frames = wav.readframes(wav.getnframes())
    if width != 2:
        raise ValueError(f"only PCM16 wav is supported, got sample width {width}")
    audio = _pcm16_to_float32(frames)
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(axis=1)
    if rate != SAMPLE_RATE and len(audio):
        target = int(round(len(audio) * SAMPLE_RATE / rate))
        audio = np.interp(
            np.linspace(0, len(audio) - 1, target),
            np.arange(len(audio)), audio).astype(np.float32)
    return audio


async def _read_audio(request: Request) -> np.ndarray:
    content_type = request.headers.get("content-type", "")
    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        upload = form.get("file") or form.get("audio")
        if upload is None or isinstance(upload, str):
            raise ValueError("multipart form must contain a 'file' wav upload")
        raw = await upload.read()
        return _wav_to_float32(raw)
    raw = await request.body()
    if content_type.startswith(("audio/wav", "audio/x-wav")) or raw[:4] == b"RIFF":
        return _wav_to_float32(raw)
    # default: raw PCM16 16 kHz mono
    return _pcm16_to_float32(raw)


@app.post("/transcribe")
async def transcribe(
    request: Request,
    language: str = Query("ml", description="'ml', 'en' or 'mixed'"),
    correct: bool = Query(True, description="apply astrology vocabulary correction"),
):
    started = time.perf_counter()
    try:
        audio = await _read_audio(request)
    except Exception as exc:  # malformed upload
        return JSONResponse(status_code=400,
                            content={"error": "bad_audio", "detail": str(exc)})
    if audio.size == 0:
        return JSONResponse(status_code=400,
                            content={"error": "bad_audio", "detail": "empty audio"})

    use_whisper = language.lower() in ("en", "mixed", "en-ml")
    text: str | None = None
    provider: str | None = None

    if not use_whisper:
        loaded = _load_indic()
        if loaded is not None:
            model, torch = loaded
            with torch.no_grad():
                result = model(torch.from_numpy(audio), "ml", "ctc")
            text = result if isinstance(result, str) else str(result)
            provider = "indicconformer"
    if text is None:
        whisper = _load_whisper()
        if whisper is not None:
            segments, info = whisper.transcribe(
                audio, language=None if use_whisper else "ml",
                vad_filter=True)
            text = "".join(seg.text for seg in segments).strip()
            provider = "faster-whisper"
            language = getattr(info, "language", language) or language
    if text is None:
        return _model_not_downloaded()

    if correct:
        text = correct_text(text)
    return {
        "text": text.strip(),
        "language": language,
        "provider": provider,
        "latency_ms": round((time.perf_counter() - started) * 1000),
    }
