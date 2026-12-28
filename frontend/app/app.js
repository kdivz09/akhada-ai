// Akhada AI front end. Settings are kept in localStorage only.
const $ = (id) => document.getElementById(id);
const STORE_KEY = "akhada:v1";
const ic = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const stage = (patch) => window.AkhadaStage?.set(patch);   // the 3D akhada (stage.js); the app works without it

const LANGUAGE_LABELS = {
  "hi-IN": "हिंदी", "en-IN": "English", "ta-IN": "தமிழ்",
  "bn-IN": "বাংলা", "mr-IN": "मराठी", "te-IN": "తెలుగు",
  "gu-IN": "ગુજરાતી", "kn-IN": "ಕನ್ನಡ", "ml-IN": "മലയാളം", "pa-IN": "ਪੰਜਾਬੀ", "od-IN": "ଓଡ଼ିଆ",
};
// The headline is always in the coach's language: [line 1, line 2, font for the script]
const HEADLINES = {
  "hi-IN": ["आपका कोच।", "आपकी भाषा।", "Devanagari"], "en-IN": ["Your coach.", "Your language.", "Latin"],
  "ta-IN": ["உங்கள் கோச்.", "உங்கள் மொழி.", "Tamil"], "bn-IN": ["আপনার কোচ।", "আপনার ভাষা।", "Bangla"],
  "mr-IN": ["तुमचा कोच.", "तुमची भाषा.", "Devanagari"], "te-IN": ["మీ కోచ్.", "మీ భాష.", "Telugu"],
  "gu-IN": ["તમારો કોચ.", "તમારી ભાષા.", "Gujarati"], "kn-IN": ["ನಿಮ್ಮ ಕೋಚ್.", "ನಿಮ್ಮ ಭಾಷೆ.", "Kannada"],
  "ml-IN": ["നിങ്ങളുടെ കോച്ച്.", "നിങ്ങളുടെ ഭാഷ.", "Malayalam"], "pa-IN": ["ਤੁਹਾਡਾ ਕੋਚ।", "ਤੁਹਾਡੀ ਭਾਸ਼ਾ।", "Gurmukhi"],
  "od-IN": ["ଆପଣଙ୍କ କୋଚ୍।", "ଆପଣଙ୍କ ଭାଷା।", "Odia"],
};
const COACH_ICONS = { major: "medal-military", dadi: "hand-heart", hero: "film-slate", guru: "flower-lotus", gully: "cricket" };
// The move behind each focus; the stage turns to the equipment for it, before a workout is running
const FOCUS_MOVE = { "Full body": "squat", Chest: "pushup", Back: "row", Legs: "lunge", Arms: "curl", Shoulders: "press", Core: "crunch", Cardio: "jack", "Yoga and stretching": "stretch" };
const FEMALE_RELATIONS = ["Mummy", "Nani", "Dadi", "Amma"];
const INTENSITY_LABELS = { 1: "Calm", 2: "Easy", 3: "Energetic", 4: "Intense", 5: "Beast mode" };
const EMOJIS = ["⭐", "🏏", "🦁", "👮", "👨‍🏫", "🤠", "🧔", "👩‍🎤", "🥷", "🐯", "🦸", "👳", "🧕", "🤖"];
const COACH_EXAMPLES = [
  { label: "Cricket uncle", name: "Cricket Uncle", emoji: "🏏", voice: "advait_hi_character", emotion: "shout",
    text: "My strict Malayali uncle who loves cricket and compares every rep to a Sachin century." },
  { label: "Strict teacher", name: "Sharma Ma'am", emoji: "👨‍🏫", voice: "simran_hi_news", emotion: "angry",
    text: "A strict school teacher who treats every workout like a board exam and hates excuses." },
  { label: "Hype rapper", name: "MC Pump", emoji: "👩‍🎤", voice: "aryaman_hi_ads", emotion: "happy",
    text: "A desi hip-hop artist who hypes you up with rhymes and gully swag." },
  { label: "Jungle guide", name: "Sher Khan", emoji: "🐯", voice: "mukul_hi_suspense", emotion: "whisper",
    text: "A mysterious jungle guide who narrates your workout like a wildlife documentary." },
];

const DEFAULTS = {
  language: "hi-IN",
  coachKey: "dadi",
  customCoaches: [],
  profile: { name: "", age: "", level: "beginner", injuries: "", health: "" },
  workout: { duration: "20", focus: "Full body", location: "Gym", equipment: [], notes: "", fasting: "", fastDate: "" },
  voice: { intensity: 3, emotion: null, pace: null, pitch: 0, loudness: 1 },
  mode: "quick",
  who: "me",
  parent: { relation: "Mummy", name: "", age: "", language: "ta-IN", conditions: "", note: "", health: "" },
  history: [],   // {id, date, title, focus, duration_min, completed, journal, for_parent}
  dietMode: "photo",   // Diet Dost input: "photo" or "text"
  lensMode: "photo",   // Gym Lens input: "photo" or "text"
  air: null,           // {at, text, bad, summary}: last air and weather check (no location is stored)
};

let opts = null;          // /api/options
let state = load();
let editingId = null;     // custom coach being edited, or null for new
let pendingClip = null;   // {b64, mime} recorded in the builder for "my own voice"

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return {
      ...structuredClone(DEFAULTS), ...saved,
      profile: { ...DEFAULTS.profile, ...(saved.profile || {}) },
      workout: { ...DEFAULTS.workout, ...(saved.workout || {}) },
      voice: { ...DEFAULTS.voice, ...(saved.voice || {}) },
      parent: { ...DEFAULTS.parent, ...(saved.parent || {}) },
      history: Array.isArray(saved.history) ? saved.history : [],
    };
  } catch { return structuredClone(DEFAULTS); }
}
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); paintGo(); }

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function withTags(s) {
  return esc(s).replace(/\[(LAUGH|SIGH|CRY|COUGH)\]/g, '<span class="tag">[$1]</span>');
}

// ---------- coaches ----------

// What the server needs to rebuild a custom coach (with the voice clip for "my own voice").
function coachPayload(c) {
  const p = { name: c.name, emoji: c.emoji, personality: c.personality, speaker: c.speaker, emotion: c.emotion, pace: c.pace };
  if (c.speaker === "my_voice" && c.voiceClip) { p.voice_clip_b64 = c.voiceClip; p.voice_clip_mime = c.voiceClipMime || "audio/webm"; }
  return p;
}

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
  const card = (key, face, c, extra) => {
    const on = state.coachKey === key;
    return `<div class="coach${on ? " active" : ""}" data-key="${key}">
      <button type="button" class="pick" aria-pressed="${on}"><span class="emoji">${face}</span><b>${esc(c.name)}</b>
        <span class="tagline">${esc(c.tagline || "")}</span></button>${extra}</div>`;
  };
  const presets = opts.coaches.map((c) => card(c.key, COACH_ICONS[c.key] ? ic(COACH_ICONS[c.key]) : esc(c.emoji), c,
    `<button type="button" class="hear" data-hear="${c.key}" aria-label="Hear ${esc(c.name)}">${ic("speaker")} Hear</button>`));
  const customs = state.customCoaches.map((c) => card(`custom:${c.id}`, esc(c.emoji), { ...c, tagline: c.personality },
    `<button type="button" class="hear" data-edit="${c.id}" aria-label="Edit ${esc(c.name)}">${ic("pencil-simple")} Edit</button>`));
  $("coaches").innerHTML = [...presets, ...customs,
    `<div class="coach add" data-add="1"><button type="button" class="pick"><span class="emoji">${ic("plus")}</span><b>Create a coach</b><span class="tagline">Your uncle, a rapper, or your own voice.</span></button></div>`].join("");
  stage({ coach: COACH_ICONS[state.coachKey] ? state.coachKey : "custom" });   // each coach shifts the warmth of the daylight
}

// Short voice samples, so people can hear a coach before choosing (from user testing).
const sampleCache = new Map();
async function hearCoach(el) {
  const key = el.dataset.hear;
  const ck = `${key}|${state.language}`;
  el.classList.add("loading");
  try {
    if (!sampleCache.has(ck)) {
      const d = await api("/api/preview", { coach: key, language: state.language });
      sampleCache.set(ck, d.audio_wav_base64);
    }
    playOnce(sampleCache.get(ck));
  } catch (err) { showError(err.message); }
  finally { el.classList.remove("loading"); }
}

$("coaches").addEventListener("click", (e) => {
  const hear = e.target.closest("[data-hear]");
  if (hear) { e.stopPropagation(); hearCoach(hear); return; }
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
  $("builder-title").textContent = c ? `Edit ${c.name}` : "Create your coach";
  $("cc-name").value = c?.name || "";
  $("cc-emoji").value = c?.emoji || "⭐";
  $("cc-personality").value = c?.personality || "";
  $("cc-voice").value = c?.speaker || "advait_hi_character";
  $("cc-emotion").value = c?.emotion || "happy";
  $("cc-pace").value = c?.pace ?? 1;
  $("cc-pace-val").textContent = `${Number($("cc-pace").value).toFixed(2)}×`;
  $("cc-delete").classList.toggle("hidden", !c);
  pendingClip = c?.voiceClip ? { b64: c.voiceClip, mime: c.voiceClipMime } : null;
  $("cc-consent").checked = !!pendingClip;
  syncMyVoice();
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
    voiceClip: $("cc-voice").value === "my_voice" ? pendingClip?.b64 || null : null,
    voiceClipMime: pendingClip?.mime || "audio/webm",
  };
}

function syncMyVoice() {
  const mine = $("cc-voice").value === "my_voice";
  $("cc-myvoice").classList.toggle("hidden", !mine);
  $("cc-emotion").disabled = mine;   // cloned voices keep your own tone
  $("cc-record").disabled = !$("cc-consent").checked;
  $("cc-clip").classList.toggle("hidden", !pendingClip);
  if (pendingClip) $("cc-clip").src = `data:${pendingClip.mime};base64,${pendingClip.b64}`;
}
$("cc-voice").addEventListener("change", syncMyVoice);
$("cc-consent").addEventListener("change", syncMyVoice);
$("cc-record").onclick = async () => {
  try {
    const blob = await record($("cc-record"), 20);
    if (!blob) return;
    if (blob.size < 4000) return showError("That recording was too short. Record about 15 seconds.");
    const b64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.readAsDataURL(blob); });
    pendingClip = { b64, mime: (blob.type || "audio/webm").split(";")[0] };
    syncMyVoice();
  } catch (err) { showError(err.message); }
};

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
  if (v.speaker === "my_voice" && !v.voiceClip) return showError("Tick the consent box and record your voice first.");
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
  btn.disabled = true; btn.innerHTML = `${ic("speaker")} Loading…`;
  try {
    if (v.speaker === "my_voice" && !v.voiceClip) throw new Error("Tick the consent box and record your voice first.");
    const d = await api("/api/preview", {
      speaker: v.speaker, emotion: v.emotion, pace: v.pace, language: state.language,
      ...(v.voiceClip ? { voice_clip_b64: v.voiceClip, voice_clip_mime: v.voiceClipMime } : {}),
    });
    playOnce(d.audio_wav_base64);
  } catch (err) { showError(err.message); }
  finally { btn.disabled = false; btn.innerHTML = `${ic("speaker")} Preview voice`; }
};

// ---------- language ----------

function paintLanguage() {
  const [one, two, script] = HEADLINES[state.language] || HEADLINES["en-IN"];
  const h = $("headline");
  h.lang = state.language;
  h.innerHTML = `<span>${one}</span><span>${two}</span>`;
  document.documentElement.style.setProperty("--script", `"Anek ${script}"`);
  $("scripts").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.code === state.language));
}
function setLanguage(code) {
  state.language = code; $("language").value = code; save(); paintLanguage();
}
$("scripts").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setLanguage(b.dataset.code); });

// ---------- profile ----------

function renderProfileSummary() {
  const p = state.profile;
  const bits = [p.name, p.age && `${p.age} yrs`, p.level].filter(Boolean);
  $("profile-summary").textContent = bits.length ? `· ${bits.join(", ")}` : "· tell your coach about you";
  $("greeting").textContent = p.name ? `Namaste, ${p.name}` : "A fitness coach that talks you through it";
}
function bindProfile() {
  $("p-name").value = state.profile.name;
  $("p-age").value = state.profile.age;
  $("p-injuries").value = state.profile.injuries;
  for (const [id, key] of [["p-name", "name"], ["p-age", "age"], ["p-injuries", "injuries"]]) {
    $(id).addEventListener("input", () => { state.profile[key] = $(id).value; save(); renderProfileSummary(); });
  }
  bindSeg("p-level", () => state.profile.level, (v) => { state.profile.level = v; renderProfileSummary(); });
  renderProfileSummary();
}

// ---------- segmented buttons ----------

function bindSeg(id, get, set) {
  const el = $(id);
  const single = el.hasAttribute("data-single");
  const paint = () => el.querySelectorAll("button").forEach((b) => {
    const cur = get();
    const on = single ? b.dataset.v === String(cur) : cur.includes(b.dataset.v);
    b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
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
  segPainters.push(paint);
}

// ---------- workout builder ----------

function showFocus() { if (G.phase === "idle" && G.i < 0) stage({ move: FOCUS_MOVE[state.workout.focus] || "squat" }); }

// The main button always says what it will make.
function paintGo() {
  const w = state.workout;
  $("go-label").textContent = `Build ${w.duration} min · ${w.focus === "Yoga and stretching" ? "Yoga" : w.focus}`;
}

function bindWorkout() {
  const w = state.workout;
  bindSeg("w-duration", () => w.duration, (v) => { w.duration = v; });
  bindSeg("w-focus", () => w.focus, (v) => { w.focus = v; showFocus(); });
  bindSeg("w-location", () => w.location, (v) => { w.location = v; });
  bindSeg("w-equipment", () => w.equipment, (v) => { w.equipment = v; });
  if (w.fastDate !== today()) w.fasting = "";   // a fast is for one day only
  bindSeg("w-fast", () => w.fasting || "", (v) => { w.fasting = v; w.fastDate = today(); });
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
function showError(msg) { $("error").textContent = `${msg}`; $("error").classList.remove("hidden"); }
$("error").onclick = hideError;
function hideError() { $("error").classList.add("hidden"); }
function setStatus(text) {
  stage({ busy: !!text });   // the light swells while Sarvam is thinking
  $("status").classList.toggle("hidden", !text); $("status-text").textContent = text || "";
}

function buildRequest() {
  const c = currentCoach(), p = state.profile, w = state.workout, v = state.voice;
  const age = parseInt(p.age, 10);
  return {
    mode: state.mode,
    language: state.language,
    coach: c.custom ? "dadi" : c.key,
    custom_coach: c.custom ? coachPayload(c) : null,
    profile: { name: p.name.trim(), age: age >= 10 && age <= 100 ? age : null, level: p.level, injuries: p.injuries.trim(), health: (p.health || "").slice(0, 300) },
    workout: { duration_min: parseInt(w.duration, 10), focus: w.focus, location: w.location, equipment: w.equipment, notes: w.notes.trim(),
      outside: freshAir()?.text || "", comeback_days: state.who === "me" ? Math.min(daysSinceLast() ?? 0, 365) : 0,
      fasting: w.fastDate === today() ? w.fasting || "" : "", local_hour: new Date().getHours() },
    voice: { pace: v.pace, pitch: v.pitch, loudness: v.loudness, emotion: v.emotion },
    intensity: v.intensity,
    history: state.history.filter((h) => !h.for_parent).slice(-5).map((h) => ({
      date: h.date, title: h.title, focus: h.focus, duration_min: h.duration_min,
      completed: !!h.completed, journal: h.journal || "",
    })),
    parent: state.who === "parent" ? {
      relation: state.parent.relation, name: state.parent.name.trim(),
      age: (() => { const a = parseInt(state.parent.age, 10); return a >= 30 && a <= 100 ? a : null; })(),
      language: state.parent.language, conditions: state.parent.conditions.trim(), health: (state.parent.health || "").slice(0, 300), note: state.parent.note.trim(),
      gender: FEMALE_RELATIONS.includes(state.parent.relation) ? "Female" : "Male",
    } : null,
  };
}

// `over` runs a one-off workout (chai-break, comeback) without changing the saved builder settings.
async function generate(over = null) {
  const req = buildRequest();
  if (over) {
    Object.assign(req.workout, over.workout || {});
    if (over.mode) req.mode = over.mode;
    if (over.intensity) req.intensity = over.intensity;
  }
  hideError();
  stopGuided();
  $("quick-result").classList.add("hidden");
  $("guided-result").classList.add("hidden");
  $("powered").classList.add("hidden");
  $("safety").classList.add("hidden");
  $("journal").classList.add("hidden");
  $("go").disabled = true;

  const guided = req.mode === "guided";
  const forParent = state.who === "parent";
  setStatus(`Sarvam 105B is planning ${forParent ? `${state.parent.relation}'s` : "your"} ${req.workout.duration_min}-minute ${req.workout.focus.toLowerCase()} workout…`);
  const t1 = setTimeout(() => setStatus("Sarvam Prism is checking it is safe…"), 2200);
  const t2 = setTimeout(() => setStatus(guided
    ? "Bulbul v4 Pro is recording every cue in your coach's voice…"
    : "Bulbul v4 Pro is warming up your coach's voice…"), 4000);
  try {
    const d = await api("/api/coach", req);
    G.historyId = addHistory(d);
    showSafety(d.safety, forParent);
    guided ? showGuided(d) : showQuick(d);
    // The main button sticks to the screen, so the result can land far from where it was pressed.
    $("safety").scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
    $("t-llm").textContent = `${d.timings.llm_s}s`;
    $("t-tts").textContent = `${d.timings.tts_s}s`;
    $("powered").classList.remove("hidden");
  } catch (err) {
    showError(`Something went wrong: ${err.message}`);
  } finally {
    clearTimeout(t1); clearTimeout(t2); setStatus(""); $("go").disabled = false;
  }
}

function showSafety(s, forParent) {
  if (!s) return;
  const el = $("safety");
  const who = forParent ? `${state.parent.relation}'s` : "your";
  el.className = "safety";
  if (s.regenerated && s.verdict === "safe") {
    el.innerHTML = `${ic("shield-check")}<span><b>Safety-checked by Sarvam Prism.</b> The first plan looked risky for ${who} age or injuries, so it was rebuilt with gentler exercises.</span>`;
  } else if (s.verdict === "safe") {
    el.innerHTML = `${ic("shield-check")}<span><b>Safety-checked by Sarvam Prism.</b> This plan suits ${who} profile.</span>`;
  } else {
    el.classList.add("warn");
    el.innerHTML = `${ic("warning")}<span><b>Take it easy.</b> Sarvam Prism thinks some moves may be hard for ${who} profile. Skip anything that hurts.</span>`;
  }
  el.classList.remove("hidden");
}

// ---------- quick result ----------

function showQuick(d) {
  const m = d.message;
  $("q-message").classList.toggle("hidden", !m);
  if (m) {
    $("q-message-text").textContent = m.text;
    $("q-message-orig").textContent = `You wrote: “${m.original}”`;
  }
  $("q-done").disabled = false;
  $("q-done").classList.remove("done-state");
  $("q-done").innerHTML = `${ic("check")} I did this workout`;
  $("q-coach").textContent = `${d.coach.name} says`;
  $("q-emotion").textContent = `<${d.emotion}>`;
  $("q-script").innerHTML = withTags(d.script);
  $("q-title").textContent = d.title;
  $("q-plan").innerHTML = d.plan.map((p) => `
    <li><button type="button" class="ex" data-ex="${esc(p.exercise)}">${esc(p.exercise)}</button><span class="sets">${esc(p.sets)} × ${esc(p.reps)}</span></li>`).join("");
  if (d.plan[0]) stage({ move: AkhadaDemos.pick(d.plan[0].exercise, "exercise") });
  $("q-audio").src = `data:audio/wav;base64,${d.audio_wav_base64}`;
  $("quick-result").classList.remove("hidden");
  if (m) {   // play the child's message first, then the coach
    playOnce(m.audio_wav_base64);
    player.onended = () => { player.onended = null; $("q-audio").play().catch(() => {}); };
  } else {
    $("q-audio").play().catch(() => {});
  }
}
$("q-done").onclick = () => {
  completeHistory(G.historyId);
  $("q-done").disabled = true;
  $("q-done").classList.add("done-state");
  $("q-done").innerHTML = `${ic("check-circle")} Logged! Check your streak in History`;
  window.AkhadaStage?.celebrate();
};
// Tap an exercise to see its equipment
$("q-plan").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ex]");
  if (b) stage({ move: AkhadaDemos.pick(b.dataset.ex, "exercise") });
});
$("q-replay").onclick = () => { $("q-audio").currentTime = 0; $("q-audio").play(); };

// ---------- guided workout player ----------

const player = $("player");
const VO = { on: false, stage: "hello", audio: new Audio(), lines: new Map(), doneSaid: false };
const G = { segs: [], i: -1, phase: "idle", set: 1, timer: null, left: 0, paused: false, coach: null, historyId: null };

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
  $("g-meta").textContent = `${d.coach.name} · ${n} exercises · Bulbul v4 Pro`;
  renderGuided();
  $("guided-result").classList.remove("hidden");
  if (d.segments.some((x) => x.type === "exercise" && window.AkhadaSpotter?.supports(x.exercise))) AkhadaSpotter.preload();
}

function segLabel(s) {
  if (s.type === "message") return "Your message";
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
    idle: "Ready when you are", speaking: `${G.coach?.name} is speaking`,
    set: "Your turn", rest: "Rest", finished: "Workout complete",
  };
  $("g-state").textContent = labels[G.phase];
  $("g-name").textContent = s ? segLabel(s) : "Press start";
  const sets = s?.type === "exercise" ? parseInt(s.sets, 10) || 3 : 0;
  $("g-sets").textContent = s?.type === "exercise"
    ? (G.phase === "set" ? `Set ${G.set} of ${sets} · ${s.reps} reps` : G.phase === "rest" ? `Next: set ${G.set + 1} of ${sets}` : `${sets} sets × ${s.reps} reps · ${s.rest_seconds}s rest`)
    : "";
  $("g-text").innerHTML = s && G.phase !== "rest" ? withTags(s.text) : "";
  // Animated stick-figure demo of the current move (or the next one while resting).
  const demoSeg = G.phase === "rest" ? s : s && G.phase !== "finished" ? s : null;
  const demoKey = demoSeg ? `${G.i}:${demoSeg.exercise || demoSeg.type}` : "";
  if (demoKey !== G.demoKey) {
    G.demoKey = demoKey;
    if (demoSeg && demoSeg.type !== "message" && window.AkhadaDemos) AkhadaDemos.mount(VO.on ? $("vo-demo") : $("g-demo"), demoSeg.exercise, demoSeg.type);
    else if (window.AkhadaDemos) AkhadaDemos.stop();
  }
  $("g-demo").classList.toggle("hidden", !demoKey || demoSeg?.type === "message");
  $("g-timer").classList.toggle("hidden", G.phase !== "rest");
  $("g-timer").textContent = `${G.left}s`;

  $("g-start").classList.toggle("hidden", !(G.phase === "idle" || G.phase === "finished"));
  $("g-start").innerHTML = G.phase === "finished" ? `${ic("arrow-counter-clockwise")} Do it again` : `${ic("play")} Start workout`;
  $("g-done").classList.toggle("hidden", G.phase !== "set");
  $("g-voicelog").classList.toggle("hidden", G.phase !== "set");
  $("g-spot").classList.toggle("hidden", !(G.phase === "set" && s?.type === "exercise" && window.AkhadaSpotter?.supports(s.exercise)));
  $("g-done").innerHTML = `${ic("check")} ${s && G.set >= sets ? "Last set done" : "Set done"}`;
  $("g-pause").classList.toggle("hidden", !(G.phase === "speaking" || G.phase === "rest"));
  $("g-pause").innerHTML = G.paused ? `${ic("play")} Resume` : `${ic("pause")} Pause`;
  $("g-skip").classList.toggle("hidden", G.phase === "idle" || G.phase === "finished");
  $("g-hands").classList.toggle("hidden", G.phase === "idle" || G.phase === "finished");
  $("g-hands").classList.toggle("on", !!HF.stream);

  $("g-steps").innerHTML = G.segs.map((x, i) => {
    const cls = i < G.i || G.phase === "finished" ? "done" : i === G.i ? "current" : "";
    const mark = cls === "done" ? ic("check-circle") : cls === "current" ? ic("play") : x.type === "exercise" ? "" : x.type === "intro" ? ic("fire") : ic("flower-lotus");
    const meta = x.type === "exercise" ? `${esc(x.sets)} × ${esc(x.reps)}` : "";
    return `<li class="${cls}"><span class="ic">${mark}</span><span class="nm">${esc(segLabel(x))}</span><span>${meta}</span></li>`;
  }).join("");
  if (VO.on) voPaint();
  paintHud(s, sets, labels[G.phase]);
}

// The big read-out over the stage, readable from across the room (wide screens).
function paintHud(s, sets, label) {
  const training = !!s && G.phase !== "idle" && G.phase !== "finished", rest = G.phase === "rest";
  document.body.classList.toggle("training", training);
  $("hud").classList.toggle("resting", rest);
  $("hud-phase").textContent = training ? label : "";
  $("hud-name").textContent = !training ? "" : rest ? G.left : segLabel(s);
  $("hud-sets").textContent = !training || s.type !== "exercise" ? ""
    : rest ? `Then set ${G.set + 1} of ${sets}: ${s.exercise}` : `Set ${G.set} of ${sets} · ${s.reps} reps`;
  if (training && s.type !== "message") stage({ move: AkhadaDemos.pick(s.exercise, s.type) });
  else if (!training) showFocus();
}

function playSeg(i) {
  clearInterval(G.timer);
  G.paused = false;
  if (i >= G.segs.length) {
    G.phase = "finished"; G.i = G.segs.length - 1; beep(660); beep(990, 300); renderGuided();
    completeHistory(G.historyId);
    window.AkhadaStage?.celebrate();
    $("journal-text").textContent = "";
    $("journal").classList.remove("hidden");
    $("journal").scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  $("g-setlog").classList.add("hidden");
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
  stopHandsFree();
  clearInterval(G.timer); player.pause(); player.onended = null;
  G.phase = "idle"; G.i = -1; G.paused = false;
  document.body.classList.remove("training");
}

// ---------- hands-free commands (Saaras) ----------
// The mic listens for the start of speech (simple loudness check), records that
// phrase only (max 3.5 s), and Saaras + a keyword list turn it into a command.
// It ignores sound while the coach is speaking, so the coach can't command itself.

const HF = { stream: null, ctx: null, raf: 0, rec: null, busy: false };

async function startHandsFree() {
  if (HF.stream) return;
  HF.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  HF.ctx = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = HF.ctx.createAnalyser();
  analyser.fftSize = 1024;
  HF.ctx.createMediaStreamSource(HF.stream).connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  let loud = 0, quiet = 0, started = 0, noise = 0.01;
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";

  const tick = () => {
    analyser.getFloatTimeDomainData(buf);
    const rms = Math.sqrt(buf.reduce((a, x) => a + x * x, 0) / buf.length);
    const coachTalking = !player.paused || HF.busy || activeRecorder;
    if (!HF.rec) {
      noise = 0.95 * noise + 0.05 * Math.min(rms, 0.05);           // track background level
      loud = !coachTalking && rms > Math.max(0.03, noise * 3) ? loud + 1 : 0;
      if (loud > 4) {                                              // ~80 ms of speech: start recording
        const chunks = [];
        HF.rec = new MediaRecorder(HF.stream, type ? { mimeType: type } : undefined);
        HF.rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        HF.rec.onstop = () => sendCommand(new Blob(chunks, { type: HF.rec?.mimeType || "audio/webm" }));
        HF.rec.start(); started = performance.now(); quiet = 0;
        $("g-heard").textContent = "Listening…"; $("g-heard").classList.remove("hidden");
      }
    } else {
      quiet = rms < Math.max(0.02, noise * 2) ? quiet + 1 : 0;
      if (quiet > 40 || performance.now() - started > 3500) HF.rec.stop();   // ~0.7 s of silence
    }
    HF.raf = requestAnimationFrame(tick);
  };
  HF.raf = requestAnimationFrame(tick);
  $("g-heard").textContent = "Hands-free on. Say “done”, “skip”, “pause” or “repeat”, in any language.";
  $("g-heard").classList.remove("hidden");
}

function stopHandsFree() {
  cancelAnimationFrame(HF.raf);
  if (HF.rec?.state === "recording") { HF.rec.onstop = null; HF.rec.stop(); }
  HF.stream?.getTracks().forEach((t) => t.stop());
  HF.ctx?.close().catch(() => {});
  Object.assign(HF, { stream: null, ctx: null, rec: null, busy: false });
  $("g-heard").classList.add("hidden");
}

async function sendCommand(blob) {
  HF.rec = null;
  if (blob.size < 1500) { $("g-heard").textContent = "Hands-free on"; return; }
  HF.busy = true;
  try {
    const d = await upload("/api/voice/command", "audio", blob, `command.${extFor(blob)}`);
    const act = {
      done: () => G.phase === "set" && $("g-done").click(),
      skip: () => $("g-skip").click(),
      pause: () => !G.paused && (G.phase === "speaking" || G.phase === "rest") && $("g-pause").click(),
      resume: () => G.paused && $("g-pause").click(),
      repeat: () => G.i >= 0 && playSeg(G.i),
    }[d.command];
    $("g-heard").textContent = d.transcript ? `“${d.transcript}”${act ? ` → ${d.command}` : ""}` : "Hands-free on";
    if (act) { beep(1000, 60); act(); }
  } catch { $("g-heard").textContent = "Didn't catch that. Try again."; }
  finally { HF.busy = false; }
}

$("g-hands").onclick = async () => {
  hideError();
  try { HF.stream ? stopHandsFree() : await startHandsFree(); }
  catch (err) { stopHandsFree(); showError(err.name === "NotAllowedError" ? "Allow microphone access for hands-free mode." : err.message); }
  renderGuided();
};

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

// ---------- microphone ----------

// Record from the mic until stop() or maxSeconds. Resolves with a Blob.
let activeRecorder = null;
async function record(button, maxSeconds) {
  if (activeRecorder) { activeRecorder.stop(); return null; }   // second tap = stop
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't record audio.");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  const label = button.innerHTML;
  activeRecorder = rec;
  button.classList.add("rec");
  if (button.id === "vo-big") button.textContent = "■";
  else button.innerHTML = button.classList.contains("mic") ? ic("stop") : `${ic("stop")} Stop`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), maxSeconds * 1000);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      activeRecorder = null;
      button.classList.remove("rec");
      button.innerHTML = label;
      resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
    rec.start();
  });
}

function extFor(blob) {
  return blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
}

async function upload(path, field, blob, filename, extra = {}) {
  const fd = new FormData();
  fd.append(field, blob, filename);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  const res = await fetch(path, { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
  return data;
}

// ---------- speak or type your goal ----------

function applyGoal(w, languageCode) {
  Object.assign(state.workout, {
    duration: String(w.duration_min), focus: w.focus, location: w.location,
    equipment: w.equipment, notes: w.notes || state.workout.notes,
  });
  if (languageCode && opts.languages[languageCode] && state.who === "me") {
    setLanguage(languageCode);
  }
  save();
  repaintSegs();
  $("w-notes").value = state.workout.notes;
}

async function goalFromVoice() {
  hideError();
  try {
    const blob = await record($("goal-mic"), 25);
    if (!blob) return;   // this tap stopped the recording; the first call resolves
    $("goal-heard").textContent = "Saaras is listening…";
    const d = await upload("/api/voice/goal", "audio", blob, `goal.${extFor(blob)}`);
    $("goal-text").value = d.transcript;
    applyGoal(d.workout, d.language_code);
    $("goal-heard").textContent = `Heard (${LANGUAGE_LABELS[d.language_code] || d.language_code}): “${d.transcript}” → filled in below.`;
  } catch (err) {
    $("goal-heard").textContent = "Speak in any Indian language. Saaras listens, Sarvam 105B fills in the form below.";
    showError(err.name === "NotAllowedError" ? "Please allow microphone access to speak your goal." : err.message);
  }
}

async function goalFromText() {
  const text = $("goal-text").value.trim();
  if (text.length < 2) { $("goal-text").focus(); return; }
  hideError();
  $("goal-fill").disabled = true;
  try {
    const d = await api("/api/text/goal", { text });
    applyGoal(d.workout, d.language_code);
    $("goal-heard").textContent = `Filled in below${d.language_code ? ` · language: ${LANGUAGE_LABELS[d.language_code] || d.language_code}` : ""}.`;
  } catch (err) { showError(err.message); }
  finally { $("goal-fill").disabled = false; }
}

// ---------- voice set log (guided) ----------

async function voiceSetLog() {
  try {
    const blob = await record($("g-voicelog"), 15);
    if (!blob) return;
    $("g-setlog").classList.remove("hidden");
    $("g-setlog").textContent = "Listening…";
    const d = await upload("/api/voice/set", "audio", blob, `set.${extFor(blob)}`);
    const l = d.log;
    const feel = { easy: "easy", good: "good", hard: "hard", pain: "pain", unknown: "" }[l.feeling] || "";
    $("g-setlog").innerHTML = `Set ${G.set}: <b>${esc(l.reps)} reps</b>${l.weight_kg ? ` · <b>${esc(l.weight_kg)} kg</b>` : ""} ${feel}` +
      `<br><span class="hint">“${esc(d.transcript)}”</span>` +
      (l.feeling === "pain" ? `<br>Stop if it hurts. Skip to the next exercise.` : "");
    logSet(l);
    setDone();
  } catch (err) {
    showError(err.name === "NotAllowedError" ? "Please allow microphone access to log by voice." : err.message);
  }
}

function logSet(l) {
  const h = state.history.find((x) => x.id === G.historyId);
  if (!h) return;
  h.sets = h.sets || [];
  h.sets.push({ exercise: G.segs[G.i]?.exercise, set: G.set, reps: l.reps, weight_kg: l.weight_kg, feeling: l.feeling });
  save();
}

// ---------- journal (Dictate) ----------

async function recordJournal() {
  try {
    const blob = await record($("journal-mic"), 60);
    if (!blob) return;
    $("journal-text").textContent = "Sarvam Dictate is writing it down…";
    const d = await upload("/api/voice/journal", "audio", blob, `journal.${extFor(blob)}`);
    $("journal-text").textContent = `“${d.text}”`;
    const h = state.history.find((x) => x.id === G.historyId);
    if (h) { h.journal = d.text.slice(0, 300); save(); renderHistory(); }
  } catch (err) {
    $("journal-text").textContent = "";
    showError(err.name === "NotAllowedError" ? "Please allow microphone access to record your journal." : err.message);
  }
}

// ---------- history and streak ----------

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addHistory(d) {
  const id = Date.now().toString(36);
  state.history.push({
    id, date: today(), title: d.title, focus: d.focus, duration_min: d.duration_min,
    completed: false, journal: "", for_parent: !!d.for_parent, coach: `${d.coach.emoji} ${d.coach.name}`,
  });
  state.history = state.history.slice(-50);
  save(); renderHistory();
  return id;
}

function completeHistory(id) {
  const h = state.history.find((x) => x.id === id);
  if (h && !h.completed) { h.completed = true; save(); renderHistory(); }
}

function streak() {
  const days = new Set(state.history.filter((h) => h.completed && !h.for_parent).map((h) => h.date));
  let n = 0;
  const d = new Date();
  if (!days.has(today())) d.setDate(d.getDate() - 1);   // today not done yet: count from yesterday
  for (;;) {
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (!days.has(key)) break;
    n += 1; d.setDate(d.getDate() - 1);
  }
  return n;
}

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Days since the last finished workout (null if there is none yet).
function daysSinceLast() {
  const done = state.history.filter((h) => h.completed && !h.for_parent).map((h) => h.date).sort();
  if (!done.length) return null;
  const [y, m, d] = done[done.length - 1].split("-").map(Number);
  return Math.round((new Date(today() + "T00:00") - new Date(y, m - 1, d)) / 86400000);
}

// Comeback coach: after 2+ days off, a guilt-free short restart instead of a streak lost.
function renderComeback() {
  const gap = daysSinceLast();
  const show = gap != null && gap >= 2 && state.who === "me";
  $("comeback").classList.toggle("hidden", !show);
  if (show) {
    $("cb-title").textContent = `Welcome back${state.profile.name ? `, ${state.profile.name}` : ""}!`;
    $("cb-text").textContent = `${gap} days since your last workout. No guilt: one easy session gets you going again. Never miss twice.`;
  }
}

function renderHistory() {
  renderComeback();
  const s = streak();
  $("h-streak").textContent = s;
  $("tab-streak").textContent = s || "";
  paintWeek();
  const done = state.history.filter((h) => h.completed).length;
  $("h-summary").textContent = state.history.length
    ? `${done} of ${state.history.length} workouts finished. Your coach mentions your last 5.`
    : "No workouts yet. Build one, finish it, and your week starts here.";
  $("h-list").innerHTML = state.history.slice().reverse().slice(0, 20).map((h) => `
    <li class="${h.completed ? "" : "current"}">
      <span class="ic">${ic(h.completed ? "check-circle" : "clock")}</span>
      <span class="nm">${esc(h.title)}${h.for_parent ? " · for your parent" : ""}
        ${h.journal ? `<span class="jr">“${esc(h.journal)}”</span>` : ""}</span>
      <span class="when">${esc(h.date)}<br>${esc(h.duration_min)} min</span>
    </li>`).join("") || "";
}

// The last seven days: here, and as light lines on the barbell plates.
function paintWeek() {
  const days = weekDays(), lit = days.filter((d) => d.done).length;
  $("h-week").innerHTML = days.map((d) => `<li class="${d.done ? "lit" : ""}">${d.label}<span class="sr">${d.done ? "trained" : "rest"}</span></li>`).join("");
  $("week-note").textContent = lit ? `Trained ${lit} of the last 7 days` : "Each day you train lights a plate on the bar";
  stage({ week: days.map((d) => d.done) });
}

$("h-clear").onclick = () => {
  state.history = []; save(); renderHistory();
};

// ---------- voice-only parent mode ----------
// For a parent who can't read the screen: one big button, the coach speaks every step
// in their language (Mayura + Bulbul), they answer by voice (Saaras) and say "हो गया".

const DONE_WORD = { "hi-IN": "हो गया", "ta-IN": "முடிஞ்சது", "te-IN": "అయిపోయింది", "bn-IN": "হয়ে গেছে", "mr-IN": "झालं",
  "gu-IN": "થઈ ગયું", "kn-IN": "ಆಯ್ತು", "ml-IN": "കഴിഞ്ഞു", "pa-IN": "ਹੋ ਗਿਆ", "od-IN": "ହେଇଗଲା", "en-IN": "done" };
const PARENT_EMOJI = { Mummy: "👩", Papa: "👨", Nani: "👵", Nana: "👴", Dadi: "👵", Dada: "👴", Amma: "👩", Appa: "👨" };

function voFetch(line) {
  const c = currentCoach(), p = state.parent;
  const key = `${line}|${p.relation}|${p.language}|${c.id || c.key}`;
  if (!VO.lines.has(key)) {
    const req = api("/api/say", { line, relation: p.relation, language: p.language,
      coach: c.custom ? "dadi" : c.key, custom_coach: c.custom ? coachPayload(c) : null });
    VO.lines.set(key, req);
    req.catch(() => VO.lines.delete(key));
  }
  return VO.lines.get(key);
}

async function voLine(line) {
  const d = await voFetch(line);
  $("vo-say").textContent = d.text;
  VO.audio.src = `data:audio/wav;base64,${d.audio_wav_base64}`;
  await new Promise((ok) => { VO.audio.onended = ok; VO.audio.play().catch(ok); });
}

function voSet(stage, big, hint = "") {
  VO.stage = stage;
  $("vo-big").textContent = big;
  $("vo-big").classList.toggle("listen", stage === "listening");
  $("vo-big").classList.toggle("wait", stage === "making" || stage === "speaking");
  $("vo-hint").textContent = hint;
}

async function openVoiceOnly() {
  hideError();
  stopGuided();
  state.who = "parent"; save(); repaintSegs();
  VO.on = true; VO.doneSaid = false;
  document.body.classList.add("vo-mode");
  $("vo").classList.remove("hidden");
  $("vo-share").classList.add("hidden");
  $("vo-demo").innerHTML = "";
  $("vo-who").textContent = PARENT_EMOJI[state.parent.relation] || "🙂";
  voSet("hello", "🔊", "");
  try { await voLine("hello"); } catch (err) { $("vo-say").textContent = err.message; }
  voSet("ask", "🎤", "🎤 ➜ 🗣️");
  for (const l of ["making", "start", "done", "again"]) voFetch(l).catch(() => {});   // ready before they're needed
}

function closeVoiceOnly() {
  VO.on = false; VO.audio.pause();
  stopGuided(); AkhadaDemos?.stop();
  document.body.classList.remove("vo-mode");
  $("vo").classList.add("hidden");
  renderGuided();
}

async function voAsk() {
  VO.audio.pause();
  let blob;
  try {
    voSet("listening", "■", "🗣️ …");
    blob = await record($("vo-big"), 15);
  } catch (err) { voSet("ask", "🎤", ""); $("vo-say").textContent = err.message; return; }
  $("vo-big").textContent = "■";
  if (!blob) return;            // the tap that stopped the recording
  voSet("making", "⏳", "");
  try {
    const heard = await upload("/api/voice/goal", "audio", blob, `feel.${extFor(blob)}`);
    $("vo-say").textContent = `“${heard.transcript}”`;
    const making = voLine("making").catch(() => {});
    const minutes = Math.min(Math.max(parseInt(heard.workout?.duration_min, 10) || 10, 5), 15);
    const req = buildRequest();
    req.mode = "guided";
    Object.assign(req.workout, { duration_min: minutes, focus: "Full body", location: "Home", equipment: ["Chair"],
      notes: `How I feel today, in my own words: ${heard.transcript}`.slice(0, 300) });
    const d = await api("/api/coach", req);
    await making;
    G.historyId = addHistory(d);
    showGuided(d);
    voSet("speaking", "🔊", "");
    await voLine("start");
    voSet("ready", "▶", "▶");
  } catch (err) {
    voSet("ask", "🎤", "🎤 ➜ 🗣️");
    try { await voLine("again"); } catch { $("vo-say").textContent = err.message; }
  }
}

// While the workout runs, the overlay mirrors the guided player.
function voPaint() {
  if (VO.stage !== "workout" && VO.stage !== "done") return;
  const s = G.segs[G.i];
  if (G.phase === "speaking") { voSet("workout", "🔊", ""); $("vo-say").innerHTML = s ? withTags(s.text) : ""; }
  else if (G.phase === "set") voSet("workout", "✓", `${G.set} / ${parseInt(s.sets, 10) || 1} · “${DONE_WORD[state.parent.language] || "done"}” ✓`);
  else if (G.phase === "rest") voSet("workout", `${G.left}`, "😮‍💨");
  else if (G.phase === "finished" && !VO.doneSaid) {
    VO.doneSaid = true;
    stopHandsFree();
    AkhadaDemos?.stop(); $("vo-demo").innerHTML = "";
    voSet("done", "🎉", "");
    const p = state.parent;
    const mins = state.history.find((h) => h.id === G.historyId)?.duration_min || "";
    const msg = `✅ ${p.name || p.relation} finished today's ${mins}-minute exercise with Akhada AI! 🙏💪`;
    $("vo-share").href = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    $("vo-share").classList.remove("hidden");
    voLine("done").catch(() => {});
  }
}

$("vo-big").onclick = async () => {
  if (VO.stage === "ask" || VO.stage === "listening" || VO.stage === "hello") return voAsk();
  if (VO.stage === "ready") {
    VO.stage = "workout";
    startHandsFree().catch(() => {});      // "हो गया" works without touching the screen
    return playSeg(0);
  }
  if (VO.stage === "workout") {
    if (G.phase === "set") setDone();
    else if (G.phase === "rest") $("g-skip").click();
  }
  if (VO.stage === "done") closeVoiceOnly();
};
$("vo-open").onclick = openVoiceOnly;
$("vo-close").onclick = closeVoiceOnly;

// ---------- chai-break and comeback ----------

$("chai-btns").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  generate({ mode: "guided", workout: { duration_min: 3, location: b.dataset.loc, equipment: [], focus: "Full body", notes: "" } });
});
$("cb-go").onclick = () => generate({ mode: "guided", intensity: 2, workout: { duration_min: 10 } });

// ---------- air and weather (Open-Meteo, called from the browser) ----------

const AIR_FRESH_MS = 3 * 3600 * 1000;
function freshAir() { return state.air && Date.now() - state.air.at < AIR_FRESH_MS ? state.air : null; }

function aqiLabel(a) {
  if (a <= 50) return "good"; if (a <= 100) return "moderate"; if (a <= 150) return "unhealthy for sensitive people";
  if (a <= 200) return "unhealthy"; if (a <= 300) return "very unhealthy"; return "hazardous";
}

// Only the rounded location goes to Open-Meteo (free, no key). Nothing is sent to our server except the summary.
async function checkAir() {
  hideError();
  $("air-check").disabled = true;
  $("air-text").textContent = "Finding your area…";
  try {
    const pos = await new Promise((ok, fail) => navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: false, timeout: 15000, maximumAge: 1800000 })
      : fail(new Error("no geolocation")));
    const lat = pos.coords.latitude.toFixed(2), lon = pos.coords.longitude.toFixed(2);
    $("air-text").textContent = "Checking the air…";
    const [aq, wx] = await Promise.all([
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`).then((r) => r.json()),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,precipitation,weather_code`).then((r) => r.json()),
    ]);
    const aqi = Math.round(aq.current?.us_aqi ?? NaN), pm = Math.round(aq.current?.pm2_5 ?? NaN);
    const t = Math.round(wx.current?.temperature_2m ?? NaN), feels = Math.round(wx.current?.apparent_temperature ?? NaN);
    const code = wx.current?.weather_code ?? 0;
    const rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
    const reasons = [];
    if (aqi > 150) reasons.push(`the air is ${aqiLabel(aqi)} (AQI ${aqi})`);
    if (feels >= 38) reasons.push(`it feels like ${feels}°C`);
    if (rain) reasons.push("it is raining");
    const bad = reasons.length > 0;
    let moved = "";
    if (bad && state.workout.location === "Park") {
      state.workout.location = "Home"; repaintSegs(); moved = " Moved your workout from the park to home.";
    }
    const text = `US AQI ${aqi} (${aqiLabel(aqi)}, PM2.5 ${pm}), ${t}°C, feels like ${feels}°C${rain ? ", raining" : ""}.` +
      (bad ? ` Not a good time to train outdoors because ${reasons.join(" and ")}.${moved}` : " Fine to train outdoors.");
    state.air = { at: Date.now(), text, bad, moved: !!moved || !!(freshAir()?.moved && bad) };
    save();
    paintAir();
  } catch (err) {
    $("air-text").textContent = err.code === 1 ? "Location is off, so I can't check the air. You can still train!" : "Couldn't check the air right now.";
  } finally { $("air-check").disabled = false; }
}

function paintAir() {
  const a = freshAir();
  if (!a) return;
  const m = a.text.match(/AQI (\d+) \(([^,]+),.*?(-?\d+)°C, feels like (-?\d+)°C/);
  const short = m ? `AQI ${m[1]} · ${m[2]} · ${m[3]}°C` : "";
  $("air").classList.toggle("bad", a.bad);
  stage({ haze: Math.min(Math.max((Number(m?.[1]) || 0) - 50, 0) / 250, 1) });   // smog thickens the light shafts
  $("air-text").innerHTML = `${ic(a.bad ? "warning" : "check-circle")} ${esc(short)}. ${a.bad
    ? `Indoors today, your coach will adapt.${a.moved ? " <b>Moved to Home.</b>" : ""}`
    : "Good to go outside."}`;
}
$("air-check").onclick = checkAir;
// Picking the park re-checks the air when location permission was already given.
$("w-location").addEventListener("click", async (e) => {
  if (e.target.closest("button")?.dataset.v !== "Park" || freshAir()) return;
  try { if ((await navigator.permissions.query({ name: "geolocation" })).state === "granted") checkAir(); } catch { /* ignore */ }
});

// ---------- weekly voice report ----------

$("wk-go").onclick = async () => {
  hideError();
  const c = currentCoach();
  $("wk-go").disabled = true;
  setStatus(`${c.name} is looking at your week…`);
  try {
    const d = await api("/api/week", {
      language: state.language, coach: c.custom ? "dadi" : c.key, custom_coach: c.custom ? coachPayload(c) : null,
      name: state.profile.name.trim(), today: today(),
      history: state.history.filter((h) => !h.for_parent).slice(-30).map((h) => ({
        date: h.date, title: h.title, focus: h.focus, duration_min: h.duration_min, completed: !!h.completed, journal: h.journal || "" })),
    });
    const st = d.stats;
    $("wk-stats").innerHTML = `<span><b>${st.workouts}</b> workouts</span><span><b>${st.minutes}</b> min</span><span><b>${st.days}</b>/7 days</span>`;
    $("wk-coach").textContent = `${d.coach.name} says`;
    $("wk-text").textContent = d.text;
    $("wk-audio").src = `data:audio/wav;base64,${d.audio_wav_base64}`;
    $("wk-out").classList.remove("hidden");
    $("wk-audio").play().catch(() => {});
  } catch (err) { showError(err.message); }
  finally { setStatus(""); $("wk-go").disabled = false; }
};

// ---------- share card ----------

const CHEERS = { "hi-IN": "शाबाश!", "bn-IN": "দারুণ!", "ta-IN": "சூப்பர்!", "te-IN": "అద్భుతం!", "mr-IN": "शाब्बास!",
  "gu-IN": "શાબાશ!", "kn-IN": "ಭೇಷ್!", "ml-IN": "അടിപൊളി!", "pa-IN": "ਸ਼ਾਬਾਸ਼!", "od-IN": "ବାହାଦୁର!", "en-IN": "Well done!" };

function weekDays() {
  const done = new Set(state.history.filter((h) => h.completed && !h.for_parent).map((h) => h.date));
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    out.push({ label: "SMTWTFS"[d.getDay()], done: done.has(dayKey(d)) });
  }
  return out;
}

// The card is a poster: a fresh render of the stage with this week on it.
async function drawCard() {
  const W = 1080, H = 1350, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), c = currentCoach(), css = getComputedStyle(document.documentElement);
  const accent = css.getPropertyValue("--accent").trim(), family = css.getPropertyValue("--font");
  const font = (px, w = 700) => `${w} ${px}px ${family}`;
  const cheer = CHEERS[state.language] || CHEERS["en-IN"], lang = LANGUAGE_LABELS[state.language] || state.language;
  await Promise.all([document.fonts.load(font(60, 600), `${cheer} Akhada`), document.fonts.load(font(60, 500), lang)]).catch(() => {});

  const url = window.AkhadaStage?.snapshot?.(W, H, 0.68, 0.33);
  if (url) {
    const img = new Image(); img.src = url; await img.decode();
    g.drawImage(img, 0, 0, W, H);
  } else {
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#2c2f33"); bg.addColorStop(1, "#0c0d0f");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
  }
  const shade = g.createLinearGradient(0, H * 0.4, 0, H);
  shade.addColorStop(0, "rgba(10,11,13,0)"); shade.addColorStop(0.55, "rgba(10,11,13,.8)"); shade.addColorStop(1, "rgba(10,11,13,.96)");
  g.fillStyle = shade; g.fillRect(0, 0, W, H);

  const L = 72, s = streak(), days = weekDays();
  const week = state.history.filter((h) => h.completed && !h.for_parent && h.date >= dayKey(new Date(Date.now() - 6 * 86400000)));
  const mins = week.reduce((a, h) => a + (h.duration_min || 0), 0);
  // Hero number: the streak, or this week's workouts when there is no streak yet
  const [big, label] = s > 0 ? [s, "day streak"] : [week.length, week.length === 1 ? "workout this week" : "workouts this week"];
  g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = 24;
  g.fillStyle = "#f4f5f6"; g.font = font(44, 600); g.fillText("Akhada AI", L, 116);
  g.font = font(60, 600); g.fillText(cheer, L, 690);
  g.font = font(280, 500); g.fillText(String(big), L - 12, 930);
  const wide = g.measureText(String(big)).width;
  g.fillStyle = "#f4f5f6"; g.font = font(52, 600); g.fillText(label, L + wide + 14, 930);
  g.shadowBlur = 0;

  const step = (W - 2 * L) / 7;
  days.forEach((d, i) => {
    const x = L + step * i;
    g.fillStyle = d.done ? accent : "rgba(255,255,255,.18)"; g.beginPath(); g.roundRect(x, 1010, step - 14, 10, 5); g.fill();
    g.fillStyle = d.done ? "#f4f5f6" : "#a6abb2"; g.font = font(30, 500); g.fillText(d.label, x, 1064);
  });
  g.fillStyle = "#f4f5f6"; g.font = font(40, 600);
  g.fillText(`${week.length} ${week.length === 1 ? "workout" : "workouts"}, ${mins} minutes this week`, L, 1190);
  g.fillStyle = "#c9cdd2"; g.font = font(34, 500);
  g.fillText(`Coached by ${c.name} in ${lang}`, L, 1244, W - 2 * L);
  g.fillStyle = "#a6abb2"; g.font = font(28, 500);
  g.fillText("akhada-ai.onrender.com  #SarvamYearEndHackathon", L, 1300);
  return cv;
}

let shareBlob = null;
async function showShareCard() {
  const cv = await drawCard();
  cv.toBlob((b) => {
    shareBlob = b;
    const url = URL.createObjectURL(b);
    $("share-img").src = url; $("share-dl").href = url;
    $("share-out").classList.remove("hidden");
    document.querySelector('#tabs button[data-tab="history"]').click();
    $("share-out").scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  }, "image/png");
}
$("share-go").onclick = showShareCard;
$("journal-share").onclick = showShareCard;
$("share-send").onclick = async () => {
  const file = shareBlob && new File([shareBlob], "akhada-progress.png", { type: "image/png" });
  const text = `💪 Training with my AI coach on Akhada AI! https://akhada-ai.onrender.com #SarvamYearEndHackathon`;
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); } catch { /* cancelled */ }
  } else {
    $("share-dl").click();
    navigator.clipboard?.writeText(text).catch(() => {});
    setStatus("Card downloaded, caption copied. Paste it with the image!"); setTimeout(() => setStatus(""), 3500);
  }
};

// ---------- tabs ----------

$("tabs").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  document.querySelectorAll("#tabs button").forEach((x) => {
    x.classList.toggle("on", x === b);
    x === b ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current");
  });
  for (const t of ["workout", "diet", "lens", "history"]) $(`tab-${t}`).classList.toggle("hidden", t !== b.dataset.tab);
  document.body.dataset.tab = b.dataset.tab;
  if (b.dataset.tab === "history") renderHistory();
  if (b.dataset.tab === "lens") window.AkhadaSpotter?.preload();
  // On phones the hero fills the first screen, so bring the new section up to meet the thumb.
  if (e.isTrusted) window.scrollTo({ top: Math.max(0, document.querySelector(".sheet").offsetTop - 8), behavior: reducedMotion() ? "auto" : "smooth" });
});

// ---------- AI Spotter ----------

$("g-spot").onclick = () => {
  const s = G.segs[G.i];
  if (!s) return;
  hideError();
  AkhadaSpotter.open({ exercise: s.exercise, reps: s.reps, done: () => { if (G.phase === "set") $("g-done").click(); } })
    .catch((err) => showError(err.message));
};
$("sp-start").onclick = () => {
  hideError();
  AkhadaSpotter.open({ exercise: $("sp-move").value, reps: $("sp-reps").value }).catch((err) => showError(err.message));
};
$("sp-close").onclick = () => AkhadaSpotter.close();
$("sp-done").onclick = () => AkhadaSpotter.finish(true);

// ---------- Room scan (vision) ----------

$("scan-photo").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = "";
  if (!f) return;
  hideError();
  setStatus("Looking around your space…");
  try {
    const d = await upload("/api/scan", "photo", f, f.name || "room.jpg");
    if (!d.is_space) { showError("That doesn't look like a place to work out. Try a photo of your room, gym or park."); return; }
    Object.assign(state.workout, { location: d.location, equipment: d.equipment });
    if (d.notes) state.workout.notes = [state.workout.notes, d.notes].filter(Boolean).join(" ").slice(0, 300);
    save(); repaintSegs(); $("w-notes").value = state.workout.notes;
    $("goal-heard").textContent = `Saw: ${d.location}, ${d.space} space, ${d.equipment.length ? d.equipment.join(", ") : "no equipment (bodyweight)"}. ${d.notes || ""}`;
  } catch (err) { showError(err.message); }
  finally { setStatus(""); }
});

// ---------- Gym Lens (vision) ----------

let lensFile = null, lensFocus = null;
$("l-photo").addEventListener("change", () => {
  lensFile = $("l-photo").files[0] || null;
  $("l-go").disabled = !lensFile;
  if (lensFile) {
    $("l-preview").src = URL.createObjectURL(lensFile);
    $("l-preview").classList.remove("hidden");
    $("l-upload-text").classList.add("hidden");
  }
});

$("l-go").onclick = async () => {
  if (!lensFile) return;
  hideError();
  $("l-result").classList.add("hidden");
  $("l-go").disabled = true;
  const steps = ["Looking at the machine…", "Working out how it's used…", "Translating…", "Your coach is explaining…"];
  let i = 0; setStatus(steps[0]);
  const t = setInterval(() => { i = Math.min(i + 1, steps.length - 1); setStatus(steps[i]); }, 2500);
  try {
    const c = currentCoach();
    const extra = { language: state.language, coach: c.custom ? "dadi" : c.key };
    if (c.custom) extra.custom_coach_json = JSON.stringify(coachPayload(c));
    showLens(await upload("/api/lens", "photo", lensFile, lensFile.name || "machine.jpg", extra));
  } catch (err) { showError(err.message); }
  finally { clearInterval(t); setStatus(""); $("l-go").disabled = false; }
};

function showLens(d) {
    const m = d.machine;
    if (!m.is_equipment) { showError("I couldn't find gym equipment in that. Try a closer photo, or name the machine."); return; }
    lensFocus = m.focus;
    $("l-name").textContent = m.name;
    $("l-muscles").innerHTML = m.muscles.map((x) => `<span class="chip">${esc(x)}</span>`).join("");
    $("l-howto").innerHTML = m.how_to.map((x) => `<li>${esc(x)}</li>`).join("");
    $("l-mistakes").innerHTML = m.mistakes.map((x) => `<li>${esc(x)}</li>`).join("");
    $("l-beginner").textContent = m.beginner_tip ? `${m.beginner_tip}` : "";
    lensPlayer?.destroy();
    if (d.tip) {
      $("l-coach").textContent = `${d.coach.name} says`;
      $("l-tip").textContent = d.tip.text;
      $("l-audio").src = `data:audio/wav;base64,${d.tip.audio_wav_base64}`;
    } else $("l-audio").removeAttribute("src");
    $("l-tip-box").classList.toggle("hidden", !d.tip);
    $("l-result").classList.remove("hidden");
    // The demo "video": the move on loop with each how-to step as a caption, the coach's voice along.
    lensPlayer = AkhadaDemos.player($("l-demo"), m.demo_move || m.name, {
      steps: m.how_to, reps: 4, audio: d.tip ? $("l-audio") : null,
      onState: (st) => {
        $("l-caption").innerHTML = st.step ? `<b>Step ${st.step}/${m.how_to.length}</b> ${esc(st.caption)}` : esc(st.caption);
        $("l-dp-bar").style.width = `${st.progress * 100}%`;
        const play = st.playing ? `${ic("pause")} Pause` : `${ic("play")} ${st.done ? "Play again" : st.progress > 0 ? "Resume" : "Play demo"}`;
        if ($("l-dp-play").dataset.k !== play) { $("l-dp-play").dataset.k = play; $("l-dp-play").innerHTML = play; }   // called every frame
      },
    });
    stage({ move: lensPlayer.key });
    lensPlayer.setVoice($("l-dp-voice").checked && !!d.tip);
    $("l-dp-speed").textContent = "1×";
    $("l-result").scrollIntoView({ behavior: "smooth", block: "start" });
    lensPlayer.play();
}

let lensPlayer = null;
const SPEEDS = [1, 0.5, 0.75];
$("l-dp-play").onclick = () => lensPlayer?.toggle();
$("l-dp-replay").onclick = () => lensPlayer?.replay();
$("l-dp-speed").onclick = () => {
  const cur = parseFloat($("l-dp-speed").textContent);
  const next = SPEEDS[(SPEEDS.indexOf(cur) + 1) % SPEEDS.length];
  $("l-dp-speed").textContent = `${next}×`;
  lensPlayer?.setSpeed(next);
};
$("l-dp-voice").onchange = () => lensPlayer?.setVoice($("l-dp-voice").checked);

$("l-use").onclick = () => {
  if (lensFocus) state.workout.focus = lensFocus;
  state.workout.location = "Gym";
  if (!state.workout.equipment.includes("Machines")) state.workout.equipment = [...state.workout.equipment, "Machines"];
  save(); repaintSegs(); $("w-notes").value = state.workout.notes;
  document.querySelector('#tabs button[data-tab="workout"]').click();
  $("go").scrollIntoView({ behavior: "smooth", block: "center" });
};

// ---------- photo or "type or speak" input (Diet Dost, Gym Lens) ----------

function bindDescribe(prefix, modeKey, path, show, steps) {
  const sync = () => {
    const text = state[modeKey] === "text";
    $(`${prefix}-describe`).classList.toggle("hidden", !text);
    $(`${prefix}-photo-box`).classList.toggle("hidden", text);
  };
  bindSeg(`${prefix}-mode`, () => state[modeKey], (v) => { state[modeKey] = v; sync(); });
  sync();
  $(`${prefix}-mic`).onclick = async () => {   // Saaras fills the box; the user can edit before sending
    hideError();
    try {
      const blob = await record($(`${prefix}-mic`), 30);
      if (!blob) return;
      setStatus("Saaras is listening…");
      const d = await upload("/api/voice/text", "audio", blob, `speech.${extFor(blob)}`);
      $(`${prefix}-text`).value = d.text;
    } catch (err) { showError(err.message); }
    finally { setStatus(""); }
  };
  $(`${prefix}-go-text`).onclick = async () => {
    const text = $(`${prefix}-text`).value.trim();
    if (text.length < 2) { $(`${prefix}-text`).focus(); return showError("Type or say something first."); }
    hideError();
    $(`${prefix}-go-text`).disabled = true;
    let i = 0; setStatus(steps[0]);
    const t = setInterval(() => { i = Math.min(i + 1, steps.length - 1); setStatus(steps[i]); }, 2500);
    try {
      const c = currentCoach();
      show(await api(path, {
        text, language: state.language, coach: c.custom ? "dadi" : c.key,
        custom_coach: c.custom ? coachPayload(c) : null,
        ...(prefix === "d" ? { goal: $("d-goal").value } : {}),
      }));
    } catch (err) { showError(err.message); }
    finally { clearInterval(t); setStatus(""); $(`${prefix}-go-text`).disabled = false; }
  };
}

// ---------- Diet Dost ----------

let dietFile = null;
$("d-photo").addEventListener("change", () => {
  dietFile = $("d-photo").files[0] || null;
  $("d-go").disabled = !dietFile;
  if (dietFile) {
    $("d-preview").src = URL.createObjectURL(dietFile);
    $("d-preview").classList.remove("hidden");
    $("d-upload-text").classList.add("hidden");
  }
});

$("d-go").onclick = async () => {
  if (!dietFile) return;
  hideError();
  $("d-result").classList.add("hidden");
  $("d-go").disabled = true;
  const steps = ["Looking at your plate…", "Spotting each dish…", "Guessing portions…",
    "Counting calories and protein…", "Translating your tip…", "Your coach is recording a tip…"];
  let step = 0;
  setStatus(steps[0]);
  const t = setInterval(() => { step = Math.min(step + 1, steps.length - 1); setStatus(steps[step]); }, 2500);
  try {
    const c = currentCoach();
    const extra = { language: state.language, coach: c.custom ? "dadi" : c.key, goal: $("d-goal").value };
    if (c.custom) extra.custom_coach_json = JSON.stringify(coachPayload(c));
    const d = await upload("/api/diet", "photo", dietFile, dietFile.name || "meal.jpg", extra);
    showDiet(d);
  } catch (err) { showError(err.message); }
  finally { clearInterval(t); setStatus(""); $("d-go").disabled = false; }
};

function showDiet(d) {
  const m = d.meal;
  if (!m.is_food) {
    showError("That doesn't look like food. Try a photo of your plate, or list what you ate.");
    return;
  }
  const t = m.totals;
  $("d-totals").innerHTML = [[t.calories, "kcal"], [`${t.protein_g}g`, "protein"], [`${t.carbs_g}g`, "carbs"], [`${t.fat_g}g`, "fat"]]
    .map(([v, l]) => `<div class="macro-tile"><b>${esc(v)}</b><span>${l}</span></div>`).join("");
  $("d-dishes").innerHTML = m.dishes.map((x) => `
    <li><span>${esc(x.name)} <span class="hint">· ${esc(x.portion)}</span></span>
    <span class="sets">${esc(x.calories)} kcal · ${esc(x.protein_g)}g protein</span></li>`).join("");
  $("d-verdict").textContent = m.verdict;
  if (d.tip) {
    $("d-coach").textContent = `${d.coach.name} says`;
    $("d-tip").textContent = d.tip.text;
    $("d-audio").src = `data:audio/wav;base64,${d.tip.audio_wav_base64}`;
    $("d-audio").play().catch(() => {});
  }
  $("d-tip-box").classList.toggle("hidden", !d.tip);
  $("d-result").classList.remove("hidden");
}

// ---------- parent mode ----------

function bindParent() {
  const p = state.parent;
  $("pa-language").innerHTML = Object.keys(opts.languages)
    .map((code) => `<option value="${code}">${LANGUAGE_LABELS[code] || code}</option>`).join("");
  for (const [id, key] of [["pa-relation", "relation"], ["pa-language", "language"], ["pa-name", "name"],
                           ["pa-age", "age"], ["pa-conditions", "conditions"], ["pa-note", "note"]]) {
    $(id).value = p[key];
    $(id).addEventListener("input", () => { p[key] = $(id).value; save(); });
    $(id).addEventListener("change", () => { p[key] = $(id).value; save(); });
  }
  const sync = () => {
    const parent = state.who === "parent";
    $("parent-panel").classList.toggle("hidden", !parent);
    $("profile-panel").classList.toggle("hidden", parent);
    renderComeback();
  };
  bindSeg("who", () => state.who, (v) => { state.who = v; sync(); });
  sync();
}
document.querySelectorAll(".report-box").forEach(renderReportBox);

// ---------- health report (Document AI) ----------

const STATUS_WORD = { high: "High", low: "Low", normal: "Normal", note: "Note" };

function renderReportBox(box) {
  const who = box.dataset.who;
  const target = who === "parent" ? state.parent : state.profile;
  box.innerHTML = `
    <label class="report-upload">
      <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" class="sr">
      ${ic("file-text")}<span>Upload a health report</span>
      <small>Lab test or doctor's note, photo or PDF. Read by Sarvam Document AI, never stored.</small>
    </label>
    <div class="report-rule${target.health ? "" : " hidden"}">
      <b>Plan follows your report:</b> <span>${esc(target.health)}</span>
      <button type="button" class="link" data-clear="1">remove</button>
    </div>
    <div class="report-result hidden"></div>`;
  box.querySelector("input").addEventListener("change", (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (f) readReport(box, f);
  });
  box.querySelector("[data-clear]").onclick = () => { target.health = ""; save(); renderReportBox(box); };
}

async function readReport(box, file) {
  const who = box.dataset.who;
  const target = who === "parent" ? state.parent : state.profile;
  const language = who === "parent" ? state.parent.language : state.language;
  hideError();
  const label = box.querySelector(".report-upload span");
  label.textContent = "Reading your report…";
  const steps = ["Sarvam Document AI is reading the report…", "Sarvam 105B is checking each result…",
    "Translating for you…", "Your coach is recording a summary…"];
  let i = 0; setStatus(steps[0]);
  const t = setInterval(() => { i = Math.min(i + 1, steps.length - 1); setStatus(steps[i]); }, 2500);
  try {
    const c = currentCoach();
    const extra = { language, coach: c.custom ? "dadi" : c.key };
    if (c.custom) extra.custom_coach_json = JSON.stringify(coachPayload(c));
    const d = await upload("/api/report", "file", file, file.name || "report", extra);
    const r = d.report;
    if (!r.is_health_report) { showError("That doesn't look like a health report. Try a lab test or doctor's note."); return; }
    target.health = r.plan_constraints || "";
    save();
    renderReportBox(box);
    const out = box.querySelector(".report-result");
    out.innerHTML = `
      <ul class="findings">${r.findings.map((f) => `
        <li class="st-${esc(f.status)}"><span><b>${esc(f.test)}</b> ${esc(f.value)} <em>${STATUS_WORD[f.status] || ""}</em></span>
        <small>${esc(f.meaning)}</small></li>`).join("")}</ul>
      ${r.exercise_notes.length ? `<div class="notes"><b>For workouts</b><ul>${r.exercise_notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
      ${r.diet_notes.length ? `<div class="notes"><b>For food</b><ul>${r.diet_notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>` : ""}
      ${d.tip ? `<div class="notes"><b>${esc(d.coach.emoji)} ${esc(d.coach.name)} says</b><p>${esc(d.tip.text)}</p>
        <audio controls src="data:audio/wav;base64,${d.tip.audio_wav_base64}"></audio></div>` : ""}
      <p class="note">Not medical advice. Follow your doctor.</p>`;
    out.classList.remove("hidden");
    out.querySelector("audio")?.play().catch(() => {});
  } catch (err) { showError(err.message); }
  finally { clearInterval(t); setStatus(""); label.textContent = "Upload a health report"; }
}

// Repaint every segmented control after the state changes in code.
const segPainters = [];
function repaintSegs() { segPainters.forEach((p) => p()); showFocus(); }

$("stage-toggle").onclick = () => {
  const paused = $("stage-toggle").getAttribute("aria-pressed") !== "true";
  $("stage-toggle").setAttribute("aria-pressed", paused);
  stage({ paused });
};

// ---------- init ----------

async function init() {
  opts = await (await fetch("/api/options")).json();

  $("language").innerHTML = Object.keys(opts.languages)
    .map((code) => `<option value="${code}">${LANGUAGE_LABELS[code] || code}</option>`).join("");
  $("language").value = state.language;
  $("language").onchange = () => setLanguage($("language").value);
  $("scripts").innerHTML = Object.keys(opts.languages)
    .map((code) => `<button type="button" data-code="${code}" lang="${code}">${LANGUAGE_LABELS[code] || code}</button>`).join("");
  paintLanguage();

  $("cc-emoji").innerHTML = EMOJIS.map((e) => `<option>${e}</option>`).join("");
  $("cc-voice").innerHTML = `<option value="my_voice">My own voice (record it)</option>` +
    Object.entries(opts.voices).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");
  $("cc-emotion").innerHTML = opts.emotions.map((e) => `<option value="${e}">${e}</option>`).join("");
  $("cc-examples").innerHTML = "Try: " + COACH_EXAMPLES.map((x, i) => `<button type="button" data-i="${i}">${x.label}</button>`).join("");

  renderCoaches();
  paintGo();
  bindProfile();
  bindWorkout();
  bindVoice();
  bindSeg("mode", () => state.mode, (v) => { state.mode = v; });
  bindParent();
  renderHistory();
  $("go").onclick = generate;
  $("goal-mic").onclick = goalFromVoice;
  $("goal-fill").onclick = goalFromText;
  $("goal-text").addEventListener("keydown", (e) => { if (e.key === "Enter") goalFromText(); });
  $("g-voicelog").onclick = voiceSetLog;
  $("journal-mic").onclick = recordJournal;
  paintAir();
  renderComeback();
  showFocus();
  if (new URLSearchParams(location.search).has("voice")) openVoiceOnly();   // bookmark for a parent's phone
  bindDescribe("d", "dietMode", "/api/diet/text", (d) => showDiet(d),
    ["Sarvam 105B is reading your meal…", "Counting calories and protein…", "Translating your tip…", "Your coach is recording a tip…"]);
  bindDescribe("l", "lensMode", "/api/lens/text", (d) => showLens(d),
    ["Sarvam 105B is looking it up…", "Writing how to use it…", "Translating…", "Your coach is explaining…"]);
}

init().catch((e) => showError(`Could not load the app: ${e.message}`));
