use orbit_voice::config::Config;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env()
            .unwrap_or_else(|_| EnvFilter::new("orbit_voice=info,rustvani=warn")))
        .with_target(false)
        .init();
    let cfg = Config::from_env()?;
    if cfg.pairing_code.is_none() {
        tracing::warn!("VOICE_PAIRING_CODE not set: /api/voice/session will return 503 until it is");
    }
    tracing::info!(
        offline_mode = cfg.offline_mode,
        stt = %cfg.stt_url, tts = %cfg.tts_url, intelligence = %cfg.intelligence_url,
        "starting orbit-voice"
    );
    orbit_voice::server::serve(cfg).await
}
