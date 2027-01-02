//! Short-lived, single-use WebSocket tokens issued after pairing-code check,
//! plus a simple per-IP rate limiter for the session endpoint.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use uuid::Uuid;

pub struct IssuedToken {
    pub token: String,
    pub expires_at_unix: u64,
    pub expires_in_secs: u64,
}

struct Entry {
    expires_at: Instant,
    profile: Option<serde_json::Value>,
}

#[derive(Default)]
pub struct TokenStore {
    inner: Mutex<HashMap<String, Entry>>,
}

impl TokenStore {
    pub fn issue(&self, ttl: Duration, profile: Option<serde_json::Value>) -> IssuedToken {
        self.issue_at(Instant::now(), ttl, profile)
    }

    pub fn issue_at(&self, now: Instant, ttl: Duration, profile: Option<serde_json::Value>) -> IssuedToken {
        let token = Uuid::new_v4().to_string();
        let mut map = self.inner.lock().unwrap();
        map.retain(|_, e| e.expires_at > now);
        map.insert(token.clone(), Entry { expires_at: now + ttl, profile });
        IssuedToken {
            token,
            expires_at_unix: SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
                + ttl.as_secs(),
            expires_in_secs: ttl.as_secs(),
        }
    }

    /// Validate and consume (single-use). Returns the profile bound at issue.
    pub fn consume(&self, token: &str) -> Option<Option<serde_json::Value>> {
        self.consume_at(token, Instant::now())
    }

    pub fn consume_at(&self, token: &str, now: Instant) -> Option<Option<serde_json::Value>> {
        let mut map = self.inner.lock().unwrap();
        match map.remove(token) {
            Some(e) if e.expires_at > now => Some(e.profile),
            _ => None,
        }
    }
}

/// Constant-time-ish comparison for the pairing code.
pub fn codes_match(given: &str, expected: &str) -> bool {
    let (a, b) = (given.as_bytes(), expected.as_bytes());
    let mut diff = (a.len() ^ b.len()) as u8;
    for i in 0..a.len().max(b.len()) {
        diff |= a.get(i).copied().unwrap_or(0) ^ b.get(i).copied().unwrap_or(0);
    }
    diff == 0
}

#[derive(Default)]
pub struct RateLimiter {
    hits: Mutex<HashMap<String, Vec<Instant>>>,
}

impl RateLimiter {
    /// True if this attempt is allowed (and records it).
    pub fn allow(&self, key: &str, per_minute: usize) -> bool {
        self.allow_at(key, per_minute, Instant::now())
    }
    pub fn allow_at(&self, key: &str, per_minute: usize, now: Instant) -> bool {
        let mut map = self.hits.lock().unwrap();
        let v = map.entry(key.to_string()).or_default();
        v.retain(|t| now.duration_since(*t) < Duration::from_secs(60));
        if v.len() >= per_minute {
            return false;
        }
        v.push(now);
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_valid_then_single_use() {
        let store = TokenStore::default();
        let t = store.issue(Duration::from_secs(120), Some(serde_json::json!({"name":"Mira"})));
        let profile = store.consume(&t.token).expect("first use ok");
        assert_eq!(profile.unwrap()["name"], "Mira");
        assert!(store.consume(&t.token).is_none(), "second use must fail");
        assert!(store.consume("not-a-token").is_none());
    }

    #[test]
    fn token_expires() {
        let store = TokenStore::default();
        let t0 = Instant::now();
        let t = store.issue_at(t0, Duration::from_secs(120), None);
        assert!(store.consume_at(&t.token, t0 + Duration::from_secs(119)).is_some());
        let t2 = store.issue_at(t0, Duration::from_secs(120), None);
        assert!(store.consume_at(&t2.token, t0 + Duration::from_secs(121)).is_none());
    }

    #[test]
    fn pairing_code_compare() {
        assert!(codes_match("123456", "123456"));
        assert!(!codes_match("123457", "123456"));
        assert!(!codes_match("12345", "123456"));
        assert!(!codes_match("", "123456"));
    }

    #[test]
    fn rate_limiter_caps_per_minute() {
        let rl = RateLimiter::default();
        let t0 = Instant::now();
        for _ in 0..3 { assert!(rl.allow_at("1.2.3.4", 3, t0)); }
        assert!(!rl.allow_at("1.2.3.4", 3, t0));
        assert!(rl.allow_at("5.6.7.8", 3, t0), "other IP unaffected");
        assert!(rl.allow_at("1.2.3.4", 3, t0 + Duration::from_secs(61)));
    }
}
