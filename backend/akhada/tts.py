"""Text-to-speech with Bulbul v4 Pro.

Bulbul v4 Pro accepts at most 500 characters per request, tags included.
`speak()` splits longer scripts by sentence, repeats the emotion tag at the
start of every chunk, keeps the same voice and settings, and joins the audio.
"""
from __future__ import annotations

import base64
import io
import os
import re
import wave

from dotenv import load_dotenv
from sarvamai import SarvamAI

from .coaches import Coach

MODEL = "bulbul:v4-pro"
MAX_CHARS = 500
TIMEOUT_S = 90  # Pro is slower than the SDK's 60 s default

_SENTENCE_END = re.compile(r"(?<=[.!?।])\s+")


def _client() -> SarvamAI:
    load_dotenv()
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is not set. Copy .env.example to .env and add your key.")
    return SarvamAI(api_subscription_key=key, timeout=TIMEOUT_S)


def chunk_text(text: str, emotion: str | None, limit: int = MAX_CHARS) -> list[str]:
    """Split text into chunks under `limit` chars, each starting with the emotion tag."""
    prefix = f"<{emotion}>" if emotion else ""
    budget = limit - len(prefix)
    chunks: list[str] = []
    current = ""
    for sentence in _SENTENCE_END.split(text.strip()):
        if not sentence:
            continue
        while len(sentence) > budget:  # one very long sentence: hard split on a space
            cut = sentence.rfind(" ", 0, budget)
            cut = cut if cut > 0 else budget
            if current:
                chunks.append(current)
                current = ""
            chunks.append(sentence[:cut].strip())
            sentence = sentence[cut:].strip()
        candidate = f"{current} {sentence}".strip()
        if len(candidate) <= budget:
            current = candidate
        else:
            chunks.append(current)
            current = sentence
    if current:
        chunks.append(current)

    # Bulbul rejects a request with no words left once tags are removed
    # (e.g. a lone "[LAUGH]"). Fold such pieces into the previous chunk if
    # they fit, otherwise drop them.
    merged: list[str] = []
    for c in chunks:
        if has_speech(c):
            merged.append(c)
        elif merged and len(f"{merged[-1]} {c}") <= budget:
            merged[-1] = f"{merged[-1]} {c}"
    return [prefix + c for c in merged]


_TAGS = re.compile(r"<[^>]*>|\[[A-Za-z]+\]")


def has_speech(text: str) -> bool:
    """True if text still has letters or digits once Bulbul tags are removed."""
    return bool(re.search(r"\w", _TAGS.sub("", text)))


def _join_wavs(parts: list[bytes]) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as writer:
        for i, part in enumerate(parts):
            with wave.open(io.BytesIO(part), "rb") as reader:
                if i == 0:
                    writer.setparams(reader.getparams())
                writer.writeframes(reader.readframes(reader.getnframes()))
    return out.getvalue()


def speak(text: str, coach: Coach, language_code: str = "hi-IN",
          emotion: str | None = None, pace: float | None = None,
          pitch: float = 0.0, loudness: float = 1.0) -> bytes:
    """Return WAV bytes of `text` spoken in the coach's voice.

    `pace` overrides the coach's own pace. Ranges follow Bulbul v4 Pro:
    pace 0.5 to 2.0, pitch -0.5 to 0.5, loudness 0.1 to 2.5.
    """
    client = _client()
    emotion = emotion or coach.default_emotion
    pace = min(max(pace if pace is not None else coach.pace, 0.5), 2.0)
    pitch = min(max(pitch, -0.5), 0.5)
    loudness = min(max(loudness, 0.1), 2.5)
    chunks = chunk_text(text, emotion)
    if not chunks:
        raise ValueError("The coach script had no words to speak.")
    parts = []
    for chunk in chunks:
        response = client.text_to_speech.convert(
            text=chunk,
            language_code=language_code,
            model=MODEL,
            speaker=coach.speaker,
            pace=pace,
            pitch=pitch,
            loudness=loudness,
        )
        parts.append(base64.b64decode("".join(response.audios)))
    return parts[0] if len(parts) == 1 else _join_wavs(parts)
