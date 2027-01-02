//! Wire protocol: JSON text frames + binary PCM16 audio frames.
//! Client -> server binary frames are `audio.input` (PCM16 16 kHz mono).
//! Server -> client binary frames are `audio.output` (PCM16 mono at the
//! sample rate announced in `session.started`).

use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Clone, Deserialize, PartialEq)]
#[serde(tag = "type")]
pub enum ClientMessage {
    #[serde(rename = "session.start")]
    SessionStart {
        #[serde(default)]
        profile: Option<serde_json::Value>,
        #[serde(default)]
        language: Option<String>,
        #[serde(default)]
        voice: Option<String>,
        #[serde(default)]
        speed: Option<f32>,
    },
    /// Typed fallback; binary frames carry real audio, this JSON form is
    /// accepted only so clients can probe — it carries no audio.
    #[serde(rename = "audio.input")]
    AudioInput {},
    #[serde(rename = "session.hold")]
    SessionHold {},
    #[serde(rename = "session.resume")]
    SessionResume {},
    #[serde(rename = "session.end")]
    SessionEnd {},
    #[serde(rename = "text.input")]
    TextInput { text: String },
    #[serde(rename = "interrupt")]
    Interrupt {},
}

/// Server event: `{type, session_id?, turn_id?, ...fields}`.
/// Every turn-scoped event carries its `turn_id` (uuid).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct ServerEvent {
    #[serde(rename = "type")]
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub session_id: Option<Uuid>,
    #[serde(skip_serializing_if = "Option::is_none", default)]
    pub turn_id: Option<Uuid>,
    #[serde(flatten)]
    pub fields: serde_json::Map<String, serde_json::Value>,
}

impl ServerEvent {
    pub fn new(kind: &str) -> Self {
        Self { kind: kind.into(), session_id: None, turn_id: None, fields: Default::default() }
    }
    pub fn session(mut self, id: Uuid) -> Self { self.session_id = Some(id); self }
    pub fn turn(mut self, id: Uuid) -> Self { self.turn_id = Some(id); self }
    pub fn field(mut self, key: &str, value: impl Into<serde_json::Value>) -> Self {
        self.fields.insert(key.into(), value.into());
        self
    }
    pub fn error(code: &str, message: &str) -> Self {
        Self::new("error").field("code", code).field("message", message)
    }
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| {
            r#"{"type":"error","code":"serialize","message":"event serialize failed"}"#.into()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_messages_parse() {
        let m: ClientMessage = serde_json::from_str(
            r#"{"type":"session.start","profile":{"name":"Mira"},"language":"ml","voice":"female","speed":1.1}"#,
        ).unwrap();
        match m {
            ClientMessage::SessionStart { language, voice, speed, profile } => {
                assert_eq!(language.as_deref(), Some("ml"));
                assert_eq!(voice.as_deref(), Some("female"));
                assert_eq!(speed, Some(1.1));
                assert_eq!(profile.unwrap()["name"], "Mira");
            }
            _ => panic!("wrong variant"),
        }
        assert_eq!(
            serde_json::from_str::<ClientMessage>(r#"{"type":"text.input","text":"hello"}"#).unwrap(),
            ClientMessage::TextInput { text: "hello".into() }
        );
        assert_eq!(
            serde_json::from_str::<ClientMessage>(r#"{"type":"interrupt"}"#).unwrap(),
            ClientMessage::Interrupt {}
        );
        assert_eq!(
            serde_json::from_str::<ClientMessage>(r#"{"type":"session.hold"}"#).unwrap(),
            ClientMessage::SessionHold {}
        );
        assert!(serde_json::from_str::<ClientMessage>(r#"{"type":"nope"}"#).is_err());
    }

    #[test]
    fn server_event_serde_round_trip_with_turn_id() {
        let turn = Uuid::new_v4();
        let ev = ServerEvent::new("visual.update")
            .turn(turn)
            .field("kind", "rahukalam")
            .field("data", serde_json::json!({"start": "09:35"}));
        let json = ev.to_json();
        let back: ServerEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(back, ev);
        assert!(json.contains("\"turn_id\""));
        // session-scoped events omit turn_id
        let started = ServerEvent::new("session.started")
            .field("output_sample_rate", 24000)
            .to_json();
        assert!(!started.contains("turn_id"));
        assert!(started.contains("\"output_sample_rate\":24000"));
    }
}
