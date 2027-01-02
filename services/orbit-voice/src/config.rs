//! Environment configuration. Zero paid APIs: `ALLOW_PAID_APIS=true` refuses
//! startup, and in offline mode every bridge URL must be localhost / private LAN.

use std::net::IpAddr;
use std::time::Duration;

#[derive(Debug, Clone)]
pub struct Config {
    pub bind_addr: String,
    pub port: u16,
    pub pairing_code: Option<String>,
    pub stt_url: String,
    pub tts_url: String,
    pub intelligence_url: String,
    pub ollama_url: String,
    pub astrology_url: String,
    pub offline_mode: bool,
    pub allow_paid_apis: bool,
    pub store_raw_audio: bool,
    pub log_transcripts: bool,
    pub token_ttl: Duration,
    pub max_session: Duration,
    pub tts_sample_rate: u32,
    pub session_rate_limit_per_min: usize,
}

fn env_bool(key: &str, default: bool) -> bool {
    match std::env::var(key) {
        Ok(v) => matches!(v.trim().to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "on"),
        Err(_) => default,
    }
}
fn env_str(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}
fn env_u64(key: &str, default: u64) -> u64 {
    std::env::var(key).ok().and_then(|v| v.trim().parse().ok()).unwrap_or(default)
}

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        let cfg = Self {
            bind_addr: env_str("VOICE_BIND_ADDR", "0.0.0.0"),
            port: env_u64("VOICE_SERVER_PORT", 8080) as u16,
            pairing_code: std::env::var("VOICE_PAIRING_CODE").ok().filter(|s| !s.trim().is_empty()),
            stt_url: env_str("STT_URL", "http://127.0.0.1:8101/transcribe"),
            tts_url: env_str("TTS_URL", "http://127.0.0.1:8102/synthesize"),
            intelligence_url: env_str("INTELLIGENCE_URL", "http://127.0.0.1:8103/chat"),
            ollama_url: env_str("OLLAMA_URL", "http://127.0.0.1:11434"),
            // Astrology tools live behind the intelligence service by default.
            astrology_url: env_str("ASTROLOGY_URL", "http://127.0.0.1:8103"),
            offline_mode: env_bool("OFFLINE_MODE", true),
            allow_paid_apis: env_bool("ALLOW_PAID_APIS", false),
            store_raw_audio: env_bool("STORE_RAW_AUDIO", false),
            log_transcripts: env_bool("LOG_TRANSCRIPTS", false),
            token_ttl: Duration::from_secs(env_u64("VOICE_TOKEN_TTL_SECS", 120)),
            max_session: Duration::from_secs(env_u64("VOICE_MAX_SESSION_SECS", 1800)),
            tts_sample_rate: env_u64("TTS_SAMPLE_RATE", 24000) as u32,
            session_rate_limit_per_min: env_u64("VOICE_SESSION_RATE_LIMIT_PER_MIN", 10) as usize,
        };
        cfg.validate()?;
        Ok(cfg)
    }

    pub fn validate(&self) -> anyhow::Result<()> {
        if self.allow_paid_apis {
            anyhow::bail!(
                "ALLOW_PAID_APIS=true is refused: Orbit voice is local-only, zero paid APIs. \
                 Set ALLOW_PAID_APIS=false."
            );
        }
        if self.store_raw_audio {
            // Never honoured: raw audio is never written to disk by this service.
            tracing::warn!("STORE_RAW_AUDIO=true ignored: raw audio is never written to disk");
        }
        for (name, url) in [
            ("STT_URL", &self.stt_url),
            ("TTS_URL", &self.tts_url),
            ("INTELLIGENCE_URL", &self.intelligence_url),
            ("OLLAMA_URL", &self.ollama_url),
            ("ASTROLOGY_URL", &self.astrology_url),
        ] {
            validate_bridge_url(name, url, self.offline_mode)?;
        }
        Ok(())
    }
}

/// In offline mode a bridge URL must point at localhost or a private-LAN host.
pub fn validate_bridge_url(name: &str, raw: &str, offline_mode: bool) -> anyhow::Result<()> {
    let url = reqwest::Url::parse(raw)
        .map_err(|e| anyhow::anyhow!("{name}={raw:?} is not a valid URL: {e}"))?;
    match url.scheme() {
        "http" | "https" => {}
        other => anyhow::bail!("{name} scheme {other:?} not allowed (http/https only)"),
    }
    if offline_mode && !is_local_host(url.host_str().unwrap_or("")) {
        anyhow::bail!(
            "{name}={raw:?} is not localhost/private-LAN and OFFLINE_MODE=true; refusing startup"
        );
    }
    Ok(())
}

pub fn is_local_host(host: &str) -> bool {
    let host = host.trim().trim_matches(|c| c == '[' || c == ']').to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") {
        return true;
    }
    match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => {
            ip.is_loopback()
                || ip.is_private()
                || ip.is_link_local()
                || ip.is_unspecified()
        }
        Ok(IpAddr::V6(ip)) => {
            ip.is_loopback()
                || ip.is_unspecified()
                || (ip.segments()[0] & 0xfe00) == 0xfc00 // fc00::/7 unique-local
                || (ip.segments()[0] & 0xffc0) == 0xfe80 // fe80::/10 link-local
        }
        Err(_) => false, // bare hostnames are not trusted in offline mode
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_allows_localhost_and_lan() {
        for u in [
            "http://127.0.0.1:8101/transcribe",
            "http://localhost:8102/synthesize",
            "http://192.168.1.20:8103/chat",
            "http://10.0.0.5:11434",
            "http://172.16.0.9:8080",
            "http://[::1]:8101/transcribe",
            "http://my-pc.local:8101/transcribe",
        ] {
            assert!(validate_bridge_url("X", u, true).is_ok(), "{u}");
        }
    }

    #[test]
    fn offline_refuses_public_hosts() {
        for u in [
            "https://api.openai.com/v1/chat",
            "https://8.8.8.8:8101/transcribe",
            "http://example.com:8101/transcribe",
            "http://172.32.0.1:8101/transcribe", // just outside 172.16/12
        ] {
            assert!(validate_bridge_url("X", u, true).is_err(), "{u}");
            assert!(validate_bridge_url("X", u, false).is_ok(), "{u} online");
        }
    }

    #[test]
    fn paid_apis_refused() {
        let mut cfg = Config {
            bind_addr: "127.0.0.1".into(), port: 8080, pairing_code: None,
            stt_url: "http://127.0.0.1:8101/transcribe".into(),
            tts_url: "http://127.0.0.1:8102/synthesize".into(),
            intelligence_url: "http://127.0.0.1:8103/chat".into(),
            ollama_url: "http://127.0.0.1:11434".into(),
            astrology_url: "http://127.0.0.1:8103".into(),
            offline_mode: true, allow_paid_apis: true, store_raw_audio: false,
            log_transcripts: false, token_ttl: Duration::from_secs(120),
            max_session: Duration::from_secs(1800), tts_sample_rate: 24000,
            session_rate_limit_per_min: 10,
        };
        assert!(cfg.validate().is_err());
        cfg.allow_paid_apis = false;
        assert!(cfg.validate().is_ok());
    }
}
