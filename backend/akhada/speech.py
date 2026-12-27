"""Speech to text.

- Saaras v4 (speech_to_text) for short commands: "leg day, 15 minutes",
  "set done, 12 reps, 10 kilo". REST accepts clips up to 30 seconds.
- Dictate for the post-workout journal, where people talk longer and
  want clean, punctuated text.
"""
from __future__ import annotations

from .client import get_client

SAARAS_MODEL = "saaras:v4"


def transcribe(audio: bytes, filename: str = "clip.webm", language_code: str = "unknown") -> dict:
    """Return {"text", "language_code"} for a short clip. Handles Hinglish (codemix)."""
    response = get_client().speech_to_text.transcribe(
        file=(filename, audio),
        model=SAARAS_MODEL,
        mode="codemix",
        language_code=language_code,
    )
    return {"text": (response.transcript or "").strip(), "language_code": response.language_code}


def dictate(audio: bytes, filename: str = "journal.webm") -> dict:
    """Return {"text", "language_code"} for a longer voice note, cleaned up by Dictate."""
    response = get_client().dictate.transcribe(file=(filename, audio), language_code="auto")
    text = (response.text or response.transcript or "").strip()
    return {"text": text, "language_code": response.language_code}
