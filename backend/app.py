"""Akhada AI web server.

Run from the repo root:
    uvicorn backend.app:app --port 8000
Then open http://127.0.0.1:8000
"""
import base64
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent))

from akhada.coaches import COACHES, EMOTIONS, VOICES, custom_coach, get_coach  # noqa: E402
from akhada.llm import INTENSITY, LANGUAGES, Profile, WorkoutSpec, make_workout  # noqa: E402
from akhada.tts import speak  # noqa: E402

FRONTEND = Path(__file__).resolve().parents[1] / "frontend" / "app"
TTS_WORKERS = 4  # parallel Bulbul calls for guided workouts

app = FastAPI(title="Akhada AI")


# ---------- request models ----------

class ProfileIn(BaseModel):
    name: str = Field("", max_length=40)
    age: int | None = Field(None, ge=10, le=100)
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    injuries: str = Field("", max_length=200)


class WorkoutIn(BaseModel):
    duration_min: int = Field(20, ge=5, le=90)
    focus: str = Field("Full body", max_length=40)
    location: str = Field("Gym", max_length=20)
    equipment: list[str] = Field(default_factory=list, max_length=10)
    notes: str = Field("", max_length=300)


class CustomCoachIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    emoji: str = Field("⭐", max_length=8)
    personality: str = Field(..., min_length=5, max_length=400)
    speaker: str
    emotion: str = "happy"
    pace: float = Field(1.0, ge=0.5, le=2.0)


class VoiceIn(BaseModel):
    pace: float | None = Field(None, ge=0.5, le=2.0)  # None = coach default
    pitch: float = Field(0.0, ge=-0.5, le=0.5)
    loudness: float = Field(1.0, ge=0.5, le=2.0)
    emotion: str | None = None  # None = coach default


class CoachRequest(BaseModel):
    mode: Literal["quick", "guided"] = "quick"
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None
    profile: ProfileIn = Field(default_factory=ProfileIn)
    workout: WorkoutIn = Field(default_factory=WorkoutIn)
    voice: VoiceIn = Field(default_factory=VoiceIn)
    intensity: int = Field(3, ge=1, le=5)


# ---------- helpers ----------

def _short_error(e: Exception) -> str:
    """Pull the readable message out of a Sarvam SDK error."""
    body = getattr(e, "body", None)
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict) and err.get("message"):
            status = getattr(e, "status_code", "")
            return f"{err['message']} ({status}, request {err.get('request_id', '?')})"
    return str(e)[:300]


def _b64(audio: bytes) -> str:
    return base64.b64encode(audio).decode()


# ---------- routes ----------

@app.get("/api/options")
def options():
    return {
        "coaches": [{"key": c.key, "name": c.name, "emoji": c.emoji, "pace": c.pace,
                     "emotion": c.default_emotion} for c in COACHES.values()],
        "languages": LANGUAGES,
        "voices": VOICES,
        "emotions": EMOTIONS,
        "intensity": INTENSITY,
    }


@app.post("/api/coach")
def coach_workout(req: CoachRequest):
    try:
        if req.custom_coach:
            cc = req.custom_coach
            coach = custom_coach(cc.name, cc.personality, cc.speaker, cc.emotion, cc.pace, cc.emoji)
        else:
            coach = get_coach(req.coach)
        emotion = req.voice.emotion or coach.default_emotion
        if emotion not in EMOTIONS:
            raise ValueError(f"Unknown emotion {emotion!r}.")

        t0 = time.perf_counter()
        workout = make_workout(
            coach, req.language,
            profile=Profile(**req.profile.model_dump()),
            spec=WorkoutSpec(**req.workout.model_dump()),
            intensity=req.intensity, mode=req.mode,
        )
        t1 = time.perf_counter()

        def say(text: str) -> bytes:
            try:
                return speak(text, coach, language_code=req.language, emotion=emotion,
                             pace=req.voice.pace, pitch=req.voice.pitch,
                             loudness=req.voice.loudness)
            except Exception:
                print(f"TTS failed for text: {text!r}", flush=True)
                raise

        if req.mode == "quick":
            payload = {"script": workout["script"], "plan": workout["plan"],
                       "audio_wav_base64": _b64(say(workout["script"]))}
        else:
            texts = [workout["intro"], *[ex["cue"] for ex in workout["exercises"]], workout["outro"]]
            with ThreadPoolExecutor(max_workers=TTS_WORKERS) as pool:
                audios = list(pool.map(say, texts))
            segments = [{"type": "intro", "text": workout["intro"], "audio_wav_base64": _b64(audios[0])}]
            for ex, audio in zip(workout["exercises"], audios[1:-1]):
                segments.append({"type": "exercise", "exercise": ex["exercise"], "sets": ex["sets"],
                                 "reps": ex["reps"], "rest_seconds": ex["rest_seconds"],
                                 "text": ex["cue"], "audio_wav_base64": _b64(audio)})
            segments.append({"type": "outro", "text": workout["outro"], "audio_wav_base64": _b64(audios[-1])})
            payload = {"segments": segments}
        t2 = time.perf_counter()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:  # surface Sarvam API errors to the page, without headers
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {_short_error(e)}")

    return {
        "mode": req.mode,
        "coach": {"name": coach.name, "emoji": coach.emoji},
        "title": workout["title"],
        "emotion": emotion,
        **payload,
        "timings": {"llm_s": round(t1 - t0, 1), "tts_s": round(t2 - t1, 1)},
        "models": {"llm": "sarvam-105b", "tts": "bulbul:v4-pro"},
    }


PREVIEW_LINES = {
    "hi-IN": "चलो, आज का वर्कआउट शुरू करते हैं! तुम ये कर सकते हो।",
    "en-IN": "Come on, let's start today's workout! You can do this.",
    "ta-IN": "வாருங்கள், இன்றைய பயிற்சியைத் தொடங்குவோம்! உங்களால் முடியும்.",
    "bn-IN": "চলো, আজকের ব্যায়াম শুরু করি! তুমি পারবে।",
    "mr-IN": "चला, आजचा व्यायाम सुरू करूया! तुम्ही हे करू शकता.",
    "te-IN": "రండి, ఈరోజు వ్యాయామం మొదలుపెడదాం! మీరు చేయగలరు.",
}


class PreviewRequest(BaseModel):
    speaker: str
    emotion: str = "happy"
    language: str = "hi-IN"
    pace: float = Field(1.0, ge=0.5, le=2.0)
    pitch: float = Field(0.0, ge=-0.5, le=0.5)
    loudness: float = Field(1.0, ge=0.5, le=2.0)


@app.post("/api/preview")
def preview_voice(req: PreviewRequest):
    """Speak a short sample line so users can hear a voice before saving a coach."""
    try:
        coach = custom_coach("Preview", "preview", req.speaker, req.emotion, req.pace)
        line = PREVIEW_LINES.get(req.language)
        if line is None:
            raise ValueError(f"Unsupported language {req.language!r}.")
        audio = speak(line, coach, language_code=req.language, pitch=req.pitch, loudness=req.loudness)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {_short_error(e)}")
    return {"audio_wav_base64": _b64(audio)}


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


app.mount("/static", StaticFiles(directory=FRONTEND), name="static")
