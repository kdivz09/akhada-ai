"""Workout safety check with Sarvam Prism (Decisions API).

Prism returns calibrated probabilities instead of free text, so the app can
act on a clear number: if a plan looks unsafe for the user's age, level or
injuries, the plan is regenerated with that feedback.
"""
from __future__ import annotations

from .client import get_client

MODEL = "sarvam-prism"
UNSAFE_THRESHOLD = 0.6


def check_plan(profile_text: str, exercises: list[str]) -> dict:
    """Return {"verdict": "safe"|"unsafe", "confidence": float, "unsafe_probability": float}."""
    state = f"{profile_text}\nPlanned exercises: {', '.join(exercises)}."
    response = get_client().decisions.create(
        model=MODEL,
        state=state,
        questions={
            "safety": {
                "type": "choice",
                "instructions": "Is this workout safe for this user, given their age, fitness level and injuries?",
                "criteria": {
                    "safe": "Every exercise suits the user's age, level and injuries",
                    "unsafe": "At least one exercise could strain an injury or is too hard for this user",
                },
            }
        },
    )
    answer = response.answers["safety"]
    unsafe_p = float(answer.probabilities.get("unsafe", 0.0))
    return {
        "verdict": "unsafe" if unsafe_p >= UNSAFE_THRESHOLD else "safe",
        "confidence": round(float(answer.confidence), 3),
        "unsafe_probability": round(unsafe_p, 3),
    }
