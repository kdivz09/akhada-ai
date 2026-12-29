"""Akhada AI web server.

Run from the repo root:
    uvicorn backend.app:app --port 8000
Then open http://127.0.0.1:8000

Sarvam products used here:
  Sarvam 105B (plans, parsing, typed meals and machines), Bulbul v4 Pro
  (voices, pronunciation dictionary, voice cloning), Saaras (voice goals, set
  logs, hands-free commands), Dictate (journal), Mayura translate +
  transliterate + language ID, Sarvam Prism (safety check), Document AI
  (health reports), Token Factory vision models (meal, machine, room photos).
"""
import base64
import json
import os
import sys
import time
from collections import defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

sys.path.insert(0, str(Path(__file__).resolve().parent))

from akhada.accounts import AuthError, Store, Throttle, password_problems, username_problems  # noqa: E402
from akhada.coaches import COACHES, EMOTIONS, VOICES, Coach, custom_coach, get_coach  # noqa: E402
from akhada.diet import analyze_meal, analyze_meal_text  # noqa: E402
from akhada.language import detect_language, translate  # noqa: E402
from akhada.lens import explain_machine_text, identify_machine, scan_space  # noqa: E402
from akhada.report import MAX_REPORT_BYTES, analyze_report, read_document  # noqa: E402
from akhada.llm import parse_command, week_report  # noqa: E402
from akhada.llm import (INTENSITY, LANGUAGES, Profile, WorkoutSpec, make_workout,  # noqa: E402
                        parse_goal, parse_set_log, profile_text)
from akhada.safety import check_plan  # noqa: E402
from akhada.speech import dictate, transcribe  # noqa: E402
from akhada.tts import speak  # noqa: E402

FRONTEND = Path(__file__).resolve().parents[1] / "frontend" / "app"
TTS_WORKERS = 4                     # parallel Bulbul calls for guided workouts
MAX_AUDIO_BYTES = 5 * 1024 * 1024   # Saaras REST takes clips up to 30 seconds
MAX_IMAGE_BYTES = 7 * 1024 * 1024

app = FastAPI(title="Akhada AI")


# ---------- rate limit ----------
# A public deploy spends the owner's Sarvam credits, so cap requests per
# visitor. Simple in-memory sliding window; good enough for one instance.
RATE_LIMIT = int(os.environ.get("AKHADA_RATE_LIMIT", "40"))        # API calls ...
RATE_WINDOW_S = int(os.environ.get("AKHADA_RATE_WINDOW_S", "600"))  # ... per 10 minutes
_hits: dict[str, deque] = defaultdict(deque)


@app.middleware("http")
async def revalidate_static(request: Request, call_next):
    """Browsers must re-check the app's files each load (a cheap 304 when unchanged), so a deploy shows up at once."""
    response = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers.setdefault("Cache-Control", "no-cache")
    return response


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if request.method == "POST" and request.url.path.startswith("/api/"):
        ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip()
              or (request.client.host if request.client else "unknown"))
        now = time.monotonic()
        q = _hits[ip]
        while q and now - q[0] > RATE_WINDOW_S:
            q.popleft()
        if len(q) >= RATE_LIMIT:
            return JSONResponse(status_code=429, content={
                "detail": "Too many requests from you. Please wait a few minutes and try again."})
        q.append(now)
    return await call_next(request)


# ---------- accounts ----------
# Optional: the app works without an account (data stays in the browser).
# With one, your profile, history and coaches follow you to any device.

SESSION_COOKIE = "akhada_session"
_store: Store | None = None
_login_throttle = Throttle()


def store() -> Store:
    global _store
    if _store is None:
        from dotenv import load_dotenv
        load_dotenv()   # DATABASE_URL may come from .env when running locally
        _store = Store(os.environ.get("DATABASE_URL") or None)
    return _store


def _ip(request: Request) -> str:
    return (request.headers.get("x-forwarded-for", "").split(",")[0].strip()
            or (request.client.host if request.client else "unknown"))


class AuthIn(BaseModel):
    username: str = Field(..., max_length=40)
    password: str = Field(..., max_length=128)


def _set_session(request: Request, response: JSONResponse, uid: int) -> JSONResponse:
    https = request.headers.get("x-forwarded-proto", request.url.scheme) == "https"
    response.set_cookie(SESSION_COOKIE, store().new_session(uid), max_age=30 * 86400,
                        httponly=True, samesite="lax", secure=https, path="/")
    return response


def _current_user(request: Request) -> int:
    uid = store().session_user(request.cookies.get(SESSION_COOKIE))
    if uid is None:
        raise HTTPException(401, "Please log in.")
    return uid


@app.get("/api/auth/check")
def auth_check(username: str = ""):
    """Live check while typing: is this username valid and free?"""
    problems = username_problems(username)
    if problems:
        return {"ok": False, "reason": problems[0]}
    if store().username_taken(username):
        return {"ok": False, "reason": "Taken. Try another one."}
    return {"ok": True, "reason": "Available ✓"}


@app.get("/api/auth/rules")
def auth_rules(password: str = "", username: str = ""):
    return {"missing": password_problems(password, username)}


@app.post("/api/auth/register")
def auth_register(req: AuthIn, request: Request):
    try:
        uid = store().register(req.username, req.password)
    except AuthError as e:
        raise HTTPException(400, str(e))
    return _set_session(request, JSONResponse({"username": req.username.strip(), "new": True}), uid)


@app.post("/api/auth/login")
def auth_login(req: AuthIn, request: Request):
    key = f"{req.username.strip().lower()}|{_ip(request)}"
    if _login_throttle.blocked(key):
        raise HTTPException(429, "Too many wrong tries. Wait 10 minutes and try again.")
    try:
        uid = store().login(req.username, req.password)
    except AuthError as e:
        _login_throttle.fail(key)
        raise HTTPException(400, str(e))
    _login_throttle.clear(key)
    return _set_session(request, JSONResponse({"username": store().user(uid)["username"], "new": False}), uid)


@app.post("/api/auth/logout")
def auth_logout(request: Request):
    store().end_session(request.cookies.get(SESSION_COOKIE))
    response = JSONResponse({"ok": True})
    response.delete_cookie(SESSION_COOKIE, path="/")
    return response


@app.get("/api/auth/me")
def auth_me(request: Request):
    return store().user(_current_user(request))


@app.get("/api/me/state")
def get_my_state(request: Request):
    return {"state": store().get_state(_current_user(request))}


@app.put("/api/me/state")
async def put_my_state(request: Request):
    uid = _current_user(request)
    body = await request.body()
    if len(body) > 300 * 1024:
        raise HTTPException(413, "Your saved data is too large.")
    try:
        state = json.loads(body)["state"]
        if not isinstance(state, dict):
            raise ValueError
        store().put_state(uid, state)
    except (ValueError, KeyError, TypeError):
        raise HTTPException(400, "Bad data.")
    except AuthError as e:
        raise HTTPException(413, str(e))
    return {"ok": True}


# ---------- request models ----------

class ProfileIn(BaseModel):
    name: str = Field("", max_length=40)
    age: int | None = Field(None, ge=10, le=100)
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    injuries: str = Field("", max_length=200)
    health: str = Field("", max_length=300)   # plan rules from an uploaded health report


class WorkoutIn(BaseModel):
    duration_min: int = Field(20, ge=3, le=90)
    focus: str = Field("Full body", max_length=40)
    location: str = Field("Gym", max_length=20)
    equipment: list[str] = Field(default_factory=list, max_length=10)
    notes: str = Field("", max_length=300)
    outside: str = Field("", max_length=200)          # air quality + weather, read in the browser
    comeback_days: int = Field(0, ge=0, le=365)       # days since the last finished workout
    fasting: Literal["", "vrat", "roza"] = ""         # fasting day: gentler plan
    local_hour: int | None = Field(None, ge=0, le=23)  # for timing a roza workout around iftar


class CustomCoachIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    emoji: str = Field("⭐", max_length=8)
    personality: str = Field(..., min_length=5, max_length=400)
    speaker: str
    emotion: str = "happy"
    pace: float = Field(1.0, ge=0.5, le=2.0)
    # "My own voice": base64 recording from the browser, used only for this request
    voice_clip_b64: str = Field("", max_length=1_400_000)
    voice_clip_mime: str = Field("audio/webm", max_length=40)


class VoiceIn(BaseModel):
    pace: float | None = Field(None, ge=0.5, le=2.0)  # None = coach default
    pitch: float = Field(0.0, ge=-0.5, le=0.5)
    loudness: float = Field(1.0, ge=0.5, le=2.0)
    emotion: str | None = None  # None = coach default


class HistoryIn(BaseModel):
    date: str = Field("", max_length=20)
    title: str = Field("", max_length=80)
    focus: str = Field("", max_length=40)
    duration_min: int | None = None
    completed: bool = False
    journal: str = Field("", max_length=300)


class ParentIn(BaseModel):
    relation: str = Field("Mummy", max_length=20)
    name: str = Field("", max_length=40)
    age: int | None = Field(None, ge=30, le=100)
    language: str = "hi-IN"
    conditions: str = Field("", max_length=200)
    health: str = Field("", max_length=300)
    note: str = Field("", max_length=300)   # child's message, any language
    gender: Literal["Male", "Female"] = "Female"


class CoachRequest(BaseModel):
    mode: Literal["quick", "guided"] = "quick"
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None
    profile: ProfileIn = Field(default_factory=ProfileIn)
    workout: WorkoutIn = Field(default_factory=WorkoutIn)
    voice: VoiceIn = Field(default_factory=VoiceIn)
    intensity: int = Field(3, ge=1, le=5)
    history: list[HistoryIn] = Field(default_factory=list, max_length=10)
    parent: ParentIn | None = None   # set for "Ghar Ka Gym" parent mode


class TextGoalIn(BaseModel):
    text: str = Field(..., min_length=2, max_length=500)


class PreviewRequest(BaseModel):
    coach: str | None = None      # a preset coach key; overrides speaker/emotion/pace
    speaker: str | None = None
    emotion: str = "happy"
    language: str = "hi-IN"
    pace: float = Field(1.0, ge=0.5, le=2.0)
    pitch: float = Field(0.0, ge=-0.5, le=0.5)
    loudness: float = Field(1.0, ge=0.5, le=2.0)
    voice_clip_b64: str = Field("", max_length=1_400_000)
    voice_clip_mime: str = Field("audio/webm", max_length=40)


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


def _sarvam_call(fn):
    """Run fn, turning errors into clean HTTP errors for the page."""
    try:
        return fn()
    except HTTPException:
        raise
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Sarvam API error: {_short_error(e)}")


def _clip(b64: str) -> bytes | None:
    if not b64:
        return None
    try:
        return base64.b64decode(b64, validate=True)
    except ValueError:
        raise ValueError("The voice recording could not be read.")


def _resolve_coach(key: str, custom: CustomCoachIn | None) -> Coach:
    if custom:
        return custom_coach(custom.name, custom.personality, custom.speaker, custom.emotion, custom.pace, custom.emoji,
                            voice_clip=_clip(custom.voice_clip_b64), voice_clip_mime=custom.voice_clip_mime)
    return get_coach(key)


async def _read_upload(upload: UploadFile, limit: int, kind: str) -> bytes:
    data = await upload.read()
    if not data:
        raise HTTPException(status_code=400, detail=f"The {kind} was empty.")
    if len(data) > limit:
        raise HTTPException(status_code=400, detail=f"The {kind} is too large.")
    return data


_FASTING_NOTE = {"vrat": " Fasting today (vrat): low energy, little food.",
                 "roza": " Fasting today (roza): no food and no water since dawn."}


def _safe_plan(coach, req: CoachRequest, profile: Profile, spec: WorkoutSpec, for_parent: bool):
    """Generate a plan, check it with Sarvam Prism, and regenerate once if it looks unsafe."""
    kwargs = dict(profile=profile, spec=spec, intensity=req.intensity, mode=req.mode,
                  history=[h.model_dump() for h in req.history], for_parent=for_parent)
    language = req.parent.language if for_parent else req.language
    workout = make_workout(coach, language, **kwargs)
    names = lambda w: [p["exercise"] for p in (w.get("plan") or w.get("exercises") or [])]  # noqa: E731

    safety, regenerated = None, False
    try:
        who = profile_text(profile) + _FASTING_NOTE.get(spec.fasting, "")
        safety = check_plan(who, names(workout))
        if safety["verdict"] == "unsafe":
            workout = make_workout(coach, language, **kwargs, safety_feedback=(
                "A safety check flagged the previous plan as risky for this user. Choose only "
                "gentle, low-impact exercises that cannot strain their injuries or age."))
            regenerated = True
            safety = check_plan(who, names(workout))
    except Exception as e:  # the safety check must never block a workout
        print(f"Prism safety check skipped: {_short_error(e)}", flush=True)
    if safety is not None:
        safety["regenerated"] = regenerated
    return workout, safety


# ---------- routes ----------

@app.get("/api/options")
def options():
    return {
        "coaches": [{"key": c.key, "name": c.name, "emoji": c.emoji, "pace": c.pace,
                     "emotion": c.default_emotion, "tagline": c.tagline} for c in COACHES.values()],
        "languages": LANGUAGES,
        "voices": VOICES,
        "emotions": EMOTIONS,
        "intensity": INTENSITY,
    }


@app.post("/api/coach")
def coach_workout(req: CoachRequest):
    def run():
        for_parent = req.parent is not None
        if for_parent:
            p = req.parent
            coach = _resolve_coach(req.coach, req.custom_coach)
            language = p.language
            profile = Profile(name=p.name or p.relation, age=p.age, level="beginner", injuries=p.conditions, health=p.health)
        else:
            coach = _resolve_coach(req.coach, req.custom_coach)
            language = req.language
            profile = Profile(**req.profile.model_dump())
        if language not in LANGUAGES:
            raise ValueError(f"Unsupported language {language!r}.")
        emotion = req.voice.emotion or coach.default_emotion
        if emotion not in EMOTIONS:
            raise ValueError(f"Unknown emotion {emotion!r}.")

        t0 = time.perf_counter()
        workout, safety = _safe_plan(coach, req, profile, WorkoutSpec(**req.workout.model_dump()), for_parent)
        t1 = time.perf_counter()

        def say(text: str, emo: str = emotion) -> bytes:
            try:
                return speak(text, coach, language_code=language, emotion=emo,
                             pace=req.voice.pace, pitch=req.voice.pitch, loudness=req.voice.loudness)
            except Exception:
                print(f"TTS failed for text: {text!r}", flush=True)
                raise

        # Parent mode: the child's own message, translated by Mayura, is spoken first.
        message = None
        if for_parent and req.parent.note.strip():
            translated = translate(req.parent.note.strip(), language, speaker_gender=req.parent.gender)
            message = {"original": req.parent.note.strip(), "text": translated}

        if req.mode == "quick":
            texts = ([message["text"]] if message else []) + [workout["script"]]
            with ThreadPoolExecutor(max_workers=2) as pool:
                audios = list(pool.map(say, texts))
            if message:
                message["audio_wav_base64"] = _b64(audios.pop(0))
            payload = {"script": workout["script"], "plan": workout["plan"], "audio_wav_base64": _b64(audios[0])}
        else:
            texts = ([message["text"]] if message else []) + \
                [workout["intro"], *[ex["cue"] for ex in workout["exercises"]], workout["outro"]]
            with ThreadPoolExecutor(max_workers=TTS_WORKERS) as pool:
                audios = list(pool.map(say, texts))
            segments = []
            if message:
                segments.append({"type": "message", "text": message["text"], "original": message["original"],
                                 "audio_wav_base64": _b64(audios.pop(0))})
            segments.append({"type": "intro", "text": workout["intro"], "audio_wav_base64": _b64(audios[0])})
            for ex, audio in zip(workout["exercises"], audios[1:-1]):
                segments.append({"type": "exercise", "exercise": ex["exercise"], "sets": ex["sets"],
                                 "reps": ex["reps"], "rest_seconds": ex["rest_seconds"],
                                 "text": ex["cue"], "audio_wav_base64": _b64(audio)})
            segments.append({"type": "outro", "text": workout["outro"], "audio_wav_base64": _b64(audios[-1])})
            payload = {"segments": segments}
        t2 = time.perf_counter()

        return {
            "mode": req.mode,
            "for_parent": for_parent,
            "language": language,
            "coach": {"name": coach.name, "emoji": coach.emoji},
            "title": workout["title"],
            "focus": req.workout.focus,
            "duration_min": req.workout.duration_min,
            "emotion": emotion,
            "safety": safety,
            "message": message if (message and req.mode == "quick") else None,
            **payload,
            "timings": {"llm_s": round(t1 - t0, 1), "tts_s": round(t2 - t1, 1)},
        }
    return _sarvam_call(run)


@app.post("/api/voice/goal")
async def voice_goal(audio: UploadFile = File(...)):
    """Speak your goal: Saaras transcribes it, Sarvam 105B fills in the workout builder."""
    data = await _read_upload(audio, MAX_AUDIO_BYTES, "recording")

    def run():
        heard = transcribe(data, audio.filename or "goal.webm")
        if not heard["text"]:
            raise ValueError("I couldn't hear anything. Try again a little closer to the mic.")
        return {"transcript": heard["text"], "language_code": heard["language_code"],
                "workout": parse_goal(heard["text"])}
    return _sarvam_call(run)


@app.post("/api/text/goal")
def text_goal(req: TextGoalIn):
    """Type your goal in any language: language ID picks the reply language, 105B fills the builder."""
    def run():
        return {"language_code": detect_language(req.text), "workout": parse_goal(req.text)}
    return _sarvam_call(run)


@app.post("/api/voice/set")
async def voice_set(audio: UploadFile = File(...)):
    """Log a set by voice during a guided workout ("बारह रेप्स, दस किलो, थोड़ा टफ था")."""
    data = await _read_upload(audio, MAX_AUDIO_BYTES, "recording")

    def run():
        heard = transcribe(data, audio.filename or "set.webm")
        if not heard["text"]:
            raise ValueError("I couldn't hear anything. Try again.")
        return {"transcript": heard["text"], "log": parse_set_log(heard["text"])}
    return _sarvam_call(run)


@app.post("/api/voice/command")
async def voice_command(audio: UploadFile = File(...)):
    """Hands-free mode: a short spoken phrase ("हो गया", "next", "ஆச்சு") becomes a workout command."""
    data = await _read_upload(audio, MAX_AUDIO_BYTES, "recording")

    def run():
        heard = transcribe(data, audio.filename or "command.webm")
        return {"transcript": heard["text"], "command": parse_command(heard["text"]) if heard["text"] else "none"}
    return _sarvam_call(run)


@app.post("/api/voice/text")
async def voice_text(audio: UploadFile = File(...)):
    """Plain speech to text (Saaras), for any "type or speak" box. The user can edit it before sending."""
    data = await _read_upload(audio, MAX_AUDIO_BYTES, "recording")

    def run():
        heard = transcribe(data, audio.filename or "speech.webm")
        if not heard["text"]:
            raise ValueError("I couldn't hear anything. Try again.")
        return heard
    return _sarvam_call(run)


@app.post("/api/voice/journal")
async def voice_journal(audio: UploadFile = File(...)):
    """Post-workout voice journal, cleaned up by Dictate. The coach reads it next session."""
    data = await _read_upload(audio, 15 * 1024 * 1024, "recording")

    def run():
        result = dictate(data, audio.filename or "journal.webm")
        if not result["text"]:
            raise ValueError("I couldn't hear anything. Try again.")
        return result
    return _sarvam_call(run)


@app.post("/api/diet")
async def diet(photo: UploadFile = File(...), language: str = Form("hi-IN"), coach: str = Form("dadi"),
               custom_coach_json: str = Form(""), goal: str = Form("stay fit")):
    """Diet Dost: a vision model reads the meal photo, the coach gives a voiced tip."""
    image = await _read_upload(photo, MAX_IMAGE_BYTES, "photo")

    def run():
        if language not in LANGUAGES:
            raise ValueError(f"Unsupported language {language!r}.")
        custom = CustomCoachIn(**json.loads(custom_coach_json)) if custom_coach_json else None
        c = _resolve_coach(coach, custom)
        return _diet_reply(analyze_meal(image, photo.content_type or "image/jpeg", goal), c, language)
    return _sarvam_call(run)


def _diet_reply(meal: dict, c: Coach, language: str) -> dict:
    if not meal.get("is_food"):
        return {"meal": meal, "tip": None}
    t = meal["totals"]
    tip_en = (f"{meal['verdict']} This meal has about {t['calories']} calories "
              f"and {t['protein_g']} grams of protein.")
    tip = translate(tip_en, language, source_language_code="en-IN") if language != "en-IN" else tip_en
    audio = speak(tip, c, language_code=language)
    return {"meal": meal, "tip": {"text": tip, "audio_wav_base64": _b64(audio)},
            "coach": {"name": c.name, "emoji": c.emoji}}


class WeekIn(BaseModel):
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None
    name: str = Field("", max_length=40)
    today: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    history: list[HistoryIn] = Field(default_factory=list, max_length=30)


@app.post("/api/week")
def week(req: WeekIn):
    """Weekly voice report: the coach sums up your week out loud and sets next week's target."""
    def run():
        if req.language not in LANGUAGES:
            raise ValueError(f"Unsupported language {req.language!r}.")
        c = _resolve_coach(req.coach, req.custom_coach)
        r = week_report(c, req.language, [h.model_dump() for h in req.history], req.today, req.name)
        return {**r, "audio_wav_base64": _b64(speak(r["text"], c, language_code=req.language)),
                "coach": {"name": c.name, "emoji": c.emoji}}
    return _sarvam_call(run)


class DescribeIn(BaseModel):
    text: str = Field(..., min_length=2, max_length=500)
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None
    goal: str = Field("stay fit", max_length=100)


@app.post("/api/diet/text")
def diet_text(req: DescribeIn):
    """Diet Dost without a photo: type or say what you ate."""
    def run():
        if req.language not in LANGUAGES:
            raise ValueError(f"Unsupported language {req.language!r}.")
        c = _resolve_coach(req.coach, req.custom_coach)
        return _diet_reply(analyze_meal_text(req.text, req.goal), c, req.language)
    return _sarvam_call(run)


@app.post("/api/report")
async def health_report(file: UploadFile = File(...), language: str = Form("hi-IN"), coach: str = Form("dadi"),
                        custom_coach_json: str = Form("")):
    """Read a lab report or doctor's note (Document AI), pick out what matters (Sarvam 105B),
    and have the coach explain it in the user's language (Mayura + Bulbul). Nothing is stored."""
    data = await _read_upload(file, MAX_REPORT_BYTES, "report")

    def run():
        if language not in LANGUAGES:
            raise ValueError(f"Unsupported language {language!r}.")
        custom = CustomCoachIn(**json.loads(custom_coach_json)) if custom_coach_json else None
        c = _resolve_coach(coach, custom)
        t0 = time.time()
        text = read_document(data, file.content_type or "", language="en-IN")
        t1 = time.time()
        report = analyze_report(text)
        t2 = time.time()
        if not report["is_health_report"]:
            return {"report": report, "tip": None}
        tip = translate(report["summary"], language, source_language_code="en-IN") if language != "en-IN" else report["summary"]
        audio = speak(tip, c, language_code=language)
        return {"report": report, "tip": {"text": tip, "audio_wav_base64": _b64(audio)},
                "coach": {"name": c.name, "emoji": c.emoji},
                "timings": {"doc_ai_s": round(t1 - t0, 1), "llm_s": round(t2 - t1, 1), "voice_s": round(time.time() - t2, 1)}}
    return _sarvam_call(run)


@app.post("/api/lens")
async def gym_lens(photo: UploadFile = File(...), language: str = Form("hi-IN"), coach: str = Form("dadi"),
                   custom_coach_json: str = Form("")):
    """Gym Lens: name a machine from a photo and have the coach explain it in the user's language."""
    image = await _read_upload(photo, MAX_IMAGE_BYTES, "photo")

    def run():
        if language not in LANGUAGES:
            raise ValueError(f"Unsupported language {language!r}.")
        custom = CustomCoachIn(**json.loads(custom_coach_json)) if custom_coach_json else None
        c = _resolve_coach(coach, custom)
        return _lens_reply(identify_machine(image, photo.content_type or "image/jpeg"), c, language)
    return _sarvam_call(run)


def _lens_reply(m: dict, c: Coach, language: str) -> dict:
    if not m["is_equipment"]:
        return {"machine": m, "tip": None}
    steps = " ".join(m["how_to"][:3])
    say_en = (f"This is a {m['name']}. It works your {', '.join(m['muscles'][:3])}. {steps} "
              f"{m['beginner_tip']}")[:900]
    say = translate(say_en, language, source_language_code="en-IN") if language != "en-IN" else say_en
    audio = speak(say, c, language_code=language)
    return {"machine": m, "tip": {"text": say, "audio_wav_base64": _b64(audio)},
            "coach": {"name": c.name, "emoji": c.emoji}}


@app.post("/api/lens/text")
def lens_text(req: DescribeIn):
    """Gym Lens without a photo: type or say the machine's name or what it looks like."""
    def run():
        if req.language not in LANGUAGES:
            raise ValueError(f"Unsupported language {req.language!r}.")
        c = _resolve_coach(req.coach, req.custom_coach)
        return _lens_reply(explain_machine_text(req.text), c, req.language)
    return _sarvam_call(run)


@app.post("/api/scan")
async def room_scan(photo: UploadFile = File(...)):
    """Room Scan: find the equipment in a photo of where the user will work out."""
    image = await _read_upload(photo, MAX_IMAGE_BYTES, "photo")
    return _sarvam_call(lambda: scan_space(image, photo.content_type or "image/jpeg"))


# AI Spotter: short spoken cues, made once per voice and language, then cached.
SPOTTER_CUES = {
    "step_back": "Step back a little so I can see your whole body.",
    "deeper": "Go a little deeper.",
    "knees_out": "Push your knees out.",
    "back_straight": "Keep your back straight, don't let your hips drop.",
    "full_range": "Use the full range, all the way.",
    "slow_down": "Slow down, control every rep.",
    "good": "Good rep, keep going!",
    "halfway": "Halfway there!",
    "last_one": "Last one, give it everything!",
    "done": "Set complete. Great work!",
    "fall_check": "Are you okay? If you're fine, tap I'm okay or stand up.",
    "fall_help": "I'm calling for help. Stay still, help is coming.",
    "fall_ok": "Glad you're okay. Take a moment before you carry on.",
}
_cue_cache: dict[tuple, dict] = {}


class CuesRequest(BaseModel):
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None


@app.post("/api/cues")
def spotter_cues(req: CuesRequest):
    """Voice the AI Spotter's form cues in the coach's voice and the user's language."""
    if req.language not in LANGUAGES:
        raise HTTPException(400, f"Unsupported language {req.language!r}.")

    def run():
        c = _resolve_coach(req.coach, req.custom_coach)
        key = (c.speaker, c.default_emotion, c.pace, req.language, hash(c.voice_clip))
        if key in _cue_cache:
            return {"cues": _cue_cache[key], "cached": True}

        def one(item):
            k, en = item
            text = translate(en, req.language, source_language_code="en-IN") if req.language != "en-IN" else en
            return k, {"text": text, "audio_wav_base64": _b64(speak(text, c, language_code=req.language))}

        with ThreadPoolExecutor(4) as pool:
            cues = dict(pool.map(one, SPOTTER_CUES.items()))
        _cue_cache[key] = cues
        return {"cues": cues, "cached": False}
    return _sarvam_call(run)


_preview_cache: dict[tuple[str, str], str] = {}

PREVIEW_LINES = {
    "hi-IN": "चलो, आज का वर्कआउट शुरू करते हैं! तुम ये कर सकते हो।",
    "en-IN": "Come on, let's start today's workout! You can do this.",
    "ta-IN": "வாருங்கள், இன்றைய பயிற்சியைத் தொடங்குவோம்! உங்களால் முடியும்.",
    "bn-IN": "চলো, আজকের ব্যায়াম শুরু করি! তুমি পারবে।",
    "mr-IN": "चला, आजचा व्यायाम सुरू करूया! तुम्ही हे करू शकता.",
    "te-IN": "రండి, ఈరోజు వ్యాయామం మొదలుపెడదాం! మీరు చేయగలరు.",
    "gu-IN": "ચાલો, આજનો વ્યાયામ શરૂ કરીએ! તમે આ કરી શકો છો.",
    "kn-IN": "ಬನ್ನಿ, ಇಂದಿನ ವ್ಯಾಯಾಮ ಶುರು ಮಾಡೋಣ! ನೀವು ಇದನ್ನು ಮಾಡಬಹುದು.",
    "ml-IN": "വരൂ, ഇന്നത്തെ വ്യായാമം തുടങ്ങാം! നിങ്ങൾക്ക് ഇത് ചെയ്യാൻ കഴിയും.",
    "pa-IN": "ਚਲੋ, ਅੱਜ ਦੀ ਕਸਰਤ ਸ਼ੁਰੂ ਕਰੀਏ! ਤੁਸੀਂ ਇਹ ਕਰ ਸਕਦੇ ਹੋ।",
    "od-IN": "ଚାଲ, ଆଜିର ବ୍ୟାୟାମ ଆରମ୍ଭ କରିବା! ତୁମେ ଏହା କରିପାରିବ।",
}


@app.post("/api/preview")
def preview_voice(req: PreviewRequest):
    """Speak a short sample line so users can hear a voice before choosing a coach."""
    line = PREVIEW_LINES.get(req.language)
    if line is None:
        raise HTTPException(400, f"Unsupported language {req.language!r}.")
    if req.coach:
        if req.coach not in COACHES:
            raise HTTPException(400, f"Unknown coach {req.coach!r}.")
        cache_key = (req.coach, req.language)
        if cache_key in _preview_cache:          # preset samples never change: save credits
            return {"audio_wav_base64": _preview_cache[cache_key], "cached": True}
    elif not req.speaker:
        raise HTTPException(400, "Give a coach or a speaker.")

    def run():
        if req.coach:
            coach = COACHES[req.coach]
            audio = speak(line, coach, language_code=req.language)
        else:
            coach = custom_coach("Preview", "preview", req.speaker, req.emotion, req.pace,
                                 voice_clip=_clip(req.voice_clip_b64), voice_clip_mime=req.voice_clip_mime)
            audio = speak(line, coach, language_code=req.language, pitch=req.pitch, loudness=req.loudness)
        b64 = _b64(audio)
        if req.coach:
            _preview_cache[(req.coach, req.language)] = b64
        return {"audio_wav_base64": b64, "cached": False}
    return _sarvam_call(run)


# Voice-only parent mode: the coach speaks every step, so a parent who can't read can use the app.
# A fixed list (not free text), so the endpoint can't be used to voice anything else.
PARENT_LINES = {
    "hello": "Hello {who}! I am your exercise coach. Press the big button and tell me how you feel today, "
             "and if anything hurts.",
    "making": "Thank you, {who}. I am making a gentle exercise for you. Please wait one minute.",
    "start": "Your exercise is ready. Sit or stand near a wall or a chair. Press the big button to begin.",
    "done": "Very good, {who}! You finished today's exercise. I will tell your family. See you tomorrow!",
    "again": "Sorry, I could not hear you. Press the big button and speak again.",
}
RELATIONS = {"Mummy", "Papa", "Nani", "Nana", "Dadi", "Dada", "Amma", "Appa"}
_say_cache: dict[tuple, str] = {}


class SayIn(BaseModel):
    line: Literal["hello", "making", "start", "done", "again"]
    relation: str = "Mummy"
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None


@app.post("/api/say")
def say_line(req: SayIn):
    """One fixed line of voice-only parent mode, translated by Mayura and spoken by Bulbul (cached)."""
    if req.language not in LANGUAGES:
        raise HTTPException(400, f"Unsupported language {req.language!r}.")
    if req.relation not in RELATIONS:
        raise HTTPException(400, "Unknown relation.")
    key = (req.line, req.relation, req.language, req.coach if not req.custom_coach else
           (req.custom_coach.speaker, req.custom_coach.name, hash(req.custom_coach.voice_clip_b64)))
    if key in _say_cache:
        return {**_say_cache_value(key), "cached": True}

    def run():
        c = _resolve_coach(req.coach, req.custom_coach)
        en = PARENT_LINES[req.line].format(who=req.relation)
        # classic-colloquial: everyday words with little English, for parents who don't speak it
        text = (translate(en, req.language, source_language_code="en-IN", mode="classic-colloquial")
                if req.language != "en-IN" else en)
        _say_cache[key] = (text, _b64(speak(text, c, language_code=req.language)))
        return {**_say_cache_value(key), "cached": False}
    return _sarvam_call(run)


def _say_cache_value(key: tuple) -> dict:
    text, audio = _say_cache[key]
    return {"text": text, "audio_wav_base64": audio}


# ---------- 3D coach form tips ----------
# Only lines from frontend/app/coach-tips.json can be spoken here, never free text.
def _load_tip_lines() -> dict[str, str]:
    try:
        data = json.loads((FRONTEND / "coach-tips.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    lines: dict[str, str] = {}
    for move, t in data.items():
        if move.startswith("_") or not isinstance(t, dict):
            continue
        for tip in t.get("tips", []):
            lines[tip["id"]] = tip["text"]
        m = t.get("mistake")
        if m:
            lines[m["id"] + ".title"] = m["title"]
            lines[m["id"] + ".fix"] = m["fix"]
    return lines


TIP_LINES = _load_tip_lines()
_tip_cache: dict[tuple, tuple[str, str]] = {}


class TipIn(BaseModel):
    tip: str = Field(max_length=80)
    language: str = "hi-IN"
    coach: str = "dadi"
    custom_coach: CustomCoachIn | None = None


@app.post("/api/tip")
def tip_line(req: TipIn):
    """One form tip from the 3D coach, translated by Mayura and spoken by Bulbul in the chosen coach (cached)."""
    if req.language not in LANGUAGES:
        raise HTTPException(400, f"Unsupported language {req.language!r}.")
    en = TIP_LINES.get(req.tip)
    if en is None:
        raise HTTPException(404, "Unknown tip.")
    key = (req.tip, req.language, req.coach if not req.custom_coach else
           (req.custom_coach.speaker, req.custom_coach.name, hash(req.custom_coach.voice_clip_b64)))
    if key in _tip_cache:
        text, audio = _tip_cache[key]
        return {"text": text, "audio_wav_base64": audio, "cached": True}

    def run():
        c = _resolve_coach(req.coach, req.custom_coach)
        text = translate(en, req.language, source_language_code="en-IN") if req.language != "en-IN" else en
        _tip_cache[key] = (text, _b64(speak(text, c, language_code=req.language)))
        text, audio = _tip_cache[key]
        return {"text": text, "audio_wav_base64": audio, "cached": False}
    return _sarvam_call(run)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/")
def index():
    return FileResponse(FRONTEND / "index.html")


# Desktop view: the real app runs inside an iPhone frame (frontend/app/frame.html).
@app.get("/phone")
def phone_frame():
    return FileResponse(FRONTEND / "frame.html", headers={"Cache-Control": "no-cache"})


# Installable app: the service worker must be served from the root to cover the whole site.
@app.get("/sw.js")
def service_worker():
    return FileResponse(FRONTEND / "sw.js", media_type="application/javascript", headers={"Cache-Control": "no-cache"})


@app.get("/manifest.webmanifest")
def manifest():
    return FileResponse(FRONTEND / "manifest.webmanifest", media_type="application/manifest+json")


app.mount("/static", StaticFiles(directory=FRONTEND), name="static")
