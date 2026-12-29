// Light / dark theme. Light by default; the choice is remembered on this device.
// Loaded in <head> so the page never flashes the wrong theme.
(function () {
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
