"""Unit tests for services/speech-recognition/vocabulary.py.

Stdlib only. Run from services/:  python3 -m unittest discover -s tests -v
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent / "speech-recognition"))

from vocabulary import (  # noqa: E402
    CANONICAL,
    KERALA_DISTRICTS,
    NAKSHATRAS,
    RASHIS,
    correct_text,
    correct_with_report,
)


class TestDictionary(unittest.TestCase):
    def test_counts(self):
        self.assertEqual(len(NAKSHATRAS), 27)
        self.assertEqual(len(RASHIS), 12)
        self.assertEqual(len(KERALA_DISTRICTS), 14)
        self.assertEqual(NAKSHATRAS[0], "അശ്വതി")
        self.assertEqual(NAKSHATRAS[-1], "രേവതി")
        for term in ("ജന്മനക്ഷത്രം", "രാഹുകാലം", "പഞ്ചാംഗം", "പൊരുത്തം",
                     "ജാതകം", "നക്ഷത്രപ്പിറന്നാൾ"):
            self.assertIn(term, CANONICAL)


class TestCorrection(unittest.TestCase):
    def test_canonical_unchanged(self):
        text = "എന്റെ ജന്മനക്ഷത്രം തിരുവോണം ആണ്, രാഹുകാലം എപ്പോഴാണ്?"
        self.assertEqual(correct_text(text), text)

    def test_split_compounds(self):
        self.assertEqual(correct_text("രാഹു കാലം എപ്പോഴാണ്"),
                         "രാഹുകാലം എപ്പോഴാണ്")
        self.assertEqual(correct_text("എന്റെ ജന്മ നക്ഷത്രം എന്താണ്"),
                         "എന്റെ ജന്മനക്ഷത്രം എന്താണ്")

    def test_near_miss_variants(self):
        self.assertEqual(correct_text("തിരുവോനം"), "തിരുവോണം")
        self.assertEqual(correct_text("അശ്വത്തി നാൾ"), "അശ്വതി നാൾ")
        self.assertEqual(correct_text("പഞ്ചാങ്കം നോക്കൂ"), "പഞ്ചാംഗം നോക്കൂ")

    def test_fuzzy_near_miss(self):
        # one code point off a long dictionary word, unambiguous
        corrected, report = correct_with_report("എന്റെ നാൾ രോഹിണീ ആണ്")
        self.assertEqual(corrected, "എന്റെ നാൾ രോഹിണി ആണ്")
        self.assertTrue(report)

    def test_manglish_exact(self):
        self.assertEqual(correct_text("ente janmanakshatram thiruvonam"),
                         "ente ജന്മനക്ഷത്രം തിരുവോണം")

    def test_dates_and_numbers_never_changed(self):
        text = "12 മേയ് 1996 രാവിലെ 6:30"
        self.assertEqual(correct_text(text), text)

    def test_common_words_not_corrected(self):
        for text in ("വീട്ടിൽ പോകണം", "മകൻ വന്നു", "ഇന്ന് നല്ല ദിവസം ആണ്",
                     "കാലം മാറി"):
            self.assertEqual(correct_text(text), text, text)

    def test_unrelated_text_unchanged(self):
        text = "കാപ്പി കുടിക്കാൻ പോകാം"
        self.assertEqual(correct_text(text), text)


if __name__ == "__main__":
    unittest.main()
