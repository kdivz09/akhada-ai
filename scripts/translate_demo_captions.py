"""Translate the walkthrough captions (demo.js CAPS) into every app language with Sarvam Mayura.

    python scripts/translate_demo_captions.py   ->  frontend/app/demo/captions.json
"""
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from dotenv import load_dotenv  # noqa: E402
load_dotenv(ROOT / ".env")
from akhada.language import translate  # noqa: E402

LANGS = ["hi-IN", "ta-IN", "bn-IN", "mr-IN", "te-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN"]
src = (ROOT / "frontend/app/demo.js").read_text(encoding="utf-8")
block = src.split("const CAPS = {", 1)[1].split("};", 1)[0]
caps = dict(re.findall(r'(\w+): "([^"]+)"', block))
out = {"en-IN": caps}
for lang in LANGS:
    texts = []
    for t in caps.values():            # one at a time: stay under the rate limit
        for attempt in range(6):
            try:
                texts.append(translate(t, lang, "en-IN")); break
            except Exception as e:     # 429: wait and retry
                if attempt == 5: texts.append(t); print("  kept English:", t, type(e).__name__)
                else: time.sleep(2 + attempt * 2)
        time.sleep(0.3)
    out[lang] = dict(zip(caps, texts))
    print(lang, out[lang]["c1"])
(ROOT / "frontend/app/demo").mkdir(exist_ok=True)
(ROOT / "frontend/app/demo/captions.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
