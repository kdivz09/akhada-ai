// Runs first on /phone: back to the plain app on narrow or touch screens; apply the saved theme.
(function () {
  const desktop = matchMedia("(min-width: 1000px) and (min-height: 600px) and (hover: hover) and (pointer: fine)").matches;
  if (!desktop) { location.replace("/" + location.search + location.hash); return; }
  let t = "light";
  try { t = localStorage.getItem("akhada:theme") === "dark" ? "dark" : "light"; } catch (e) { /* storage blocked */ }
  document.documentElement.dataset.theme = t;
})();
