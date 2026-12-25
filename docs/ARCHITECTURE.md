# Architecture

## Flow

```
User (voice / text / photo)
        │
        ▼
┌──────────────────────┐
│  Frontend            │  coach picker, workout player, logging, diet, parents
└──────────┬───────────┘
           │ HTTP
           ▼
┌──────────────────────┐
│  Backend (Python)    │  backend/akhada/
└──────────┬───────────┘
           │ sarvamai SDK
           ▼
┌───────────────────────────────────────────────────────────┐
│  Sarvam AI                                                │
│  saaras:v4 (STT) → sarvam-105b (plan, script) → bulbul:v4-pro (voice) │
│  gemma4 (thali photo) · mayura:v1 (translate)             │
│  sarvam-vision-v1 (reports) · embeddinggemma-2 (food search) │
└───────────────────────────────────────────────────────────┘
```

## Key flows

**Workout to audio**
1. The user picks a goal, time, equipment and coach.
2. `sarvam-105b` returns the plan as JSON (exercises, sets, reps, rest).
3. The LLM writes cue lines in the coach's style, with emotion tags.
4. `bulbul:v4-pro` voices each cue. `tts.speak()` splits text over 500 characters and joins the audio.
5. The user downloads an mp3 that plays offline.

**Voice log**
1. The user records a clip under 30 seconds.
2. `saaras:v4` in `codemix` mode transcribes it.
3. The LLM turns it into a structured entry such as `{exercise, sets, weight_kg, reps}`.

**Diet Dost**
1. The user sends a thali photo as inline base64. Remote image URLs are rejected.
2. `gemma4` identifies the dishes and estimates the portions.
3. The dishes are matched to an Indian food table using embeddings.

## Bulbul v4 Pro constraints

- At most 500 characters per request, tags included.
- Slower than Flash, so the client timeout is 90 seconds.
- REST and HTTP streaming only, no WebSocket. Audio is generated ahead of time, not live.
- Text in Indic languages should be written in native script.
