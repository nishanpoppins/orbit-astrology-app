//! Sentence splitting for streaming TTS, using RustVani's abbreviation-aware
//! splitter (`rustvani::utils::sentence_splitter::find_sentence_end`, verified
//! in the 0.4.0-dev.27 crate source: returns the last byte index of the
//! terminal punctuation of the first complete sentence).

use rustvani::utils::sentence_splitter::find_sentence_end;

/// Drain every complete sentence from `buffer`, leaving the partial tail.
/// A sentence is only drained once some following text exists (or `flush`),
/// so a boundary the LLM might still revise is not spoken early — except
/// that the final flush drains everything.
pub fn extract_complete(buffer: &mut String, flush: bool) -> Vec<String> {
    let mut out = Vec::new();
    loop {
        match find_sentence_end(buffer) {
            Some(last_byte) => {
                let end = last_byte + 1;
                let tail = buffer[end..].trim();
                if !flush && tail.is_empty() {
                    break; // wait for more tokens to confirm the boundary
                }
                let sentence: String = buffer.drain(..end).collect();
                let sentence = sentence.trim().to_string();
                if !sentence.is_empty() {
                    out.push(sentence);
                }
            }
            None => break,
        }
    }
    if flush {
        let rest = buffer.trim().to_string();
        buffer.clear();
        if !rest.is_empty() {
            out.push(rest);
        }
    }
    out
}

/// Split a complete text into sentences (for non-streaming responses).
pub fn split_sentences(text: &str) -> Vec<String> {
    let mut buf = text.to_string();
    extract_complete(&mut buf, true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_plain_sentences() {
        assert_eq!(
            split_sentences("Hello world. How are you? I am fine!"),
            vec!["Hello world.", "How are you?", "I am fine!"]
        );
    }

    #[test]
    fn respects_abbreviations() {
        assert_eq!(
            split_sentences("Dr. Smith arrived. He sat down."),
            vec!["Dr. Smith arrived.", "He sat down."]
        );
    }

    #[test]
    fn malayalam_sentences() {
        let s = split_sentences("നമസ്കാരം. ഇന്ന് രാഹുകാലം രാവിലെ ആണ്. ശുഭദിനം!");
        assert_eq!(s.len(), 3);
        assert_eq!(s[0], "നമസ്കാരം.");
    }

    #[test]
    fn streaming_waits_for_tail() {
        let mut buf = String::from("First sentence.");
        assert!(extract_complete(&mut buf, false).is_empty());
        buf.push_str(" Second");
        assert_eq!(extract_complete(&mut buf, false), vec!["First sentence."]);
        assert_eq!(extract_complete(&mut buf, true), vec!["Second"]);
        assert!(buf.is_empty());
    }

    #[test]
    fn no_punctuation_flushes_as_one() {
        assert_eq!(split_sentences("just some words"), vec!["just some words"]);
        assert!(split_sentences("   ").is_empty());
    }
}
