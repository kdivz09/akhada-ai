"""Workout plans and coach scripts with Sarvam 105B."""
from __future__ import annotations

import json
import os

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

_SYSTEM = """You are {name}, a fitness coach in the Akhada AI app.
Personality: {style}

The user gives a workout goal. Reply with ONLY a JSON object:
{{
  "title": "short workout title in {language}",
  "plan": [{{"exercise": "name in {language}", "sets": 3, "reps": "10-12"}}],
  "script": "what you say out loud to the user"
}}

Rules:
- "plan": 3 to 5 exercises that fit the goal, time and equipment.
- "title", exercise names and "script" must be written ONLY in {language},
  whatever your personality. Do not switch to another language.
- "script": fully in character, 250 to 380 characters.
  Mention the workout and motivate the user. Write Indian-language words in
  their native script. You may use the sound tags [LAUGH] or [SIGH] at most
  twice. Do NOT use angle-bracket tags, emojis, markdown or numbers like 3x10.
"""


def _client() -> SarvamAI:
    load_dotenv()
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is not set. Copy .env.example to .env and add your key.")
    return SarvamAI(api_subscription_key=key, timeout=90)


def make_workout(goal: str, coach: Coach, language_code: str = "hi-IN") -> dict:
    """Return {"title", "plan", "script"} written by the coach."""
    language = LANGUAGES.get(language_code)
    if language is None:
        raise ValueError(f"Unsupported language {language_code!r}. Choose from: {', '.join(LANGUAGES)}")

    client = _client()
    messages = [
        {"role": "system", "content": _SYSTEM.format(name=coach.name, style=coach.style, language=language)},
        {"role": "user", "content": goal},
    ]
    # The model occasionally returns malformed or runaway JSON (seen with
    # Tamil) or a placeholder script like "...", so retry with a cooler
    # temperature before giving up.
    last_error: Exception | None = None
    for temperature in (0.8, 0.5, 0.3):
        response = client.chat.completions(
            model=MODEL,
            reasoning_effort="low",
            max_tokens=3000,
            temperature=temperature,
            response_format={"type": "json_object"},
            messages=messages,
        )
        try:
            data = json.loads(response.choices[0].message.content)
            script = data.get("script", "") if isinstance(data, dict) else ""
            # Reject placeholder scripts such as "..." that have nothing to speak.
            if has_speech(script) and len(script) >= 60:
                break
            last_error = ValueError(f"model reply had no usable script: {script[:40]!r}")
        except json.JSONDecodeError as e:
            last_error = e
    else:
        raise RuntimeError(f"Sarvam 105B did not return a valid workout after 3 tries: {last_error}")
    # Angle-bracket tags in the script would clash with the coach's emotion tag.
    data["script"] = data.get("script", "").replace("<", "").replace(">", "").strip()
    data.setdefault("title", goal)
    data.setdefault("plan", [])
    return data
