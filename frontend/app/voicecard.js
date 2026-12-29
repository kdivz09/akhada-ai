// Compact voice clip card: play button, waveform, duration and an optional "Show script".
// It wraps an existing <audio> element, so app code that sets .src or calls .play() keeps working.
//   <audio id="x" data-voicecard data-script="x-text"></audio>   (data-script: id of the text element)
// Audio elements with the `controls` attribute added later (e.g. the health report) are upgraded automatically.
(function () {
  const BARS = 28;
  const fmt = (s) => (isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}` : "0:00");
  // a fixed, natural-looking waveform shape
  const heights = Array.from({ length: BARS }, (_, i) => 30 + Math.round(60 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45))));

  function enhance(audio) {
    if (!audio || audio.dataset.vc === "on") return;
    audio.dataset.vc = "on";
    audio.removeAttribute("controls");
    audio.classList.add("vc-audio");

    const card = document.createElement("div");
    card.className = "vc";
    card.innerHTML = `<button type="button" class="vc-play" aria-label="Play voice clip"><svg class="i" aria-hidden="true"><use href="#i-play"/></svg></button>
      <div class="vc-wave" aria-hidden="true">${heights.map((h) => `<i style="height:${h}%"></i>`).join("")}</div>
      <span class="vc-time">0:00</span>`;
    audio.after(card);
    const btn = card.querySelector(".vc-play"), use = btn.querySelector("use"), bars = [...card.querySelectorAll(".vc-wave i")];
    const time = card.querySelector(".vc-time");

    // the spoken words go behind "Show script", closed by default
    const script = (audio.dataset.script && document.getElementById(audio.dataset.script)) || audio.parentElement.querySelector(".vc-text");
    if (script) {
      const more = document.createElement("details");
      more.className = "more vc-script";
      more.innerHTML = "<summary>Show script</summary>";
      card.after(more);
      more.appendChild(script);
      more.addEventListener("toggle", () => { more.firstChild.textContent = more.open ? "Hide script" : "Show script"; });
    }

    const paint = () => {
      const d = audio.duration, t = audio.currentTime || 0;
      const p = d > 0 && isFinite(d) ? t / d : 0;
      bars.forEach((b, i) => b.classList.toggle("on", i / BARS < p));
      time.textContent = audio.paused || !(d > 0) ? fmt(d) : fmt(d - t);
      const playing = !audio.paused && !audio.ended;
      use.setAttribute("href", playing ? "#i-pause" : "#i-play");
      btn.setAttribute("aria-label", playing ? "Pause voice clip" : "Play voice clip");
      card.classList.toggle("playing", playing);
      btn.disabled = !audio.currentSrc && !audio.getAttribute("src");
      card.classList.toggle("hidden", audio.classList.contains("hidden"));
    };
    ["play", "pause", "ended", "timeupdate", "loadedmetadata", "durationchange", "emptied"].forEach((e) => audio.addEventListener(e, paint));
    btn.addEventListener("click", () => { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); });
    // tap the waveform to jump
    card.querySelector(".vc-wave").addEventListener("click", (e) => {
      const r = e.currentTarget.getBoundingClientRect();
      if (audio.duration > 0) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration;
    });
    // src set from code fires "emptied"/"loadedmetadata"; also watch the attribute for clips without metadata
    new MutationObserver(paint).observe(audio, { attributes: true, attributeFilter: ["src", "class"] });
    paint();
  }

  function scan(root) { (root || document).querySelectorAll("audio[data-voicecard], audio[controls]").forEach(enhance); }
  window.VoiceCard = { enhance, scan };
  document.addEventListener("DOMContentLoaded", () => {
    scan(document);
    new MutationObserver((list) => {
      for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches("audio")) enhance(n); else scan(n); } });
    }).observe(document.body, { childList: true, subtree: true });
  });
})();
