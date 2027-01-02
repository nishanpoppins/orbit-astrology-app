"""Conservative astrology-vocabulary correction for Malayalam ASR output.

Only near-miss replacements are made:
  * exact known-variant / multi-word phrase replacements, or
  * a unique dictionary word within a small edit distance of a token
    (distance 1 for tokens shorter than 8 code points, 2 for longer ones),
    and only for tokens of at least 5 code points.

Dates, numbers and tokens containing digits are never touched. Tokens that
are already canonical, or are common Malayalam words, are never changed.
This module has no third-party dependencies.
"""
from __future__ import annotations

import re
import unicodedata

NAKSHATRAS = [
    "അശ്വതി", "ഭരണി", "കാർത്തിക", "രോഹിണി", "മകയിരം", "തിരുവാതിര",
    "പുണർതം", "പൂയം", "ആയില്യം", "മകം", "പൂരം", "ഉത്രം", "അത്തം",
    "ചിത്തിര", "ചോതി", "വിശാഖം", "അനിഴം", "തൃക്കേട്ട", "മൂലം",
    "പൂരാടം", "ഉത്രാടം", "തിരുവോണം", "അവിട്ടം", "ചതയം",
    "പൂരുരുട്ടാതി", "ഉത്രട്ടാതി", "രേവതി",
]

RASHIS = [
    "മേടം", "ഇടവം", "മിഥുനം", "കർക്കടകം", "ചിങ്ങം", "കന്നി",
    "തുലാം", "വൃശ്ചികം", "ധനു", "മകരം", "കുംഭം", "മീനം",
]

NAVAGRAHAS = [
    "സൂര്യൻ", "ചന്ദ്രൻ", "ചൊവ്വ", "ബുധൻ", "വ്യാഴം",
    "ശുക്രൻ", "ശനി", "രാഹു", "കേതു", "നവഗ്രഹം", "നവഗ്രഹങ്ങൾ",
]

KERALA_DISTRICTS = [
    "തിരുവനന്തപുരം", "കൊല്ലം", "പത്തനംതിട്ട", "ആലപ്പുഴ", "കോട്ടയം",
    "ഇടുക്കി", "എറണാകുളം", "തൃശ്ശൂർ", "പാലക്കാട്", "മലപ്പുറം",
    "കോഴിക്കോട്", "വയനാട്", "കണ്ണൂർ", "കാസർഗോഡ്",
]

ASTROLOGY_TERMS = [
    "ജന്മനക്ഷത്രം", "നാൾ", "ജന്മരാശി", "ലഗ്നം", "ഗ്രഹനില", "രാശിചക്രം",
    "നവാംശം", "ദശ", "മഹാദശ", "അപഹാരം", "പഞ്ചാംഗം", "പൊരുത്തം",
    "ജാതകം", "ഗോചാരം", "രാഹുകാലം", "ഗുളികകാലം", "യമഗണ്ഡം", "പാദം",
    "വ്യാഴമാറ്റം", "ശനിമാറ്റം", "ചൊവ്വാദോഷം", "നക്ഷത്രപ്പിറന്നാൾ",
    # closely related terms Thara conversations use constantly
    "നക്ഷത്രം", "രാശി", "ഗ്രഹം", "തിഥി", "യോഗം", "കരണം", "വാരം",
    "കൊല്ലവർഷം", "ചിങ്ങം", "കന്നി", "തുലാം", "വൃശ്ചികം", "ധനു",
    "മകരം", "കുംഭം", "മീനം", "അന്തർദശ", "ജ്യോതിഷം", "പഞ്ചാംഗം",
]

CANONICAL = frozenset(
    NAKSHATRAS + RASHIS + NAVAGRAHAS + KERALA_DISTRICTS + ASTROLOGY_TERMS
)

# Exact variants ASR commonly produces (split compounds, anusvara/chillu
# slips, Manglish spellings). Only exact matches are replaced.
PHRASE_VARIANTS = {
    "ജന്മ നക്ഷത്രം": "ജന്മനക്ഷത്രം",
    "ജന്മ രാശി": "ജന്മരാശി",
    "രാഹു കാലം": "രാഹുകാലം",
    "ഗുളിക കാലം": "ഗുളികകാലം",
    "യമ ഗണ്ഡം": "യമഗണ്ഡം",
    "വ്യാഴ മാറ്റം": "വ്യാഴമാറ്റം",
    "ശനി മാറ്റം": "ശനിമാറ്റം",
    "ചൊവ്വാ ദോഷം": "ചൊവ്വാദോഷം",
    "നക്ഷത്ര പിറന്നാൾ": "നക്ഷത്രപ്പിറന്നാൾ",
    "മഹാ ദശ": "മഹാദശ",
    "രാശി ചക്രം": "രാശിചക്രം",
    "ഗ്രഹ നില": "ഗ്രഹനില",
}

TOKEN_VARIANTS = {
    "തിരുവോനം": "തിരുവോണം",
    "അശ്വത്തി": "അശ്വതി",
    "കാർത്തിക്ക": "കാർത്തിക",
    "ആയില്ല്യം": "ആയില്യം",
    "രാഹുകാലം": "രാഹുകാലം",
    "ജന്മനക്ഷത്രം": "ജന്മനക്ഷത്രം",
    "പഞ്ചാങ്കം": "പഞ്ചാംഗം",
    "പൊരുത്തം": "പൊരുത്തം",
    "തൃശൂർ": "തൃശ്ശൂർ",
    "കാസർകോട്": "കാസർഗോഡ്",
    # Manglish exact forms
    "ashwathi": "അശ്വതി", "bharani": "ഭരണി", "karthika": "കാർത്തിക",
    "rohini": "രോഹിണി", "makayiram": "മകയിരം", "thiruvathira": "തിരുവാതിര",
    "punartham": "പുണർതം", "pooyam": "പൂയം", "ayilyam": "ആയില്യം",
    "makam": "മകം", "pooram": "പൂരം", "uthram": "ഉത്രം", "atham": "അത്തം",
    "chithira": "ചിത്തിര", "chothi": "ചോതി", "vishakham": "വിശാഖം",
    "anizham": "അനിഴം", "thrikketta": "തൃക്കേട്ട", "moolam": "മൂലം",
    "pooradam": "പൂരാടം", "uthradam": "ഉത്രാടം", "thiruvonam": "തിരുവോണം",
    "avittam": "അവിട്ടം", "chathayam": "ചതയം",
    "pooruruttathi": "പൂരുരുട്ടാതി", "uthrattathi": "ഉത്രട്ടാതി",
    "revathi": "രേവതി", "rahukalam": "രാഹുകാലം",
    "janmanakshatram": "ജന്മനക്ഷത്രം", "panchangam": "പഞ്ചാംഗം",
    "porutham": "പൊരുത്തം", "jathakam": "ജാതകം", "lagna": "ലഗ്നം",
    "lagnam": "ലഗ്നം", "dasha": "ദശ", "mahadasha": "മഹാദശ",
}

# Common words that must never be "corrected" into an astrology term.
COMMON_WORDS = frozenset({
    "വീട്ടിൽ", "കാലം", "മകൻ", "മകൾ", "അമ്മ", "അച്ഛൻ", "ഇന്ന്", "നാളെ",
    "ഇന്നലെ", "രാവിലെ", "വൈകിട്ട്", "രാത്രി", "ഉച്ചയ്ക്ക്", "എന്താണ്",
    "എങ്ങനെ", "എപ്പോൾ", "എവിടെ", "ആരാണ്", "പറയൂ", "വേണം", "ഇല്ല",
    "ഉണ്ട്", "അല്ല", "ശരി", "നന്ദി", "സമയം", "ദിവസം", "മാസം", "വർഷം",
    "പണം", "ജോലി", "വീട്", "നാട്", "കേരളം", "മലയാളം", "ചന്ദ്രൻ",
})

_TOKEN_RE = re.compile(r"[^\s.,!?;:'\"()\[\]{}|/\\]+")
_HAS_DIGIT = re.compile(r"[0-9\u0d66-\u0d6f]")


def _edit_distance(a: str, b: str, limit: int) -> int:
    """Levenshtein distance, early-abandoned above ``limit``."""
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        row_min = i
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1,
                           prev[j - 1] + (ca != cb)))
            row_min = min(row_min, cur[j])
        if row_min > limit:
            return limit + 1
        prev = cur
    return prev[-1]


def _fuzzy_candidate(token: str) -> str | None:
    if len(token) < 5:
        return None
    limit = 1 if len(token) < 8 else 2
    best: list[str] = []
    best_dist = limit + 1
    for word in CANONICAL:
        if abs(len(word) - len(token)) > limit:
            continue
        dist = _edit_distance(token, word, limit)
        if dist < best_dist:
            best_dist, best = dist, [word]
        elif dist == best_dist:
            best.append(word)
    # Only an unambiguous, genuinely near miss is corrected.
    if best_dist <= limit and len(best) == 1:
        return best[0]
    return None


def correct_with_report(text: str) -> tuple[str, list[tuple[str, str]]]:
    """Return (corrected_text, [(original, replacement), ...])."""
    if not text:
        return text, []
    text = unicodedata.normalize("NFC", text)
    corrections: list[tuple[str, str]] = []

    for variant, canonical in PHRASE_VARIANTS.items():
        if variant in text:
            text = text.replace(variant, canonical)
            corrections.append((variant, canonical))

    def replace(match: re.Match[str]) -> str:
        token = match.group(0)
        # Never touch numbers/dates or tokens containing digits.
        if _HAS_DIGIT.search(token):
            return token
        if token in CANONICAL or token in COMMON_WORDS:
            return token
        variant = TOKEN_VARIANTS.get(token) or TOKEN_VARIANTS.get(token.lower())
        if variant is not None:
            if variant != token:
                corrections.append((token, variant))
            return variant
        # Fuzzy correction is Malayalam-script only; Latin tokens are only
        # replaced via the exact Manglish table above.
        if not any("\u0d00" <= ch <= "\u0d7f" for ch in token):
            return token
        candidate = _fuzzy_candidate(token)
        if candidate is not None:
            corrections.append((token, candidate))
            return candidate
        return token

    return _TOKEN_RE.sub(replace, text), corrections


def correct_text(text: str) -> str:
    """Apply conservative astrology-vocabulary correction to ASR text."""
    return correct_with_report(text)[0]
