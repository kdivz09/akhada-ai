"""Text-to-speech with Bulbul v4 Pro.

Bulbul v4 Pro accepts at most 500 characters per request, tags included.
`speak()` splits longer scripts by sentence, repeats the emotion tag at the
start of every chunk, keeps the same voice and settings, and joins the audio.
English words inside Indian-language lines are transliterated to native
script first, because Bulbul reads native script best.
"""
from __future__ import annotations

import base64
import io
import re
import wave

from .client import get_client
from .coaches import Coach

MODEL = "bulbul:v4-pro"
MAX_CHARS = 500

_SENTENCE_END = re.compile(r"(?<=[.!?।])\s+")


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
    from .language import to_native_script  # local import keeps module loading simple

    client = get_client()
    if coach.voice_clip:
        return _speak_cloned(text, coach, language_code, pace)
    text = to_native_script(text, language_code)
    emotion = emotion or coach.default_emotion
    pace = min(max(pace if pace is not None else coach.pace, 0.5), 2.0)
    pitch = min(max(pitch, -0.5), 0.5)
    loudness = min(max(loudness, 0.1), 2.5)
    chunks = chunk_text(text, emotion)
    if not chunks:
        raise ValueError("The coach script had no words to speak.")
    from .pronunciation import GYM_WORDS, dictionary_id
    extra = {}
    if language_code in GYM_WORDS and (did := dictionary_id()):
        extra["dict_id"] = did      # say HIIT, AMRAP, RDL... correctly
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
            **extra,
        )
        parts.append(base64.b64decode("".join(response.audios)))
    return parts[0] if len(parts) == 1 else _join_wavs(parts)


# Languages Sarvam voice cloning can speak.
CLONE_LANGS = {"as-IN", "bn-IN", "en-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"}


def _speak_cloned(text: str, coach: Coach, language_code: str, pace: float | None) -> bytes:
    """Speak in the user's own voice with Sarvam voice cloning (cross-lingual)."""
    from .language import to_native_script

    text = to_native_script(text, language_code)
    # cloning has no emotion or sound tags: drop them, keep the words
    chunks = [re.sub(r"\s+", " ", _TAGS.sub(" ", c)).strip() for c in chunk_text(text, None)]
    chunks = [c for c in chunks if has_speech(c)]
    if not chunks:
        raise ValueError("The coach script had no words to speak.")
    pace = min(max(pace if pace is not None else coach.pace, 0.5), 2.0)
    extra = {"language_code": language_code} if language_code in CLONE_LANGS else {}
    parts = []
    for chunk in chunks:
        r = get_client().voice_cloning.convert(
            text=chunk, ref_audio=("my_voice", coach.voice_clip, coach.voice_clip_mime),
            pace=pace, output_audio_codec="wav", **extra)
        audio = r.audio_b64 or r.audio
        parts.append(base64.b64decode(audio) if isinstance(audio, str) else audio)
    return _join_wavs(parts)
