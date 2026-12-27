"""Diet Dost: read a photo of a meal with a vision model on Sarvam."""
from __future__ import annotations


from .token_factory import MAX_IMAGE_BYTES, VISION_MODELS, vision_json  # noqa: F401

VISION_MODEL = VISION_MODELS[0]

_SCHEMA = {
    "type": "object",
    "properties": {
        "is_food": {"type": "boolean"},
        "dishes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "portion": {"type": "string"},
                    "calories": {"type": "integer"},
                    "protein_g": {"type": "integer"},
                    "carbs_g": {"type": "integer"},
                    "fat_g": {"type": "integer"},
                },
                "required": ["name", "portion", "calories", "protein_g", "carbs_g", "fat_g"],
            },
        },
        "verdict": {"type": "string"},
    },
    "required": ["is_food", "dishes", "verdict"],
}

_PROMPT = """You are a nutrition assistant who knows Indian food very well.
Identify every dish in this photo (for example dal, roti, rice, sabzi,
paneer, curd, salad, chicken curry) and estimate a realistic Indian home
portion and its calories, protein, carbs and fat.
User's goal: {goal}.
"verdict": one short English sentence on how this meal fits the goal.
If the photo is not food, set is_food to false and return no dishes."""


def analyze_meal(image: bytes, mime: str = "image/jpeg", goal: str = "stay fit") -> dict:
    """Return {"is_food", "dishes": [...], "verdict", "totals": {...}}."""
    data = vision_json(image, mime, _PROMPT.format(goal=goal[:100]), _SCHEMA, "meal", max_tokens=1200)
    data["dishes"] = dishes = [d for d in data.get("dishes") or [] if str(d.get("name", "")).strip()]
    data["is_food"] = bool(data.get("is_food") and dishes)
    data["totals"] = {k: sum(int(d.get(k) or 0) for d in dishes) for k in ("calories", "protein_g", "carbs_g", "fat_g")}
    return data


_TEXT_SCHEMA = {
    "type": "object", "additionalProperties": False,
    "required": ["is_food", "dishes", "verdict"],
    "properties": {
        "is_food": {"type": "boolean"},
        "dishes": {"type": "array", "items": {
            "type": "object", "additionalProperties": False,
            "required": ["name", "portion", "calories", "protein_g", "carbs_g", "fat_g"],
            "properties": {
                "name": {"type": "string"}, "portion": {"type": "string"},
                "calories": {"type": "integer"}, "protein_g": {"type": "integer"},
                "carbs_g": {"type": "integer"}, "fat_g": {"type": "integer"},
            }}},
        "verdict": {"type": "string"},
    },
}


def analyze_meal_text(text: str, goal: str = "stay fit") -> dict:
    """Same result as analyze_meal, from a typed or spoken description ("2 roti, dal, thoda chawal")."""
    from .llm import _structured

    system = ("You are a nutrition assistant who knows Indian food very well. The user describes what "
              "they ate, in any Indian language, Hinglish or English. List every dish or item with an "
              "English name, the portion (use the amount they say, else a realistic Indian home portion) "
              "and its calories, protein, carbs and fat. "
              f"User's goal: {goal[:100]}. verdict: one short English sentence on how this meal fits the "
              "goal. If it is not about food, set is_food false and return no dishes.")
    data = {"is_food": False, "dishes": [], "verdict": ""}
    for effort in ("medium", "low", "medium"):   # Sarvam 105B sometimes returns an empty list or broken JSON
        try:
            data = _structured(system, text[:500], _TEXT_SCHEMA, "meal_text", max_tokens=2000, effort=effort)
        except RuntimeError:
            continue
        # 105B sometimes returns blank dish objects: keep only named dishes with calories
        data["dishes"] = [d for d in data.get("dishes") or [] if str(d.get("name", "")).strip() and int(d.get("calories") or 0) > 0]
        if data["dishes"] or not data["is_food"]:
            break
    dishes = data.get("dishes") or []
    data["is_food"] = bool(data["is_food"] and dishes)
    data["totals"] = {k: sum(int(d.get(k) or 0) for d in dishes) for k in ("calories", "protein_g", "carbs_g", "fat_g")}
    return data
