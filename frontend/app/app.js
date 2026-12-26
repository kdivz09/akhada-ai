const $ = (id) => document.getElementById(id);
let selectedCoach = "dadi";

const LANGUAGE_LABELS = {
  "hi-IN": "हिंदी", "en-IN": "English", "ta-IN": "தமிழ்",
  "bn-IN": "বাংলা", "mr-IN": "मराठी", "te-IN": "తెలుగు",
};

async function init() {
  const res = await fetch("/api/coaches");
  const { coaches, languages } = await res.json();

  $("coaches").innerHTML = coaches.map((c) => `
    <button type="button" class="coach${c.key === selectedCoach ? " active" : ""}" data-key="${c.key}">
      <span class="emoji">${c.emoji}</span>${c.name}
    </button>`).join("");
  $("coaches").addEventListener("click", (e) => {
    const btn = e.target.closest(".coach");
    if (!btn) return;
    selectedCoach = btn.dataset.key;
    document.querySelectorAll(".coach").forEach((b) => b.classList.toggle("active", b === btn));
  });

  $("language").innerHTML = Object.keys(languages)
    .map((code) => `<option value="${code}">${LANGUAGE_LABELS[code] || code}</option>`).join("");

  document.querySelector(".chips").addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (btn) $("goal").value = btn.dataset.goal;
  });

  $("form").addEventListener("submit", generate);
  $("replay").addEventListener("click", () => { $("audio").currentTime = 0; $("audio").play(); });
}

function setStatus(text) {
  $("status").classList.toggle("hidden", !text);
  $("status-text").textContent = text || "";
}

async function generate(e) {
  e.preventDefault();
  $("error").classList.add("hidden");
  $("result").classList.add("hidden");
  $("go").disabled = true;

  setStatus("🧠 Sarvam 105B is writing your workout…");
  const stage2 = setTimeout(() => setStatus("🔊 Bulbul v4 Pro is warming up the coach's voice…"), 3000);

  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goal: $("goal").value, coach: selectedCoach, language: $("language").value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
    show(data);
  } catch (err) {
    $("error").textContent = `Something went wrong: ${err.message}`;
    $("error").classList.remove("hidden");
  } finally {
    clearTimeout(stage2);
    setStatus("");
    $("go").disabled = false;
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function show(d) {
  $("r-coach").textContent = `${d.coach.emoji} ${d.coach.name} says`;
  $("r-emotion").textContent = `<${d.emotion}>`;
  // highlight sound tags like [SIGH]
  $("r-script").innerHTML = escapeHtml(d.script).replace(/\[(LAUGH|SIGH|CRY|COUGH)\]/g, '<span class="tag">[$1]</span>');
  $("r-title").textContent = d.title;
  $("r-plan").innerHTML = d.plan.map((p) => `
    <li><span>${escapeHtml(p.exercise)}</span><span class="sets">${escapeHtml(p.sets)} × ${escapeHtml(p.reps)}</span></li>`).join("");
  $("t-llm").textContent = `${d.timings.llm_s}s`;
  $("t-tts").textContent = `${d.timings.tts_s}s`;

  $("audio").src = `data:audio/wav;base64,${d.audio_wav_base64}`;
  $("result").classList.remove("hidden");
  $("audio").play().catch(() => {}); // autoplay may be blocked; the play button still works
}

init();
