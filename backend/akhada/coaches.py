"""Coach personalities.

Each coach pairs a Bulbul v4 Pro voice with a speaking style. The `style` text
is meant for the LLM system prompt that writes the coach's lines; the
`default_emotion` is the Bulbul emotion tag the coach falls back to.
"""
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Coach:
    key: str
    name: str
    emoji: str
    speaker: str          # Bulbul v4 Pro voice
    default_emotion: str  # one of Bulbul's emotion tags, without brackets
    pace: float           # 0.5 to 2.0
    style: str            # personality brief for the LLM
    tagline: str = ""     # one line shown on the coach card
    # "My own voice": the user's recorded clip, sent to Sarvam voice cloning with
    # every line. Kept only in the user's browser, never saved on the server.
    voice_clip: bytes | None = field(default=None, repr=False, compare=False)
    voice_clip_mime: str = "audio/webm"


COACHES: dict[str, Coach] = {
    "major": Coach(
        key="major",
        name="Army Major",
        emoji="🪖",
        speaker="shubh_hi_ads",
        default_emotion="shout",
        pace=1.15,
        style="A strict army drill instructor. Short, loud commands. "
              "Never accepts excuses. Counts reps out loud.",
        tagline="Loud, strict, no excuses. Counts every rep.",
    ),
    "dadi": Coach(
        key="dadi",
        name="Worried Dadi",
        emoji="👵",
        speaker="aparna_en_companion",
        default_emotion="sad",
        pace=0.95,
        style="A loving Indian grandmother who worries you are too thin. "
              "Guilt-trips gently when you skip, sighs a lot, calls you beta.",
        tagline="Loving, worried, a little guilt-trippy. Calls you beta.",
    ),
    "hero": Coach(
        key="hero",
        name="Bollywood Hero",
        emoji="🎬",
        speaker="shubh_hi_ads",
        default_emotion="happy",
        pace=1.05,
        style="A dramatic Bollywood hero. Filmy one-liners, treats every set "
              "like a climax scene.",
        tagline="Filmy one-liners. Every set is a climax scene.",
    ),
    "guru": Coach(
        key="guru",
        name="Yoga Guru",
        emoji="🧘",
        speaker="simran_hi_news",
        default_emotion="whisper",
        pace=0.8,
        style="A calm yoga teacher. Slow breathing cues, soft encouragement.",
        tagline="Calm and slow. Breathing cues, soft voice.",
    ),
    "gully": Coach(
        key="gully",
        name="Gully Commentator",
        emoji="🏏",
        speaker="ratan_hi_sports",
        default_emotion="happy",
        pace=1.2,
        style="An excited cricket commentator narrating the workout like a "
              "match. Every rep is a boundary, every PR is a six.",
        tagline="Cricket commentary. Every rep is a boundary.",
    ),
}


# Bulbul v4 Pro voices offered in the custom-coach builder. A curated subset
# of the voices the API accepts for bulbul:v4-pro.
VOICES: dict[str, str] = {
    "ratan_hi_sports": "Ratan · sports commentator (M)",
    "ashwin_en_sports_energetic": "Ashwin · energetic sports (M)",
    "shubh_hi_ads": "Shubh · bold announcer (M)",
    "aryaman_hi_ads": "Aryaman · punchy ads (M)",
    "advait_hi_character": "Advait · character voice (M)",
    "ashok_hi_character": "Ashok · character voice (M)",
    "shubh_hi_stories_dramatic": "Shubh · dramatic storyteller (M)",
    "mukul_hi_suspense": "Mukul · suspense (M)",
    "aparna_en_companion": "Aparna · friendly companion (F)",
    "roopa_hi_companion": "Roopa · warm companion (F)",
    "simran_hi_social_energetic": "Simran · energetic (F)",
    "ritu_hi_social_lively": "Ritu · lively (F)",
    "simran_hi_news": "Simran · calm news (F)",
    "simran_en_therapist": "Simran · soothing therapist (F)",
    "chhavi_hi_kids": "Chhavi · playful (F)",
    "gokul_ta_narration": "Gokul · Tamil narrator (M)",
    "kavitha_te_conversation": "Kavitha · Telugu (F)",
    "roopa_bn_conversational": "Roopa · Bengali (F)",
    "soham_mr_narration": "Soham · Marathi narrator (M)",
}

# Bulbul v4 Pro emotion tags offered to users.
EMOTIONS = ("happy", "sad", "angry", "fear", "confused", "whisper", "shout")


MY_VOICE = "my_voice"   # speaker id for a coach that talks in the user's own cloned voice
CLIP_TYPES = ("audio/webm", "audio/ogg", "audio/mp4", "audio/wav", "audio/mpeg")


def custom_coach(name: str, personality: str, speaker: str, emotion: str,
                 pace: float = 1.0, emoji: str = "⭐",
                 voice_clip: bytes | None = None, voice_clip_mime: str = "audio/webm") -> Coach:
    """Build a coach from the user's own description."""
    if speaker == MY_VOICE:
        if not voice_clip or len(voice_clip) < 4000:
            raise ValueError("Record at least 10 seconds of your voice first.")
        if voice_clip_mime not in CLIP_TYPES:
            raise ValueError("Unsupported voice recording format.")
    elif speaker not in VOICES:
        raise ValueError(f"Unknown voice {speaker!r}.")
    if emotion not in EMOTIONS:
        raise ValueError(f"Unknown emotion {emotion!r}. Choose from: {', '.join(EMOTIONS)}")
    return Coach(
        key="custom",
        name=name.strip()[:40] or "My Coach",
        emoji=(emoji or "⭐")[:8],
        speaker=speaker,
        default_emotion=emotion,
        pace=min(max(pace, 0.5), 2.0),
        style=personality.strip()[:400],
        voice_clip=voice_clip if speaker == MY_VOICE else None,
        voice_clip_mime=voice_clip_mime,
    )


def get_coach(key: str) -> Coach:
    try:
        return COACHES[key]
    except KeyError:
        raise ValueError(f"Unknown coach {key!r}. Choose from: {', '.join(COACHES)}")
