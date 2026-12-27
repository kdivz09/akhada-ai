"""Hear Akhada AI's coach in every language Bulbul v4 Pro speaks.

Run from the repo root:
    python backend/examples/languages_demo.py            # all languages
    python backend/examples/languages_demo.py ta-IN      # just one

Clips are saved to output/lang_<code>.wav.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from akhada.coaches import get_coach  # noqa: E402
from akhada.tts import speak  # noqa: E402

coach = get_coach("gully")
out = Path("output")
out.mkdir(exist_ok=True)


def say(language_code: str, line: str) -> None:
    path = out / f"lang_{language_code}.wav"
    path.write_bytes(speak(line, coach, language_code=language_code))
    print(f"{language_code}: {path}")


DEMOS = {
    "hi-IN": lambda: say("hi-IN", "और ये दसवीं रेप! क्या शॉट है! सीधा बाउंड्री के पार!"),
    "bn-IN": lambda: say("bn-IN", "আর এটা দশম রেপ! কী শট! সোজা বাউন্ডারির বাইরে!"),
    "ta-IN": lambda: say("ta-IN", "இது பத்தாவது ரெப்! என்ன ஷாட்! நேராக பவுண்டரிக்கு வெளியே!"),
    "te-IN": lambda: say("te-IN", "ఇది పదో రెప్! ఏం షాట్! నేరుగా బౌండరీ దాటింది!"),
    "mr-IN": lambda: say("mr-IN", "आणि हा दहावा रेप! काय शॉट आहे! थेट सीमारेषेपार!"),
    "gu-IN": lambda: say("gu-IN", "અને આ દસમો રેપ! શું શોટ છે! સીધો બાઉન્ડ્રીની પાર!"),
    "kn-IN": lambda: say("kn-IN", "ಇದು ಹತ್ತನೇ ರೆಪ್! ಎಂಥಾ ಶಾಟ್! ನೇರವಾಗಿ ಬೌಂಡರಿ ಆಚೆಗೆ!"),
    "ml-IN": lambda: say("ml-IN", "ഇത് പത്താമത്തെ റെപ്പ്! എന്തൊരു ഷോട്ട്! നേരെ ബൗണ്ടറിക്ക് പുറത്ത്!"),
    "pa-IN": lambda: say("pa-IN", "ਅਤੇ ਇਹ ਦਸਵਾਂ ਰੈਪ! ਕੀ ਸ਼ਾਟ ਹੈ! ਸਿੱਧਾ ਬਾਊਂਡਰੀ ਤੋਂ ਪਾਰ!"),
    "od-IN": lambda: say("od-IN", "ଆଉ ଏହା ଦଶମ ରେପ୍! କି ସଟ୍! ସିଧା ବାଉଣ୍ଡାରି ବାହାରେ!"),
    "en-IN": lambda: say("en-IN", "And that is the tenth rep! What a shot! Straight over the boundary!"),
}

if __name__ == "__main__":
    wanted = sys.argv[1:] or list(DEMOS)
    for code in wanted:
        DEMOS[code]()
