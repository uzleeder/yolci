"""Uzbek Latin in the official alphabet, shown in the 2027 letters (law OʻRQ-1184: Oʻ Gʻ Sh Ch -> Ö Ğ Ş Ç).

YOLCI_UZ_ALPHABET=1995 keeps the current letters. Same rules as the Yölçi app (mobile/src/lib/uz.ts).
"""

import os
import re

APOSTROPHES = "'’‘`ʻʼ´ʹ′"

OKINA = "ʻ"
TUTUQ = "ʼ"
_UZ_OG = re.compile(rf"([oOgG])[{re.escape(APOSTROPHES)}](?=[^\W\d_])")
_UZ_TUTUQ = re.compile(rf"(?<=[^\W\d_])[{re.escape(APOSTROPHES.replace(OKINA, ''))}](?=[^\W\d_])")


def official_uz(text: str) -> str:
    """Uzbek Latin text with the official oʻ, gʻ and tutuq characters ("yo‘l" -> "yoʻl",
    "ma’lum" -> "maʼlum"). Only for Uzbek text: English "it's" would become "itʼs"."""
    return _UZ_TUTUQ.sub(TUTUQ, _UZ_OG.sub(rf"\g<1>{OKINA}", text))


# The 2026 alphabet law (O'RQ-1184, signed 21 October 2026, in force from April 2027) replaces
# Oʻ, Gʻ, Sh and Ch with Ö, Ğ, Ş and Ç; the tutuq (ʼ) stays. T-AI's Uzbek text is kept in the
# current official Latin and converted on the way out; YOLCI_UZ_ALPHABET=1995 keeps the old letters.
UZ_ALPHABET = os.environ.get("YOLCI_UZ_ALPHABET", "2027")
_NEW_LETTERS = {
    "Oʻ": "Ö",
    "oʻ": "ö",
    "Gʻ": "Ğ",
    "gʻ": "ğ",
    "SH": "Ş",
    "Sh": "Ş",
    "sh": "ş",
    "CH": "Ç",
    "Ch": "Ç",
    "ch": "ç",
}
_NEW_RE = re.compile("|".join(map(re.escape, _NEW_LETTERS)))
_WORD = re.compile(r"[^\W\d_][\wʻʼ'-]*")
# Letters Uzbek Latin does not use on their own: a word with c (not ch) or w is a foreign name
# ("Demo Coach Lines", "AvtoTicket") and keeps its spelling.
_FOREIGN = re.compile(r"[wW]|[cC](?![hH])")


def new_uz_letters(text: str) -> str:
    """Official 1995 Latin -> the 2027 alphabet: "Oʻzbekiston" -> "Özbekiston", "choy" -> "çoy"."""

    def word(m: re.Match[str]) -> str:
        w = m.group()
        return w if _FOREIGN.search(w) else _NEW_RE.sub(lambda x: _NEW_LETTERS[x.group()], w)

    return _WORD.sub(word, official_uz(text))


def uz_out(text: str) -> str:
    """Uzbek text as Yölçi writes it: the official letters of the configured alphabet."""
    return new_uz_letters(text) if UZ_ALPHABET == "2027" else official_uz(text)


# Input in the 2027 letters is read as the current spelling, so places and words match either way.
_FROM_NEW = str.maketrans(
    {"Ö": "Oʻ", "ö": "oʻ", "Ğ": "Gʻ", "ğ": "gʻ", "Ş": "Sh", "ş": "sh", "Ç": "Ch", "ç": "ch"}
)


def from_new_uz_letters(text: str) -> str:
    return text.translate(_FROM_NEW)
