"""Gym Lens and Room Scan: photos read by a vision model on Sarvam.

Gym Lens names a gym machine or piece of equipment and explains how to use
it. Room Scan looks at a room, gym or park and lists the equipment there, so
the workout builder can fill itself in.
"""
from __future__ import annotations

import base64
import json

from .client import get_client
from .diet import MAX_IMAGE_BYTES, VISION_MODEL
from .llm import EQUIPMENT_OPTIONS, FOCUS_OPTIONS, LOCATION_OPTIONS

_MACHINE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["is_equipment", "name", "muscles", "focus", "how_to", "mistakes", "beginner_tip", "demo_move"],
    "properties": {
        "is_equipment": {"type": "boolean"},
        "name": {"type": "string"},
        "muscles": {"type": "array", "items": {"type": "string"}},
        "focus": {"type": "string", "enum": FOCUS_OPTIONS},
        "how_to": {"type": "array", "items": {"type": "string"}},
        "mistakes": {"type": "array", "items": {"type": "string"}},
        "beginner_tip": {"type": "string"},
        "demo_move": {"type": "string"},
    },
}

_MACHINE_PROMPT = """You are a friendly gym trainer in India. Look at this photo of gym
equipment or a gym machine (for example leg press, lat pulldown, cable machine,
smith machine, chest press, treadmill, dumbbells, kettlebell, resistance band).
name: its common name. muscles: up to 4 muscles it works. focus: the closest
body area. how_to: 3 to 4 short steps to use it safely. mistakes: 2 common
mistakes. beginner_tip: one sentence. demo_move: the name of the main exercise
done with it (for example "Lat pulldown", "Leg press", "Chest press").
If the photo shows no gym equipment, set is_equipment false and leave the rest
empty (focus "Full body")."""

_SPACE_SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["is_space", "location", "equipment", "space", "notes"],
    "properties": {
        "is_space": {"type": "boolean"},
        "location": {"type": "string", "enum": LOCATION_OPTIONS},
        "equipment": {"type": "array", "items": {"type": "string", "enum": EQUIPMENT_OPTIONS}},
        "space": {"type": "string", "enum": ["small", "medium", "large"]},
        "notes": {"type": "string"},
    },
}

_SPACE_PROMPT = """You help plan a workout from a photo of where the user will exercise.
location: Gym, Home or Park. equipment: only items you can actually see, from the
allowed list (a sofa or bed is not a Chair; a plastic or dining chair is). space:
how much free floor space there is. notes: one short English sentence a planner
should know (for example "small room, low ceiling, avoid jumping" or "open lawn,
good for running"). If the photo is not a place to exercise, set is_space false."""


def _ask(image: bytes, mime: str, prompt: str, schema: dict, name: str) -> dict:
    if len(image) > MAX_IMAGE_BYTES:
        raise ValueError("Photo is too large. Please use one under 7 MB.")
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        raise ValueError("Please upload a JPG, PNG or WebP photo.")
    data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
    response = get_client().chat.completions_v2(
        model=VISION_MODEL,
        max_tokens=1000,
        temperature=0.2,
        response_format={"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
        messages=[{"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data_url, "detail": "high"}},
        ]}],
    )
    return json.loads(response.choices[0].message.content)


def identify_machine(image: bytes, mime: str = "image/jpeg") -> dict:
    data = _ask(image, mime, _MACHINE_PROMPT, _MACHINE_SCHEMA, "gym_machine")
    data["muscles"] = data["muscles"][:4]
    data["how_to"] = data["how_to"][:4]
    data["mistakes"] = data["mistakes"][:2]
    return data


def scan_space(image: bytes, mime: str = "image/jpeg") -> dict:
    data = _ask(image, mime, _SPACE_PROMPT, _SPACE_SCHEMA, "workout_space")
    data["equipment"] = [e for e in dict.fromkeys(data["equipment"]) if e in EQUIPMENT_OPTIONS]
    return data


def explain_machine_text(text: str) -> dict:
    """Gym Lens from words instead of a photo ("lat pulldown", "वो मशीन जिसमें पैरों से धक्का देते हैं")."""
    from .llm import _structured

    prompt = _MACHINE_PROMPT.replace("Look at this photo of gym\nequipment or a gym machine",
                                     "The user names or describes, in any Indian language, Hinglish or\nEnglish, a piece of gym\nequipment or a gym machine")
    prompt = prompt.replace("If the photo shows no gym equipment", "If it is not about gym equipment")
    data = {"is_equipment": False, "name": "", "muscles": [], "focus": "Full body", "how_to": [],
            "mistakes": [], "beginner_tip": "", "demo_move": ""}
    for effort in ("medium", "low", "medium"):   # retry on empty lists or broken JSON
        try:
            data = _structured(prompt, text[:300], _MACHINE_SCHEMA, "gym_machine_text", max_tokens=1500, effort=effort)
        except RuntimeError:
            continue
        if data["how_to"] or not data["is_equipment"]:
            break
    data["is_equipment"] = bool(data["is_equipment"] and data["how_to"])
    data["muscles"] = data["muscles"][:4]
    data["how_to"] = data["how_to"][:4]
    data["mistakes"] = data["mistakes"][:2]
    return data
