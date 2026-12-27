"""One shared Sarvam AI client for every module."""
from __future__ import annotations

import os
from functools import lru_cache

from dotenv import load_dotenv
from sarvamai import SarvamAI

TIMEOUT_S = 90  # Bulbul v4 Pro and vision calls are slower than the 60 s SDK default


@lru_cache(maxsize=1)
def get_client() -> SarvamAI:
    load_dotenv()
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        raise RuntimeError("SARVAM_API_KEY is not set. Copy .env.example to .env and add your key.")
    return SarvamAI(api_subscription_key=key, timeout=TIMEOUT_S)
