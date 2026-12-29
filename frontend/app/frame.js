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
    root.dataset.theme = t === "dark" ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = t === "dark" ? "#0F0D0B" : "#FFFFFF";
    window.dispatchEvent(new CustomEvent("akhada:frame-theme", { detail: root.dataset.theme }));
  }
  addEventListener("storage", (e) => { if (e.key === "akhada:theme") setTheme(e.newValue); });
  frame.addEventListener("load", () => {
    try {
      const w = frame.contentWindow;
      setTheme(w.AkhadaTheme?.get() || "light");
      w.addEventListener("akhada:theme", (e) => setTheme(e.detail));
      // keep the address bar's #tab in step with the app
      const sync = () => history.replaceState(null, "", location.pathname + location.search + w.location.hash);
      w.addEventListener("hashchange", sync);
      w.addEventListener("akhada:tab", sync);
    } catch (err) { /* cross-origin: not expected */ }
  });
  window.AkhadaFrame = { frame, setTheme, app: () => frame.contentWindow };
})();
