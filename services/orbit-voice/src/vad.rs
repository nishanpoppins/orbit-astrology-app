//! Voice-activity endpoint detection.
//!
//! Primary: RustVani's pure-Rust Silero VAD — `SileroVadNative::new(16000)`
//! (weights embedded in the crate; 512-sample / 1024-byte windows) driven
//! through RustVani's own `StateMachine` + `VadParams`. One instance per
//! session because the model carries recurrent state.
//!
//! Fallback (only if Silero fails to load): a simple energy VAD, clearly
//! reported as `"energy"` in `session.started` / health. Never silent.

use rustvani::vad::state::StateMachine;
use rustvani::{SileroVadNative, VadParams, VadState};

pub const SAMPLE_RATE: u32 = 16_000;
pub const WINDOW_BYTES: usize = 1024; // 512 samples * 2 bytes

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VadEvent {
    None,
    SpeechStarted,
    SpeechEnded,
}

pub struct EndpointDetector {
    silero: Option<SileroVadNative>,
    machine: StateMachine,
    prev: VadState,
    /// Energy-fallback state.
    energy_speaking: bool,
    energy_quiet_windows: usize,
    energy_loud_windows: usize,
    pub backend: &'static str,
}

impl EndpointDetector {
    pub fn new() -> Self {
        let (silero, backend) = match SileroVadNative::new(SAMPLE_RATE) {
            Ok(v) => (Some(v), "silero-native"),
            Err(e) => {
                tracing::warn!(error = %e, "SileroVadNative failed to load; using energy VAD fallback");
                (None, "energy")
            }
        };
        Self {
            silero,
            machine: StateMachine::new(SAMPLE_RATE, VadParams::default()),
            prev: VadState::Quiet,
            energy_speaking: false,
            energy_quiet_windows: 0,
            energy_loud_windows: 0,
            backend,
        }
    }

    /// Feed raw PCM16 16 kHz mono bytes (any size). Returns the windows that
    /// were analysed, each tagged with the event it produced, so the caller
    /// can buffer utterance audio window-by-window.
    pub fn feed(&mut self, pcm: &[u8]) -> Vec<(Vec<u8>, VadEvent, bool)> {
        let mut out = Vec::new();
        let mut pending: &[u8] = pcm;
        loop {
            let window = {
                let w = self.machine.next_window(pending);
                pending = &[];
                w
            };
            let Some(window) = window else { break };
            let (event, speaking) = self.analyse(&window);
            out.push((window, event, speaking));
        }
        out
    }

    fn analyse(&mut self, window: &[u8]) -> (VadEvent, bool) {
        if let Some(silero) = &self.silero {
            // infer() is synchronous CPU work on 32 ms of audio; measured
            // cost is sub-millisecond for the native engine, fine inline.
            let confidence = silero.infer(window).unwrap_or(0.0);
            let state = self.machine.advance(confidence, window);
            let event = match (self.prev, state) {
                (VadState::Quiet | VadState::Starting, VadState::Speaking) => VadEvent::SpeechStarted,
                (VadState::Stopping, VadState::Quiet) => VadEvent::SpeechEnded,
                _ => VadEvent::None,
            };
            self.prev = state;
            let speaking = matches!(state, VadState::Speaking | VadState::Stopping);
            (event, speaking)
        } else {
            // Energy fallback: RMS threshold with hangover.
            let rms = rms_i16(window);
            let loud = rms > 600.0;
            let mut event = VadEvent::None;
            if loud {
                self.energy_loud_windows += 1;
                self.energy_quiet_windows = 0;
                if !self.energy_speaking && self.energy_loud_windows >= 3 {
                    self.energy_speaking = true;
                    event = VadEvent::SpeechStarted;
                }
            } else {
                self.energy_loud_windows = 0;
                if self.energy_speaking {
                    self.energy_quiet_windows += 1;
                    if self.energy_quiet_windows >= 25 {
                        // ~0.8 s of quiet at 32 ms/window
                        self.energy_speaking = false;
                        self.energy_quiet_windows = 0;
                        event = VadEvent::SpeechEnded;
                    }
                }
            }
            (event, self.energy_speaking)
        }
    }

    pub fn reset(&mut self) {
        self.machine = StateMachine::new(SAMPLE_RATE, VadParams::default());
        self.prev = VadState::Quiet;
        self.energy_speaking = false;
        self.energy_quiet_windows = 0;
        self.energy_loud_windows = 0;
        // Note: Silero recurrent state is not resettable through the public
        // API; it decays naturally over subsequent windows.
    }
}

pub fn rms_i16(pcm: &[u8]) -> f32 {
    let n = pcm.len() / 2;
    if n == 0 { return 0.0; }
    let sum: f64 = pcm.chunks_exact(2)
        .map(|b| { let s = i16::from_le_bytes([b[0], b[1]]) as f64; s * s })
        .sum();
    (sum / n as f64).sqrt() as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn silence_produces_no_speech() {
        let mut vad = EndpointDetector::new();
        let silence = vec![0u8; WINDOW_BYTES * 50];
        let events = vad.feed(&silence);
        assert_eq!(events.len(), 50);
        assert!(events.iter().all(|(_, e, _)| *e == VadEvent::None));
        println!("vad backend in test: {}", vad.backend);
    }

    #[test]
    fn partial_window_is_buffered() {
        let mut vad = EndpointDetector::new();
        assert!(vad.feed(&[0u8; 100]).is_empty());
        assert_eq!(vad.feed(&vec![0u8; WINDOW_BYTES]).len(), 1);
    }
}
