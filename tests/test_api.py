"""API tests that never reach Sarvam: routes, static files and input validation."""
import sys
import warnings
from pathlib import Path

from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
warnings.filterwarnings("ignore", category=DeprecationWarning)

from backend.app import app  # noqa: E402

client = TestClient(app)


def test_pages_and_static_files():
    for path in ("/", "/static/app.js", "/static/style.css", "/api/health"):
        assert client.get(path).status_code == 200, path


def test_options_lists_coaches_languages_and_voices():
    d = client.get("/api/options").json()
    assert {c["key"] for c in d["coaches"]} == {"major", "dadi", "hero", "guru", "gully"}
    assert len(d["languages"]) == 11
    assert len(d["voices"]) >= 10


def test_bad_custom_voice_is_rejected_before_any_api_call():
    r = client.post("/api/coach", json={"custom_coach": {"name": "x", "personality": "hello there", "speaker": "bad", "emotion": "happy"}})
    assert r.status_code == 400
    assert "Unknown voice" in r.json()["detail"]


def test_unknown_language_is_rejected():
    r = client.post("/api/coach", json={"language": "xx-IN"})
    assert r.status_code == 400


def test_input_limits_are_enforced():
    assert client.post("/api/coach", json={"intensity": 9}).status_code == 422
    assert client.post("/api/coach", json={"workout": {"duration_min": 500}}).status_code == 422
    assert client.post("/api/coach", json={"profile": {"age": 5}}).status_code == 422


def test_empty_uploads_are_rejected():
    r = client.post("/api/voice/goal", files={"audio": ("a.webm", b"", "audio/webm")})
    assert r.status_code == 400
    r = client.post("/api/diet", files={"photo": ("a.jpg", b"", "image/jpeg")})
    assert r.status_code == 400


def test_every_preset_coach_has_a_tagline():
    d = client.get("/api/options").json()
    assert all(c["tagline"] for c in d["coaches"])


def test_preview_needs_a_known_coach_or_a_speaker():
    assert client.post("/api/preview", json={"coach": "nobody"}).status_code == 400
    assert client.post("/api/preview", json={}).status_code == 400


def test_preset_coach_preview_is_cached(monkeypatch):
    import backend.app as appmod
    calls = []
    monkeypatch.setattr(appmod, "speak", lambda *a, **k: calls.append(1) or b"RIFF")
    appmod._preview_cache.clear()
    for _ in range(2):
        r = client.post("/api/preview", json={"coach": "guru", "language": "ta-IN"})
        assert r.status_code == 200
    assert len(calls) == 1
    assert r.json()["cached"] is True


def test_empty_report_upload_is_rejected():
    r = client.post("/api/report", files={"file": ("r.png", b"", "image/png")})
    assert r.status_code == 400


def test_empty_photo_is_rejected_by_lens_and_scan():
    for path in ("/api/lens", "/api/scan"):
        r = client.post(path, files={"photo": ("p.png", b"", "image/png")})
        assert r.status_code == 400, path


def test_spotter_cues_are_made_once_per_voice_and_language(monkeypatch):
    import backend.app as appmod
    calls = []
    monkeypatch.setattr(appmod, "speak", lambda *a, **k: calls.append(1) or b"RIFF")
    monkeypatch.setattr(appmod, "translate", lambda text, *a, **k: text)
    appmod._cue_cache.clear()
    for _ in range(2):
        r = client.post("/api/cues", json={"language": "hi-IN", "coach": "major"})
        assert r.status_code == 200
    assert set(r.json()["cues"]) == set(appmod.SPOTTER_CUES)
    assert len(calls) == len(appmod.SPOTTER_CUES)   # second call came from the cache
    assert client.post("/api/cues", json={"language": "xx-IN"}).status_code == 400


def test_describe_endpoints_validate_input():
    for path in ("/api/diet/text", "/api/lens/text"):
        assert client.post(path, json={"text": "x"}).status_code == 422, path            # too short
        assert client.post(path, json={"text": "leg press", "language": "xx-IN"}).status_code == 400, path
    r = client.post("/api/voice/text", files={"audio": ("a.webm", b"", "audio/webm")})
    assert r.status_code == 400


def test_week_report_and_new_workout_fields_validate():
    assert client.post("/api/week", json={"today": "28-12-2026"}).status_code == 422
    assert client.post("/api/week", json={"today": "2026-12-28", "language": "xx-IN"}).status_code == 400
    bad = {"workout": {"duration_min": 2}}
    assert client.post("/api/coach", json=bad).status_code == 422          # 3 minutes is the shortest
    assert client.post("/api/coach", json={"workout": {"outside": "x" * 201}}).status_code == 422


def test_voice_only_lines_are_a_fixed_list():
    assert client.post("/api/say", json={"line": "anything I want"}).status_code == 422
    assert client.post("/api/say", json={"line": "hello", "relation": "Boss"}).status_code == 400
    assert client.post("/api/say", json={"line": "hello", "language": "xx-IN"}).status_code == 400
    assert client.post("/api/coach", json={"workout": {"fasting": "keto"}}).status_code == 422


def test_coach_tips_only_speak_lines_from_the_tips_file(monkeypatch):
    import json
    import backend.app as appmod
    calls = []
    monkeypatch.setattr(appmod, "speak", lambda *a, **k: calls.append(1) or b"RIFF")
    monkeypatch.setattr(appmod, "translate", lambda text, *a, **k: "T:" + text)
    tips = json.loads((ROOT / "frontend" / "app" / "coach-tips.json").read_text(encoding="utf-8"))
    for move, t in tips.items():
        if move.startswith("_"):
            continue
        assert all(len(x["text"].split()) <= 8 for x in t["tips"]), move   # bubbles stay short
        assert t.get("mistake"), move                                      # every move has a ✓/✗ comparison
    assert client.post("/api/tip", json={"tip": "say anything at all"}).status_code == 404
    assert client.post("/api/tip", json={"tip": "squat.hips", "language": "xx-IN"}).status_code == 400
    first = client.post("/api/tip", json={"tip": "squat.hips", "language": "hi-IN", "coach": "dadi"}).json()
    assert first["text"] == "T:Push your hips back first" and first["audio_wav_base64"] and not first["cached"]
    again = client.post("/api/tip", json={"tip": "squat.hips", "language": "hi-IN", "coach": "dadi"}).json()
    assert again["cached"] and len(calls) == 1
    en = client.post("/api/tip", json={"tip": "curl.mistake.title", "language": "en-IN", "coach": "major"}).json()
    assert en["text"] == "Swinging and leaning back"
