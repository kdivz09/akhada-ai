"""Bulbul pronunciation dictionary for gym words.

Gym jargon trips up text-to-speech: without help Bulbul reads "HIIT" as
"H-M-I-T" and "AMRAP" as "AMR up". A Sarvam pronunciation dictionary fixes
that for every coach line. The dictionary is created once per API key and
reused (an account may keep at most 10), and the id is cached in memory.

Gym words written in Latin letters are kept as they are for Hindi (instead of
being transliterated) so the dictionary can say them right.
"""
from __future__ import annotations

import json
import logging
import threading

from .client import get_client

log = logging.getLogger("akhada")

GYM_WORDS: dict[str, dict[str, str]] = {
    "en-IN": {
        "HIIT": "hit", "AMRAP": "am-rap", "EMOM": "ee-mom", "RDL": "R D L", "RDLs": "R D Ls",
        "Tabata": "ta-baa-ta", "burpee": "bur-pee", "burpees": "bur-pees", "quads": "kwods",
        "glutes": "gloots", "Akhada": "Akhaada", "Pranayama": "praa-naa-yaam",
        "Kapalbhati": "kaa-pal-bhaa-ti", "paneer": "pa-neer", "Dadi": "daa-dee",
    },
    "hi-IN": {
        "HIIT": "हिट", "AMRAP": "एमरैप", "EMOM": "ईमॉम", "RDL": "आर डी एल", "Tabata": "टबाटा",
    },
}

# Latin words that to_native_script must leave alone, per language.
KEEP_LATIN: dict[str, set[str]] = {lang: set(words) for lang, words in GYM_WORDS.items() if lang != "en-IN"}

_lock = threading.Lock()
_dict_id: str | None = None
_failed = False


def dictionary_id() -> str | None:
    """The id of the gym-words dictionary, creating or refreshing it once. None if unavailable."""
    global _dict_id, _failed
    if _dict_id or _failed:
        return _dict_id
    with _lock:
        if _dict_id or _failed:
            return _dict_id
        try:
            client = get_client()
            body = json.dumps({"pronunciations": GYM_WORDS}).encode()
            existing = client.pronunciation_dictionary.list().dictionaries or []
            if existing:   # reuse ours instead of piling up dictionaries; refresh its words
                _dict_id = existing[0]
                client.pronunciation_dictionary.update(
                    dict_id=_dict_id, file=("akhada_gym_words.json", body, "application/json"))
            else:
                _dict_id = client.pronunciation_dictionary.create(
                    file=("akhada_gym_words.json", body, "application/json")).dictionary_id
        except Exception as e:   # never block speech on this
            log.warning("Pronunciation dictionary unavailable: %s", e)
            _failed = True
    return _dict_id
