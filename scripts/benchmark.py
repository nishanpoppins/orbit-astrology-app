#!/usr/bin/env python3
"""Latency probes against running local services.

Honest by design: a service that is down is reported NOT RUN,
never estimated. Stdlib only.
"""
import os
import statistics
import sys
import time
import urllib.error
import urllib.request

PROBES = [
    ("voice-health", os.environ.get("VOICE_URL", "http://127.0.0.1:8080") + "/api/voice/health"),
    ("stt-health", os.environ.get("STT_URL", "http://127.0.0.1:8101") + "/health"),
    ("tts-health", os.environ.get("TTS_URL", "http://127.0.0.1:8102") + "/health"),
    ("intelligence-health", os.environ.get("INTELLIGENCE_URL", "http://127.0.0.1:8103") + "/health"),
    ("astrology-health", os.environ.get("ASTROLOGY_URL", "http://127.0.0.1:8104") + "/health"),
    ("ollama-tags", os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434") + "/api/tags"),
]
RUNS = 5


def main() -> int:
    any_ran = False
    for name, url in PROBES:
        times = []
        for _ in range(RUNS):
            start = time.perf_counter()
            try:
                with urllib.request.urlopen(url, timeout=4) as res:
                    res.read()
            except (urllib.error.URLError, OSError):
                times = []
                break
            times.append((time.perf_counter() - start) * 1000)
        if not times:
            print(f"{name:22s} NOT RUN (service unreachable at {url})")
        else:
            any_ran = True
            print(f"{name:22s} median {statistics.median(times):7.1f} ms  "
                  f"min {min(times):7.1f}  max {max(times):7.1f}  (n={len(times)})")
    print("\nNote: health-endpoint latency only. End-to-end voice latency "
          "(mic -> transcript -> reply audio) must be measured live on device.")
    return 0 if any_ran else 1


if __name__ == "__main__":
    sys.exit(main())
