"""Record the walkthrough's API answers once, from the real Sarvam setup.

Runs the real app (served on --base, with SARVAM_API_KEY in .env) with ?demo=record, drives the same
walkthrough the judges see, and saves every API answer to frontend/app/demo/fixtures-<lang>.json.
Voice clips are re-encoded to 32 kbps MP3 to keep the files small.

    python scripts/record_demo_fixtures.py --base http://127.0.0.1:8012 --voice demo/v3/myvoice.wav

The own-voice clip is the project owner's recording, used with consent; it is not written to the repo.
"""
import argparse
import base64
import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
OUT = ROOT / "frontend" / "app" / "demo"
FFMPEG = "C:/ffmpeg/ffmpeg.exe"

INPUTS = {   # what the "microphone" hears during the recording run, spoken by Bulbul
    "goal": "आज लेग डे करना है, पंद्रह मिनट, घर पे, कोई इक्विपमेंट नहीं।",
    "set": "बारह रेप्स किए, दस किलो, अच्छा लगा।",
    "feel": "मैं ठीक हूँ, थोड़ा घुटने में दर्द है।",
}

REPORT_HTML = """<html><body style="font-family:Arial;width:760px;padding:30px;background:#fff">
<h2>City Diagnostics Lab</h2><p>Patient: Riya S. &nbsp; Age: 24 &nbsp; Date: 20 Dec 2026</p>
<table border="1" cellpadding="8" style="border-collapse:collapse;width:100%">
<tr><th>Test</th><th>Result</th><th>Reference range</th></tr>
<tr><td>Haemoglobin</td><td>10.9 g/dL</td><td>12.0 - 15.5</td></tr>
<tr><td>Vitamin D (25-OH)</td><td>14 ng/mL</td><td>30 - 100</td></tr>
<tr><td>Fasting blood sugar</td><td>92 mg/dL</td><td>70 - 100</td></tr>
<tr><td>TSH</td><td>2.1 mIU/L</td><td>0.4 - 4.0</td></tr>
<tr><td>Blood pressure</td><td>118/76 mmHg</td><td>below 120/80</td></tr></table>
<p>Remarks: mild anaemia and low vitamin D. Doctor advises iron-rich diet and supplements.</p></body></html>"""


def b64file(p: Path) -> str:
    return base64.b64encode(p.read_bytes()).decode()


def to_mp3_b64(wav_b64: str) -> str:
    with tempfile.TemporaryDirectory() as d:
        src, dst = Path(d) / "a.wav", Path(d) / "a.mp3"
        src.write_bytes(base64.b64decode(wav_b64))
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(src), "-ac", "1", "-b:a", "32k", str(dst)], check=True)
        return b64file(dst)


def shrink(node):
    """Re-encode every voice clip in an API answer to MP3."""
    if isinstance(node, dict):
        return {k: (to_mp3_b64(v) if k == "audio_wav_base64" and isinstance(v, str) and len(v) > 200 else shrink(v)) for k, v in node.items()}
    if isinstance(node, list):
        return [shrink(x) for x in node]
    return node


def make_inputs(voice: Path, shots: Path) -> dict:
    from akhada.coaches import get_coach
    from akhada.tts import speak
    coach = get_coach("dadi")
    inputs = {k: base64.b64encode(speak(t, coach, "hi-IN")).decode() for k, t in INPUTS.items()}
    inputs["myvoice"] = b64file(voice)
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        pg = b.new_page(viewport={"width": 820, "height": 560})
        pg.set_content(REPORT_HTML)
        png = shots / "report.png"
        pg.screenshot(path=str(png))
        b.close()
    inputs["report"] = b64file(png)
    return inputs


def record(base: str, lang: str, inputs: dict) -> dict:
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome", args=["--autoplay-policy=no-user-gesture-required"])
        ctx = b.new_context(viewport={"width": 402, "height": 874})
        pg = ctx.new_page()
        pg.on("console", lambda m: m.type in ("warning", "error") and print("  [page]", m.text[:160]))
        pg.add_init_script("window.__demoInputs = " + json.dumps(inputs) + "; localStorage.setItem('akhada:theme','light');")
        pg.goto(f"{base}/?demo=record&frame=0")
        pg.wait_for_function("window.AkhadaDemo && window.startApp", timeout=30000)
        pg.evaluate(f"AkhadaDemo.start({{ language: '{lang}' }})")
        pg.wait_for_function("window.__demoDone === true", timeout=15 * 60 * 1000, polling=1000)
        data = pg.evaluate("AkhadaDemo._capture()")
        b.close()
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8012")
    ap.add_argument("--voice", type=Path, required=True)
    ap.add_argument("--langs", default="hi-IN,en-IN,ta-IN")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        inputs = make_inputs(a.voice, Path(tmp))
    for lang in a.langs.split(","):
        print("recording", lang)
        data = record(a.base, lang, inputs)
        fx = {ch: [dict(x, body=shrink(x["body"])) for x in items] for ch, items in data.items()}
        # the own-voice card shows the cloned preview, never the raw recording
        clone = next((x["body"]["audio_wav_base64"] for x in fx.get("2", []) if x["key"] == "/api/preview"), None)
        clones = [x for x in fx.get("2", []) if x["key"] == "/api/preview"]
        if clones:
            fx["myvoice"] = clones[-1]["body"]["audio_wav_base64"]
        elif clone:
            fx["myvoice"] = clone
        path = OUT / f"fixtures-{lang}.json"
        path.write_text(json.dumps(fx, ensure_ascii=False), encoding="utf-8")
        print(" ", path.name, f"{path.stat().st_size // 1024} KB", {k: len(v) for k, v in fx.items() if isinstance(v, list)})


if __name__ == "__main__":
    main()
