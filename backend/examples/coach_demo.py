"""Hear one line from a coach.

Run from the repo root:
    python backend/examples/coach_demo.py dadi
    python backend/examples/coach_demo.py gully
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from akhada.coaches import COACHES, get_coach  # noqa: E402
from akhada.tts import speak  # noqa: E402

LINES = {
    "major": "उठो! दस पुश-अप्स अभी। कोई बहाना नहीं चलेगा!",
    "dadi": "कल जिम नहीं गई? [SIGH] चलो बेटा, आज डबल करते हैं।",
    "hero": "ये सिर्फ़ एक सेट नहीं है। ये मेरी कहानी है!",
    "guru": "गहरी साँस लीजिए। धीरे से छोड़िए।",
    "gully": "और ये दसवीं रेप! क्या शॉट है! [LAUGH] सीधा बाउंड्री के पार!",
}

key = sys.argv[1] if len(sys.argv) > 1 else "dadi"
coach = get_coach(key)
out = Path("output") / f"coach_{key}.wav"
out.parent.mkdir(exist_ok=True)
out.write_bytes(speak(LINES[key], coach, language_code="hi-IN"))
print(f"{coach.emoji} {coach.name} -> {out}")
print("Coaches:", ", ".join(COACHES))
