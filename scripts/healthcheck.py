#!/usr/bin/env python3
"""Health-check every Orbit local voice endpoint + Ollama. Stdlib only."""
import json
import os
import sys
import urllib.error
import urllib.request

ENDPOINTS = [
    ("voice", os.environ.get("VOICE_URL", "http://127.0.0.1:8080") + "/api/voice/health"),
    ("stt", os.environ.get("STT_URL", "http://127.0.0.1:8101") + "/health"),
    ("tts", os.environ.get("TTS_URL", "http://127.0.0.1:8102") + "/health"),
    ("intelligence", os.environ.get("INTELLIGENCE_URL", "http://127.0.0.1:8103") + "/health"),
    ("astrology", os.environ.get("ASTROLOGY_URL", "http://127.0.0.1:8104") + "/health"),
    ("ollama", os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434") + "/api/tags"),
]


def probe(name: str, url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=4) as res:
            body = res.read(300).decode("utf-8", "replace").strip()
            print(f"[OK]   {name:14s} {url} -> {res.status} {body[:120]}")
            if name == "ollama":
                try:
                    models = [m.get("name") for m in json.loads(body).get("models", [])]
                    want = os.environ.get("OLLAMA_MODEL", "qwen3:4b")
                    print(f"       models={models} wanted={want} present={want in models}")
                except Exception:
                    pass
            return True
    except (urllib.error.URLError, OSError) as exc:
        print(f"[DOWN] {name:14s} {url} -> {exc}")
        return False


def main() -> int:
    results = [probe(name, url) for name, url in ENDPOINTS]
    print(f"\n{sum(results)}/{len(results)} endpoints healthy")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main())
