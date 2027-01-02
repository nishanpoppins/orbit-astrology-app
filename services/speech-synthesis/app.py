"""Orbit speech-synthesis service (local, no paid APIs).

AI4Bharat Indic Parler-TTS (ai4bharat/indic-parler-tts) via parler_tts +
transformers. Weights are loaded lazily and are NEVER downloaded implicitly:
they must already exist in MODEL_DIRECTORY or the local Hugging Face cache.
When absent, /synthesize answers HTTP 503 with setup instructions.

Text is normalised to spoken Malayalam first (text_normaliser.py) and split
into sentences; each sentence is synthesised and the PCM16 chunks are joined
with short silences into one WAV.

Run:  uvicorn app:app --host 127.0.0.1 --port 8102
"""
from __future__ import annotations

import io
import os
import wave
from pathlib import Path

import numpy as np
from fastapi import FastAPI
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field

from text_normaliser import normalise_text, split_sentences

MODEL_ID = os.environ.get("PARLER_TTS_MODEL", "ai4bharat/indic-parler-tts")
SPEAKERS = ("Anjali", "Anju", "Harish")
SILENCE_MS = 150

app = FastAPI(title="Orbit speech synthesis")
_state: dict = {"model": None, "tokenizer": None,
                "description_tokenizer": None, "torch": None,
                "sample_rate": None}


def _model_path() -> Path | None:
    env_dir = os.environ.get("MODEL_DIRECTORY")
    if env_dir and Path(env_dir).is_dir() and any(Path(env_dir).iterdir()):
        return Path(env_dir)
    hub = Path(os.environ.get(
        "HF_HUB_CACHE",
        Path(os.environ.get("HF_HOME", Path.home() / ".cache" / "huggingface"))
        / "hub"))
    snapshots = hub / ("models--" + MODEL_ID.replace("/", "--")) / "snapshots"
    if snapshots.is_dir():
        for snap in sorted(snapshots.iterdir()):
            if snap.is_dir() and any(snap.iterdir()):
                return snap
    return None


def _load_model() -> bool:
    if _state["model"] is not None:
        return True
    path = _model_path()
    if path is None:
        return False
    import torch  # heavy, optional: requirements-models.txt
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = ParlerTTSForConditionalGeneration.from_pretrained(str(path)).to(device)
    model.eval()
    _state.update(
        model=model, torch=torch,
        tokenizer=AutoTokenizer.from_pretrained(str(path)),
        description_tokenizer=AutoTokenizer.from_pretrained(
            model.config.text_encoder._name_or_path),
        sample_rate=int(model.config.sampling_rate),
    )
    return True


def _model_not_downloaded() -> JSONResponse:
    return JSONResponse(status_code=503, content={
        "error": "model_not_downloaded",
        "instructions": (
            "Download the model weights once (this service never downloads "
            "them implicitly), then restart:\n"
            f"  huggingface-cli download {MODEL_ID}\n"
            "or set MODEL_DIRECTORY to a local copy of the model, and "
            "install the heavy dependencies: "
            "pip install -r requirements-models.txt"),
    })


@app.get("/health")
def health() -> dict:
    available = _model_path() is not None
    return {
        "status": "ok" if available else "no_model",
        "model_loaded": _state["model"] is not None,
        "provider": "indic-parler-tts" if available else None,
        "model": MODEL_ID,
        "speakers": list(SPEAKERS),
        "sample_rate": _state["sample_rate"],
    }


class SynthesizeRequest(BaseModel):
    text: str = Field(min_length=1)
    speaker: str = "Anjali"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


def _synthesise_sentence(sentence: str, speaker: str) -> np.ndarray:
    torch = _state["torch"]
    model = _state["model"]
    device = next(model.parameters()).device
    description = (
        f"{speaker} speaks in a clear, natural, friendly Malayalam voice, "
        "at a moderate pace, with very clear audio and no background noise.")
    desc = _state["description_tokenizer"](
        description, return_tensors="pt").to(device)
    prompt = _state["tokenizer"](sentence, return_tensors="pt").to(device)
    with torch.no_grad():
        generation = model.generate(
            input_ids=desc.input_ids,
            attention_mask=desc.attention_mask,
            prompt_input_ids=prompt.input_ids,
            prompt_attention_mask=prompt.attention_mask)
    return generation.cpu().numpy().squeeze().astype(np.float32)


def _apply_speed(audio: np.ndarray, speed: float) -> np.ndarray:
    """Crude resampling speed change (shifts pitch); Parler-TTS has no
    native speed control, so this is documented, not hidden."""
    if speed == 1.0 or len(audio) == 0:
        return audio
    target = max(1, int(round(len(audio) / speed)))
    return np.interp(np.linspace(0, len(audio) - 1, target),
                     np.arange(len(audio)), audio).astype(np.float32)


def _to_wav_pcm16(audio: np.ndarray, sample_rate: int) -> bytes:
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm.tobytes())
    return buffer.getvalue()


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest):
    if req.speaker not in SPEAKERS:
        return JSONResponse(status_code=400, content={
            "error": "unknown_speaker",
            "detail": f"speaker must be one of {', '.join(SPEAKERS)}"})
    if not _load_model():
        return _model_not_downloaded()
    sentences = split_sentences(normalise_text(req.text))
    if not sentences:
        return JSONResponse(status_code=400,
                            content={"error": "empty_text"})
    sample_rate = _state["sample_rate"]
    silence = np.zeros(int(sample_rate * SILENCE_MS / 1000), dtype=np.float32)
    chunks: list[np.ndarray] = []
    for i, sentence in enumerate(sentences):
        if i:
            chunks.append(silence)
        chunks.append(_synthesise_sentence(sentence, req.speaker))
    audio = _apply_speed(np.concatenate(chunks), req.speed)
    return Response(
        content=_to_wav_pcm16(audio, sample_rate),
        media_type="audio/wav",
        headers={"X-Sample-Rate": str(sample_rate),
                 "X-Speaker": req.speaker})
