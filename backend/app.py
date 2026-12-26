"""Akhada AI web server.

Run from the repo root:
    uvicorn backend.app:app --reload
Then open http://127.0.0.1:8000
"""
import base64
import sys
import time
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent))

from akhada.coaches import COACHES, get_coach  # noqa: E402
from akhada.llm import LANGUAGES, make_workout  # noqa: E402
from akhada.tts import speak  # noqa: E402

FRONTEND = Path(__file__).resolve().parents[1] / "frontend" / "app"

app = FastAPI(title="Akhada AI")


class CoachRequest(BaseModel):
    goal: str = Field(..., min_length=3, max_length=300)
    coach: str = "dadi"
    language: str = "hi-IN"


def _short_error(e: Exception) -> str:
    """Pull the readable message out of a Sarvam SDK error."""
    body = getattr(e, "body", None)
    if isinstance(body, dict):
        err = body.get("error")
        if isinstance(err, dict) and err.get("message"):
            status = getattr(e, "status_code", "")
            return f"{err['message']} ({status}, request {err.get('request_id', '?')})"
    return str(e)[:300]


@app.get("/api/coaches")
def list_coaches():
    return {
        "coaches": [{"key": c.key, "name": c.name, "emoji": c.emoji} for c in COACHES.values()],
        "languages": LANGUAGES,
    }


@app.post("/api/coach")
def coach_workout(req: CoachRequest):
    try:
        coach = get_coach(req.coach)
        t0 = time.perf_counter()
        workout = make_workout(req.goal, coach, req.language)
        t1 = time.perf_counter()
        try:
            audio = speak(workout["script"], coach, language_code=req.language)
        except Exception:
            print(f"TTS failed for script: {workout['script']!r}", flush=True)
            raise
        t2 = time.perf_counter()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:  # surface Sarvam API errors to the page, without headers
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {_short_error(e)}")

    return {
        "coach": {"key": coach.key, "name": coach.name, "emoji": coach.emoji},
        "title": workout["title"],
        "plan": workout["plan"],
        "script": workout["script"],
        "emotion": coach.default_emotion,
        "audio_wav_base64": base64.b64encode(audio).decode(),
        "timings": {"llm_s": round(t1 - t0, 1), "tts_s": round(t2 - t1, 1)},
        "models": {"llm": "sarvam-105b", "tts": "bulbul:v4-pro"},
    }


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


app.mount("/static", StaticFiles(directory=FRONTEND), name="static")
