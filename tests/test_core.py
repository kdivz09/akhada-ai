"""Offline tests: no Sarvam API key or network needed.

Run from the repo root:  pytest -q
"""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT))

from akhada.coaches import COACHES, EMOTIONS, VOICES, custom_coach, get_coach  # noqa: E402
from akhada.language import to_native_script  # noqa: E402
from akhada.llm import (LANGUAGES, Profile, WorkoutSpec, _history_lines, _n_exercises,  # noqa: E402
                        _user_message, _valid, profile_text)
from akhada.tts import MAX_CHARS, chunk_text, has_speech  # noqa: E402


# ---------- text chunking for Bulbul (500-char limit) ----------

def test_short_text_is_one_chunk_with_emotion_tag():
    assert chunk_text("Go go go!", "shout") == ["<shout>Go go go!"]


def test_long_text_splits_under_limit_and_keeps_tag():
    text = "यह एक वाक्य है। " * 80
    chunks = chunk_text(text, "happy")
    assert len(chunks) > 1
    assert all(len(c) <= MAX_CHARS for c in chunks)
    assert all(c.startswith("<happy>") for c in chunks)


def test_one_huge_sentence_is_hard_split():
    chunks = chunk_text("word " * 300, "sad")
    assert all(len(c) <= MAX_CHARS for c in chunks)


def test_tag_only_pieces_are_never_sent_alone():
    assert chunk_text("[LAUGH]", "happy") == []
    assert chunk_text("Well done! [SIGH]", "sad") == ["<sad>Well done! [SIGH]"]


@pytest.mark.parametrize("text,expected", [
    ("<happy>[LAUGH] [SIGH]", False),
    ("...", False),
    ("", False),
    ("<happy>வணக்கம்", True),
    ("Push!", True),
])
def test_has_speech(text, expected):
    assert has_speech(text) is expected


# ---------- transliteration guard ----------

def test_native_script_untouched_without_latin_letters():
    # No Latin letters means no API call is needed.
    line = "आज छाती का दिन है। [LAUGH]"
    assert to_native_script(line, "hi-IN") == line


def test_english_is_never_transliterated():
    line = "Chest day today!"
    assert to_native_script(line, "en-IN") == line


# ---------- coaches ----------

def test_presets_use_known_voices_and_emotions():
    for c in COACHES.values():
        assert c.default_emotion in EMOTIONS
        assert 0.5 <= c.pace <= 2.0


def test_custom_coach_clamps_and_validates():
    c = custom_coach("Uncle", "Strict cricket uncle", "advait_hi_character", "shout", pace=9)
    assert c.pace == 2.0 and c.key == "custom"
    with pytest.raises(ValueError):
        custom_coach("x", "y", "not_a_voice", "happy")
    with pytest.raises(ValueError):
        custom_coach("x", "y", next(iter(VOICES)), "lust")
    with pytest.raises(ValueError):
        get_coach("nobody")


# ---------- prompt building ----------

def test_eleven_languages():
    assert len(LANGUAGES) == 11
    assert {"hi-IN", "ta-IN", "bn-IN", "te-IN", "mr-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN", "od-IN", "en-IN"} == set(LANGUAGES)


@pytest.mark.parametrize("minutes,n", [(10, "3"), (20, "4"), (30, "5"), (45, "6")])
def test_exercise_count_scales_with_time(minutes, n):
    assert _n_exercises(minutes) == n


def test_user_message_includes_profile_injuries_and_history():
    msg = _user_message(
        Profile(name="Riya", age=21, level="beginner", injuries="weak knee"),
        WorkoutSpec(duration_min=15, focus="Legs", location="Home"),
        history=[{"date": "2026-12-26", "title": "Leg day", "completed": False, "journal": "knees hurt"}],
    )
    assert "Riya" in msg and "weak knee" in msg and "15 minutes" in msg
    assert "NOT finished" in msg and "knees hurt" in msg


def test_parent_message_skips_history_and_speaks_to_parent():
    msg = _user_message(Profile(name="Lakshmi", age=60), WorkoutSpec(), history=[{"title": "x"}], for_parent=True)
    assert "my parent" in msg and "recent workouts" not in msg


def test_first_session_is_welcomed():
    assert "first session" in _history_lines([])[0]


def test_profile_text_for_safety_check():
    assert "arthritis" in profile_text(Profile(age=64, injuries="arthritis"))


# ---------- LLM reply validation ----------

def test_valid_quick_and_guided_replies():
    assert _valid({"script": "चलो बेटा, आज बीस मिनट का वर्कआउट करते हैं, हिम्मत रखो और पूरा करो!"}, "quick") is None
    assert _valid({"script": "..."}, "quick") is not None
    good = {"intro": "Welcome!", "outro": "Well done!", "exercises": [{"cue": "Do ten squats."}]}
    assert _valid(good, "guided") is None
    assert _valid({**good, "exercises": []}, "guided") is not None
    assert _valid({**good, "intro": "[LAUGH]"}, "guided") is not None


def test_document_ai_tables_become_plain_rows():
    from backend.akhada.report import _block_text
    html = "<table><tr><td>Haemoglobin</td><td>10.2</td></tr><tr><td>BP</td><td>&lt;120/80</td></tr></table>"
    assert _block_text(html).splitlines() == ["Haemoglobin | 10.2", "BP | <120/80"]


def test_health_report_rules_reach_the_planner_and_safety_check():
    from backend.akhada.llm import Profile, WorkoutSpec, _user_message, profile_text
    p = Profile(name="A", age=58, injuries="", health="high BP: no heavy lifting")
    assert "high BP: no heavy lifting" in profile_text(p)
    assert "high BP: no heavy lifting" in _user_message(p, WorkoutSpec(), [], False)


def test_unsupported_report_type_is_rejected():
    from backend.akhada.report import read_document
    import pytest
    with pytest.raises(ValueError):
        read_document(b"hello", "text/plain")


def test_room_scan_keeps_only_known_equipment(monkeypatch):
    import akhada.lens as lens
    monkeypatch.setattr(lens, "_ask", lambda *a: {"is_space": True, "location": "Home", "space": "small",
                                                  "notes": "", "equipment": ["Chair", "Sofa", "Chair", "Yoga mat"]})
    assert lens.scan_space(b"x", "image/png")["equipment"] == ["Chair", "Yoga mat"]


def test_vision_rejects_unsupported_images():
    from akhada.lens import identify_machine
    with pytest.raises(ValueError):
        identify_machine(b"x", "image/gif")


def test_gym_words_stay_latin_for_the_pronunciation_dictionary():
    # only kept words are Latin here, so no transliterate call is needed
    line = "आज HIIT है, फिर AMRAP [LAUGH]"
    assert to_native_script(line, "hi-IN") == line


def test_pronunciation_dictionary_covers_tricky_gym_words():
    from akhada.pronunciation import GYM_WORDS, KEEP_LATIN
    assert {"HIIT", "AMRAP", "RDL"} <= set(GYM_WORDS["en-IN"]) and "HIIT" in KEEP_LATIN["hi-IN"]
    assert all(len(words) <= 100 for words in GYM_WORDS.values())   # API limit per dictionary


def test_own_voice_coach_needs_a_recording():
    with pytest.raises(ValueError):
        custom_coach("Me", "myself, cheering me on", "my_voice", "happy")
    c = custom_coach("Me", "myself, cheering me on", "my_voice", "happy", voice_clip=b"x" * 5000)
    assert c.voice_clip and c.speaker == "my_voice"
    assert custom_coach("A", "a calm coach", "simran_hi_news", "happy", voice_clip=b"x" * 5000).voice_clip is None


def test_own_voice_lines_drop_bulbul_tags(monkeypatch):
    import io, wave
    import akhada.tts as tts
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050); w.writeframes(b"\0\0" * 100)
    sent = []

    class Clone:
        def convert(self, **kw):
            sent.append(kw["text"])
            return type("R", (), {"audio_b64": None, "audio": buf.getvalue()})()

    monkeypatch.setattr(tts, "get_client", lambda: type("C", (), {"voice_cloning": Clone()})())
    c = custom_coach("Me", "myself", "my_voice", "happy", voice_clip=b"x" * 5000)
    assert tts.speak("<happy> Let's go! [LAUGH] Ten squats.", c, "en-IN").startswith(b"RIFF")
    assert sent and all("[" not in t and "<" not in t for t in sent)


@pytest.mark.parametrize("phrase,command", [
    ("हो गया", "done"), ("ஆச்சு", "done"), ("next", "skip"), ("अगला", "skip"),
    ("ruko", "pause"), ("चलो", "resume"), ("फिर से", "repeat"), ("again please", "repeat"),
])
def test_hands_free_keywords_need_no_model_call(phrase, command):
    from akhada.llm import parse_command
    assert parse_command(phrase) == command


def test_empty_phrase_is_no_command():
    from akhada.llm import parse_command
    assert parse_command("   ") == "none"


def test_token_factory_falls_back_to_next_vision_model(monkeypatch):
    from akhada import token_factory

    tried = []

    class Msg:
        content = '{"is_food": true}'

    class Completions:
        def completions_v2(self, model, **kw):
            tried.append(model)
            if model == "gemma4":
                raise RuntimeError("model busy")
            return type("R", (), {"choices": [type("C", (), {"message": Msg})]})

    monkeypatch.setattr(token_factory, "get_client", lambda: type("Cl", (), {"chat": Completions()})())
    out = token_factory.vision_json(b"\xff\xd8x", "image/jpeg", "p", {}, "meal")
    assert tried == ["gemma4", "qwen38-27b"] and out["_model"] == "qwen38-27b" and out["is_food"]


def test_typed_meal_drops_blank_dishes(monkeypatch):
    from akhada import diet, llm

    replies = iter([
        {"is_food": True, "verdict": "", "dishes": [{"name": "", "portion": "", "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0}] * 5},
        {"is_food": True, "verdict": "ok", "dishes": [{"name": "Roti", "portion": "2", "calories": 200, "protein_g": 6, "carbs_g": 40, "fat_g": 2}]},
    ])
    monkeypatch.setattr(llm, "_structured", lambda *a, **k: next(replies))
    m = diet.analyze_meal_text("2 roti")
    assert m["is_food"] and [d["name"] for d in m["dishes"]] == ["Roti"] and m["totals"]["calories"] == 200


def test_chai_break_air_and_comeback_reach_the_planner():
    from akhada.llm import Profile, WorkoutSpec, _user_message

    msg = _user_message(Profile(), WorkoutSpec(duration_min=3, location="Office", outside="US AQI 212 (unhealthy).",
                                               comeback_days=4), [])
    assert "CHAI-BREAK" in msg and "office" in msg and "AQI 212" in msg and "4 days off" in msg
    parent = _user_message(Profile(), WorkoutSpec(comeback_days=4), [], for_parent=True)
    assert "days off" not in parent   # the comeback line is only for the user


def test_week_stats_counts_only_the_last_7_days():
    from akhada.llm import week_stats

    h = [{"date": "2026-12-20", "completed": True, "duration_min": 30},   # 8 days ago: left out
         {"date": "2026-12-22", "completed": True, "duration_min": 20},
         {"date": "2026-12-27", "completed": True, "duration_min": 3},
         {"date": "2026-12-27", "completed": True, "duration_min": 10},
         {"date": "2026-12-28", "completed": False, "duration_min": 20},
         {"date": "bad", "completed": True, "duration_min": 99}]
    assert week_stats(h, "2026-12-28") == {"workouts": 3, "minutes": 33, "days": 2, "skipped": 1}


def test_fasting_days_reach_the_planner():
    from akhada.llm import Profile, WorkoutSpec, _user_message

    vrat = _user_message(Profile(), WorkoutSpec(fasting="vrat"), [])
    assert "vrat" in vrat and "no HIIT" in vrat
    day = _user_message(Profile(), WorkoutSpec(fasting="roza", local_hour=14), [])
    night = _user_message(Profile(), WorkoutSpec(fasting="roza", local_hour=21), [])
    assert "no water" in day and "during the fast" in day and "after sunset" in night
