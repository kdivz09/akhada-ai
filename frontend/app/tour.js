// First-time tour: the user's coach explains the app in chat bubbles,
// pointing at each part with a highlight ring. Runs once per account
// (state.tourDone) and can be replayed from the account menu.

(() => {
  const STEPS = [
    { tab: "home", sel: "#hm-hero", text: (n, c) => `Namaste${n ? ` ${n}` : ""}! I'm ${c}, your coach. Let me show you around. It takes 30 seconds.` },
    { tab: "home", sel: "#hm-stats", text: () => "Your streak, your weekly goal and your minutes. Tap the ring to set how many workouts you want each week." },
    { tab: "home", sel: "#hm-today", text: () => "Every day I suggest one workout for you: a comeback after a break, something gentle on a fasting day, or the muscles you've skipped." },
    { tab: "home", sel: "#hm-body-card", text: () => "The muscles you trained this week light up here. Badges sit next to them. Can you collect them all?" },
    { tab: "workout", sel: "#coaches", text: () => "Pick your coach here. Tap ▶ hear to listen first, or create your own coach, even in your own voice." },
    { tab: "workout", sel: ".say", text: () => "Then just say your goal: “aaj leg day, 15 minute, ghar pe”. I fill in the rest and talk you through every set." },
    { tab: "workout", sel: "#quick-row", text: () => "No time? A 3-minute chai-break works in the kitchen or at the office." },
    { tab: "diet", sel: "#tabs [data-tab=diet]", text: () => "Diet Dost: snap your thali or just say what you ate, and I tell you the calories and protein." },
    { tab: "lens", sel: "#tabs [data-tab=lens]", text: () => "Gym Lens: photograph or name any gym machine. I explain it and show you a demo you can turn 360°: side, front, back or from above." },
    { tab: "lens", sel: "#gym-tools", text: () => "Gym tools: tap any equipment to see the moves, tick what you have for “My gym”, and use the plate calculator and 1RM estimator." },
    { tab: "history", sel: "#tabs [data-tab=history]", text: () => "Progress: your personal records, my weekly report on you, and a streak card to share with friends." },
    { tab: "home", sel: "#acct", text: () => "Everything is saved to your account. You can replay this tour from here anytime. Chalo, let's begin! 💪" },
  ];

  let i = 0;
  const $ = (id) => document.getElementById(id);

  function place() {
    const step = STEPS[i];
    const el = document.querySelector(step.sel);
    const ring = $("tour-ring"), bubble = $("tour-bubble");
    if (!el || !el.getClientRects().length) { ring.style.opacity = 0; bubble.style.top = "40%"; bubble.style.left = "50%"; return; }
    const r = el.getBoundingClientRect(), pad = 8;
    ring.style.opacity = 1;
    Object.assign(ring.style, { top: `${r.top - pad}px`, left: `${r.left - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    const bw = Math.min(340, window.innerWidth - 24), bh = bubble.offsetHeight || 160;
    const below = r.bottom + pad + 14 + bh < window.innerHeight;
    const top = below ? r.bottom + pad + 14 : Math.max(12, r.top - pad - 14 - bh);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), window.innerWidth - bw - 12);
    Object.assign(bubble.style, { top: `${top}px`, left: `${left}px`, width: `${bw}px` });
    bubble.dataset.side = below ? "below" : "above";
    bubble.style.setProperty("--arrow-x", `${Math.min(Math.max(r.left + r.width / 2 - left, 24), bw - 24)}px`);
  }

  function show() {
    const step = STEPS[i];
    if (step.tab) window.showTab?.(step.tab, { scroll: false });
    const c = window.currentCoach?.() || { emoji: "👵", name: "Coach" };
    const name = (state.profile?.name || window.AkhadaAuth?.user || "").trim();   // `state` is app.js's global
    $("tour-emoji").textContent = c.emoji;
    $("tour-coach").textContent = c.name;
    $("tour-step").textContent = `${i + 1}/${STEPS.length}`;
    $("tour-text").textContent = step.text(name, c.name);
    $("tour-next").textContent = i === STEPS.length - 1 ? "Let's go 💪" : "Next ›";
    $("tour-bubble").classList.remove("pop"); void $("tour-bubble").offsetWidth; $("tour-bubble").classList.add("pop");
    const el = document.querySelector(step.sel);
    if (el) el.scrollIntoView({ behavior: "auto", block: "center" });
    requestAnimationFrame(() => requestAnimationFrame(place));
  }

  function end() {
    $("tour").classList.add("hidden");
    window.removeEventListener("resize", place);
    window.removeEventListener("scroll", place, true);
    state.tourDone = true; save();
    window.showTab?.("home");
  }

  function start() {
    i = 0;
    $("tour").classList.remove("hidden");
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    show();
  }

  $("tour-next").onclick = () => { if (++i >= STEPS.length) end(); else show(); };
  $("tour-skip").onclick = end;
  document.addEventListener("keydown", (e) => {
    if ($("tour").classList.contains("hidden")) return;
    if (e.key === "Escape") end();
    if (e.key === "ArrowRight" || e.key === "Enter") $("tour-next").click();
  });

  window.AkhadaTour = { start, steps: STEPS };
})();
