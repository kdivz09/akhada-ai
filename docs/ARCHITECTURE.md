# Architecture

## Overview

```
Browser (frontend/app, no build step)
  coach picker · workout builder · guided player · AI Spotter (on-device pose)
  Diet Dost · Gym Lens · History · stick-figure demos · 3D training hall (stage.js)
        │ HTTP (JSON + multipart)
        ▼
FastAPI (backend/app.py)  ── rate limit per visitor, caches for coach samples and spotter cues
        │ sarvamai SDK
        ▼
backend/akhada/
  llm.py            Sarvam 105B: plans, cues, goal / set-log / command parsing
  safety.py         Sarvam Prism: safe / unsafe probability for every plan
  tts.py            Bulbul v4 Pro: chunking, emotion, joining audio, voice cloning
  pronunciation.py  Bulbul pronunciation dictionary for gym words
  speech.py         Saaras (codemix) + Dictate
  language.py       Mayura translate, transliterate, language ID
  report.py         Document AI + 105B: health report reader
  token_factory.py  Token Factory vision models, with fallback
  diet.py, lens.py  Diet Dost, Gym Lens, Room scan (photo or text)
  coaches.py        5 preset coaches + custom and own-voice coaches
```

## Key flows

**Workout**
1. The user speaks or types a goal. Saaras transcribes speech; Sarvam 105B turns it into duration, focus, place and equipment.
2. Sarvam 105B writes the plan and the coach's lines as strict JSON, using the profile, health-report rules, the last 5 sessions and the voice journal.
3. Sarvam Prism scores the plan against injuries and health rules. Unsafe plans are rebuilt with gentler moves.
4. English words are transliterated into native script, then Bulbul v4 Pro voices each line (with the pronunciation dictionary, or the user's cloned voice).
5. In guided mode the browser plays each cue with an animated demo. The AI Spotter (MediaPipe in the browser) counts reps and plays cached coach cues. Hands-free commands go through Saaras.

**Health report**
1. Document AI reads the PDF or photo, tables included.
2. Two Sarvam 105B calls run in parallel: findings (high / low / normal) and advice (workout notes, food notes, a short plan rule).
3. The plan rule is saved in the browser and sent with every plan. The report itself is never stored.

**Diet Dost and Gym Lens**
1. Photo: a Token Factory vision model (gemma4, then qwen38-27b, then glm5.3-flash) returns strict JSON.
2. Text or voice: Saaras fills the text box, the user can edit it, then Sarvam 105B returns the same JSON.
3. The tip is translated by Mayura and spoken by Bulbul in the coach's voice. Gym Lens adds a demo player with step captions.

## The 3D training hall (`frontend/app/stage.js`)

It is decoration that carries information, and the app works without it. `app.js` only calls `AkhadaStage.set({coach, move, week, haze, busy, paused})`, `celebrate()` and `snapshot()`.

- **Scene:** a concrete hall with a hexagonal jaali screen, and a barbell, dumbbells and a kettlebell modelled in code. About 1,000 instances (wall panels, floor slabs, screen cells, rack dumbbells, dust).
- **Textures:** albedo, normal and roughness / metalness / occlusion maps for concrete, coated iron, brushed steel and knurling are generated on the GPU at start-up from one height map each, so there are no image downloads.
- **Meaning:** the camera moves to the equipment for the chosen focus or exercise. Each plate on the bar carries a light line, lit for the days trained this week.
- **Frame:** HDR scene → light shafts marched through the sun's shadow map at half resolution → bloom → AgX tone mapping and one neutral colour grade, slightly warmer or cooler per coach.
- **Staying out of the way:** loads after the page, compiles shaders in parallel, lowers its resolution on slow GPUs, pauses when covered, and draws one still frame for `prefers-reduced-motion`. Without WebGL 2, with data saver on, or in `?voice=1`, a CSS backdrop shows instead.

`vendor/three.min.js` is a tree-shaken three.js r188 build exposed as `window.THREE`. To rebuild it, install `three@0.188` and `esbuild`, then run
`esbuild tools/three-entry.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --legal-comments=eof --outfile=frontend/app/vendor/three.min.js`.
Add `?debug=1` to the page URL to get shader errors in the console.

## Reliability

- Sarvam 105B sometimes returns empty lists or broken JSON for complex schemas. Calls are split into small schemas and retried; blank items are dropped.
- Vision calls fall back to the next Token Factory model.
- Coach samples and spotter cues are cached per coach, voice and language.

## Bulbul v4 Pro constraints

- At most 500 characters per request, tags included, so text is chunked and the audio joined.
- REST only, so audio is generated ahead of time, not streamed live.
- Indic-language text should be in native script, so English words are transliterated first (gym terms like HIIT stay Latin for the pronunciation dictionary).
