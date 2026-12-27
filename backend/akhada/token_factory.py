"""Sarvam Token Factory: hosted open models on api.sarvam.ai/v2 (pay per token).

Diet Dost, Gym Lens and Room scan send photos to a Token Factory vision model.
If one model is down, busy or returns broken JSON, the next one is tried, so a
photo still gets an answer.
"""
from __future__ import annotations

import base64
import json
import logging

from .client import get_client

log = logging.getLogger(__name__)

# Vision models on Token Factory, best first (all take text + image, GA status).
VISION_MODELS = ("gemma4", "qwen38-27b", "glm5.3-flash")
IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp")
MAX_IMAGE_BYTES = 7 * 1024 * 1024


def check_image(image: bytes, mime: str) -> None:
    if len(image) > MAX_IMAGE_BYTES:
        raise ValueError("Photo is too large. Please use one under 7 MB.")
    if mime not in IMAGE_TYPES:
        raise ValueError("Please upload a JPG, PNG or WebP photo.")


def vision_json(image: bytes, mime: str, prompt: str, schema: dict, name: str,
                max_tokens: int = 1200, models: tuple[str, ...] = VISION_MODELS) -> dict:
    """Ask a Token Factory vision model about a photo; returns JSON that matches `schema`."""
    check_image(image, mime)
    data_url = f"data:{mime};base64,{base64.b64encode(image).decode()}"
    last: Exception | None = None
    for model in models:
        try:
            response = get_client().chat.completions_v2(
                model=model,
                max_tokens=max_tokens,
                temperature=0.2,
                response_format={"type": "json_schema", "json_schema": {"name": name, "schema": schema, "strict": True}},
                messages=[{"role": "user", "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": data_url, "detail": "high"}},
                ]}],
            )
            data = json.loads(response.choices[0].message.content)
            data["_model"] = model
            return data
        except Exception as e:   # model down, rate limited, or broken JSON: try the next model
            log.warning("Token Factory model %s failed: %s", model, e)
            last = e
    raise RuntimeError(f"No Token Factory vision model could read the photo ({last})")
