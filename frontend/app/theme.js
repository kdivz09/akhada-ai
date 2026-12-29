// Light / dark theme. Light by default; the choice is remembered on this device.
// Loaded in <head> so the page never flashes the wrong theme.
(function () {
  // Desktop (wide screen + mouse or trackpad): show the app inside an iPhone frame at /phone.
  // Inside that frame the app runs with ?embed=1. ?frame=0 opts out.
  const q = new URLSearchParams(location.search);
  if (q.get("embed") === "1") document.documentElement.classList.add("embed");
  else if (q.get("frame") !== "0" && window.top === window.self &&
           matchMedia("(min-width: 1000px) and (min-height: 600px) and (hover: hover) and (pointer: fine)").matches) {
    location.replace("/phone" + location.search + location.hash);
    return;
  }
  const KEY = "akhada:theme";
  const META = { light: "#FFFFFF", dark: "#0F0D0B" };
  const root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }

  function apply(theme, remember) {
    theme = theme === "dark" ? "dark" : "light";
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = META[theme];
    if (remember) { try { localStorage.setItem(KEY, theme); } catch (e) { /* ignore */ } }
    document.querySelectorAll("[data-theme-toggle]").forEach(paint);
    window.dispatchEvent(new CustomEvent("akhada:theme", { detail: theme }));
    return theme;
  }
  function paint(btn) {
    const dark = root.dataset.theme === "dark";
    btn.setAttribute("aria-pressed", String(dark));
    const label = btn.querySelector("[data-theme-label]");
    if (label) label.textContent = dark ? "Light mode" : "Dark mode";
    const use = btn.querySelector("use");
    if (use) use.setAttribute("href", dark ? "#i-sun" : "#i-moon");
  }
  const get = () => root.dataset.theme || "light";
  const toggle = () => apply(get() === "dark" ? "light" : "dark", true);

  apply(saved || "light", false);
  window.AkhadaTheme = { get, set: (t) => apply(t, true), toggle };
  // Read a theme colour for canvas drawing (canvas cannot use CSS variables).
  window.themeColor = (name) => getComputedStyle(root).getPropertyValue(name).trim();

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      paint(btn);
      btn.addEventListener("click", toggle);
    });
  });
})();
