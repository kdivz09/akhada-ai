"""Translation, transliteration and language detection with Sarvam's text APIs."""
from __future__ import annotations

import re

from .client import get_client

# Bulbul tags must survive transliteration untouched ([LAUGH] would become [लाफ]).
_TAG_SPLIT = re.compile(r"(<[^>]*>|\[[A-Za-z]+\])")
_LATIN = re.compile(r"[A-Za-z]")

TRANSLITERATE_LANGS = {"hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}


def translate(text: str, target_language_code: str, source_language_code: str = "auto",
              speaker_gender: str | None = None, mode: str = "modern-colloquial") -> str:
    """Translate with Mayura in a natural, spoken style ("classic-colloquial" uses fewer English words)."""
    if source_language_code == target_language_code:
        return text
    kwargs = {}
    if speaker_gender in ("Male", "Female"):
        kwargs["speaker_gender"] = speaker_gender
    response = get_client().text.translate(
        input=text[:1000],  # mayura:v1 input limit
        source_language_code=source_language_code,
        target_language_code=target_language_code,
        model="mayura:v1",
        mode=mode,
        **kwargs,
    )
    return response.translated_text


def to_native_script(text: str, language_code: str) -> str:
    """Rewrite English words in an Indian-language line into that language's script.

    Sarvam 105B often mixes in English words ("आज Chest day है"). Bulbul reads
    native script best, so transliterate those words and leave tags alone.
    """
    # Tags like [LAUGH] are Latin too, so look for English words outside them.
    if language_code not in TRANSLITERATE_LANGS or not _LATIN.search(_TAG_SPLIT.sub("", text)):
        return text
    from .pronunciation import KEEP_LATIN   # gym words the pronunciation dictionary says better
    keep = KEEP_LATIN.get(language_code)
    keep_re = re.compile(r"\b(" + "|".join(map(re.escape, sorted(keep, key=len, reverse=True))) + r")\b") if keep else None
    parts = []
    for piece in _TAG_SPLIT.split(text):
        if not piece or _TAG_SPLIT.fullmatch(piece) or not _LATIN.search(piece):
            parts.append(piece)
            continue
        for sub in (keep_re.split(piece) if keep_re else [piece]):
            if sub and _LATIN.search(sub) and not (keep_re and keep_re.fullmatch(sub)):
                core = sub.strip()   # the API drops edge spaces; put them back
                lead, trail = sub[:len(sub) - len(sub.lstrip())], sub[len(sub.rstrip()):]
                sub = lead + get_client().text.transliterate(
                    input=core, source_language_code="auto", target_language_code=language_code,
                ).transliterated_text + trail
            parts.append(sub)
    return "".join(parts)


def detect_language(text: str) -> str | None:
    """Return a code like "ta-IN" for typed text, or None if unsure."""
    if not text.strip():
        return None
    response = get_client().text.identify_language(input=text[:1000])
    return response.language_code
