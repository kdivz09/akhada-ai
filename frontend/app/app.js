// Akhada AI front end. Settings are kept in localStorage only.
const $ = (id) => document.getElementById(id);
const STORE_KEY = "akhada:v1";

const LANGUAGE_LABELS = {
  "hi-IN": "हिंदी", "en-IN": "English", "ta-IN": "தமிழ்",
  "bn-IN": "বাংলা", "mr-IN": "मराठी", "te-IN": "తెలుగు",
};
const INTENSITY_LABELS = { 1: "😌 Calm", 2: "🙂 Easy", 3: "💪 Energetic", 4: "🔥 Intense", 5: "🦁 Beast mode" };
const EMOJIS = ["⭐", "🏏", "🦁", "👮", "👨‍🏫", "🤠", "🧔", "👩‍🎤", "🥷", "🐯", "🦸", "👳", "🧕", "🤖"];
const COACH_EXAMPLES = [
  { label: "🏏 Cricket uncle", name: "Cricket Uncle", emoji: "🏏", voice: "advait_hi_character", emotion: "shout",
    text: "My strict Malayali uncle who loves cricket and compares every rep to a Sachin century." },
  { label: "👩‍🏫 Strict teacher", name: "Sharma Ma'am", emoji: "👨‍🏫", voice: "simran_hi_news", emotion: "angry",
    text: "A strict school teacher who treats every workout like a board exam and hates excuses." },
  { label: "🎤 Hype rapper", name: "MC Pump", emoji: "👩‍🎤", voice: "aryaman_hi_ads", emotion: "happy",
    text: "A desi hip-hop artist who hypes you up with rhymes and gully swag." },
  { label: "🐯 Jungle guide", name: "Sher Khan", emoji: "🐯", voice: "mukul_hi_suspense", emotion: "whisper",
    text: "A mysterious jungle guide who narrates your workout like a wildlife documentary." },
];

const DEFAULTS = {
  language: "hi-IN",
  coachKey: "dadi",
  customCoaches: [],
  profile: { name: "", age: "", level: "beginner", injuries: "" },
  workout: { duration: "20", focus: "Full body", location: "Gym", equipment: [], notes: "" },
  voice: { intensity: 3, emotion: null, pace: null, pitch: 0, loudness: 1 },
  mode: "quick",
};

let opts = null;          // /api/options
let state = load();
let editingId = null;     // custom coach being edited, or null for new

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return {
      ...structuredClone(DEFAULTS), ...saved,
      profile: { ...DEFAULTS.profile, ...(saved.profile || {}) },
      workout: { ...DEFAULTS.workout, ...(saved.workout || {}) },
      voice: { ...DEFAULTS.voice, ...(saved.voice || {}) },
    };
  } catch { return structuredClone(DEFAULTS); }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function withTags(s) {
  return esc(s).replace(/\[(LAUGH|SIGH|CRY|COUGH)\]/g, '<span class="tag">[$1]</span>');
}

// ---------- coaches ----------

function currentCoach() {
  if (state.coachKey.startsWith("custom:")) {
    const c = state.customCoaches.find((x) => `custom:${x.id}` === state.coachKey);
    if (c) return { ...c, custom: true };
    state.coachKey = "dadi";
  }
  const p = opts.coaches.find((c) => c.key === state.coachKey) || opts.coaches[0];
  return { ...p, custom: false };
}

function renderCoaches() {
  const presets = opts.coaches.map((c) => `
    <button type="button" class="coach${state.coachKey === c.key ? " active" : ""}" data-key="${c.key}">
      <span class="emoji">${c.emoji}</span>${esc(c.name)}
    </button>`);
  const customs = state.customCoaches.map((c) => `
    <button type="button" class="coach${state.coachKey === "custom:" + c.id ? " active" : ""}" data-key="custom:${c.id}">
      <span class="badge">yours</span><span class="edit" data-edit="${c.id}" title="Edit">✎</span>
      <span class="emoji">${esc(c.emoji)}</span>${esc(c.name)}
    </button>`);
  $("coaches").innerHTML = [...presets, ...customs,
    `<button type="button" class="coach add" data-add="1"><span class="emoji">➕</span>Create coach</button>`].join("");
}

$("coaches").addEventListener("click", (e) => {
  const edit = e.target.closest("[data-edit]");
  if (edit) { e.stopPropagation(); openBuilder(edit.dataset.edit); return; }
  const btn = e.target.closest(".coach");
  if (!btn) return;
  if (btn.dataset.add) { openBuilder(null); return; }
  state.coachKey = btn.dataset.key;
  save(); renderCoaches(); syncVoiceUI();
});

// ---------- custom coach builder ----------

function openBuilder(id) {
  editingId = id;
  const c = id ? state.customCoaches.find((x) => x.id === id) : null;
  $("builder-title").textContent = c ? `✎ Edit ${c.name}` : "✨ Create your coach";
  $("cc-name").value = c?.name || "";
  $("cc-emoji").value = c?.emoji || "⭐";
  $("cc-personality").value = c?.personality || "";
  $("cc-voice").value = c?.speaker || "advait_hi_character";
  $("cc-emotion").value = c?.emotion || "happy";
  $("cc-pace").value = c?.pace ?? 1;
  $("cc-pace-val").textContent = `${Number($("cc-pace").value).toFixed(2)}×`;
  $("cc-delete").classList.toggle("hidden", !c);
  $("builder").classList.remove("hidden");
  $("builder").scrollIntoView({ behavior: "smooth", block: "nearest" });
  $("cc-name").focus();
}
function closeBuilder() { $("builder").classList.add("hidden"); editingId = null; }

function builderValues() {
  return {
    name: $("cc-name").value.trim(),
    emoji: $("cc-emoji").value,
    personality: $("cc-personality").value.trim(),
    speaker: $("cc-voice").value,
    emotion: $("cc-emotion").value,
    pace: Number($("cc-pace").value),
  };
}

$("builder-close").onclick = closeBuilder;
$("cc-pace").oninput = () => { $("cc-pace-val").textContent = `${Number($("cc-pace").value).toFixed(2)}×`; };
$("cc-examples").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const ex = COACH_EXAMPLES[b.dataset.i];
  $("cc-name").value = ex.name; $("cc-emoji").value = ex.emoji;
  $("cc-personality").value = ex.text; $("cc-voice").value = ex.voice; $("cc-emotion").value = ex.emotion;
});
$("cc-save").onclick = () => {
  const v = builderValues();
  if (!v.name) { $("cc-name").focus(); return showError("Give your coach a name."); }
  if (v.personality.length < 5) { $("cc-personality").focus(); return showError("Describe your coach's personality (at least a few words)."); }
  hideError();
  if (editingId) {
    Object.assign(state.customCoaches.find((x) => x.id === editingId), v);
    state.coachKey = `custom:${editingId}`;
  } else {
    const id = Date.now().toString(36);
    state.customCoaches.push({ id, ...v });
    state.coachKey = `custom:${id}`;
  }
  save(); closeBuilder(); renderCoaches(); syncVoiceUI();
};
$("cc-delete").onclick = () => {
  state.customCoaches = state.customCoaches.filter((x) => x.id !== editingId);
  if (state.coachKey === `custom:${editingId}`) state.coachKey = "dadi";
  save(); closeBuilder(); renderCoaches(); syncVoiceUI();
};
$("cc-preview").onclick = async () => {
  const v = builderValues();
  const btn = $("cc-preview");
  btn.disabled = true; btn.textContent = "🔊 Loading…";
  try {
    const d = await api("/api/preview", {
      speaker: v.speaker, emotion: v.emotion, pace: v.pace, language: state.language,
    });
    playOnce(d.audio_wav_base64);
  } catch (err) { showError(err.message); }
  finally { btn.disabled = false; btn.textContent = "🔊 Preview voice"; }
};

// ---------- profile ----------

function renderProfileSummary() {
  const p = state.profile;
  const bits = [p.name, p.age && `${p.age} yrs`, p.level].filter(Boolean);
  $("profile-summary").textContent = bits.length ? `· ${bits.join(", ")}` : "· tell your coach about you";
  $("greeting").textContent = p.name ? `Namaste, ${p.name}! Your coach. Your language.` : "Your coach. Your language.";
}
function bindProfile() {
  $("p-name").value = state.profile.name;
  $("p-age").value = state.profile.age;
  $("p-injuries").value = state.profile.injuries;
  for (const [id, key] of [["p-name", "name"], ["p-age", "age"], ["p-injuries", "injuries"]]) {
    $(id).addEventListener("input", () => { state.profile[key] = $(id).value; save(); renderProfileSummary(); });
  }
  bindSeg("p-level", () => state.profile.level, (v) => { state.profile.level = v; renderProfileSummary(); });
  if (!state.profile.name) $("profile-panel").open = true;
  renderProfileSummary();
}

// ---------- segmented buttons ----------

function bindSeg(id, get, set) {
  const el = $(id);
  const single = el.hasAttribute("data-single");
  const paint = () => el.querySelectorAll("button").forEach((b) => {
    const cur = get();
    b.classList.toggle("on", single ? b.dataset.v === String(cur) : cur.includes(b.dataset.v));
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (single) set(b.dataset.v);
    else {
      const cur = get();
      set(cur.includes(b.dataset.v) ? cur.filter((x) => x !== b.dataset.v) : [...cur, b.dataset.v]);
    }
    save(); paint();
  });
  paint();
}

// ---------- workout builder ----------

function bindWorkout() {
  const w = state.workout;
  bindSeg("w-duration", () => w.duration, (v) => { w.duration = v; });
  bindSeg("w-focus", () => w.focus, (v) => { w.focus = v; });
  bindSeg("w-location", () => w.location, (v) => { w.location = v; });
  bindSeg("w-equipment", () => w.equipment, (v) => { w.equipment = v; });
  $("w-notes").value = w.notes;
  $("w-notes").addEventListener("input", () => { w.notes = $("w-notes").value; save(); });
}

// ---------- voice & vibe ----------

function syncVoiceUI() {
  const v = state.voice, c = currentCoach();
  $("v-intensity").value = v.intensity;
  $("v-intensity-val").textContent = INTENSITY_LABELS[v.intensity];
  $("v-emotion").value = v.emotion || "";
  $("v-emotion").options[0].textContent = `Coach default (${c.emotion})`;
  const pace = v.pace ?? c.pace;
  $("v-pace").value = pace;
  $("v-pace-val").textContent = `${Number(pace).toFixed(2)}×${v.pace == null ? " (coach)" : ""}`;
  $("v-pitch").value = v.pitch;
  $("v-pitch-val").textContent = (v.pitch > 0 ? "+" : "") + Number(v.pitch).toFixed(2);
  $("v-loud").value = v.loudness;
  $("v-loud-val").textContent = `${Number(v.loudness).toFixed(2)}×`;
  $("voice-summary").textContent = `· ${INTENSITY_LABELS[v.intensity]}, ${v.emotion || c.emotion}`;
}
function bindVoice() {
  $("v-emotion").innerHTML = `<option value="">Coach default</option>` +
    opts.emotions.map((e) => `<option value="${e}">${e}</option>`).join("");
  const on = (id, fn) => $(id).addEventListener("input", () => { fn(Number($(id).value)); save(); syncVoiceUI(); });
  on("v-intensity", (x) => { state.voice.intensity = x; });
  on("v-pace", (x) => { state.voice.pace = x; });
  on("v-pitch", (x) => { state.voice.pitch = x; });
  on("v-loud", (x) => { state.voice.loudness = x; });
  $("v-emotion").addEventListener("change", () => { state.voice.emotion = $("v-emotion").value || null; save(); syncVoiceUI(); });
  $("v-reset").onclick = () => { state.voice = { ...DEFAULTS.voice, intensity: state.voice.intensity }; save(); syncVoiceUI(); };
  syncVoiceUI();
}

// ---------- API ----------

async function api(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    throw new Error(Array.isArray(d) ? d.map((x) => `${x.loc?.slice(-1)[0]}: ${x.msg}`).join("; ") : d || `HTTP ${res.status}`);
  }
  return data;
}
function showError(msg) { $("error").textContent = `⚠️ ${msg}`; $("error").classList.remove("hidden"); }
function hideError() { $("error").classList.add("hidden"); }
function setStatus(text) { $("status").classList.toggle("hidden", !text); $("status-text").textContent = text || ""; }

function buildRequest() {
  const c = currentCoach(), p = state.profile, w = state.workout, v = state.voice;
  const age = parseInt(p.age, 10);
  return {
    mode: state.mode,
    language: state.language,
    coach: c.custom ? "dadi" : c.key,
    custom_coach: c.custom ? { name: c.name, emoji: c.emoji, personality: c.personality, speaker: c.speaker, emotion: c.emotion, pace: c.pace } : null,
    profile: { name: p.name.trim(), age: age >= 10 && age <= 100 ? age : null, level: p.level, injuries: p.injuries.trim() },
    workout: { duration_min: parseInt(w.duration, 10), focus: w.focus, location: w.location, equipment: w.equipment, notes: w.notes.trim() },
    voice: { pace: v.pace, pitch: v.pitch, loudness: v.loudness, emotion: v.emotion },
    intensity: v.intensity,
  };
}

async function generate() {
  hideError();
  stopGuided();
  $("quick-result").classList.add("hidden");
  $("guided-result").classList.add("hidden");
  $("powered").classList.add("hidden");
  $("go").disabled = true;

  const guided = state.mode === "guided";
  setStatus(`🧠 Sarvam 105B is planning your ${state.workout.duration}-minute ${state.workout.focus.toLowerCase()} workout…`);
  const t = setTimeout(() => setStatus(guided
    ? "🔊 Bulbul v4 Pro is recording every cue in your coach's voice…"
    : "🔊 Bulbul v4 Pro is warming up your coach's voice…"), 2500);
  try {
    const d = await api("/api/coach", buildRequest());
    guided ? showGuided(d) : showQuick(d);
    $("t-llm").textContent = `${d.timings.llm_s}s`;
    $("t-tts").textContent = `${d.timings.tts_s}s`;
    $("powered").classList.remove("hidden");
  } catch (err) {
    showError(`Something went wrong: ${err.message}`);
  } finally {
    clearTimeout(t); setStatus(""); $("go").disabled = false;
  }
}

// ---------- quick result ----------

function showQuick(d) {
  $("q-coach").textContent = `${d.coach.emoji} ${d.coach.name} says`;
  $("q-emotion").textContent = `<${d.emotion}>`;
  $("q-script").innerHTML = withTags(d.script);
  $("q-title").textContent = d.title;
  $("q-plan").innerHTML = d.plan.map((p) => `
    <li><span>${esc(p.exercise)}</span><span class="sets">${esc(p.sets)} × ${esc(p.reps)}</span></li>`).join("");
  $("q-audio").src = `data:audio/wav;base64,${d.audio_wav_base64}`;
  $("quick-result").classList.remove("hidden");
  $("q-audio").play().catch(() => {});
}
$("q-replay").onclick = () => { $("q-audio").currentTime = 0; $("q-audio").play(); };

// ---------- guided workout player ----------

const player = $("player");
const G = { segs: [], i: -1, phase: "idle", set: 1, timer: null, left: 0, paused: false, coach: null };

function playOnce(b64) { player.onended = null; player.src = `data:audio/wav;base64,${b64}`; player.play().catch(() => {}); }

function beep(freq = 880, ms = 180) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    o.start(); o.stop(ctx.currentTime + ms / 1000);
  } catch { /* no audio context */ }
}

function showGuided(d) {
  G.segs = d.segments; G.coach = d.coach; G.i = -1; G.phase = "idle";
  $("g-title").textContent = d.title;
  const n = d.segments.filter((s) => s.type === "exercise").length;
  $("g-meta").textContent = `${d.coach.emoji} ${d.coach.name} · ${n} exercises · Bulbul v4 Pro`;
  renderGuided();
  $("guided-result").classList.remove("hidden");
}

function segLabel(s) {
  if (s.type === "intro") return "Warm-up";
  if (s.type === "outro") return "Cool-down";
  return s.exercise;
}

function renderGuided() {
  const s = G.segs[G.i];
  const exIdx = G.segs.slice(0, G.i + 1).filter((x) => x.type === "exercise").length;
  const total = G.segs.filter((x) => x.type === "exercise").length;
  $("g-count").textContent = G.phase === "idle" ? `${total} exercises` : `${exIdx} / ${total}`;
  $("g-progress").style.width = `${G.phase === "finished" ? 100 : Math.max(0, G.i) / G.segs.length * 100}%`;

  const labels = {
    idle: "Ready when you are", speaking: `${G.coach.emoji} ${G.coach.name} is speaking`,
    set: "Your turn", rest: "Rest", finished: "Workout complete 🎉",
  };
  $("g-state").textContent = labels[G.phase];
  $("g-name").textContent = s ? segLabel(s) : "Press start";
  const sets = s?.type === "exercise" ? parseInt(s.sets, 10) || 3 : 0;
  $("g-sets").textContent = s?.type === "exercise"
    ? (G.phase === "set" ? `Set ${G.set} of ${sets} · ${s.reps} reps` : G.phase === "rest" ? `Next: set ${G.set + 1} of ${sets}` : `${sets} sets × ${s.reps} reps · ${s.rest_seconds}s rest`)
    : "";
  $("g-text").innerHTML = s && G.phase !== "rest" ? withTags(s.text) : "";
  $("g-timer").classList.toggle("hidden", G.phase !== "rest");
  $("g-timer").textContent = `${G.left}s`;

  $("g-start").classList.toggle("hidden", !(G.phase === "idle" || G.phase === "finished"));
  $("g-start").textContent = G.phase === "finished" ? "↺ Do it again" : "▶ Start workout";
  $("g-done").classList.toggle("hidden", G.phase !== "set");
  $("g-done").textContent = s && G.set >= sets ? "✓ Last set done" : "✓ Set done";
  $("g-pause").classList.toggle("hidden", !(G.phase === "speaking" || G.phase === "rest"));
  $("g-pause").textContent = G.paused ? "▶ Resume" : "⏸ Pause";
  $("g-skip").classList.toggle("hidden", G.phase === "idle" || G.phase === "finished");

  $("g-steps").innerHTML = G.segs.map((x, i) => {
    const cls = i < G.i || G.phase === "finished" ? "done" : i === G.i ? "current" : "";
    const ic = cls === "done" ? "✅" : cls === "current" ? "▶" : x.type === "exercise" ? "•" : x.type === "intro" ? "🔥" : "🧘";
    const meta = x.type === "exercise" ? `${esc(x.sets)} × ${esc(x.reps)}` : "";
    return `<li class="${cls}"><span class="ic">${ic}</span><span class="nm">${esc(segLabel(x))}</span><span>${meta}</span></li>`;
  }).join("");
}

function playSeg(i) {
  clearInterval(G.timer);
  G.paused = false;
  if (i >= G.segs.length) { G.phase = "finished"; G.i = G.segs.length - 1; beep(660); beep(990, 300); renderGuided(); return; }
  G.i = i; G.phase = "speaking"; G.set = 1;
  renderGuided();
  player.src = `data:audio/wav;base64,${G.segs[i].audio_wav_base64}`;
  player.onended = afterSpeech;
  player.play().catch(() => afterSpeech());
}

function afterSpeech() {
  const s = G.segs[G.i];
  if (s.type === "exercise") { G.phase = "set"; renderGuided(); }
  else playSeg(G.i + 1);
}

function setDone() {
  const s = G.segs[G.i];
  const sets = parseInt(s.sets, 10) || 3;
  if (G.set >= sets) { playSeg(G.i + 1); return; }
  startRest(s.rest_seconds || 45);
}

function startRest(seconds) {
  G.phase = "rest"; G.left = seconds; G.paused = false;
  renderGuided();
  clearInterval(G.timer);
  G.timer = setInterval(() => {
    if (G.paused) return;
    G.left -= 1;
    if (G.left <= 3 && G.left > 0) beep(660, 120);
    if (G.left <= 0) { clearInterval(G.timer); beep(990, 300); G.set += 1; G.phase = "set"; }
    renderGuided();
  }, 1000);
}

function stopGuided() {
  clearInterval(G.timer); player.pause(); player.onended = null;
  G.phase = "idle"; G.i = -1; G.paused = false;
}

$("g-start").onclick = () => playSeg(0);
$("g-done").onclick = setDone;
$("g-pause").onclick = () => {
  G.paused = !G.paused;
  if (G.phase === "speaking") G.paused ? player.pause() : player.play();
  renderGuided();
};
$("g-skip").onclick = () => {
  player.pause();
  if (G.phase === "speaking") { player.onended = null; afterSpeech(); }
  else if (G.phase === "rest") { clearInterval(G.timer); G.set += 1; G.phase = "set"; renderGuided(); }
  else playSeg(G.i + 1);
};

// ---------- init ----------

async function init() {
  opts = await (await fetch("/api/options")).json();

  $("language").innerHTML = Object.keys(opts.languages)
    .map((code) => `<option value="${code}">${LANGUAGE_LABELS[code] || code}</option>`).join("");
  $("language").value = state.language;
  $("language").onchange = () => { state.language = $("language").value; save(); };

  $("cc-emoji").innerHTML = EMOJIS.map((e) => `<option>${e}</option>`).join("");
  $("cc-voice").innerHTML = Object.entries(opts.voices).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("cc-emotion").innerHTML = opts.emotions.map((e) => `<option value="${e}">${e}</option>`).join("");
  $("cc-examples").innerHTML = "Try: " + COACH_EXAMPLES.map((x, i) => `<button type="button" data-i="${i}">${x.label}</button>`).join("");

  renderCoaches();
  bindProfile();
  bindWorkout();
  bindVoice();
  bindSeg("mode", () => state.mode, (v) => { state.mode = v; });
  $("go").onclick = generate;
}

init().catch((e) => showError(`Could not load the app: ${e.message}`));
