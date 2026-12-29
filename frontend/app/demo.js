// Automatic walkthrough ("Watch Demo").
// The phone changes screens by itself, with a tap marker and a short caption for each step.
// It makes no live API calls and asks for no camera, microphone or location: every API answer was
// recorded once from the real Sarvam setup (see scripts/record_demo_fixtures.py) and is replayed here.
// Demo data lives under its own storage key and is never synced to an account.
(function () {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const CAPTURE = q.get("demo") === "record";      // one-off recording run against the real API
  const VOICED = ["hi-IN", "en-IN", "ta-IN"];       // languages with recorded audio; others use English audio
  const DEMO_KEY = "akhada:demo";

  const D = {
    on: false, lang: "hi-IN", audioLang: "hi-IN", ch: 0, run: 0, paused: false, muted: false,
    fx: null, used: new Set(), caps: {}, capture: {}, wake: null,
  };
  class Abort extends Error {}

  // ---------- captions (at most 8 words) ----------
  const CAPS = {
    c1: "Speak your goal in Hindi", c1b: "The builder fills itself in",
    c2: "Pick a coach", c2b: "Hear how they sound",
    c3: "Or create your own coach", c3b: "Be your own coach: your voice",
    c4: "Upload a health report", c4b: "Your plan now follows the report",
    c5: "A guided workout, safety-checked", c5b: "Your coach talks you through it", c5c: "Log the set by voice", c5d: "Rest timer counts down",
    c6: "AI Spotter counts your reps", c6b: "And corrects your form", c6c: "Fall detected: are you okay?",
    c7: "Gym Lens explains any machine", c7b: "Watch the move, from every side", c7c: "Plate calculator for the bar",
    c8: "Diet Dost reads your meal", c8b: "Calories, protein and a tip",
    c9: "Ghar Ka Gym: a plan for Mummy", c9b: "Voice-only mode: no reading needed",
    c10: "Comeback coach after missed days", c10b: "Vrat or Roza: a gentler plan", c10c: "Air check moves you indoors", c10d: "Chai-break: 3 minutes, anywhere",
    c11: "Everything gets logged", c11b: "New personal record", c11c: "Your weekly voice report", c11d: "A card to share", c11e: "Streak, ring, muscles and badges",
    end: "That's Akhada AI",
  };
  const CHAPTERS = [
    ["goal", "Speak your goal"], ["coach", "Pick a coach"], ["custom", "Your own coach"], ["safety", "Health report check"],
    ["guided", "Guided workout"], ["spotter", "AI Spotter + fall alert"], ["lens", "Gym Lens + tools"], ["diet", "Diet Dost"],
    ["parent", "Ghar Ka Gym"], ["daily", "Chai, comeback, vrat, air"], ["logged", "Everything logged"],
  ];
  // Sarvam products behind each chapter: [product, what it does here]
  const POWER = [
    [["Saaras v4", "hears your goal in Hindi"], ["Sarvam-105B", "fills in the workout builder"]],
    [["Bulbul v4 Pro", "gives each coach a voice, previewed live"]],
    [["Bulbul v4 Pro", "19 voices for a coach you describe"], ["Bulbul voice cloning", "your coach speaks in your own voice"]],
    [["Sarvam Document AI", "reads the lab report"], ["Sarvam-105B", "turns results into plan rules"], ["Mayura v1 + Bulbul", "explains it aloud in your language"]],
    [["Sarvam-105B", "writes the plan"], ["Sarvam Prism", "scores it for safety"], ["Bulbul v4 Pro", "coach voice and form tips"], ["Saaras v4", "logs your set by voice"]],
    [["Bulbul v4 Pro", "speaks form fixes as you move"], ["Mayura v1", "cues in your language"]],
    [["Sarvam-105B", "explains any machine"], ["Token Factory vision", "names a machine from a photo"], ["Bulbul v4 Pro", "your coach talks you through it"]],
    [["Sarvam-105B", "calories, protein and a tip"], ["Token Factory vision", "reads a photo of your thali"], ["Bulbul v4 Pro", "speaks the tip"]],
    [["Mayura v1", "translates your note for Mummy"], ["Bulbul v4 Pro", "says it in a warm voice"], ["Saaras v4", "voice-only mode: she just talks"]],
    [["Sarvam-105B", "comeback, vrat and air-aware plans"], ["Sarvam Prism", "knows you're fasting"]],
    [["Sarvam-105B", "writes your weekly report"], ["Bulbul v4 Pro", "reads it to you"]],
  ];
  const cap = (key) => (D.caps[key] || CAPS[key] || key);

  // ---------- run control ----------
  function guard(token) { if (token !== D.run) throw new Abort(); }
  async function gate(token) {
    guard(token);
    while (D.paused) { await new Promise((r) => { D.wake = r; }); guard(token); }
  }
  async function wait(token, ms) {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      await gate(token);
      await new Promise((r) => setTimeout(r, Math.min(120, end - performance.now())));
    }
    await gate(token);
  }
  async function until(token, test, ms = 15000) {
    const end = performance.now() + ms;
    while (!test()) { if (performance.now() > end) return false; await wait(token, 120); }
    return true;
  }

  // ---------- on-screen helpers ----------
  function say(key) {
    const el = $("demo-cap");
    el.textContent = cap(key);
    el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
  }
  function marker(el) {
    const r = el.getBoundingClientRect();
    const m = document.createElement("i");
    m.className = "demo-tap";
    m.style.left = `${r.left + r.width / 2}px`; m.style.top = `${r.top + r.height / 2}px`;
    document.body.appendChild(m);
    setTimeout(() => m.remove(), 900);
  }
  async function show(token, sel) {
    const el = typeof sel === "string" ? document.querySelector(sel) : sel;
    if (!el) return null;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    await wait(token, 450);
    return el;
  }
  async function tap(token, sel, pause = 650) {
    const el = await show(token, sel);
    if (!el) return null;
    marker(el);
    await wait(token, 280);
    el.click();
    await wait(token, pause);
    return el;
  }
  async function type(token, sel, text) {
    const el = await show(token, sel);
    el.focus({ preventScroll: true }); el.value = "";
    for (const ch of [...text]) { el.value += ch; await wait(token, 28); }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.blur();
  }
  function setField(sel, value) {
    const el = document.querySelector(sel);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // checkVisibility also works for position:fixed overlays (offsetParent is always null for those)
  const visible = (sel) => {
    const el = document.querySelector(sel);
    if (!el || el.classList.contains("hidden")) return false;
    return el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0;
  };

  // ---------- recorded API answers ----------
  const realFetch = window.fetch.bind(window);
  function fxKey(url) {
    const u = new URL(url, location.href);
    if (u.hostname.includes("air-quality")) return "meteo-air";
    if (u.hostname.includes("open-meteo")) return "meteo-weather";
    return u.pathname;
  }
  window.fetch = async (url, opts) => {
    if (!D.on) return realFetch(url, opts);
    const key = fxKey(typeof url === "string" ? url : url.url);
    const ch = String(D.ch);
    if (CAPTURE) {
      const res = await realFetch(url, opts);
      res.clone().json().then((body) => { (D.capture[ch] ||= []).push({ key, status: res.status, body }); }).catch(() => {});
      return res;
    }
    // this chapter's answers first, in order; then any chapter's
    const pick = (list, c) => list?.findIndex((x, i) => x.key === key && !D.used.has(`${c}:${i}`));
    let c = ch, i = pick(D.fx[ch], ch);
    if (i == null || i < 0) {
      for (const k of Object.keys(D.fx)) { const j = (D.fx[k] || []).findIndex((x) => x.key === key); if (j >= 0) { c = k; i = j; break; } }
    } else D.used.add(`${c}:${i}`);
    const hit = i >= 0 ? D.fx[c][i] : null;
    await new Promise((r) => setTimeout(r, hit ? 500 : 50));     // feels like a real call
    if (!hit) return new Response(JSON.stringify({ detail: "Not part of the demo. Exit the demo to try it live." }), { status: 503, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify(hit.body), { status: hit.status || 200, headers: { "Content-Type": "application/json" } });
  };

  // no microphone in the demo: "recording" shows the button pulsing, then hands over a recorded clip
  const realRecord = window.record;
  async function demoRecord(button) {
    button?.classList.add("rec");
    await new Promise((r) => setTimeout(r, 1800));
    button?.classList.remove("rec");
    const name = { "goal-mic": "goal", "g-voicelog": "set", "vo-big": "feel" }[button?.id] || "goal";
    const b64 = (window.__demoInputs || {})[name];
    if (b64) return new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "audio/wav" });
    return new Blob([new Uint8Array(6000)], { type: "audio/webm" });
  }
  // no location prompt: a fixed spot in Delhi
  const realGeo = navigator.geolocation?.getCurrentPosition?.bind(navigator.geolocation);
  function demoGeo(ok) { setTimeout(() => ok({ coords: { latitude: 28.61, longitude: 77.21, accuracy: 50 } }), 300); }

  // mute every clip the app plays
  const realPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (D.on) this.muted = D.muted; return realPlay.call(this); };
  function stopMedia() {
    document.querySelectorAll("audio").forEach((a) => a.pause());
    try { VO.audio.pause(); } catch { /* not ready */ }
    try { player.pause(); } catch { /* not ready */ }
  }

  // ---------- demo state: separate from the user's ----------
  function seed() {
    const s = structuredClone(DEFAULTS);
    const day = (n) => { const d = new Date(Date.now() - n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    Object.assign(s, { language: D.lang, tourDone: true, coachKey: "dadi", weekGoal: 4, bestStreak: 3 });
    Object.assign(s.profile, { name: "Riya", age: 24, level: "beginner", ecName: "Papa", ecPhone: "" });
    s.history = [6, 5, 4].map((n, k) => ({
      id: `seed${k}`, date: day(n), completed: true, duration_min: [20, 15, 20][k], focus: ["Chest", "Core", "Arms"][k],
      title: ["Push day", "Core blast", "Arm pump"][k], coach: "dadi", plan: [{ name: ["Push-ups", "Plank", "Bicep curls"][k], sets: "3 x 10" }],
    }));
    return s;
  }

  // ---------- chapters ----------
  async function chGoal(t) {
    showTab("workout", { scroll: false });
    say("c1"); await wait(t, 600);
    await tap(t, "#goal-mic", 300);
    await until(t, () => /Heard|Filled/.test($("goal-heard").textContent), 25000);
    say("c1b"); await show(t, "#w-duration"); await wait(t, 1600);
    await show(t, "#w-focus"); await wait(t, 1200);
    // a Hindi goal switches the coach to Hindi; the rest of the demo speaks the chosen language
    state.language = D.audioLang; $("language").value = D.audioLang; save();
  }
  async function chCoach(t) {
    showTab("workout", { scroll: false });
    say("c2"); await tap(t, '.coach[data-key="major"]');
    say("c2b"); await tap(t, '.coach[data-key="major"] .hear', 300);
    await wait(t, 4200);
  }
  async function chCustom(t) {
    showTab("workout", { scroll: false });
    say("c3"); await tap(t, ".coach.add");
    await tap(t, "#cc-examples button");
    await tap(t, "#cc-preview", 300); await wait(t, 3000);
    say("c3b");
    setField("#cc-voice", "my_voice");
    await show(t, "#cc-myvoice");
    const consent = $("cc-consent"); if (!consent.checked) { marker(consent); consent.click(); }
    const mine = (window.__demoInputs || {}).myvoice || D.fx?.myvoice;
    if (mine) { pendingClip = { b64: mine, mime: CAPTURE ? "audio/wav" : "audio/mpeg" }; syncMyVoice(); }
    $("cc-name").value = "Riya Coach";
    await wait(t, 1200);
    await tap(t, "#cc-preview", 300); await wait(t, 4200);
    await tap(t, "#cc-save");
    await tap(t, '.coach[data-key="dadi"]', 300);
  }
  async function chSafety(t) {
    showTab("workout", { scroll: false });
    $("profile-panel").open = true;
    say("c4");
    const box = document.querySelector('.report-box[data-who="me"]');
    await show(t, box);
    marker(box.querySelector(".report-upload"));
    const img = (window.__demoInputs || {}).report;
    const file = img ? new File([Uint8Array.from(atob(img), (c) => c.charCodeAt(0))], "lab-report.png", { type: "image/png" })
      : new File([new Uint8Array(100)], "lab-report.png", { type: "image/png" });
    readReport(box, file);
    await until(t, () => !box.querySelector(".report-rule").classList.contains("hidden"), 45000);
    say("c4b"); await show(t, box.querySelector(".report-rule")); await wait(t, 3200);
    stopMedia();
  }
  async function chGuided(t) {
    showTab("workout", { scroll: false });
    say("c5");
    await tap(t, '#mode [data-v="guided"]', 300);
    await tap(t, "#go", 300);
    await until(t, () => visible("#guided-result"), 60000);
    if (visible("#safety")) { await show(t, "#safety"); await wait(t, 1800); }
    say("c5b"); await tap(t, "#g-start", 300); await show(t, "#g-demo");
    await wait(t, 4200);
    // keep it short: let the coach speak a few seconds, then move on to the first set
    for (let k = 0; k < 4 && !visible("#g-voicelog"); k++) {
      if (!player.paused && player.duration > 1) player.currentTime = Math.max(0, player.duration - 0.15);
      await wait(t, k ? 2200 : 900);
    }
    if (await until(t, () => visible("#g-voicelog"), 12000)) {
      say("c5c"); await tap(t, "#g-voicelog", 300);
      await until(t, () => /reps/.test($("g-setlog").textContent), 25000);
      await wait(t, 1600);
    }
    say("c5d"); if (!visible("#g-timer")) startRest(12);
    await show(t, "#g-timer"); await wait(t, 3600);
    const h = state.history.find((x) => x.id === G.historyId);
    if (h) { h.completed = true; save(); }
    stopGuided(); stopMedia();
  }
  async function chSpotter(t) {
    showTab("lens", { scroll: false });
    say("c6");
    await show(t, "#sp-start"); marker($("sp-start")); await wait(t, 300);
    let cues = {};
    try { cues = (await api("/api/cues", { language: state.language, coach: currentCoach().key || "dadi", custom_coach: null })).cues || {}; } catch { /* captions only */ }
    const sp = $("spotter");
    sp.classList.remove("hidden"); sp.classList.add("demo-mode");
    $("sp-name").textContent = "Squats"; $("sp-target").textContent = "/ 6"; $("sp-count").textContent = "0";
    const fig = document.createElement("div"); fig.className = "demo-spot"; sp.querySelector(".sp-stage").appendChild(fig);
    AkhadaDemos.mount(fig, "Squat", "exercise", { asIs: true });
    const cueAudio = new Audio();
    const speak = (k) => {
      $("sp-msg").textContent = cues[k]?.text || k.replace("_", " ");
      $("sp-msg").classList.add("flash"); setTimeout(() => $("sp-msg").classList.remove("flash"), 600);
      if (cues[k]?.audio_wav_base64) { cueAudio.src = `data:audio/wav;base64,${cues[k].audio_wav_base64}`; cueAudio.play().catch(() => {}); }
    };
    try {
      // reps counted in step with the figure: one squat per period
      const per = AkhadaDemos.period();
      await wait(t, per);
      for (let rep = 1; rep <= 3; rep++) {
        $("sp-count").textContent = rep;
        if (rep === 2) { say("c6b"); speak("knees_out"); }
        if (rep === 3) speak("halfway");
        await wait(t, per);
      }
      // rep 4: she loses balance at the bottom, falls back and lies still; then the alert
      await wait(t, per * 0.45);
      AkhadaDemos.fall();
      await wait(t, 3200);
      say("c6c");
      AkhadaSpotter._fallAlert();
      speak("fall_check");
      await wait(t, 4200);
      await tap(t, "#fall-ok", 500);
    } finally {
      cueAudio.pause(); AkhadaDemos.stop(); fig.remove();
      if (!$("fall-alert")?.classList.contains("hidden")) $("fall-ok")?.click();   // stops its countdown
      sp.classList.add("hidden"); sp.classList.remove("demo-mode");
    }
  }
  async function chLens(t) {
    showTab("lens", { scroll: false }); window.scrollTo(0, 0);
    say("c7");
    await tap(t, '#l-mode [data-v="text"]', 300);
    await type(t, "#l-text", "lat pulldown");
    await tap(t, "#l-go-text", 300);
    await until(t, () => visible("#l-result"), 40000);
    await show(t, "#l-name"); await wait(t, 600);
    await tap(t, "#l-dp-play", 300); await wait(t, 3400);
    stopMedia();
    say("c7b");
    await tap(t, "#eq-grid .eq-main", 900);
    const spin = [...document.querySelectorAll("#eq-demo .view-bar button")].find((b) => /360/.test(b.textContent));
    if (spin) await tap(t, spin, 300);
    await wait(t, 2800);
    await tap(t, "#eq-close", 300);
    say("c7c");
    await show(t, "#pc-kg"); setField("#pc-kg", "60"); await wait(t, 300);
    await tap(t, '#pc-steps [data-d="5"]', 300);
    await show(t, "#pc-out"); await wait(t, 2200);
  }
  async function chDiet(t) {
    showTab("diet", { scroll: false }); window.scrollTo(0, 0);
    say("c8");
    await tap(t, '#d-mode [data-v="text"]', 300);
    await type(t, "#d-text", "2 roti, ek katori dal, chawal aur paneer sabzi");
    await tap(t, "#d-go-text", 300);
    await until(t, () => visible("#d-result"), 40000);
    say("c8b"); await show(t, "#d-totals"); await wait(t, 3600);
    stopMedia();
  }
  async function chParent(t) {
    showTab("workout", { scroll: false });
    say("c9");
    await tap(t, '#who [data-v="parent"]', 400);
    setField("#pa-relation", "Mummy"); setField("#pa-age", "58");
    setField("#pa-conditions", "knee pain, high BP");
    await type(t, "#pa-note", "Mummy, please do this every morning!");
    await wait(t, 600);
    say("c9b");
    await tap(t, "#vo-open", 300);
    await wait(t, 5500);
    stopMedia();
    if (visible("#vo")) closeVoiceOnly();
    await tap(t, '#who [data-v="me"]', 300);
  }
  async function chDaily(t) {
    showTab("workout", { scroll: false });
    // the comeback card shows after 2+ missed days: show it as it looked before today's demo workout
    const all = state.history;
    state.history = all.filter((h) => h.date !== today());
    try { renderComeback(); } finally { state.history = all; }
    if (visible("#comeback")) { say("c10"); await show(t, "#comeback"); await wait(t, 2400); }
    say("c10b"); await tap(t, '#w-fast [data-v="vrat"]', 1200);
    say("c10c"); await tap(t, "#air-check", 300);
    await until(t, () => !/Finding|Checking/.test($("air-text").textContent), 15000);
    await wait(t, 2200);
    await tap(t, '#w-fast [data-v=""]', 200);
    say("c10d"); await tap(t, '#chai-btns [data-loc="Kitchen"]', 300);
    await until(t, () => visible("#quick-result") || visible("#guided-result"), 60000);
    if (visible("#quick-result")) {
      await show(t, "#q-plan"); await wait(t, 3600); stopMedia();
      await tap(t, "#q-done", 600);
    } else {
      await show(t, "#g-steps"); await wait(t, 3600); stopMedia();
      const h = state.history.find((x) => x.id === G.historyId);
      if (h) { h.completed = true; save(); }
      stopGuided();
    }
  }
  async function chLogged(t) {
    showTab("history", { scroll: false }); window.scrollTo(0, 0);
    say("c11"); await show(t, "#h-list"); await wait(t, 2400);
    say("c11b");
    await type(t, "#pr-ex", "Bench press"); setField("#pr-kg", "40"); setField("#pr-reps", "8");
    await tap(t, '#pr-form [type="submit"]', 1600);
    say("c11c"); await tap(t, "#wk-go", 300);
    await until(t, () => visible("#wk-out"), 40000);
    await wait(t, 4000); stopMedia();
    say("c11d"); await tap(t, "#share-go", 300);
    await until(t, () => visible("#share-out"), 8000); await show(t, "#share-img"); await wait(t, 2600);
    showTab("home", { scroll: false }); window.scrollTo(0, 0);
    say("c11e"); await wait(t, 1800);
    await show(t, "#hm-days"); await wait(t, 1500);
    await show(t, "#hm-body"); await wait(t, 1500);
    await show(t, "#hm-badges"); await wait(t, 2200);
  }
  const RUN = [chGoal, chCoach, chCustom, chSafety, chGuided, chSpotter, chLens, chDiet, chParent, chDaily, chLogged];

  // ---------- engine ----------
  function tidy() {
    stopMedia();
    try { stopGuided(); } catch { /* not started */ }
    try { if (VO.on) closeVoiceOnly(); } catch { /* not open */ }
    try { closeBuilder(); } catch { /* not open */ }
    if (!$("fall-alert")?.classList.contains("hidden")) $("fall-ok")?.click();   // stops its countdown
    $("eq-sheet")?.classList.add("hidden");
    const sp = $("spotter"); sp.classList.add("hidden"); sp.classList.remove("demo-mode"); sp.querySelector(".demo-spot")?.remove();
    document.querySelectorAll(".demo-tap").forEach((m) => m.remove());
    AkhadaDemos?.stop?.();
  }
  async function runFrom(i) {
    const token = ++D.run;
    tidy(); setPaused(false);
    $("demo-end").classList.add("hidden");
    for (let c = i; c < RUN.length; c++) {
      D.ch = c; paintChapter();
      [...D.used].filter((u) => u.startsWith(`${c}:`)).forEach((u) => D.used.delete(u));
      try { await RUN[c](token); } catch (e) {
        if (e instanceof Abort) return;
        console.warn("demo step", c, e);       // keep going: one step must never stop the show
      }
      if (token !== D.run) return;
    }
    D.ch = RUN.length; paintChapter();
    say("end");
    $("demo-end").classList.remove("hidden");
    $("demo-power").innerHTML = "";
    if (CAPTURE) window.__demoDone = true;
  }
  function setPaused(p) {
    D.paused = p;
    $("demo-pp").innerHTML = ic(p ? "play" : "pause");
    $("demo-pp").setAttribute("aria-label", p ? "Play" : "Pause");
    $("demo-bar").classList.toggle("paused", p);
    if (!p && D.wake) { D.wake(); D.wake = null; }
    if (p) {
      stopMedia();
      // never let the fall countdown run out on demo data
      if (!$("fall-alert")?.classList.contains("hidden")) $("fall-ok")?.click();
    }
  }
  function paintSheet() {
    document.querySelectorAll("#demo-sheet button[data-i]").forEach((b) => b.classList.toggle("on", Number(b.dataset.i) === D.ch));
  }
  function paintChapter() {
    const c = Math.min(D.ch, RUN.length - 1);
    $("demo-step").textContent = `${c + 1}/${RUN.length}`;
    $("demo-step").title = CHAPTERS[c][1];
    const pw = $("demo-power");
    pw.innerHTML = `<span class="dp-by">Powered by Sarvam</span>${POWER[c].map(([n]) => `<b>${n}</b>`).join("")}`;
    pw.title = POWER[c].map(([n, w]) => `${n}: ${w}`).join("\n");
    pw.classList.remove("pop"); void pw.offsetWidth; pw.classList.add("pop");
    window.dispatchEvent(new CustomEvent("akhada:demo-chapter", { detail: { index: D.ch, on: D.on } }));
    try { window.parent?.postMessage({ akhada: "chapter", index: D.ch, on: D.on }, location.origin); } catch { /* not framed */ }
  }

  function buildUi() {
    if ($("demo-bar")) return;
    const ui = document.createElement("div");
    ui.innerHTML = `
      <div class="demo-power" id="demo-power" aria-label="Sarvam products in this chapter"></div>
      <div class="demo-cap" id="demo-cap" role="status" aria-live="polite"></div>
      <div class="demo-bar" id="demo-bar" role="toolbar" aria-label="Demo controls">
        <span class="demo-badge">Demo data</span><span class="demo-step" id="demo-step"></span>
        <div class="demo-btns">
          <button type="button" id="demo-prev" aria-label="Previous chapter">${ic("back")}</button>
          <button type="button" id="demo-pp" class="main" aria-label="Pause">${ic("pause")}</button>
          <button type="button" id="demo-next" aria-label="Next chapter">${ic("back")}</button>
          <button type="button" id="demo-restart" class="embed-only" aria-label="Restart">${ic("restart")}</button>
          <button type="button" id="demo-mute" aria-label="Mute">${ic("volume")}</button>
          <button type="button" id="demo-list" class="phone-only" aria-label="Chapters">${ic("list")}</button>
          <button type="button" id="demo-exit" aria-label="Exit demo">✕</button>
        </div>
      </div>
      <div class="demo-sheet hidden" id="demo-sheet" role="dialog" aria-label="Chapters">
        <div class="card"><div class="grabber"></div><b>Chapters</b>
          <ol>${CHAPTERS.map(([, name], i) => `<li><button type="button" data-i="${i}"><span>${i + 1}</span>${name}</button></li>`).join("")}</ol>
          <button type="button" class="ghost" id="demo-restart2">${ic("restart")} Restart from the top</button>
        </div>
      </div>
      <div class="demo-end hidden" id="demo-end">
        <b>That's Akhada AI</b>
        <div><button type="button" class="go" id="demo-again">Watch again</button>
        <button type="button" class="ghost" id="demo-explore">Explore the app</button></div>
      </div>`;
    ui.id = "demo-ui";
    document.body.appendChild(ui);
    $("demo-pp").onclick = () => setPaused(!D.paused);
    $("demo-prev").onclick = () => runFrom(Math.max(0, Math.min(D.ch, RUN.length) - 1));
    $("demo-next").onclick = () => { if (D.ch < RUN.length - 1) runFrom(D.ch + 1); };
    $("demo-restart").onclick = () => { state = seed(); save(); runFrom(0); };
    $("demo-again").onclick = () => { state = seed(); save(); runFrom(0); };
    $("demo-restart2").onclick = () => { $("demo-sheet").classList.add("hidden"); state = seed(); save(); runFrom(0); };
    $("demo-mute").onclick = () => {
      D.muted = !D.muted;
      document.querySelectorAll("audio").forEach((a) => { a.muted = D.muted; });
      try { VO.audio.muted = D.muted; player.muted = D.muted; } catch { /* fine */ }
      $("demo-mute").innerHTML = ic(D.muted ? "mute" : "volume");
      $("demo-mute").setAttribute("aria-label", D.muted ? "Unmute" : "Mute");
    };
    $("demo-exit").onclick = exit;
    // phones: the chapter list is a bottom sheet (on desktop it sits beside the phone)
    const sheet = $("demo-sheet");
    $("demo-list").onclick = () => { setPaused(true); paintSheet(); sheet.classList.remove("hidden"); };
    sheet.onclick = (e) => {
      const b = e.target.closest("button[data-i]");
      if (b) { sheet.classList.add("hidden"); runFrom(Number(b.dataset.i)); return; }
      if (e.target === sheet) sheet.classList.add("hidden");
    };
    $("demo-explore").onclick = exit;
    // any tap inside the phone pauses, so the judge can look around
    document.addEventListener("pointerdown", (e) => {
      if (!D.on || D.paused || !e.isTrusted || e.target.closest("#demo-ui")) return;
      setPaused(true);
    }, true);
  }

  function refreshViews() {
    const p = state.profile;
    [["p-name", p.name], ["p-age", p.age], ["p-injuries", p.injuries], ["p-ec-name", p.ecName || ""], ["p-ec-phone", p.ecPhone || ""]]
      .forEach(([id, v]) => { if ($(id)) $(id).value = v; });
    for (const f of [renderProfileSummary, renderCoaches, renderHistory, renderComeback, paintAir]) { try { f(); } catch { /* fine */ } }
    document.querySelectorAll(".report-box").forEach((b) => { try { renderReportBox(b); } catch { /* fine */ } });
  }

  function exit() {
    D.run++; D.on = false; window.AKHADA_DEMO = false;
    tidy();
    try { localStorage.removeItem(DEMO_KEY); } catch { /* fine */ }
    const keep = new URLSearchParams(location.search);
    ["demo", "lang"].forEach((k) => keep.delete(k));
    // set the clean URL, then really reload: a hash-only change would not reload the page
    history.replaceState(null, "", location.pathname + (keep.toString() ? `?${keep}` : "") + "#home");
    location.reload();
  }

  async function start({ language = "hi-IN", chapter = 0 } = {}) {
    D.lang = language;
    D.audioLang = VOICED.includes(language) ? language : "en-IN";
    D.on = true; window.AKHADA_DEMO = true;
    window.record = demoRecord;
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition = demoGeo;
    try { localStorage.removeItem(DEMO_KEY); } catch { /* fine */ }
    state = seed();
    state.language = D.audioLang;          // the coach speaks the recorded language
    $("auth")?.classList.add("hidden");
    $("acct-menu")?.classList.add("hidden");
    document.body.classList.remove("auth-open");
    document.body.classList.add("demo-on");
    buildUi();
    say("c1");
    $("demo-step").textContent = "…";
    if (!CAPTURE) {
      const [fx, caps] = await Promise.all([
        realFetch(`/static/demo/fixtures-${D.audioLang}.json`).then((r) => r.json()),
        realFetch("/static/demo/captions.json").then((r) => r.json()).catch(() => ({})),
      ]);
      D.fx = fx; D.caps = caps[language] || {};
    }
    D.ch = -1;                              // app start-up answers
    const already = !!window.__akhadaStarted;
    window.__akhadaStarted = true;
    await window.startApp();
    if (already) refreshViews();            // started from the account menu: show the demo data instead
    window.onSaved = null;                  // never sync demo data
    $("language").value = D.audioLang;
    runFrom(chapter);
  }

  // account menu: "Watch Demo" from inside the app, in the app's current language
  // account menu: "Watch Demo" from inside the app asks for the language first, like the entry screen
  const PICK = { "hi-IN": "Hindi", "en-IN": "English", "ta-IN": "Tamil", "bn-IN": "Bengali", "mr-IN": "Marathi", "te-IN": "Telugu",
    "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia" };
  function pickLanguage() {
    document.getElementById("demo-lang")?.remove();
    const current = state.language || "hi-IN";
    const box = document.createElement("div");
    box.id = "demo-lang"; box.className = "demo-sheet"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Choose your language");
    box.innerHTML = `<div class="card"><div class="grabber"></div><b>Choose your language</b>
      <p class="muted">The coach speaks it all through the demo.</p>
      <div class="lang-grid">${Object.entries(PICK).map(([code, en]) =>
        `<button type="button" class="lang-pick${code === current ? " on" : ""}" data-lang="${code}" lang="${code.slice(0, 2)}">
          <b>${esc(LANGUAGE_LABELS[code] || code)}</b><small>${en}</small></button>`).join("")}</div></div>`;
    document.body.appendChild(box);
    box.querySelector(".on")?.focus();
    box.onclick = (e) => {
      const b = e.target.closest("[data-lang]");
      if (b) { box.remove(); start({ language: b.dataset.lang }); }
      else if (e.target === box) box.remove();
    };
  }
  document.getElementById("acct-demo")?.addEventListener("click", () => {
    $("acct-menu")?.classList.add("hidden");
    pickLanguage();
  });

  window.AkhadaDemo = { start, exit, ask: pickLanguage, jump: (i) => (D.on ? runFrom(i) : start({ language: state.language, chapter: i })),
    get on() { return D.on; }, get chapter() { return D.ch; }, chapters: CHAPTERS, power: POWER, _capture: () => D.capture,
    _restore: () => { window.record = realRecord; if (realGeo) navigator.geolocation.getCurrentPosition = realGeo; } };
})();
