"""Translate the 3D coach's form tips (frontend/app/coach-tips.json) into every app language with Mayura.

    python scripts/translate_coach_tips.py   ->  frontend/app/coach-tips-i18n.json  ({language: {tip id: text}})
"""
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from dotenv import load_dotenv  # noqa: E402
load_dotenv(ROOT / ".env")
from akhada.language import translate  # noqa: E402

LANGS = ["hi-IN", "ta-IN", "bn-IN", "mr-IN", "te-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN"]
tips = json.loads((ROOT / "frontend/app/coach-tips.json").read_text(encoding="utf-8"))
lines = {}
for move, t in tips.items():
    if move.startswith("_"):
        continue
    for tip in t.get("tips", []):
        lines[tip["id"]] = tip["text"]
    if t.get("mistake"):
        lines[t["mistake"]["id"] + ".title"] = t["mistake"]["title"]
        lines[t["mistake"]["id"] + ".fix"] = t["mistake"]["fix"]
    for g in t.get("gentler", []):
        lines[f"{move}.gentle"] = g["note"]

out_path = ROOT / "frontend/app/coach-tips-i18n.json"
out = json.loads(out_path.read_text(encoding="utf-8")) if out_path.exists() else {}
for lang in LANGS:
    done = out.setdefault(lang, {})
    for tid, en in lines.items():
        if tid in done:
            continue
        for attempt in range(6):
            try:
                done[tid] = translate(en, lang, "en-IN"); break
            except Exception as e:          # 429: wait and retry
                if attempt == 5: print("  kept English:", tid, type(e).__name__)
                else: time.sleep(2 + attempt * 2)
        time.sleep(0.3)
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(lang, len(done))
