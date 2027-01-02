"""Malayalam text normalisation for TTS.

Converts digits, times, dates, percentages and rupee amounts in mixed
Malayalam/English text into spoken Malayalam words, e.g.
  06:30 AM        -> രാവിലെ ആറര
  05:15 PM        -> വൈകിട്ട് അഞ്ചേകാൽ
  12 May 1996     -> മേയ് പന്ത്രണ്ട്, ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റിയാറ്
  50%             -> അമ്പത് ശതമാനം
  ₹1,500          -> ആയിരത്തി അഞ്ഞൂറ് രൂപ

No third-party dependencies.
"""
from __future__ import annotations

import re

_ONES = ["പൂജ്യം", "ഒന്ന്", "രണ്ട്", "മൂന്ന്", "നാല്", "അഞ്ച്", "ആറ്",
         "ഏഴ്", "എട്ട്", "ഒമ്പത്", "പത്ത്", "പതിനൊന്ന്", "പന്ത്രണ്ട്",
         "പതിമൂന്ന്", "പതിനാല്", "പതിനഞ്ച്", "പതിനാറ്", "പതിനേഴ്",
         "പതിനെട്ട്", "പത്തൊമ്പത്"]
_TENS = {20: "ഇരുപത്", 30: "മുപ്പത്", 40: "നാല്പത്", 50: "അമ്പത്",
         60: "അറുപത്", 70: "എഴുപത്", 80: "എൺപത്", 90: "തൊണ്ണൂറ്"}
_TENS_STEM = {20: "ഇരുപത്തി", 30: "മുപ്പത്തി", 40: "നാല്പത്തി",
              50: "അമ്പത്തി", 60: "അറുപത്തി", 70: "എഴുപത്തി",
              80: "എൺപത്തി", 90: "തൊണ്ണൂറ്റി"}
# unit form joined onto a tens stem (…ത്തി + unit)
_UNIT_JOINED = {1: "യൊന്ന്", 2: "രണ്ട്", 3: "മൂന്ന്", 4: "നാല്",
                5: "യഞ്ച്", 6: "യാറ്", 7: "യേഴ്", 8: "യെട്ട്", 9: "യൊമ്പത്"}
_HUNDREDS = {1: "നൂറ്", 2: "ഇരുനൂറ്", 3: "മുന്നൂറ്", 4: "നാനൂറ്",
             5: "അഞ്ഞൂറ്", 6: "അറുനൂറ്", 7: "എഴുനൂറ്", 8: "എണ്ണൂറ്",
             9: "തൊള്ളായിരം"}
_HUNDRED_STEM = {1: "നൂറ്റി", 2: "ഇരുനൂറ്റി", 3: "മുന്നൂറ്റി", 4: "നാനൂറ്റി",
                 5: "അഞ്ഞൂറ്റി", 6: "അറുനൂറ്റി", 7: "എഴുനൂറ്റി",
                 8: "എണ്ണൂറ്റി", 9: "തൊള്ളായിരത്തി"}
_TENS_THOUSANDS = {10: "പതിനായിരം", 20: "ഇരുപതിനായിരം",
                   30: "മുപ്പതിനായിരം", 40: "നാല്പതിനായിരം",
                   50: "അമ്പതിനായിരം", 60: "അറുപതിനായിരം",
                   70: "എഴുപതിനായിരം", 80: "എൺപതിനായിരം",
                   90: "തൊണ്ണൂറായിരം"}
_THOUSANDS = {1: "ആയിരം", 2: "രണ്ടായിരം", 3: "മൂവായിരം", 4: "നാലായിരം",
              5: "അയ്യായിരം", 6: "ആറായിരം", 7: "ഏഴായിരം", 8: "എണ്ണായിരം",
              9: "ഒമ്പതിനായിരം"}


def _under_100(n: int) -> str:
    if n < 20:
        return _ONES[n]
    tens, unit = divmod(n, 10)
    if unit == 0:
        return _TENS[tens * 10]
    if unit == 9:  # ഇരുപത്തൊമ്പത്, മുപ്പത്തൊമ്പത്, …
        return _TENS_STEM[tens * 10][:-1] + "ൊമ്പത്"
    return _TENS_STEM[tens * 10] + _UNIT_JOINED[unit]


def _under_1000(n: int) -> str:
    hundreds, rest = divmod(n, 100)
    if hundreds == 0:
        return _under_100(rest)
    if rest == 0:
        return _HUNDREDS[hundreds]
    return f"{_HUNDRED_STEM[hundreds]} {_under_100(rest)}"


def number_to_malayalam(n: int) -> str:
    """Malayalam words for an integer (Indian lakh/crore grouping)."""
    if n < 0:
        return "മൈനസ് " + number_to_malayalam(-n)
    if n < 1000:
        return _under_1000(n)
    if n < 100_000:  # thousands
        thousands, rest = divmod(n, 1000)
        if thousands < 10:
            head = _THOUSANDS[thousands]
        elif thousands in _TENS_THOUSANDS:
            head = _TENS_THOUSANDS[thousands]
        else:  # പതിനൊന്നായിരം, ഇരുപത്തിയൊന്നായിരം, …
            count = _under_100(thousands)
            head = (count[:-1] if count.endswith("്") else count) + "ആയിരം"
        if rest == 0:
            return head
        stem = head[:-1] + "ത്തി" if head.endswith("ം") else head
        return f"{stem} {_under_1000(rest)}"
    if n < 10_000_000:  # lakhs
        lakhs, rest = divmod(n, 100_000)
        head = "ഒരു ലക്ഷം" if lakhs == 1 else f"{_under_100(lakhs)} ലക്ഷം"
        if rest == 0:
            return head
        return f"{head[:-1]}ത്തി {number_to_malayalam(rest)}"
    crores, rest = divmod(n, 10_000_000)
    head = "ഒരു കോടി" if crores == 1 else f"{number_to_malayalam(crores)} കോടി"
    if rest == 0:
        return head
    return f"{head} {number_to_malayalam(rest)}"


def _decimal_to_malayalam(text: str) -> str:
    whole, _, frac = text.partition(".")
    words = number_to_malayalam(int(whole or "0"))
    if frac:
        digits = " ".join(_ONES[int(d)] for d in frac)
        words += f" ദശാംശം {digits}"
    return words


# ---------------- times ----------------
_HOUR_WORD = {1: "ഒന്ന്", 2: "രണ്ട്", 3: "മൂന്ന്", 4: "നാല്", 5: "അഞ്ച്",
              6: "ആറ്", 7: "ഏഴ്", 8: "എട്ട്", 9: "ഒമ്പത്", 10: "പത്ത്",
              11: "പതിനൊന്ന്", 12: "പന്ത്രണ്ട്"}
_HOUR_HALF = {1: "ഒന്നര", 2: "രണ്ടര", 3: "മൂന്നര", 4: "നാലര", 5: "അഞ്ചര",
              6: "ആറര", 7: "ഏഴര", 8: "എട്ടര", 9: "ഒമ്പതര", 10: "പത്തര",
              11: "പതിനൊന്നര", 12: "പന്ത്രണ്ടര"}
_HOUR_QUARTER = {1: "ഒന്നേകാൽ", 2: "രണ്ടേകാൽ", 3: "മൂന്നേകാൽ", 4: "നാലേകാൽ",
                 5: "അഞ്ചേകാൽ", 6: "ആറേകാൽ", 7: "ഏഴേകാൽ", 8: "എട്ടേകാൽ",
                 9: "ഒമ്പതേകാൽ", 10: "പത്തേകാൽ", 11: "പതിനൊന്നേകാൽ",
                 12: "പന്ത്രണ്ടേകാൽ"}
_HOUR_THREE_QUARTER = {h: w.replace("കാൽ", "മുക്കാൽ")
                       for h, w in _HOUR_QUARTER.items()}


def _period_word(hour24: int) -> str:
    if 4 <= hour24 < 12:
        return "രാവിലെ"
    if 12 <= hour24 < 16:
        return "ഉച്ചയ്ക്ക്"
    if 16 <= hour24 < 19:
        return "വൈകിട്ട്"
    return "രാത്രി"


def time_to_malayalam(hour: int, minute: int, ampm: str | None = None) -> str:
    """Spoken Malayalam for a clock time.

    ``hour`` is 0-23, or 1-12 when ``ampm`` ('AM'/'PM') is given.
    """
    if ampm:
        hour24 = hour % 12 + (12 if ampm.upper() == "PM" else 0)
    else:
        hour24 = hour % 24
    hour12 = hour24 % 12 or 12
    period = _period_word(hour24)
    if minute == 0:
        spoken = _HOUR_WORD[hour12]
    elif minute == 15:
        spoken = _HOUR_QUARTER[hour12]
    elif minute == 30:
        spoken = _HOUR_HALF[hour12]
    elif minute == 45:
        spoken = _HOUR_THREE_QUARTER[hour12]
    else:
        spoken = f"{_HOUR_WORD[hour12]} {number_to_malayalam(minute)} മിനിറ്റ്"
    return f"{period} {spoken}"


# ---------------- dates ----------------
_MONTHS_ML = ["ജനുവരി", "ഫെബ്രുവരി", "മാർച്ച്", "ഏപ്രിൽ", "മേയ്", "ജൂൺ",
              "ജൂലൈ", "ഓഗസ്റ്റ്", "സെപ്റ്റംബർ", "ഒക്ടോബർ", "നവംബർ", "ഡിസംബർ"]
_MONTHS_EN = {name: i + 1 for i, name in enumerate(
    ["january", "february", "march", "april", "may", "june", "july",
     "august", "september", "october", "november", "december"])}
_MONTHS_EN.update({name[:3]: i for name, i in list(_MONTHS_EN.items())})


def date_to_malayalam(day: int, month: int, year: int) -> str:
    return (f"{_MONTHS_ML[month - 1]} {number_to_malayalam(day)}, "
            f"{number_to_malayalam(year)}")


# ---------------- whole-text normalisation ----------------
_TIME_RE = re.compile(
    r"\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp]\.?[Mm]\.?)?\b")
_DATE_DMY_RE = re.compile(
    r"\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})\b")
_DATE_MDY_RE = re.compile(
    r"\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b")
_DATE_ISO_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_DATE_SLASH_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")  # Indian d/m/y
_PERCENT_RE = re.compile(r"(\d[\d,]*(?:\.\d+)?)\s*%")
_RUPEE_RE = re.compile(r"(?:₹|Rs\.?|INR)\s*(\d[\d,]*(?:\.\d+)?)", re.IGNORECASE)
_NUMBER_RE = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?(?![\w])")


def normalise_text(text: str) -> str:
    """Normalise digits/times/dates/money in ``text`` to spoken Malayalam."""
    if not text:
        return text

    def date_dmy(m: re.Match[str]) -> str:
        month = _MONTHS_EN.get(m.group(2).lower())
        if not month:
            return m.group(0)
        return date_to_malayalam(int(m.group(1)), month, int(m.group(3)))

    def date_mdy(m: re.Match[str]) -> str:
        month = _MONTHS_EN.get(m.group(1).lower())
        if not month:
            return m.group(0)
        return date_to_malayalam(int(m.group(2)), month, int(m.group(3)))

    text = _DATE_DMY_RE.sub(date_dmy, text)
    text = _DATE_MDY_RE.sub(date_mdy, text)
    text = _DATE_ISO_RE.sub(
        lambda m: date_to_malayalam(int(m.group(3)), int(m.group(2)),
                                     int(m.group(1))), text)
    text = _DATE_SLASH_RE.sub(
        lambda m: date_to_malayalam(int(m.group(1)), int(m.group(2)),
                                     int(m.group(3))), text)

    def time_sub(m: re.Match[str]) -> str:
        hour, minute = int(m.group(1)), int(m.group(2))
        ampm = m.group(3).replace(".", "") if m.group(3) else None
        if minute > 59 or (ampm and not 1 <= hour <= 12) or hour > 23:
            return m.group(0)
        return time_to_malayalam(hour, minute, ampm)

    text = _TIME_RE.sub(time_sub, text)

    def rupee_sub(m: re.Match[str]) -> str:
        amount = m.group(1).replace(",", "")
        if "." in amount:
            rupees, _, paise = amount.partition(".")
            words = f"{number_to_malayalam(int(rupees))} രൂപ"
            if int(paise or "0"):
                words += f" {number_to_malayalam(int(paise.ljust(2, '0')[:2]))} പൈസ"
            return words
        return f"{number_to_malayalam(int(amount))} രൂപ"

    text = _RUPEE_RE.sub(rupee_sub, text)
    text = _PERCENT_RE.sub(
        lambda m: f"{_decimal_to_malayalam(m.group(1).replace(',', ''))} ശതമാനം",
        text)
    text = _NUMBER_RE.sub(
        lambda m: _decimal_to_malayalam(m.group(0).replace(",", "")), text)
    return re.sub(r"\s+", " ", text).strip()


# American-spelling alias
normalize_text = normalise_text

_SENTENCE_RE = re.compile(r"[^.!?।\n]+[.!?।]*")


def split_sentences(text: str) -> list[str]:
    """Split text into sentences for chunked TTS synthesis."""
    parts = [p.strip() for p in _SENTENCE_RE.findall(text or "")]
    return [p for p in parts if p]
