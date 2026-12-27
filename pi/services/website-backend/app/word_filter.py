"""
The words nobody can use as a name or in the live rooms' chat: slurs, not swearing. It
only catches whole words, so ordinary words with one inside them get through, and the
rest is up to reports and bans (routers/dj_moderation.py).
"""

import re
import unicodedata
from pathlib import Path

BLOCKED_WORDS_PATH = Path(__file__).parent / "assets" / "blocked_words.txt"
# characters people swap in to get around a filter
LOOKALIKES = str.maketrans({"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s"})
NOT_LETTERS = re.compile(r"[^a-z]+")
STRETCHED_LETTER = re.compile(r"(.)\1{2,}")


BLOCKED_WORDS = frozenset(BLOCKED_WORDS_PATH.read_text(encoding="utf-8").split())


def has_blocked_word(text: str) -> bool:
    """
    Says whether a name or message has a blocked word in it.

    Args:
        text: What someone typed.

    Returns:
        bool: True if any whole word, or its plural, is on the list.
    """
    letters = unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode().translate(LOOKALIKES)
    # a letter held down counts as two of it
    words = NOT_LETTERS.split(STRETCHED_LETTER.sub(r"\1\1", letters))
    return any(word in BLOCKED_WORDS or word.removesuffix("s") in BLOCKED_WORDS for word in words)
