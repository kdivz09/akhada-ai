r"""Bulbul v4 Pro quickstart (from Sarvam docs).

Put your key in .env at the repo root:  SARVAM_API_KEY=your-key
Run from the repo root:  python backend/examples/bulbul_pro_demo.py
"""
import os

from dotenv import load_dotenv
from sarvamai import SarvamAI
from sarvamai.play import save

load_dotenv()  # searches upward from this script and finds the repo-root .env

client = SarvamAI(
    api_subscription_key=os.environ["SARVAM_API_KEY"],
    timeout=90,  # Pro needs more than the 60 s SDK default
)

try:
    response = client.text_to_speech.convert(
        text="<sad>You came back! [LAUGH] I knew you would.",
        language_code="en-IN",
        model="bulbul:v4-pro",
        speaker="aparna_en_companion",
    )
    save(response, "output.wav")
    print("Saved output.wav")
    print("request_id:", getattr(response, "request_id", None))
    print("warnings:", getattr(response, "warnings", None))
except Exception as e:
    # 403 = bad key, 422 = Pro not enabled on account, 400 = bad input
    print("Error:", e)
