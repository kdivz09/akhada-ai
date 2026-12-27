"""Workout plans and coach scripts with Sarvam 105B."""
from __future__ import annotations

import json
from dataclasses import dataclass, field

from .client import get_client
from .coaches import Coach
from .tts import has_speech

MODEL = "sarvam-105b"

# All 11 languages Bulbul v4 Pro speaks.
LANGUAGES = {
    "hi-IN": "Hindi (Devanagari script)",
    "en-IN": "English (full English sentences; at most two Hindi words like beta or yaar)",
    "ta-IN": "Tamil (Tamil script)",
    "bn-IN": "Bengali (Bengali script)",
    "mr-IN": "Marathi (Devanagari script)",
    "te-IN": "Telugu (Telugu script)",
    "gu-IN": "Gujarati (Gujarati script)",
    "kn-IN": "Kannada (Kannada script)",
    "ml-IN": "Malayalam (Malayalam script)",
    "pa-IN": "Punjabi (Gurmukhi script)",
    "od-IN": "Odia (Odia script)",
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
    health: str = ""      # rules from an uploaded health report (Document AI)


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


def _n_exercises(duration_min: int) -> str:
    if duration_min <= 10:
        return "3"
    if duration_min <= 20:
        return "4"
    if duration_min <= 30:
        return "5"
    return "6"


def profile_text(profile: Profile) -> str:
    """One-line description of the user, for the safety check."""
    return (f"User: age {profile.age or 'unknown'}, {profile.level}, "
            f"injuries or limits: {profile.injuries or 'none'}"
            + (f"; from their health report: {profile.health}" if profile.health else "") + ".")


def _history_lines(history: list[dict]) -> list[str]:
    if not history:
        return ["- No past workouts yet. This is my first session, welcome me."]
    lines = []
    for h in history[-5:]:
        line = f"- {h.get('date', '?')}: {h.get('title', 'workout')} ({h.get('focus', '')}, {h.get('duration_min', '?')} min)"
        line += ", completed" if h.get("completed") else ", NOT finished"
        if h.get("journal"):
            line += f'. I said afterwards: "{str(h["journal"])[:200]}"'
        lines.append(line)
    return lines


def _user_message(profile: Profile, spec: WorkoutSpec, history: list[dict] | None = None,
                  for_parent: bool = False) -> str:
    who = "my parent (I am setting this up for them; speak directly TO them, warmly and respectfully)" if for_parent else "me"
    lines = [f"This workout is for {who}.", "About them:" if for_parent else "About me:"]
    if profile.name:
        lines.append(f"- Name: {profile.name} (call me by name)")
    if profile.age:
        lines.append(f"- Age: {profile.age}")
    lines.append(f"- Fitness level: {profile.level}")
    lines.append(f"- Injuries or limits: {profile.injuries or 'none'}")
    if profile.health:
        lines.append(f"- From my health report (must follow): {profile.health}")
    lines.append("Today's workout:")
    lines.append(f"- Duration: {spec.duration_min} minutes")
    lines.append(f"- Focus: {spec.focus}")
    lines.append(f"- Place: {spec.location}")
    lines.append(f"- Equipment: {', '.join(spec.equipment) if spec.equipment else 'none, bodyweight only'}")
    if spec.notes:
        lines.append(f"- Extra notes: {spec.notes}")
    if not for_parent:
        lines.append("My recent workouts (mention them naturally, e.g. praise a streak or tease a skipped session):")
        lines.extend(_history_lines(history or []))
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
                 intensity: int = 3, mode: str = "quick", history: list[dict] | None = None,
                 for_parent: bool = False, safety_feedback: str = "") -> dict:
    """Ask Sarvam 105B for a workout written by the coach.

    mode "quick" returns {"title", "plan", "script"}.
    mode "guided" returns {"title", "intro", "exercises": [... "cue"], "outro"}.
    `safety_feedback` is set when a previous plan failed the Prism safety check.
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
    if for_parent:
        system += "\n- This is for an older parent: gentle, low-impact, seated or standing moves, lots of reassurance."
    if safety_feedback:
        system += f"\n- IMPORTANT: {safety_feedback}"
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": _user_message(profile, spec, history, for_parent)},
    ]

    client = get_client()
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


# ---------- voice commands ----------

FOCUS_OPTIONS = ["Full body", "Chest", "Back", "Legs", "Arms", "Shoulders", "Core", "Cardio", "Yoga and stretching"]
LOCATION_OPTIONS = ["Gym", "Home", "Park"]
EQUIPMENT_OPTIONS = ["Dumbbells", "Barbell", "Bench", "Kettlebell", "Resistance band", "Machines", "Yoga mat", "Chair"]

_GOAL_SCHEMA = {
    "type": "object",
    "properties": {
        "duration_min": {"type": "integer"},
        "focus": {"type": "string", "enum": FOCUS_OPTIONS},
        "location": {"type": "string", "enum": LOCATION_OPTIONS},
        "equipment": {"type": "array", "items": {"type": "string", "enum": EQUIPMENT_OPTIONS}},
        "notes": {"type": "string"},
    },
    "required": ["duration_min", "focus", "location", "equipment", "notes"],
}

_SET_SCHEMA = {
    "type": "object",
    "properties": {
        "reps": {"type": "integer"},
        "weight_kg": {"type": "number"},
        "feeling": {"type": "string", "enum": ["easy", "good", "hard", "pain", "unknown"]},
        "note": {"type": "string"},
    },
    "required": ["reps", "weight_kg", "feeling", "note"],
}


def _structured(system: str, user: str, schema: dict, name: str, max_tokens: int = 800,
                effort: str = "low") -> dict:
    last = ""
    for temperature in (0.2, 0.4):
        response = get_client().chat.completions(
            model=MODEL, reasoning_effort=effort, max_tokens=max_tokens, temperature=temperature,
            response_format={"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        )
        try:
            return json.loads(response.choices[0].message.content)
        except json.JSONDecodeError as e:
            last = str(e)
    raise RuntimeError(f"Sarvam 105B could not parse that ({last})")


def parse_goal(text: str) -> dict:
    """Turn a spoken or typed goal ("आज लेग डे, 15 मिनट, घर पे") into workout builder fields."""
    data = _structured(
        "You turn a user's workout request, in any Indian language or Hinglish, into settings. "
        "Use 20 minutes, Full body, Gym and no equipment when the user does not say. "
        "Put anything else useful (goals, mood, events) in notes, in English, else an empty string.",
        text[:500], _GOAL_SCHEMA, "workout_goal")
    data["duration_min"] = min(max(int(data.get("duration_min") or 20), 5), 90)
    return data


def parse_set_log(text: str) -> dict:
    """Turn "set done, 12 reps, 10 kilo, bahut tough tha" into {reps, weight_kg, feeling, note}."""
    return _structured(
        "You read a gym user's spoken set log, in any Indian language or Hinglish. "
        "Extract reps and weight in kg (0 if not said) and how it felt. "
        "note: a short English summary of anything else they said, else an empty string.",
        text[:300], _SET_SCHEMA, "set_log")


# ---------- hands-free commands ----------

COMMANDS = ("done", "skip", "pause", "resume", "repeat", "none")

# Common words for each command in the app's languages (lowercase, native script and Latin).
_COMMAND_WORDS = {
    "done": ["done", "finished", "complete", "ho gaya", "hogaya", "हो गया", "होगया", "पूरा हुआ", "ஆச்சு", "முடிஞ்சது",
             "முடிந்தது", "হয়ে গেছে", "শেষ", "झालं", "झाले", "అయిపోయింది", "అయింది", "થઈ ગયું", "ಆಯ್ತು", "ಮುಗಿಯಿತು",
             "കഴിഞ്ഞു", "ਹੋ ਗਿਆ", "ହୋଇଗଲା"],
    "skip": ["skip", "next", "agla", "अगला", "आगे", "स्किप", "அடுத்தது", "ஸ்கிப்", "পরের", "स्किप करा", "తర్వాత", "આગળ",
             "ಮುಂದೆ", "അടുത്തത്", "ਅਗਲਾ", "ପରବର୍ତ୍ତୀ"],
    "pause": ["pause", "stop", "wait", "ruko", "रुको", "रुकिए", "रोको", "रुक", "நிறுத்து", "பாஸ்", "থামো", "थांब", "ఆపు",
              "રોકો", "ನಿಲ್ಲಿಸು", "നിർത്ത്", "ਰੁਕੋ", "ରୁହ"],
    "resume": ["resume", "continue", "start", "chalo", "चलो", "शुरू", "जारी", "தொடங்கு", "தொடரு", "চলো", "चला", "కొనసాగించు",
               "ચાલો", "ಮುಂದುವರಿಸು", "തുടരൂ", "ਚਲੋ", "ଚାଲ"],
    "repeat": ["repeat", "again", "phir se", "फिर से", "दोबारा", "मीण்டும்", "மீண்டும்", "আবার", "पुन्हा", "మళ్ళీ", "ફરીથી",
               "ಮತ್ತೆ", "വീണ്ടും", "ਦੁਬਾਰਾ", "ପୁଣି"],
}


def parse_command(text: str) -> str:
    """Map a short spoken phrase in any language to one guided-workout command."""
    t = " ".join(text.lower().split())
    if not t:
        return "none"
    for cmd in ("pause", "resume", "repeat", "skip", "done"):   # specific before general
        if any(w in t for w in _COMMAND_WORDS[cmd]):
            return cmd
    data = _structured(
        "A user mid-workout said a short phrase, in any Indian language or English. Which command did "
        "they mean? done: finished this set. skip: next exercise. pause: stop for now. resume: carry "
        "on. repeat: say it again. none: not a command.",
        text[:200],
        {"type": "object", "additionalProperties": False, "required": ["command"],
         "properties": {"command": {"type": "string", "enum": list(COMMANDS)}}},
        "command")
    return data["command"] if data.get("command") in COMMANDS else "none"
