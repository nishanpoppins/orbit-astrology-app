# syntax=docker/dockerfile:1
# Multi-stage: build with Rust, run on slim Debian as non-root.
# Note: rustvani's build.rs downloads smart-turn / Silero ONNX weights into
# ~/.rustvani/cache at build time even with those features off (it warns,
# not fails, if offline). Silero *native* weights are bundled in the crate
# and embedded in the binary, so the runtime image needs no model files.
FROM rust:1-bookworm AS builder
WORKDIR /build
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates pkg-config \
    && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release --locked && strip target/release/orbit-voice

FROM debian:bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --uid 10001 orbit
COPY --from=builder /build/target/release/orbit-voice /usr/local/bin/orbit-voice
USER orbit
ENV VOICE_SERVER_PORT=8080 \
    VOICE_BIND_ADDR=0.0.0.0 \
    OFFLINE_MODE=true \
    ALLOW_PAID_APIS=false \
    STORE_RAW_AUDIO=false \
    LOG_TRANSCRIPTS=false \
    STT_URL=http://127.0.0.1:8101/transcribe \
    TTS_URL=http://127.0.0.1:8102/synthesize \
    INTELLIGENCE_URL=http://127.0.0.1:8103/chat \
    OLLAMA_URL=http://127.0.0.1:11434 \
    ASTROLOGY_URL=http://127.0.0.1:8103
EXPOSE 8080
# VOICE_PAIRING_CODE must be supplied at run time: -e VOICE_PAIRING_CODE=...
ENTRYPOINT ["/usr/local/bin/orbit-voice"]
