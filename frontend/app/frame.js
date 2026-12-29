// Desktop shell: the real app runs in the iframe, so every overlay (sign-in, tour, Spotter, fall alert,
// sheets, toasts, confetti, voice-only mode) stays inside the phone screen.
(function () {
  const $ = (id) => document.getElementById(id);
  const frame = $("app"), phone = $("phone"), root = document.documentElement;
  const W = 402 + 2 * 14, H = 874 + 2 * 14;   // screen + bezel, in CSS px

  // pass the query (?voice=1 …) and #tab through to the app
  const q = new URLSearchParams(location.search);
  q.set("embed", "1"); q.delete("frame");
  frame.src = "/?" + q.toString() + location.hash;

  // scale the phone to fit the window height (never above life size)
  function fit() {
    const s = Math.min(1, (innerHeight - 48) / H, (innerWidth - 40) / W);
    root.style.setProperty("--s", s.toFixed(4));
  }
  addEventListener("resize", fit); fit();
  // phone stays put; leaving desktop size goes back to the plain app
  matchMedia("(min-width: 1000px)").addEventListener("change", (e) => {
    if (!e.matches) location.replace("/" + location.search + (frame.contentWindow?.location.hash || location.hash));
  });

  // status bar clock
  const clock = () => { const d = new Date(); $("clock").textContent = `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`; };
  clock(); setInterval(clock, 15000);

  // theme follows the app (same storage); the app can also tell us directly
  function setTheme(t) {
    root.dataset.theme = t === "light" ? "light" : "dark";
    document.querySelector('meta[name="theme-color"]').content = root.dataset.theme === "dark" ? "#0F0D0B" : "#FFFFFF";
    window.dispatchEvent(new CustomEvent("akhada:frame-theme", { detail: root.dataset.theme }));
  }
  addEventListener("storage", (e) => { if (e.key === "akhada:theme") setTheme(e.newValue); });
  frame.addEventListener("load", () => {
    try {
      const w = frame.contentWindow;
      setTheme(w.AkhadaTheme?.get() || "dark");
      w.addEventListener("akhada:theme", (e) => setTheme(e.detail));
      // keep the address bar's #tab in step with the app
      const sync = () => history.replaceState(null, "", location.pathname + location.search + w.location.hash);
      w.addEventListener("hashchange", sync);
      w.addEventListener("akhada:tab", sync);
    } catch (err) { /* cross-origin: not expected */ }
  });
  // ---------- right-hand panel: theme switch and the walkthrough chapters ----------
  // In the demo a click jumps the walkthrough; otherwise it opens that feature in the app.
  const CHAPTERS = [
    ["Speak your goal", "workout", "#goal-mic"], ["Pick a coach", "workout", "#coaches"], ["Your own coach", "workout", "#coaches"],
    ["Health report check", "workout", "#profile-panel"], ["Guided workout", "workout", "#mode"], ["AI Spotter + fall alert", "lens", "#sp-start"],
    ["Gym Lens + tools", "lens", "#l-mode"], ["Diet Dost", "diet", "#d-mode"], ["Ghar Ka Gym", "workout", "#who"],
    ["Chai, comeback, vrat, air", "workout", "#quick-row"], ["Everything logged", "history", "#h-streak"],
  ];
  const side = $("side");
  side.innerHTML = `
    <div class="theme-switch" role="group" aria-label="Theme">
      <button type="button" data-t="light">Light</button><button type="button" data-t="dark">Dark</button>
    </div>
    <p class="side-title">Walkthrough</p>
    <ol class="chapters">${CHAPTERS.map(([name], i) => `<li><button type="button" data-i="${i}"><span>${i + 1}</span>${name}</button></li>`).join("")}</ol>`;
  // under the Watch Demo button, where judges are already looking
  document.querySelector(".intro").insertAdjacentHTML("beforeend", '<div class="sv-card hidden" id="power" aria-live="polite"></div>');
  // the Sarvam products behind the current chapter (the list lives in demo.js)
  function paintPower(index, on) {
    const box = $("power"), list = frame.contentWindow?.AkhadaDemo?.power?.[index];
    box.classList.toggle("hidden", !on || !list);
    if (!on || !list) return;
    box.innerHTML = `<p class="sv-by">Powered by Sarvam</p>${list.map(([n, w]) =>
      `<div class="sv-row"><b>${n}</b><span>${w}</span></div>`).join("")}`;
    box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop");
  }
  const paintTheme = () => side.querySelectorAll(".theme-switch button").forEach((b) => b.classList.toggle("on", b.dataset.t === root.dataset.theme));
  addEventListener("akhada:frame-theme", paintTheme); paintTheme();
  side.querySelector(".theme-switch").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const w = frame.contentWindow;
    if (w?.AkhadaTheme) w.AkhadaTheme.set(b.dataset.t); else setTheme(b.dataset.t);
  });
  function paintChapter(index, on) {
    side.querySelectorAll(".chapters button").forEach((b) => b.classList.toggle("on", !!on && Number(b.dataset.i) === index));
    side.classList.toggle("demo-on", !!on);
    paintPower(index, on);
  }
  addEventListener("message", (e) => {
    if (e.origin === location.origin && e.data?.akhada === "chapter") paintChapter(e.data.index, e.data.on);
  });
  side.querySelector(".chapters").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const i = Number(b.dataset.i), w = frame.contentWindow;
    if (!w) return;
    if (w.AkhadaDemo?.on) return w.AkhadaDemo.jump(i);
    if (!w.document.getElementById("auth")?.classList.contains("hidden")) return;   // still on the entry screen
    const [, tab, sel] = CHAPTERS[i];
    w.showTab?.(tab, { scroll: false });
    setTimeout(() => w.document.querySelector(sel)?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
    side.querySelectorAll(".chapters button").forEach((x) => x.classList.toggle("on", x === b));
  });

  // big "Watch Demo" under the name: the language pick opens inside the phone,
  // so the tap that starts the audio happens in the app itself
  $("watch-demo").addEventListener("click", () => {
    const w = frame.contentWindow, d = w?.document;
    if (!d) return;
    if (w.AkhadaDemo?.on) return w.AkhadaDemo.jump(0);
    const auth = d.getElementById("auth");
    if (auth && !auth.classList.contains("hidden")) d.getElementById("au-demo")?.click();
    else w.AkhadaDemo?.ask?.();
    frame.focus();
  });

  // the recorded walkthrough video, in a pop-up player
  $("watch-video").addEventListener("click", () => {
    frame.contentWindow?.AkhadaDemo?.on && frame.contentWindow.document.getElementById("demo-pp")?.click();   // pause the live demo
    const box = document.createElement("div");
    box.className = "vid-pop"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Demo video");
    box.innerHTML = `<div class="vid-card"><button type="button" class="vid-close" aria-label="Close video">✕</button>
      <video src="/static/media/akhada-demo-en.mp4" poster="/static/media/akhada-demo-en.jpg" controls autoplay playsinline></video></div>`;
    const close = () => { box.querySelector("video").pause(); box.remove(); removeEventListener("keydown", esc); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".vid-close")) close(); });
    addEventListener("keydown", esc);
    document.body.appendChild(box);
    box.querySelector(".vid-close").focus();
  });

  window.AkhadaFrame = { frame, setTheme, app: () => frame.contentWindow };
})();
