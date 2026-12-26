<div align="center">

# 🏋️ Akhada AI

### A fitness coach that speaks your language

**Workout plans, meal tracking and motivation in Indian languages, voiced by coaches with real personality.**

Built for the **Sarvam Year-End Hackathon 2026** · Track: **Resolution 02 · Hit the Gym**

![Python](https://img.shields.io/badge/python-3.10%2B-blue)
![Sarvam AI](https://img.shields.io/badge/powered%20by-Sarvam%20AI-ff8c1a)
![TTS](https://img.shields.io/badge/TTS-Bulbul%20v4%20Pro-d9480f)
![Status](https://img.shields.io/badge/status-in%20progress-yellow)
![License](https://img.shields.io/badge/license-MIT-green)

</div>

---

## 💡 The problem

Getting fit is one of the most common New Year resolutions, and most people drop it within weeks. Most fitness apps are English-only and silent. They don't know what a *katori* of rajma is, and they can't encourage your mother in Tamil.

## ✨ The idea

Akhada AI is a coach you *hear*, in your own language, in the personality you choose.

| Coach | Personality | Voice style |
|---|---|---|
| 🪖 **Army Major** | Strict, loud, no excuses | `<shout>` on the last reps |
| 👵 **Worried Dadi** | Loving, guilt-trips you when you skip | `<sad>`, `[SIGH]` |
| 🎬 **Bollywood Hero** | Filmy one-liners, every set is a climax | `<happy>` |
| 🧘 **Yoga Guru** | Calm breathing cues | `<whisper>` |
| 🏏 **Gully Commentator** | Your workout as a cricket match | `[LAUGH]`, sports voice |

## 🧩 Features

- **🎧 Voiced workout plans.** Tell it your goal, time and equipment, and get a downloadable mp3 workout in your coach's voice. Pace follows intensity.
- **🏏 Commentary mode.** Every session becomes a 30-second cricket-style highlight clip you can share.
- **🎤 Voice logging.** Say *"3 set bench, 60 kilo, 10 reps"* in Hinglish or Tamil and it is logged.
- **🍛 Diet Dost.** Snap your thali or say what you ate, and get protein and calorie estimates that understand Indian food.
- **👩‍🦳 Ghar Ka Gym.** Gentle routines for parents over 50, set up remotely by their children and voiced in the parent's language.
- **📄 Report upload.** Upload a diet chart or blood report and the plan adapts.
- **📈 Weekly voice report.** Your coach reviews your week: happy about PRs, confused about skipped leg day.

## 🛠️ Sarvam AI products

| Product | Model | Used for | Status |
|---|---|---|---|
| Text-to-speech | `bulbul:v4-pro` | Coach voices with emotion and sound tags | ✅ Working |
| Text-to-speech | `bulbul:v4-flash` | Fast short replies | 🔜 Planned |
| Speech-to-text | `saaras:v4` | Voice logging, parent check-ins | 🔜 Planned |
| Chat LLM | `sarvam-105b` | Workout plans and coach scripts (JSON) | ✅ Working |
| Vision LLM | `gemma4` | Thali photo analysis | 🔜 Planned |
| Translate | `mayura:v1` | Messages from children to parents | 🔜 Planned |
| Transliterate + language ID | Text APIs | Roman-to-native script, auto language | 🔜 Planned |
| Document AI | `sarvam-vision-v1` | Diet charts and lab reports | 🔜 Planned |
| Embeddings | `embeddinggemma-2` | Indian food search | 🔜 Planned |

## 🎬 Working demo

Pick a coach and a language, build your workout, and press **Generate**.

**Make it yours**
- **👤 Profile:** name, age, fitness level and injuries. The coach calls you by name and avoids exercises that strain your injuries.
- **✨ Build your own coach:** describe a personality ("my strict Malayali uncle who loves cricket"), pick one of 19 Bulbul v4 Pro voices and an emotion, and preview the voice before saving.
- **🏋️ Workout builder:** duration, focus (chest, legs, core, yoga…), place (gym, home, park) and equipment.
- **🎚️ Voice & vibe:** intensity from calm to beast mode, emotion, speed, pitch and loudness.

**Two modes**
- **⚡ Pep talk:** a plan and one voiced motivation clip.
- **🎧 Guided workout:** the coach talks you through every exercise. Tap *Set done* and a rest timer counts down with beeps before the next set.

**How it works:** Sarvam 105B writes the plan and every coach line as strict JSON. Bulbul v4 Pro voices each line with the coach's emotion, with guided cues generated in parallel. Works in Hindi, English, Tamil, Bengali, Marathi and Telugu.

Settings and custom coaches are saved only in your browser.

Design mockup of the full app: [`frontend/mockup/index.html`](frontend/mockup/index.html).

## 🚀 Quick start

```bash
git clone https://github.com/kdivz09/akhada-ai.git
cd akhada-ai
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # then add your key from https://indus.sarvam.ai/key-management
```

Run the web app:

```bash
uvicorn backend.app:app --port 8000
```

Then open http://127.0.0.1:8000.

Or hear a coach from the terminal:

```bash
python backend/examples/coach_demo.py dadi    # or: major, hero, guru, gully
```

> **Note:** Bulbul v4 Pro is limited access and needs the pinned alpha SDK `sarvamai==0.1.54a1`. The stable release does not support it.

## 📁 Project structure

```
akhada-ai/
├── backend/
│   ├── app.py              # FastAPI server: /api/coach, /api/preview, /api/options
│   ├── akhada/
│   │   ├── coaches.py      # preset + custom coaches, voice list
│   │   ├── llm.py          # Sarvam 105B plans, pep talks, guided cues
│   │   └── tts.py          # Bulbul v4 Pro wrapper, splits text over 500 chars
│   └── examples/
│       ├── bulbul_pro_demo.py
│       └── coach_demo.py
├── frontend/
│   ├── app/                # the working web page
│   └── mockup/index.html   # full app design
├── docs/
│   ├── ARCHITECTURE.md
│   └── ROADMAP.md
├── .env.example
└── requirements.txt
```

## 🗺️ Roadmap

See [`docs/ROADMAP.md`](docs/ROADMAP.md).

## ⚠️ Disclaimers

- Akhada AI is not medical advice. Check with a doctor before starting a new routine, especially in parent mode.
- All coach voices are AI-generated.

## 📜 License

[MIT](LICENSE)

<div align="center">

Made with 🧡 for the Sarvam Year-End Hackathon · #SarvamYearEndHackathon

</div>
