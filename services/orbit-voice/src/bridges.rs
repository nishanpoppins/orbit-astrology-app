//! Local HTTP bridges. All three services are expected on localhost / LAN:
//!   STT          POST {STT_URL}          raw WAV body -> {text, language?, confidence?} or plain text
//!   Intelligence POST {INTELLIGENCE_URL} JSON -> NDJSON/SSE stream (or plain JSON)
//!   TTS          POST {TTS_URL}          JSON {text, speaker, voice, speed, language}
//!                                        -> WAV / raw PCM16 / {audio_base64, sample_rate}

use futures::StreamExt;
use std::time::{Duration, Instant};

#[derive(Clone)]
pub struct Bridges {
    pub http: reqwest::Client,
    pub stt_url: String,
    pub tts_url: String,
    pub intelligence_url: String,
    pub ollama_url: String,
    pub astrology_url: String,
    pub default_tts_rate: u32,
}

pub struct Transcript {
    pub text: String,
    pub language: Option<String>,
    pub confidence: Option<f64>,
}

impl Bridges {
    pub fn new(cfg: &crate::config::Config) -> anyhow::Result<Self> {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(3))
            .timeout(Duration::from_secs(120))
            .build()?;
        Ok(Self {
            http,
            stt_url: cfg.stt_url.clone(),
            tts_url: cfg.tts_url.clone(),
            intelligence_url: cfg.intelligence_url.clone(),
            ollama_url: cfg.ollama_url.clone(),
            astrology_url: cfg.astrology_url.clone(),
            default_tts_rate: cfg.tts_sample_rate,
        })
    }

    pub async fn transcribe(&self, wav: Vec<u8>, language: &str) -> anyhow::Result<Transcript> {
        let resp = self.http.post(&self.stt_url)
            .header("content-type", "audio/wav")
            .header("x-sample-rate", "16000")
            .header("x-language", language)
            .body(wav)
            .send().await
            .map_err(|e| anyhow::anyhow!("STT unreachable at {}: {e}", self.stt_url))?;
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        if !status.is_success() {
            anyhow::bail!("STT returned {status}: {}", truncate(&body, 200));
        }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
            let text = v.get("text").or_else(|| v.get("transcript"))
                .and_then(|t| t.as_str()).unwrap_or("").trim().to_string();
            return Ok(Transcript {
                text,
                language: v.get("language").and_then(|l| l.as_str()).map(str::to_string),
                confidence: v.get("confidence").and_then(|c| c.as_f64()),
            });
        }
        Ok(Transcript { text: body.trim().to_string(), language: None, confidence: None })
    }

    /// One sentence -> (pcm16 mono, sample_rate).
    pub async fn synthesize(
        &self, text: &str, speaker: &str, speed: f32, language: &str,
    ) -> anyhow::Result<(Vec<u8>, u32)> {
        let resp = self.http.post(&self.tts_url)
            .json(&serde_json::json!({
                "text": text, "speaker": speaker, "voice": speaker,
                "speed": speed, "language": language,
            }))
            .send().await
            .map_err(|e| anyhow::anyhow!("TTS unreachable at {}: {e}", self.tts_url))?;
        let status = resp.status();
        let header_rate = resp.headers().get("x-sample-rate")
            .and_then(|h| h.to_str().ok()).and_then(|s| s.parse::<u32>().ok());
        let bytes = resp.bytes().await.unwrap_or_default();
        if !status.is_success() {
            anyhow::bail!("TTS returned {status}: {}", truncate(&String::from_utf8_lossy(&bytes), 200));
        }
        if let Some((pcm, rate)) = crate::wav::decode_wav(&bytes) {
            return Ok((pcm, rate));
        }
        // JSON {audio_base64, sample_rate} form
        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&bytes) {
            if let Some(b64) = v.get("audio_base64").and_then(|a| a.as_str()) {
                let raw = base64_decode(b64)?;
                let rate = v.get("sample_rate").and_then(|r| r.as_u64())
                    .map(|r| r as u32).unwrap_or(self.default_tts_rate);
                if let Some((pcm, wrate)) = crate::wav::decode_wav(&raw) {
                    return Ok((pcm, wrate));
                }
                return Ok((raw, rate));
            }
        }
        // Raw PCM16
        Ok((bytes.to_vec(), header_rate.unwrap_or(self.default_tts_rate)))
    }

    /// Stream the intelligence service. Calls `on_event` for each parsed
    /// NDJSON/SSE object; a non-streaming JSON body is delivered as one event.
    pub async fn chat_stream<F>(
        &self,
        payload: serde_json::Value,
        mut on_event: F,
    ) -> anyhow::Result<()>
    where
        F: FnMut(serde_json::Value) -> anyhow::Result<()>,
    {
        let resp = self.http.post(&self.intelligence_url)
            .header("accept", "application/x-ndjson, text/event-stream, application/json")
            .json(&payload)
            .send().await
            .map_err(|e| anyhow::anyhow!("intelligence unreachable at {}: {e}", self.intelligence_url))?;
        let status = resp.status();
        if !status.is_success() {
            let body = resp.text().await.unwrap_or_default();
            anyhow::bail!("intelligence returned {status}: {}", truncate(&body, 200));
        }
        let mut stream = resp.bytes_stream();
        let mut buf = String::new();
        let mut saw_any = false;
        while let Some(chunk) = stream.next().await {
            let chunk = chunk?;
            buf.push_str(&String::from_utf8_lossy(&chunk));
            while let Some(nl) = buf.find('\n') {
                let line: String = buf.drain(..=nl).collect();
                if let Some(ev) = parse_stream_line(&line) {
                    saw_any = true;
                    on_event(ev)?;
                }
            }
        }
        if !buf.trim().is_empty() {
            if let Some(ev) = parse_stream_line(&buf) {
                saw_any = true;
                on_event(ev)?;
            }
        }
        if !saw_any {
            anyhow::bail!("intelligence returned an empty response");
        }
        Ok(())
    }

    pub async fn probe(&self, url: &str) -> serde_json::Value {
        let health = health_url(url);
        let started = Instant::now();
        let client = reqwest::Client::builder()
            .connect_timeout(Duration::from_millis(700))
            .timeout(Duration::from_millis(900))
            .build();
        let result = match client {
            Ok(c) => c.get(&health).send().await,
            Err(e) => Err(e),
        };
        match result {
            // Any HTTP response (even 404/405 on a POST-only service) means reachable.
            Ok(resp) => serde_json::json!({
                "url": url, "reachable": true,
                "http_status": resp.status().as_u16(),
                "latency_ms": started.elapsed().as_millis() as u64,
            }),
            Err(e) => serde_json::json!({
                "url": url, "reachable": false,
                "error": truncate(&e.to_string(), 160),
                "latency_ms": started.elapsed().as_millis() as u64,
            }),
        }
    }
}

/// `http://127.0.0.1:8101/transcribe` -> `http://127.0.0.1:8101/health`
pub fn health_url(url: &str) -> String {
    match reqwest::Url::parse(url) {
        Ok(mut u) => {
            u.set_path("/health");
            u.set_query(None);
            u.to_string()
        }
        Err(_) => url.to_string(),
    }
}

pub fn parse_stream_line(line: &str) -> Option<serde_json::Value> {
    let line = line.trim();
    if line.is_empty() || line.starts_with(':') {
        return None;
    }
    let data = line.strip_prefix("data:").map(str::trim).unwrap_or(line);
    if data == "[DONE]" {
        return Some(serde_json::json!({"type": "done"}));
    }
    serde_json::from_str(data).ok()
}

fn truncate(s: &str, max: usize) -> String {
    if s.chars().count() <= max { s.to_string() } else { s.chars().take(max).collect::<String>() + "…" }
}

fn base64_decode(s: &str) -> anyhow::Result<Vec<u8>> {
    // Small self-contained decoder (standard alphabet, padding optional).
    fn val(c: u8) -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a' + 26) as u32),
            b'0'..=b'9' => Some((c - b'0' + 52) as u32),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = s.bytes().filter(|b| !b.is_ascii_whitespace() && *b != b'=').collect();
    let mut out = Vec::with_capacity(clean.len() * 3 / 4);
    for chunk in clean.chunks(4) {
        let mut acc = 0u32;
        for (i, &c) in chunk.iter().enumerate() {
            acc |= val(c).ok_or_else(|| anyhow::anyhow!("invalid base64 in TTS response"))? << (18 - 6 * i);
        }
        let bytes = acc.to_be_bytes();
        out.extend_from_slice(&bytes[1..1 + chunk.len() - 1]);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_url_derivation() {
        assert_eq!(health_url("http://127.0.0.1:8101/transcribe"), "http://127.0.0.1:8101/health");
        assert_eq!(health_url("http://127.0.0.1:11434"), "http://127.0.0.1:11434/health");
    }

    #[test]
    fn stream_lines_ndjson_and_sse() {
        assert_eq!(parse_stream_line(r#"{"type":"token","text":"hi"}"#).unwrap()["text"], "hi");
        assert_eq!(parse_stream_line(r#"data: {"type":"token","text":"hi"}"#).unwrap()["text"], "hi");
        assert_eq!(parse_stream_line("data: [DONE]").unwrap()["type"], "done");
        assert!(parse_stream_line("").is_none());
        assert!(parse_stream_line(": keep-alive").is_none());
    }

    #[test]
    fn base64_round_trip_values() {
        assert_eq!(base64_decode("aGVsbG8=").unwrap(), b"hello");
        assert_eq!(base64_decode("AAEC").unwrap(), vec![0, 1, 2]);
    }
}
