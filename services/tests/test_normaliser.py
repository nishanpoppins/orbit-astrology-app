"""Unit tests for services/speech-synthesis/text_normaliser.py.

Stdlib only. Run from services/:  python3 -m unittest discover -s tests -v
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "speech-synthesis"))

from text_normaliser import (  # noqa: E402
    date_to_malayalam,
    normalise_text,
    number_to_malayalam,
    split_sentences,
    time_to_malayalam,
)


class TestNumbers(unittest.TestCase):
    def test_small(self):
        cases = {0: "പൂജ്യം", 1: "ഒന്ന്", 9: "ഒമ്പത്", 10: "പത്ത്",
                 12: "പന്ത്രണ്ട്", 19: "പത്തൊമ്പത്", 20: "ഇരുപത്",
                 21: "ഇരുപത്തിയൊന്ന്", 25: "ഇരുപത്തിയഞ്ച്", 29: "ഇരുപത്തൊമ്പത്",
                 42: "നാല്പത്തിരണ്ട്", 96: "തൊണ്ണൂറ്റിയാറ്", 99: "തൊണ്ണൂറ്റൊമ്പത്"}
        for n, expected in cases.items():
            self.assertEqual(number_to_malayalam(n), expected, n)

    def test_hundreds_and_thousands(self):
        self.assertEqual(number_to_malayalam(100), "നൂറ്")
        self.assertEqual(number_to_malayalam(500), "അഞ്ഞൂറ്")
        self.assertEqual(number_to_malayalam(900), "തൊള്ളായിരം")
        self.assertEqual(number_to_malayalam(1000), "ആയിരം")
        self.assertEqual(number_to_malayalam(1500), "ആയിരത്തി അഞ്ഞൂറ്")
        self.assertEqual(
            number_to_malayalam(1996),
            "ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റിയാറ്")
        self.assertEqual(number_to_malayalam(2027),
                         "രണ്ടായിരത്തി ഇരുപത്തിയേഴ്")
        self.assertEqual(number_to_malayalam(9999),
                         "ഒമ്പതിനായിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റൊമ്പത്")

    def test_lakh_crore(self):
        self.assertEqual(number_to_malayalam(100000), "ഒരു ലക്ഷം")
        self.assertEqual(number_to_malayalam(250000),
                         "രണ്ട് ലക്ഷത്തി അമ്പതിനായിരം")
        self.assertEqual(number_to_malayalam(10000000), "ഒരു കോടി")


class TestTimes(unittest.TestCase):
    def test_spec_examples(self):
        self.assertEqual(normalise_text("06:30 AM"), "രാവിലെ ആറര")
        self.assertEqual(normalise_text("05:15 PM"), "വൈകിട്ട് അഞ്ചേകാൽ")

    def test_periods_and_fractions(self):
        self.assertEqual(time_to_malayalam(12, 0, "PM"), "ഉച്ചയ്ക്ക് പന്ത്രണ്ട്")
        self.assertEqual(time_to_malayalam(12, 30, "PM"), "ഉച്ചയ്ക്ക് പന്ത്രണ്ടര")
        self.assertEqual(time_to_malayalam(1, 45, "PM"), "ഉച്ചയ്ക്ക് ഒന്നേമുക്കാൽ")
        self.assertEqual(time_to_malayalam(7, 0, "PM"), "രാത്രി ഏഴ്")
        self.assertEqual(time_to_malayalam(9, 30, "PM"), "രാത്രി ഒമ്പതര")
        self.assertEqual(time_to_malayalam(5, 15, "AM"), "രാവിലെ അഞ്ചേകാൽ")
        self.assertEqual(time_to_malayalam(18, 45), "വൈകിട്ട് ആറേമുക്കാൽ")

    def test_other_minutes(self):
        self.assertEqual(time_to_malayalam(6, 24, "AM"),
                         "രാവിലെ ആറ് ഇരുപത്തിനാല് മിനിറ്റ്")

    def test_time_inside_sentence(self):
        self.assertEqual(
            normalise_text("രാഹുകാലം 09:35 AM മുതൽ 11:02 AM വരെ"),
            "രാഹുകാലം രാവിലെ ഒമ്പത് മുപ്പത്തിയഞ്ച് മിനിറ്റ് മുതൽ "
            "രാവിലെ പതിനൊന്ന് രണ്ട് മിനിറ്റ് വരെ")


class TestDates(unittest.TestCase):
    def test_spec_example(self):
        self.assertEqual(
            normalise_text("12 May 1996"),
            "മേയ് പന്ത്രണ്ട്, ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റിയാറ്")

    def test_formats(self):
        expected = "മേയ് പന്ത്രണ്ട്, ആയിരത്തി തൊള്ളായിരത്തി തൊണ്ണൂറ്റിയാറ്"
        self.assertEqual(normalise_text("May 12, 1996"), expected)
        self.assertEqual(normalise_text("1996-05-12"), expected)
        self.assertEqual(normalise_text("12/05/1996"), expected)

    def test_date_function(self):
        self.assertEqual(date_to_malayalam(2, 1, 2027),
                         "ജനുവരി രണ്ട്, രണ്ടായിരത്തി ഇരുപത്തിയേഴ്")


class TestMoneyPercentNumbers(unittest.TestCase):
    def test_percent(self):
        self.assertEqual(normalise_text("50%"), "അമ്പത് ശതമാനം")
        self.assertEqual(normalise_text("12.5%"),
                         "പന്ത്രണ്ട് ദശാംശം അഞ്ച് ശതമാനം")

    def test_rupees(self):
        self.assertEqual(normalise_text("₹500"), "അഞ്ഞൂറ് രൂപ")
        self.assertEqual(normalise_text("₹1,500"), "ആയിരത്തി അഞ്ഞൂറ് രൂപ")
        self.assertEqual(normalise_text("Rs. 250"), "ഇരുനൂറ്റി അമ്പത് രൂപ")

    def test_plain_numbers_in_text(self):
        self.assertEqual(normalise_text("27 നക്ഷത്രങ്ങൾ"),
                         "ഇരുപത്തിയേഴ് നക്ഷത്രങ്ങൾ")
        self.assertEqual(normalise_text("3.5"), "മൂന്ന് ദശാംശം അഞ്ച്")

    def test_no_digits_unchanged(self):
        text = "ഇന്ന് രാഹുകാലം എപ്പോഴാണ്?"
        self.assertEqual(normalise_text(text), text)


class TestSplitSentences(unittest.TestCase):
    def test_split(self):
        self.assertEqual(
            split_sentences("ഒന്നാമത്തെ വാക്യം. രണ്ടാമത്തേത്! മൂന്നാമത്തേത്?"),
            ["ഒന്നാമത്തെ വാക്യം.", "രണ്ടാമത്തേത്!", "മൂന്നാമത്തേത്?"])

    def test_empty(self):
        self.assertEqual(split_sentences(""), [])


if __name__ == "__main__":
    unittest.main()
