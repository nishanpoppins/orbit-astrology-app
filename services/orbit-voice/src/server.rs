//! HTTP + WebSocket server.
//!
//! Transport note (honest RustVani usage): the router/WebSocket types come
//! from `rustvani::axum` (RustVani's re-export, so versions cannot drift),
//! VAD is RustVani's `SileroVadNative` + `StateMachine`, and sentence
//! splitting is RustVani's `find_sentence_end`. The socket loop itself is
//! custom axum, not `rustvani::transport::WebSocketTransport`, because that
//! transport speaks raw-PCM + RAVI control text into a FrameProcessor
//! pipeline and has no place for Orbit's pairing tokens, turn IDs, tool /
//! visual events, or typed-input fallback. See README.md.

use crate::auth::{codes_match, RateLimiter, TokenStore};
use crate::bridges::Bridges;
use crate::config::Config;
use crate::protocol::{ClientMessage, ServerEvent};
use crate::vad::{EndpointDetector, VadEvent};
use futures::{SinkExt, StreamExt};
use rustvani::axum::{
    extract::{ws::{Message, WebSocket, WebSocketUpgrade}, ConnectInfo, Query, State},
    http::StatusCode,
    response::{IntoResponse, Json, Response},
    routing::{get, post},
    Router,
};
use serde::Deserialize;
use std::collections::{HashMap, VecDeque};
use std::net::SocketAddr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::mpsc;
use tower_http::cors::{Any, CorsLayer};
use uuid::Uuid;

pub struct AppState {
    cfg: Config,
    bridges: Bridges,
    tokens: TokenStore,
    limiter: RateLimiter,
}

pub fn router(cfg: Config) -> anyhow::Result<Router> {
    let bridges = Bridges::new(&cfg)?;
    let state = Arc::new(AppState { cfg, bridges, tokens: TokenStore::default(), limiter: RateLimiter::default() });
    let cors = CorsLayer::new().allow_origin(Any).allow_methods(Any).allow_headers(Any);
    Ok(Router::new()
        .route("/", get(root))
        .route("/api/voice/health", get(health))
        .route("/api/voice/session", post(create_session))
        .route("/api/voice/live", get(live))
        .layer(cors)
        .with_state(state))
}

pub async fn serve(cfg: Config) -> anyhow::Result<()> {
    let addr = format!("{}:{}", cfg.bind_addr, cfg.port);
    let app = router(cfg)?;
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!(%addr, "orbit-voice listening (local-only, zero paid APIs)");
    rustvani::axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    tracing::info!("orbit-voice shut down cleanly");
    Ok(())
}

async fn shutdown_signal() {
    let ctrl_c = async { let _ = tokio::signal::ctrl_c().await; };
    #[cfg(unix)]
    let terminate = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! { _ = ctrl_c => {}, _ = terminate => {} }
    tracing::info!("shutdown signal received");
}

async fn root() -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "service": "orbit-voice", "version": env!("CARGO_PKG_VERSION"),
        "endpoints": ["GET /api/voice/health", "POST /api/voice/session", "WS /api/voice/live?token=..."],
    }))
}

async fn health(State(state): State<Arc<AppState>>) -> Json<serde_json::Value> {
    let b = &state.bridges;
    let (stt, tts, intelligence, ollama, astrology) = tokio::join!(
        b.probe(&b.stt_url),
        b.probe(&b.tts_url),
        b.probe(&b.intelligence_url),
        b.probe(&b.ollama_url),
        b.probe(&b.astrology_url),
    );
    let all = [&stt, &tts, &intelligence].iter().all(|v| v["reachable"].as_bool().unwrap_or(false));
    Json(serde_json::json!({
        "status": if all { "ok" } else { "degraded" },
        "version": env!("CARGO_PKG_VERSION"),
        "offline_mode": state.cfg.offline_mode,
        "allow_paid_apis": false,
        "store_raw_audio": false,
        "log_transcripts": state.cfg.log_transcripts,
        "vad": "silero-native (rustvani), energy fallback",
        "input_sample_rate": 16000,
        "output_sample_rate": state.cfg.tts_sample_rate,
        "pairing_configured": state.cfg.pairing_code.is_some(),
        "bridges": {
            "stt": stt, "tts": tts, "intelligence": intelligence,
            "ollama": ollama, "astrology": astrology,
        },
    }))
}

#[derive(Deserialize)]
struct SessionRequest {
    pairing_code: String,
    #[serde(default)]
    profile: Option<serde_json::Value>,
}

async fn create_session(
    State(state): State<Arc<AppState>>,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    Json(req): Json<SessionRequest>,
) -> Response {
    if !state.limiter.allow(&peer.ip().to_string(), state.cfg.session_rate_limit_per_min) {
        return (StatusCode::TOO_MANY_REQUESTS,
            Json(serde_json::json!({"error": {"code": "rate_limited", "message": "too many session attempts, wait a minute"}})))
            .into_response();
    }
    let Some(expected) = &state.cfg.pairing_code else {
        return (StatusCode::SERVICE_UNAVAILABLE,
            Json(serde_json::json!({"error": {"code": "pairing_not_configured", "message": "VOICE_PAIRING_CODE is not set on the server"}})))
            .into_response();
    };
    if !codes_match(req.pairing_code.trim(), expected.trim()) {
        tracing::warn!(%peer, "pairing code rejected");
        return (StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({"error": {"code": "bad_pairing_code", "message": "pairing code does not match"}})))
            .into_response();
    }
    let issued = state.tokens.issue(state.cfg.token_ttl, req.profile);
    Json(serde_json::json!({
        "token": issued.token,
        "expires_at": issued.expires_at_unix,
        "expires_in_secs": issued.expires_in_secs,
        "ws_path": format!("/api/voice/live?token={}", issued.token),
    })).into_response()
}

async fn live(
    State(state): State<Arc<AppState>>,
    Query(params): Query<HashMap<String, String>>,
    ws: WebSocketUpgrade,
) -> Response {
    let Some(token) = params.get("token") else {
        return (StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({"error": {"code": "missing_token", "message": "token query parameter required"}})))
            .into_response();
    };
    // Single-use: consuming here means a leaked/old token cannot reconnect.
    let Some(profile) = state.tokens.consume(token) else {
        return (StatusCode::UNAUTHORIZED,
            Json(serde_json::json!({"error": {"code": "bad_token", "message": "token invalid, expired, or already used"}})))
            .into_response();
    };
    ws.on_upgrade(move |socket| session(socket, state, profile))
}

// ---------------------------------------------------------------------------
// Outbound channel: generation-tagged so stale turn audio/events are dropped
// by the writer after an interruption, even if already queued.
// ---------------------------------------------------------------------------

enum Out {
    Text { gen: Option<u64>, text: String },
    Binary { gen: u64, bytes: Vec<u8> },
    Ping,
    Close,
}

#[derive(Clone)]
struct TurnCtx {
    session_id: Uuid,
    bridges: Bridges,
    out: mpsc::Sender<Out>,
    generation: Arc<AtomicU64>,
    history: Arc<Mutex<Vec<serde_json::Value>>>,
    profile: Option<serde_json::Value>,
    language: String,
    voice: String,
    speed: f32,
    log_transcripts: bool,
}

impl TurnCtx {
    fn current(&self, gen: u64) -> bool {
        self.generation.load(Ordering::SeqCst) == gen
    }
    async fn emit(&self, gen: u64, ev: ServerEvent) {
        let _ = self.out.send(Out::Text { gen: Some(gen), text: ev.to_json() }).await;
    }
}

enum TurnInput {
    Audio(Vec<u8>),
    Text(String),
}

async fn run_turn(ctx: TurnCtx, turn_id: Uuid, gen: u64, input: TurnInput) {
    // 1) Transcript -------------------------------------------------------
    let is_text_input = matches!(input, TurnInput::Text(_));
    let user_text = match input {
        TurnInput::Text(t) => t,
        TurnInput::Audio(pcm) => {
            let wav = crate::wav::encode_wav(&pcm, 16_000);
            match ctx.bridges.transcribe(wav, &ctx.language).await {
                Ok(tr) => {
                    if ctx.log_transcripts {
                        tracing::info!(%turn_id, transcript = %tr.text, "transcript");
                    }
                    let mut ev = ServerEvent::new("transcript.final")
                        .session(ctx.session_id).turn(turn_id)
                        .field("text", tr.text.clone());
                    if let Some(l) = tr.language { ev = ev.field("language", l); }
                    if let Some(c) = tr.confidence { ev = ev.field("confidence", c); }
                    ctx.emit(gen, ev).await;
                    tr.text
                }
                Err(e) => {
                    tracing::warn!(%turn_id, error = %e, "STT failed");
                    ctx.emit(gen, ServerEvent::error("stt_unavailable", &e.to_string())
                        .session(ctx.session_id).turn(turn_id)).await;
                    return;
                }
            }
        }
    };
    if user_text.trim().is_empty() {
        ctx.emit(gen, ServerEvent::new("assistant.completed")
            .session(ctx.session_id).turn(turn_id).field("text", "")).await;
        return;
    }
    if is_text_input {
        // typed input also surfaces as a final transcript for UI parity
        ctx.emit(gen, ServerEvent::new("transcript.final")
            .session(ctx.session_id).turn(turn_id)
            .field("text", user_text.clone()).field("source", "text")).await;
    }

    // 2) Intelligence (streaming) + sentence TTS queue --------------------
    {
        let mut h = ctx.history.lock().unwrap();
        h.push(serde_json::json!({"role": "user", "text": user_text}));
        if h.len() > 20 { let excess = h.len() - 20; h.drain(..excess); }
    }
    ctx.emit(gen, ServerEvent::new("assistant.thinking")
        .session(ctx.session_id).turn(turn_id)).await;

    let (sentence_tx, mut sentence_rx) = mpsc::unbounded_channel::<String>();
    let tts_ctx = ctx.clone();
    let tts_task = tokio::spawn(async move {
        while let Some(sentence) = sentence_rx.recv().await {
            if !tts_ctx.current(gen) { break; }
            match tts_ctx.bridges.synthesize(&sentence, &tts_ctx.voice, tts_ctx.speed, &tts_ctx.language).await {
                Ok((pcm, rate)) => {
                    if !tts_ctx.current(gen) { break; }
                    tts_ctx.emit(gen, ServerEvent::new("assistant.speaking")
                        .session(tts_ctx.session_id).turn(turn_id)
                        .field("text", sentence.clone())
                        .field("sample_rate", rate)).await;
                    // ~40 ms chunks so interruption stays responsive.
                    let chunk = ((rate as usize * 2) / 25).max(2) & !1;
                    for part in pcm.chunks(chunk) {
                        if !tts_ctx.current(gen) { break; }
                        if tts_ctx.out.send(Out::Binary { gen, bytes: part.to_vec() }).await.is_err() {
                            return;
                        }
                    }
                }
                Err(e) => {
                    tracing::warn!(%turn_id, error = %e, "TTS failed");
                    tts_ctx.emit(gen, ServerEvent::error("tts_unavailable", &e.to_string())
                        .session(tts_ctx.session_id).turn(turn_id)).await;
                    break;
                }
            }
        }
    });

    let payload = serde_json::json!({
        "text": user_text,
        "profile": ctx.profile,
        "language": ctx.language,
        "voice": ctx.voice,
        "speed": ctx.speed,
        "session_id": ctx.session_id,
        "turn_id": turn_id,
        "history": ctx.history.lock().unwrap().clone(),
    });

    let mut full = String::new();
    let mut buffer = String::new();
    let mut sent_any_sentence = false;
    let out = ctx.out.clone();
    let session_id = ctx.session_id;
    let stream_result = ctx.bridges.chat_stream(payload, |ev| {
        let kind = ev.get("type").and_then(|t| t.as_str()).unwrap_or("").to_string();
        let text_of = |ev: &serde_json::Value| {
            ev.get("text").or_else(|| ev.get("delta")).or_else(|| ev.get("content"))
                .or_else(|| ev.get("response")).and_then(|t| t.as_str()).map(str::to_string)
        };
        match kind.as_str() {
            "token" | "delta" | "text_chunk" | "chunk" => {
                if let Some(delta) = text_of(&ev) {
                    full.push_str(&delta);
                    buffer.push_str(&delta);
                    for s in crate::sentences::extract_complete(&mut buffer, false) {
                        sent_any_sentence = true;
                        let _ = sentence_tx.send(s);
                    }
                }
            }
            "tool.started" | "tool_start" | "tool" => {
                let name = ev.get("name").or_else(|| ev.get("tool"))
                    .and_then(|n| n.as_str()).unwrap_or("tool").to_string();
                let mut e = ServerEvent::new("tool.started").session(session_id).turn(turn_id)
                    .field("name", name);
                if let Some(args) = ev.get("args").or_else(|| ev.get("data")) {
                    e = e.field("data", args.clone());
                }
                let _ = out.try_send(Out::Text { gen: Some(gen), text: e.to_json() });
            }
            "tool.completed" | "tool_end" | "tool_result" => {
                let name = ev.get("name").or_else(|| ev.get("tool"))
                    .and_then(|n| n.as_str()).unwrap_or("tool").to_string();
                let mut e = ServerEvent::new("tool.completed").session(session_id).turn(turn_id)
                    .field("name", name);
                if let Some(data) = ev.get("data").or_else(|| ev.get("result")) {
                    e = e.field("data", data.clone());
                }
                let _ = out.try_send(Out::Text { gen: Some(gen), text: e.to_json() });
            }
            "visual.update" | "visual" => {
                let vkind = ev.get("kind").and_then(|k| k.as_str()).unwrap_or("card").to_string();
                let data = ev.get("data").cloned().unwrap_or(serde_json::Value::Null);
                let e = ServerEvent::new("visual.update").session(session_id).turn(turn_id)
                    .field("kind", vkind).field("data", data);
                let _ = out.try_send(Out::Text { gen: Some(gen), text: e.to_json() });
            }
            "transcript.partial" => {
                if let Some(t) = text_of(&ev) {
                    let e = ServerEvent::new("transcript.partial").session(session_id).turn(turn_id)
                        .field("text", t);
                    let _ = out.try_send(Out::Text { gen: Some(gen), text: e.to_json() });
                }
            }
            "error" => {
                let msg = ev.get("message").and_then(|m| m.as_str()).unwrap_or("intelligence error");
                let e = ServerEvent::error("intelligence_error", msg).session(session_id).turn(turn_id);
                let _ = out.try_send(Out::Text { gen: Some(gen), text: e.to_json() });
            }
            // final / done / assistant.completed / untyped {text}: whole answer
            _ => {
                if let Some(final_text) = text_of(&ev) {
                    if !final_text.is_empty() {
                        if full.is_empty() {
                            full = final_text.clone();
                            buffer = final_text;
                        } else if let Some(suffix) = final_text.strip_prefix(&full) {
                            buffer.push_str(suffix);
                            full = final_text;
                        } else if !sent_any_sentence {
                            full = final_text.clone();
                            buffer = final_text;
                        }
                        // else: sentences already spoken; keep `full` as spoken text
                    }
                }
            }
        }
        Ok(())
    }).await;

    if let Err(e) = &stream_result {
        tracing::warn!(%turn_id, error = %e, "intelligence stream failed");
        ctx.emit(gen, ServerEvent::error("intelligence_unavailable", &e.to_string())
            .session(ctx.session_id).turn(turn_id)).await;
    }
    for s in crate::sentences::extract_complete(&mut buffer, true) {
        let _ = sentence_tx.send(s);
    }
    drop(sentence_tx);
    let _ = tts_task.await;

    if !ctx.current(gen) { return; }
    {
        let mut h = ctx.history.lock().unwrap();
        h.push(serde_json::json!({"role": "assistant", "text": full}));
        if h.len() > 20 { let excess = h.len() - 20; h.drain(..excess); }
    }
    if ctx.log_transcripts {
        tracing::info!(%turn_id, reply = %full, "assistant reply");
    }
    ctx.emit(gen, ServerEvent::new("assistant.completed")
        .session(ctx.session_id).turn(turn_id).field("text", full)).await;
}

// ---------------------------------------------------------------------------
// Session loop
// ---------------------------------------------------------------------------

async fn session(socket: WebSocket, state: Arc<AppState>, token_profile: Option<serde_json::Value>) {
    let session_id = Uuid::new_v4();
    let generation = Arc::new(AtomicU64::new(0));
    let (out_tx, mut out_rx) = mpsc::channel::<Out>(256);
    let (mut sink, mut stream) = socket.split();

    let writer_gen = generation.clone();
    let writer = tokio::spawn(async move {
        while let Some(msg) = out_rx.recv().await {
            let current = writer_gen.load(Ordering::SeqCst);
            let ws_msg = match msg {
                Out::Text { gen, text } => {
                    if let Some(g) = gen { if g != current { continue; } }
                    Message::Text(text)
                }
                Out::Binary { gen, bytes } => {
                    if gen != current { continue; } // stale audio discarded
                    Message::Binary(bytes)
                }
                Out::Ping => Message::Ping(Vec::new()),
                Out::Close => { let _ = sink.send(Message::Close(None)).await; break; }
            };
            if sink.send(ws_msg).await.is_err() { break; }
        }
    });

    let history = Arc::new(Mutex::new(Vec::new()));
    let mut profile = token_profile;
    let mut language = "ml".to_string();
    let mut voice = "default".to_string();
    let mut speed = 1.0f32;
    let mut started = false;
    let mut held = false;
    let mut vad = EndpointDetector::new();
    let vad_backend = vad.backend;
    let mut preroll: VecDeque<Vec<u8>> = VecDeque::new();
    let mut utterance: Vec<u8> = Vec::new();
    let mut in_utterance = false;
    let mut current_turn: Option<(Uuid, tokio::task::JoinHandle<()>)> = None;

    let started_at = tokio::time::Instant::now();
    let max_deadline = started_at + state.cfg.max_session;
    let start_deadline = started_at + Duration::from_secs(15);
    let mut ping = tokio::time::interval(Duration::from_secs(30));
    ping.tick().await;

    tracing::info!(%session_id, vad = vad_backend, "voice session connected");

    macro_rules! emit_session {
        ($ev:expr) => {{
            let _ = out_tx.send(Out::Text { gen: None, text: $ev.session(session_id).to_json() }).await;
        }};
    }
    macro_rules! interrupt_turn {
        ($reason:expr) => {{
            if let Some((old_id, handle)) = current_turn.take() {
                if !handle.is_finished() {
                    generation.fetch_add(1, Ordering::SeqCst);
                    handle.abort();
                    emit_session!(ServerEvent::new("assistant.interrupted")
                        .turn(old_id).field("reason", $reason));
                    tracing::info!(%session_id, turn_id = %old_id, reason = $reason, "turn interrupted");
                }
            }
        }};
    }
    macro_rules! spawn_turn {
        ($input:expr) => {{
            let turn_id = Uuid::new_v4();
            let gen = generation.fetch_add(1, Ordering::SeqCst) + 1;
            let ctx = TurnCtx {
                session_id,
                bridges: state.bridges.clone(),
                out: out_tx.clone(),
                generation: generation.clone(),
                history: history.clone(),
                profile: profile.clone(),
                language: language.clone(),
                voice: voice.clone(),
                speed,
                log_transcripts: state.cfg.log_transcripts,
            };
            let handle = tokio::spawn(run_turn(ctx, turn_id, gen, $input));
            current_turn = Some((turn_id, handle));
        }};
    }
    macro_rules! ensure_started {
        () => {{
            if !started {
                started = true;
                emit_session!(ServerEvent::new("session.started")
                    .field("input_sample_rate", 16000)
                    .field("output_sample_rate", state.cfg.tts_sample_rate)
                    .field("language", language.clone())
                    .field("voice", voice.clone())
                    .field("vad", vad_backend)
                    .field("offline_mode", state.cfg.offline_mode));
            }
        }};
    }

    loop {
        let msg = tokio::select! {
            m = stream.next() => m,
            _ = tokio::time::sleep_until(max_deadline) => {
                emit_session!(ServerEvent::error("session_timeout", "maximum session duration reached"));
                break;
            }
            _ = tokio::time::sleep_until(start_deadline), if !started => {
                emit_session!(ServerEvent::error("start_timeout", "session.start not received within 15s"));
                break;
            }
            _ = ping.tick() => {
                let _ = out_tx.try_send(Out::Ping);
                continue;
            }
        };
        let Some(Ok(msg)) = msg else { break };
        match msg {
            Message::Binary(pcm) => {
                if held { continue; }
                ensure_started!();
                for (window, event, _speaking) in vad.feed(&pcm) {
                    match event {
                        VadEvent::SpeechStarted => {
                            // Barge-in: new speech while assistant is busy.
                            interrupt_turn!("barge_in");
                            utterance.clear();
                            for w in preroll.drain(..) { utterance.extend_from_slice(&w); }
                            utterance.extend_from_slice(&window);
                            in_utterance = true;
                        }
                        VadEvent::SpeechEnded => {
                            if in_utterance {
                                utterance.extend_from_slice(&window);
                                in_utterance = false;
                                let audio = std::mem::take(&mut utterance);
                                // Ignore blips shorter than ~0.3 s.
                                if audio.len() >= 9_600 {
                                    spawn_turn!(TurnInput::Audio(audio));
                                }
                            }
                            preroll.clear();
                        }
                        VadEvent::None => {
                            if in_utterance {
                                utterance.extend_from_slice(&window);
                                if utterance.len() >= 960_000 {
                                    // 30 s cap: force endpoint.
                                    in_utterance = false;
                                    vad.reset();
                                    let audio = std::mem::take(&mut utterance);
                                    spawn_turn!(TurnInput::Audio(audio));
                                }
                            } else {
                                preroll.push_back(window);
                                while preroll.len() > 8 { preroll.pop_front(); }
                            }
                        }
                    }
                }
            }
            Message::Text(text) => {
                let parsed: Result<ClientMessage, _> = serde_json::from_str(&text);
                match parsed {
                    Ok(ClientMessage::SessionStart { profile: p, language: l, voice: v, speed: s }) => {
                        if p.is_some() { profile = p; }
                        if let Some(l) = l { if !l.is_empty() { language = l; } }
                        if let Some(v) = v { if !v.is_empty() { voice = v; } }
                        if let Some(s) = s { speed = s.clamp(0.5, 2.0); }
                        started = true;
                        emit_session!(ServerEvent::new("session.started")
                            .field("input_sample_rate", 16000)
                            .field("output_sample_rate", state.cfg.tts_sample_rate)
                            .field("language", language.clone())
                            .field("voice", voice.clone())
                            .field("vad", vad_backend)
                            .field("offline_mode", state.cfg.offline_mode));
                    }
                    Ok(ClientMessage::AudioInput {}) => { /* binary frames carry audio */ }
                    Ok(ClientMessage::SessionHold {}) => {
                        held = true;
                        interrupt_turn!("hold");
                        in_utterance = false;
                        utterance.clear();
                        preroll.clear();
                        vad.reset();
                        emit_session!(ServerEvent::new("session.held"));
                    }
                    Ok(ClientMessage::SessionResume {}) => {
                        held = false;
                        vad.reset();
                        emit_session!(ServerEvent::new("session.resumed"));
                    }
                    Ok(ClientMessage::SessionEnd {}) => {
                        interrupt_turn!("session_end");
                        emit_session!(ServerEvent::new("session.ended"));
                        break;
                    }
                    Ok(ClientMessage::TextInput { text }) => {
                        if text.trim().is_empty() {
                            emit_session!(ServerEvent::error("empty_text", "text.input was empty"));
                            continue;
                        }
                        ensure_started!();
                        interrupt_turn!("text_input");
                        spawn_turn!(TurnInput::Text(text));
                    }
                    Ok(ClientMessage::Interrupt {}) => {
                        interrupt_turn!("explicit");
                    }
                    Err(e) => {
                        emit_session!(ServerEvent::error("invalid_message", &format!("unrecognised message: {e}")));
                    }
                }
            }
            Message::Close(_) => break,
            Message::Ping(_) | Message::Pong(_) => {}
        }
    }

    if let Some((_, handle)) = current_turn.take() { handle.abort(); }
    generation.fetch_add(1, Ordering::SeqCst);
    let _ = out_tx.send(Out::Close).await;
    let _ = writer.await;
    tracing::info!(%session_id, "voice session closed");
}
