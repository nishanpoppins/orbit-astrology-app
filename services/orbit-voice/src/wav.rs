//! Minimal WAV encode/decode for PCM16 mono (STT upload, TTS download).

pub fn encode_wav(pcm: &[u8], sample_rate: u32) -> Vec<u8> {
    let mut out = Vec::with_capacity(44 + pcm.len());
    let byte_rate = sample_rate * 2;
    out.extend_from_slice(b"RIFF");
    out.extend_from_slice(&(36 + pcm.len() as u32).to_le_bytes());
    out.extend_from_slice(b"WAVEfmt ");
    out.extend_from_slice(&16u32.to_le_bytes()); // fmt chunk size
    out.extend_from_slice(&1u16.to_le_bytes()); // PCM
    out.extend_from_slice(&1u16.to_le_bytes()); // mono
    out.extend_from_slice(&sample_rate.to_le_bytes());
    out.extend_from_slice(&byte_rate.to_le_bytes());
    out.extend_from_slice(&2u16.to_le_bytes()); // block align
    out.extend_from_slice(&16u16.to_le_bytes()); // bits
    out.extend_from_slice(b"data");
    out.extend_from_slice(&(pcm.len() as u32).to_le_bytes());
    out.extend_from_slice(pcm);
    out
}

/// If `bytes` is a WAV file, return (pcm16_mono_bytes, sample_rate).
/// Handles extra chunks (LIST/fact/etc.) and downmixes stereo by taking ch 0.
pub fn decode_wav(bytes: &[u8]) -> Option<(Vec<u8>, u32)> {
    if bytes.len() < 44 || &bytes[0..4] != b"RIFF" || &bytes[8..12] != b"WAVE" {
        return None;
    }
    let mut sample_rate = 0u32;
    let mut channels = 1u16;
    let mut bits = 16u16;
    let mut pos = 12usize;
    while pos + 8 <= bytes.len() {
        let id = &bytes[pos..pos + 4];
        let size = u32::from_le_bytes(bytes[pos + 4..pos + 8].try_into().ok()?) as usize;
        let body = pos + 8;
        if body + size > bytes.len() && id != b"data" {
            return None;
        }
        match id {
            b"fmt " if size >= 16 => {
                channels = u16::from_le_bytes(bytes[body + 2..body + 4].try_into().ok()?);
                sample_rate = u32::from_le_bytes(bytes[body + 4..body + 8].try_into().ok()?);
                bits = u16::from_le_bytes(bytes[body + 14..body + 16].try_into().ok()?);
            }
            b"data" => {
                if bits != 16 || sample_rate == 0 {
                    return None;
                }
                let end = (body + size).min(bytes.len());
                let raw = &bytes[body..end];
                if channels <= 1 {
                    return Some((raw.to_vec(), sample_rate));
                }
                let frame = 2 * channels as usize;
                let mono: Vec<u8> = raw.chunks_exact(frame)
                    .flat_map(|f| [f[0], f[1]])
                    .collect();
                return Some((mono, sample_rate));
            }
            _ => {}
        }
        pos = body + size + (size % 2);
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wav_round_trip() {
        let pcm: Vec<u8> = (0..3200i32).flat_map(|i| (i as i16).to_le_bytes()).collect();
        let wav = encode_wav(&pcm, 16_000);
        let (back, rate) = decode_wav(&wav).unwrap();
        assert_eq!(rate, 16_000);
        assert_eq!(back, pcm);
        assert!(decode_wav(b"not a wav").is_none());
        assert!(decode_wav(&pcm).is_none());
    }
}
