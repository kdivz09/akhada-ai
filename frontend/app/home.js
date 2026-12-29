// Home dashboard: greeting, streak, weekly goal ring, today's suggestion,
// muscles trained this week, badges, and a spinning 3D dumbbell (pure CSS 3D).
// Uses globals from app.js: state, save, streak, today, dayKey, daysSinceLast,
// currentCoach, showTab, generate, esc, $.

(() => {
  const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  // ---------- 3D dumbbell (CSS 3D: a 12-sided bar and stacked plates) ----------
  function dumbbell(el) {
    if (!el || el.dataset.built) return;
    el.dataset.built = "1";
    const bar = Array.from({ length: 12 }, (_, i) =>
      `<i class="db-face" style="transform: rotateX(${i * 30}deg) translateZ(6px)"></i>`).join("");
    const plates = (side) => [0, 1, 2, 3, 4, 5].map((k) => {
      const x = side * (58 + k * 3);
      const big = k < 4;
      return `<i class="db-plate ${big ? "" : "small"}" style="transform: translateX(${x}px) rotateY(90deg)"></i>`;
    }).join("");
    const collars = [-52, 52].map((x) => `<i class="db-collar" style="transform: translateX(${x}px) rotateY(90deg)"></i>`).join("");
    el.innerHTML = `<div class="db-spin"><div class="db-bar">${bar}</div>${plates(-1)}${plates(1)}${collars}</div><div class="db-shadow"></div>`;
  }

  // ---------- tilt: cards lean toward the pointer ----------
  function tilt(root = document) {
    if (reduceMotion()) return;
    root.querySelectorAll(".card3d:not([data-tilt])").forEach((card) => {
      card.dataset.tilt = "1";
      card.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        card.style.transform = `perspective(700px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateZ(4px)`;
        card.style.setProperty("--gx", `${(x + 0.5) * 100}%`);
        card.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
      });
      card.addEventListener("pointerleave", () => { card.style.transform = ""; });
    });
  }

  // ---------- data ----------
  const mine = () => state.history.filter((h) => !h.for_parent);
  const weekAgo = () => dayKey(new Date(Date.now() - 6 * 86400000));
  const thisWeek = () => mine().filter((h) => h.completed && h.date >= weekAgo());

  // Which muscles each focus works (0..1).
  const WORKS = {
    "Full body": { chest: .5, shoulders: .5, arms: .5, core: .5, back: .5, legs: .5, glutes: .5 },
    Chest: { chest: 1, shoulders: .4, arms: .4 }, Back: { back: 1, arms: .4, shoulders: .3 },
    Legs: { legs: 1, glutes: 1, core: .3 }, Arms: { arms: 1, shoulders: .3 }, Shoulders: { shoulders: 1, arms: .3 },
    Core: { core: 1, back: .3 }, Cardio: { legs: .6, glutes: .3, heart: 1 },
    "Yoga and stretching": { core: .4, legs: .3, back: .4, shoulders: .3 },
  };
  function muscleLoad() {
    const load = {};
    for (const h of thisWeek()) {
      for (const [m, v] of Object.entries(WORKS[h.focus] || WORKS["Full body"])) load[m] = (load[m] || 0) + v;
    }
    return load;
  }

  // Front and back silhouettes; each region lights up by how much it was trained.
  function bodies(load) {
    const fill = (m) => {
      const v = Math.min(load[m] || 0, 2) / 2;
      return v ? `color-mix(in srgb, var(--primary) ${Math.round(35 + v * 65)}%, var(--surface-2))` : "var(--surface-2)";
    };
    const base = `<circle cx="40" cy="14" r="9" class="bm-head"/>`;
    const front = `<svg viewBox="0 0 80 160" class="bm"><title>Front</title>${base}
      <rect x="24" y="26" width="32" height="8" rx="4" style="fill:${fill("shoulders")}"/>
      <rect x="26" y="34" width="28" height="18" rx="6" style="fill:${fill("chest")}"/>
      <rect x="29" y="53" width="22" height="24" rx="6" style="fill:${fill("core")}"/>
      <rect x="13" y="30" width="10" height="40" rx="5" style="fill:${fill("arms")}"/>
      <rect x="57" y="30" width="10" height="40" rx="5" style="fill:${fill("arms")}"/>
      <rect x="27" y="80" width="12" height="62" rx="6" style="fill:${fill("legs")}"/>
      <rect x="41" y="80" width="12" height="62" rx="6" style="fill:${fill("legs")}"/>
      ${load.heart ? `<circle cx="40" cy="44" r="3" style="fill:var(--danger)"/>` : ""}</svg>`;
    const back = `<svg viewBox="0 0 80 160" class="bm"><title>Back</title>${base}
      <rect x="24" y="26" width="32" height="8" rx="4" style="fill:${fill("shoulders")}"/>
      <path d="M26 34 h28 l-4 34 h-20 z" style="fill:${fill("back")}"/>
      <rect x="13" y="30" width="10" height="40" rx="5" style="fill:${fill("arms")}"/>
      <rect x="57" y="30" width="10" height="40" rx="5" style="fill:${fill("arms")}"/>
      <rect x="27" y="70" width="26" height="14" rx="6" style="fill:${fill("glutes")}"/>
      <rect x="27" y="86" width="12" height="56" rx="6" style="fill:${fill("legs")}"/>
      <rect x="41" y="86" width="12" height="56" rx="6" style="fill:${fill("legs")}"/></svg>`;
    return `<figure>${front}<figcaption>front</figcaption></figure><figure>${back}<figcaption>back</figcaption></figure>`;
  }

  const BADGES = [
    { id: "first", ic: "sprout", name: "First step", how: "Finish a workout", ok: () => mine().some((h) => h.completed) },
    { id: "s3", ic: "flame", name: "On fire", how: "3-day streak", ok: () => Math.max(streak(), state.bestStreak || 0) >= 3 },
    { id: "s7", ic: "trophy", name: "Week warrior", how: "7-day streak", ok: () => Math.max(streak(), state.bestStreak || 0) >= 7 },
    { id: "w10", ic: "dumbbell", name: "Ten strong", how: "10 workouts", ok: () => mine().filter((h) => h.completed).length >= 10 },
    { id: "m100", ic: "timer", name: "Century", how: "100 minutes", ok: () => totalMinutes() >= 100 },
    { id: "chai", ic: "coffee", name: "Chai champ", how: "Do a chai-break", ok: () => state.stats.chai > 0 },
    { id: "back", ic: "heart", name: "Comeback", how: "Return after a break", ok: () => state.stats.comeback > 0 },
    { id: "lens", ic: "camera", name: "Gym explorer", how: "Use Gym Lens", ok: () => state.stats.lens > 0 },
    { id: "diet", ic: "utensils", name: "Thali checker", how: "Use Diet Dost", ok: () => state.stats.diet > 0 },
    { id: "parent", ic: "users", name: "Family hero", how: "A parent workout", ok: () => state.history.some((h) => h.for_parent && h.completed) },
    { id: "report", ic: "file", name: "Health smart", how: "Read a health report", ok: () => state.stats.report > 0 },
    { id: "week", ic: "mic", name: "Self-aware", how: "Hear a weekly report", ok: () => state.stats.week > 0 },
    { id: "pr", ic: "award", name: "PR breaker", how: "Set a personal record", ok: () => state.stats.pr > 0 },
    { id: "gym", ic: "tool", name: "Gym set up", how: "Add your equipment", ok: () => (state.myGym || []).length > 0 },
    { id: "goal", ic: "target", name: "Goal getter", how: "Hit your weekly goal", ok: () => thisWeek().length >= (state.weekGoal || 4) },
  ];
  const totalMinutes = () => mine().filter((h) => h.completed).reduce((a, h) => a + (h.duration_min || 0), 0);

  // One suggestion for today, from what the user has (and hasn't) done.
  function suggestion() {
    const gap = daysSinceLast();
    const fasting = state.workout.fastDate === today() && state.workout.fasting;
    if (gap != null && gap >= 2) return { title: "Easy comeback, 10 min", why: `${gap} days off. One gentle session restarts the habit.`, focus: "Full body", min: 10, intensity: 2 };
    if (fasting) return { title: "Gentle yoga, 15 min", why: `You're keeping a ${fasting} today, so we keep it light.`, focus: "Yoga and stretching", min: 15, intensity: 2 };
    if (mine().filter((h) => h.completed).length === 0) return { title: "Full body starter, 15 min", why: "A friendly first session to see how you feel.", focus: "Full body", min: 15 };
    const order = ["Legs", "Chest", "Back", "Core", "Cardio", "Shoulders", "Arms"];
    const last = {};
    for (const h of mine()) if (h.completed) last[h.focus] = h.date;
    const pick = order.slice().sort((a, b) => (last[a] || "").localeCompare(last[b] || ""))[0];
    return { title: `${pick} day, 20 min`, why: last[pick] ? `You last trained ${pick.toLowerCase()} on ${last[pick]}. Time to balance it out.` : `You haven't trained ${pick.toLowerCase()} yet.`, focus: pick, min: 20 };
  }

  const TIPS = [
    "Never miss twice. One small workout keeps the streak alive.",
    "Drink a glass of water before you start.",
    "No time? A 3-minute chai-break still counts.",
    "Sore today? Choose yoga and let the muscles recover.",
    "Say your goal out loud: “aaj leg day, 15 minute, ghar pe”.",
    "Protein in every meal: dal, paneer, eggs, curd.",
  ];

  function greeting() {
    const h = new Date().getHours();
    return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  }

  // ---------- render ----------
  function renderHome() {
    if (!$("tab-home")) return;
    dumbbell($("hm-db"));
    const c = currentCoach();
    const name = state.profile.name?.trim() || window.AkhadaAuth?.user || "";
    $("hm-hello").textContent = `${greeting()}${name ? "," : ""}`;
    $("hm-name").textContent = name ? `${name} ` : "Welcome to your akhada ";
    $("hm-coach-emoji").innerHTML = avatar(c);
    $("hm-tip").textContent = `${c.name}: ${TIPS[new Date().getDate() % TIPS.length]}`;

    const s = streak(), best = Math.max(state.bestStreak || 0, s);
    $("hm-streak").textContent = s;
    $("hm-best").textContent = best ? `best: ${best}` : "start today";
    $("hm-streak-card").classList.toggle("hot", s >= 3);
    const wk = thisWeek().length, goal = state.weekGoal || 4;
    $("hm-week").textContent = `${wk}/${goal}`;
    const ring = $("hm-ring"), len = 2 * Math.PI * 18;
    ring.style.strokeDasharray = `${len}`;
    ring.style.strokeDashoffset = `${len * (1 - Math.min(wk / goal, 1))}`;
    $("hm-ring-card").classList.toggle("done", wk >= goal);
    $("hm-mins").textContent = totalMinutes();
    $("hm-count").textContent = `${mine().filter((h) => h.completed).length} workouts`;

    const done = new Set(mine().filter((h) => h.completed).map((h) => h.date));
    $("hm-days").innerHTML = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (6 - i));
      const k = dayKey(d), isToday = i === 6;
      return `<div class="day ${done.has(k) ? "done" : ""} ${isToday ? "is-today" : ""}">
        <small>${d.toLocaleDateString("en-IN", { weekday: "short" })}</small><b>${done.has(k) ? "✓" : d.getDate()}</b></div>`;
    }).join("");

    const sug = suggestion();
    $("hm-today-title").textContent = sug.title;
    $("hm-today-why").textContent = sug.why;
    $("hm-today-go").onclick = () => {
      showTab("workout");
      generate({ mode: "guided", intensity: sug.intensity, workout: { duration_min: sug.min, focus: sug.focus } });
    };

    const load = muscleLoad();
    $("hm-body").innerHTML = bodies(load);
    const top = Object.entries(load).filter(([m]) => m !== "heart").sort((a, b) => b[1] - a[1]).map(([m]) => m);
    $("hm-body-note").textContent = top.length ? `Most worked: ${top.slice(0, 2).join(", ")}.` : "Train this week and your muscles light up here.";

    const got = BADGES.filter((b) => b.ok());
    celebrate(got);
    $("hm-badge-count").textContent = `${got.length}/${BADGES.length}`;
    $("hm-badges").innerHTML = BADGES.map((b) => {
      const ok = got.includes(b);
      return `<div class="badge ${ok ? "got" : ""}" title="${esc(b.how)}"><i>${ic(b.ic)}</i><span>${esc(b.name)}</span><small>${ok ? "earned" : esc(b.how)}</small></div>`;
    }).join("");
    tilt();
  }

  $("hm-ring-card").onclick = () => {
    state.weekGoal = (state.weekGoal || 4) % 7 + 1;
    save(); renderHome();
  };
  $("hm-quick").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const go = b.dataset.go;
    if (go === "chai") { showTab("workout"); $("quick-row").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (go === "parent") { showTab("workout"); document.querySelector('#who button[data-v="parent"]').click(); return; }
    if (go === "spotter") { showTab("lens"); setTimeout(() => $("sp-start")?.scrollIntoView({ behavior: "smooth", block: "center" }), 200); return; }
    showTab(go);
  });

  // ---------- celebrations ----------
  function confetti() {
    if (reduceMotion()) return;
    const c = document.createElement("canvas");
    c.className = "confetti"; c.width = innerWidth; c.height = innerHeight;
    document.body.appendChild(c);
    const g = c.getContext("2d"), colors = ["--primary", "--accent", "--success", "--warning", "--danger", "--primary-2"].map(window.themeColor);
    const bits = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2, y: innerHeight / 3, vx: (Math.random() - 0.5) * 14, vy: Math.random() * -14 - 4,
      r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4, c: colors[Math.random() * colors.length | 0] }));
    const t0 = performance.now();
    (function frame(t) {
      g.clearRect(0, 0, c.width, c.height);
      for (const b of bits) {
        b.vy += 0.35; b.x += b.vx; b.y += b.vy; b.a += b.va;
        g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c; g.fillRect(-b.r / 2, -b.r / 4, b.r, b.r / 2); g.restore();
      }
      if (t - t0 < 2600) requestAnimationFrame(frame); else c.remove();
    })(t0);
    navigator.vibrate?.([30, 40, 30]);
  }
  function toast(text) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = text; t.setAttribute("role", "status");
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("out"), 2800);
    setTimeout(() => t.remove(), 3300);
  }
  // Confetti once per newly earned badge. The first time, just remember what's already earned.
  function celebrate(got) {
    const ids = got.map((b) => b.id);
    if (!Array.isArray(state.badgesSeen)) { state.badgesSeen = ids; save(); return; }
    const fresh = got.filter((b) => !state.badgesSeen.includes(b.id));
    if (!fresh.length) return;
    state.badgesSeen = [...state.badgesSeen, ...fresh.map((b) => b.id)]; save();
    confetti(); toast(`New badge: ${fresh[0].name}`);
  }
  window.AkhadaFx = { confetti, toast };

  window.renderHome = renderHome;
  window.AkhadaHome = { dumbbell, tilt };
})();
