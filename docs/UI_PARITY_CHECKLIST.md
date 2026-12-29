# UI refresh: feature parity checklist

Every user-facing feature of Akhada AI before the `ui-refresh` work, and where it lives.
Task 10 marks each one pass or fail. Paths are in `frontend/app/` unless noted; API routes are in `backend/app.py`.

## Entry, account and app shell
- [ ] Sign up: unique username (live check), password checklist, show/hide, confirm. `index.html #auth`, `auth.js`, `/api/auth/check`, `/api/auth/register`
- [ ] Log in, with lockout after 5 wrong tries. `#auth-form`, `/api/auth/login`
- [ ] Just look around (guest, browser-only data). `#au-guest`, `auth.js`
- [ ] Account menu: name, replay tour, install app, log in, log out. `#acct`, `#acct-menu`
- [ ] Progress synced to the account; own-voice clip and location stay local. `auth.js forServer()`, `/api/me/state`
- [ ] Welcome tour: 12 chat-bubble steps with highlight ring, Skip, Next, keyboard. `#tour`, `tour.js`
- [ ] Language picker, 11 languages. `#language`, `/api/options`
- [ ] Navigation: Home, Workout, Diet, Gym Lens, Progress; hash routing; bottom bar on phones; streak chip. `#tabs`, `app.js showTab()`
- [ ] Installable app, works offline (shell), install prompt. `manifest.webmanifest`, `sw.js`, `#acct-install`
- [ ] Voice-only parent mode opens straight from `?voice=1` (no sign-in). `auth.js boot()`, `app.js openVoiceOnly()`

## Home dashboard (`#tab-home`, `home.js`)
- [ ] Greeting by time of day, name, coach tip. `#hm-hero`
- [ ] 3D dumbbell (CSS 3D), tilt cards, reduced-motion respected. `home.js dumbbell()`, `tilt()`
- [ ] Streak with best streak, weekly goal ring (tap to change), total minutes. `#hm-stats`
- [ ] 7-day strip. `#hm-days`
- [ ] "Today for you" suggestion with Start (comeback, fasting, least-trained muscle). `#hm-today`, `suggestion()`
- [ ] Muscle map, front and back. `#hm-body`
- [ ] 15 badges, confetti and toast when a new one is earned. `#hm-badges`, `BADGES`, `celebrate()`
- [ ] Jump-in grid: chai-break, guided, Gym Lens, Diet, Ghar Ka Gym, Spotter. `#hm-quick`

## Coaches (`#tab-workout`, `app.js`)
- [ ] 5 preset coaches, each with a "hear" sample. `#coaches`, `/api/preview`
- [ ] Create a custom coach: name, personality, Bulbul voice, emotion, pace; example presets; preview; edit; delete. `#builder`, `#cc-examples`
- [ ] Be your own coach: record 15 s with consent, voice cloning, clip kept in the browser. `#cc-myvoice`, `#cc-record`
- [ ] Voice & vibe: intensity, emotion, speed, pitch, loudness, reset. `#voice-panel`

## Workout builder and plans
- [ ] For me / Ghar Ka Gym switch. `#who`
- [ ] Profile: name, age, level, injuries, emergency contact. `#profile-panel`
- [ ] Health report reader (photo/PDF), findings, plan rules, spoken explanation; for me and for the parent. `.report-box`, `/api/report`
- [ ] Ghar Ka Gym: relation, language, name, age, conditions, a message translated into their language. `#parent-panel`, `/api/say`
- [ ] Comeback coach banner after missed days, easy 10-min restart. `#comeback`, `renderComeback()`
- [ ] Chai-break: kitchen, office, anywhere (3 min). `#chai-btns`
- [ ] Speak or type the goal (Saaras, 105B fills the form). `#goal-mic`, `#goal-text`, `/api/voice/goal`, `/api/text/goal`
- [ ] Room scan from a photo fills location and equipment. `.mic.scan`, `/api/scan`
- [ ] Duration, focus, place (incl. kitchen, office), equipment, notes. `#w-duration`, `#w-focus`, `#w-location`, `#w-equipment`
- [ ] Vrat / Roza fasting mode. `#w-fast`
- [ ] Air- and heat-aware check (Open-Meteo), park moves indoors. `#air`, `checkAir()`
- [ ] Pep talk or guided mode; Generate. `#mode`, `#go`, `/api/coach`
- [ ] Prism safety check result. `#safety`
- [ ] Pep talk result: plan, message, audio, "I did this". `#quick-result`

## Guided workout (`#guided-result`)
- [ ] Coach speaks every segment (Bulbul), progress bar, segment list. `#g-state`, `#g-name`, `renderGuided()`
- [ ] Animated stick-figure demo with Side/Front/Back/Top/360° and drag. `#g-demo`, `demos.js`
- [ ] Rest timer ring with beeps and vibration. `#g-timer`, `startRest()`
- [ ] Set done, skip, pause/resume, stop. `#g-done`, `#g-skip`, `#g-pause`
- [ ] Log a set by voice (reps, kg, feeling). `#g-voicelog`, `/api/voice/set`
- [ ] Hands-free voice commands in any language. `#g-hands`, `/api/voice/command`
- [ ] Open the AI Spotter for the current exercise. `#g-spot`
- [ ] Voice journal after the workout (Dictate). `#journal`, `/api/voice/journal`
- [ ] "Powered by" model notes. `#powered`

## AI Spotter and safety (`spotter.js`, `spotter-core.js`)
- [ ] Camera rep counting and form cues, on the device, spoken in the coach's voice. `#spotter`, `/api/cues`
- [ ] Spotter from Gym Lens with move and target reps. `#sp-move`, `#sp-reps`, `#sp-start`
- [ ] Fall watch mode. `#sp-watch`
- [ ] Fall alert: "Are you okay?", 20 s countdown, alarm, call / WhatsApp emergency contact, 112; standing up cancels. `#fall-alert`

## Diet Dost (`#tab-diet`)
- [ ] Goal, including diabetes-friendly and vrat/roza. `#d-goal`
- [ ] Photo of a thali, or type / speak the meal. `#d-mode`, `/api/diet`, `/api/diet/text`
- [ ] Dishes, calories, macros, spoken coach tip. `#d-result`, `#d-tip-box`

## Gym Lens and gym tools (`#tab-lens`, `gym.js`)
- [ ] Photo of a machine, or type / speak its name (Token Factory vision with fallback). `#l-mode`, `/api/lens`, `/api/lens/text`
- [ ] Result: name, muscles, how-to, mistakes, beginner tip, coach audio. `#l-result`
- [ ] Demo player: play, pause, replay, speed, voice on/off, captions, 360° views. `#l-demo`, `l-dp-*`
- [ ] "Train this today". `#l-use`
- [ ] Equipment library (12 items) with move sheet and 360° demos. `#eq-grid`, `#eq-sheet`
- [ ] My gym, and "Plan with my gym". `#eq-use`
- [ ] Plate calculator with a drawn barbell. `#pc-*`
- [ ] 1 rep max estimator with a % table. `#rm-*`

## Progress (`#tab-history`)
- [ ] Streak and summary. `#h-streak`
- [ ] Personal records from voice logs and typed lifts. `#pr-list`, `#pr-form`
- [ ] Weekly voice report. `#wk-go`, `/api/week`
- [ ] Share card (canvas), Web Share or download. `#share-go`, `drawCard()`
- [ ] Workout history list with journal; clear history. `renderHistory()`

## Voice-only parent mode (`#vo`)
- [ ] One big button; greeting, ask, listen, a chair routine, "done" word, demo, WhatsApp the family. `voAsk()`, `voPaint()`

## Must stay visible (never collapsed)
- [ ] Safety warnings (`#safety`), fall alert, health-report plan rules, recording consent, "not medical advice".
