"""Workout plans and coach scripts with Sarvam 105B."""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, field

from dotenv import load_dotenv
from sarvamai import SarvamAI

from .coaches import Coach
from .tts import has_speech

MODEL = "sarvam-105b"

LANGUAGES = {
    "hi-IN": "Hindi (Devanagari script)",
    "en-IN": "English (full English sentences; at most two Hindi words like beta or yaar)",
    "ta-IN": "Tamil (Tamil script)",
    "bn-IN": "Bengali (Bengali script)",
    "mr-IN": "Marathi (Devanagari script)",
    "te-IN": "Telugu (Telugu script)",
}

INTENSITY = {
    1: "very gentle and soft, like a calm friend",
    2: "relaxed and encouraging",
    3: "energetic and motivating",
    4: "intense and pushy, demanding effort",
    5: "BEAST MODE: maximum hype, loud, relentless, no mercy",
}


@dataclass
class Profile:
    name: str = ""
    age: int | None = None
    level: str = "beginner"
    injuries: str = ""


@dataclass
class WorkoutSpec:
    duration_min: int = 20
    focus: str = "Full body"
    location: str = "Gym"
    equipment: list[str] = field(default_factory=list)
    notes: str = ""


_RULES = """Rules:
- Every text field must be written ONLY in {language}, whatever your
  personality. Do not switch to another language.
- Stay fully in character.
- Write Indian-language words in their native script.
- You may use the sound tags [LAUGH] or [SIGH], at most once per text field.
- Do NOT use angle-bracket tags, emojis, markdown or shorthand like 3x10.
- Pick exercises that fit the time, place, equipment and fitness level.
- SAFETY: never pick exercises that strain the listed injuries. If the user
  is 55 or older, or a beginner, keep it low impact."""

# Strict JSON schemas. Plain json_object mode often returned garbled or
# runaway JSON with longer prompts; json_schema mode was reliable in tests.
_EXERCISE = {
    "type": "object",
    "properties": {
        "exercise": {"type": "string"},
        "sets": {"type": "integer"},
        "reps": {"type": "string"},
        "rest_seconds": {"type": "integer"},
    },
    "required": ["exercise", "sets", "reps", "rest_seconds"],
}
_SCHEMAS = {
    "quick": {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "plan": {"type": "array", "items": _EXERCISE},
            "script": {"type": "string"},
        },
        "required": ["title", "plan", "script"],
    },
    "guided": {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "intro": {"type": "string"},
            "exercises": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {**_EXERCISE["properties"], "cue": {"type": "string"}},
                    "required": [*_EXERCISE["required"], "cue"],
                },
            },
            "outro": {"type": "string"},
        },
        "required": ["title", "intro", "exercises", "outro"],
    },
}

_QUICK = """Reply with ONLY a JSON object:
{{
  "title": "short workout title",
  "plan": [{{"exercise": "name", "sets": 3, "reps": "10-12", "rest_seconds": 45}}],
  "script": "your pep talk, said out loud"
}}
- "plan": {n_ex} exercises.
- "script": 250 to 380 characters. Mention the workout and motivate the user."""

_GUIDED = """This is a GUIDED workout: your lines are played one after another
while the user exercises. Reply with ONLY a JSON object:
{{
  "title": "short workout title",
  "intro": "welcome and warm-up line, 150 to 300 characters",
  "exercises": [
    {{"exercise": "name", "sets": 3, "reps": "10-12", "rest_seconds": 45,
      "cue": "how to do it, form tip and motivation, 120 to 250 characters"}}
  ],
  "outro": "cool-down and congratulations, 100 to 220 characters"
}}
- "exercises": {n_ex} exercises. Each "cue" names the exercise, the sets and
  reps in words, one form tip, and a line of motivation."""


def _client() -> SarvamAI:
    load_dotenv()
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is not set. Copy .env.example to .env and add your key.")
    return SarvamAI(api_subscription_key=key, timeout=90)


def _n_exercises(duration_min: int) -> str:
    if duration_min <= 10:
        return "3"
    if duration_min <= 20:
        return "4"
    if duration_min <= 30:
        return "5"
    return "6"


def _user_message(profile: Profile, spec: WorkoutSpec) -> str:
    lines = ["About me:"]
    if profile.name:
        lines.append(f"- Name: {profile.name} (call me by name)")
    if profile.age:
        lines.append(f"- Age: {profile.age}")
    lines.append(f"- Fitness level: {profile.level}")
    lines.append(f"- Injuries or limits: {profile.injuries or 'none'}")
    lines.append("Today's workout:")
    lines.append(f"- Duration: {spec.duration_min} minutes")
    lines.append(f"- Focus: {spec.focus}")
    lines.append(f"- Place: {spec.location}")
    lines.append(f"- Equipment: {', '.join(spec.equipment) if spec.equipment else 'none, bodyweight only'}")
    if spec.notes:
        lines.append(f"- Extra notes: {spec.notes}")
    return "\n".join(lines)


def _clean(text: str) -> str:
    # Angle-bracket tags in a line would clash with the coach's emotion tag.
    return str(text or "").replace("<", "").replace(">", "").strip()


def _valid(data: dict, mode: str) -> str | None:
    """Return None if the reply is usable, else the reason it is not."""
    if not isinstance(data, dict):
        return "reply was not an object"
    if mode == "quick":
        script = data.get("script", "")
        if not (has_speech(script) and len(script) >= 60):
            return f"no usable script: {str(script)[:40]!r}"
        return None
    exercises = data.get("exercises")
    if not isinstance(exercises, list) or not exercises:
        return "no exercises"
    for key in ("intro", "outro"):
        if not has_speech(data.get(key, "")):
            return f"no usable {key}"
    for ex in exercises:
        if not isinstance(ex, dict) or not has_speech(ex.get("cue", "")):
            return "an exercise had no usable cue"
    return None


def make_workout(coach: Coach, language_code: str = "hi-IN", *,
                 profile: Profile | None = None, spec: WorkoutSpec | None = None,
                 intensity: int = 3, mode: str = "quick") -> dict:
    """Ask Sarvam 105B for a workout written by the coach.

    mode "quick" returns {"title", "plan", "script"}.
    mode "guided" returns {"title", "intro", "exercises": [... "cue"], "outro"}.
    """
    language = LANGUAGES.get(language_code)
    if language is None:
        raise ValueError(f"Unsupported language {language_code!r}. Choose from: {', '.join(LANGUAGES)}")
    if mode not in ("quick", "guided"):
        raise ValueError("mode must be 'quick' or 'guided'")
    profile = profile or Profile()
    spec = spec or WorkoutSpec()
    intensity = min(max(int(intensity), 1), 5)

    system = "\n\n".join([
        f"You are {coach.name}, a fitness coach in the Akhada AI app.\n"
        f"Personality: {coach.style}\n"
        f"Energy level for today: {INTENSITY[intensity]}.",
        (_QUICK if mode == "quick" else _GUIDED).format(n_ex=_n_exercises(spec.duration_min)),
        _RULES.format(language=language),
    ])
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": _user_message(profile, spec)},
    ]

    client = _client()
    # Even with a schema the model can return a placeholder script like
    # "...", so retry with a cooler temperature before giving up.
    last_error = ""
    for temperature in (0.8, 0.5, 0.3):
        response = client.chat.completions(
            model=MODEL,
            reasoning_effort="low",
            max_tokens=4000 if mode == "guided" else 3000,
            temperature=temperature,
            response_format={"type": "json_schema", "json_schema": {
                "name": f"{mode}_workout", "schema": _SCHEMAS[mode], "strict": True}},
            messages=messages,
        )
        try:
            data = json.loads(response.choices[0].message.content)
        except json.JSONDecodeError as e:
            last_error = f"bad JSON: {e}"
            continue
        problem = _valid(data, mode)
        if problem is None:
            break
        last_error = problem
    else:
        raise RuntimeError(f"Sarvam 105B did not return a valid workout after 3 tries ({last_error})")

    data["title"] = _clean(data.get("title")) or spec.focus
    if mode == "quick":
        data["script"] = _clean(data["script"])
        data.setdefault("plan", [])
    else:
        data["intro"] = _clean(data["intro"])
        data["outro"] = _clean(data["outro"])
        for ex in data["exercises"]:
            ex["cue"] = _clean(ex["cue"])
            ex["exercise"] = _clean(ex.get("exercise"))
            ex.setdefault("sets", 3)
            ex.setdefault("reps", "10")
            try:
                ex["rest_seconds"] = min(max(int(ex.get("rest_seconds", 45)), 15), 120)
            except (TypeError, ValueError):
                ex["rest_seconds"] = 45
    return data
