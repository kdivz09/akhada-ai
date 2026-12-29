// Gym tools: equipment library (with "My gym"), plate calculator, 1RM
// estimator and personal records. Uses globals from app.js: state, save,
// bump, esc, $, showTab, repaintSegs, today; AkhadaDemos from demos.js.

(() => {
  // ---------- equipment library ----------
  // `opt` is the workout builder's equipment option this item counts as.
  const EQUIPMENT = [
    { id: "dumbbells", name: "Dumbbells", opt: "Dumbbells", moves: ["Dumbbell curl", "Shoulder press", "Goblet squat", "Bent-over row"], tip: "Start light: you should finish every rep with good form." },
    { id: "barbell", name: "Barbell", opt: "Barbell", moves: ["Back squat", "Bench press", "Deadlift", "Barbell row"], tip: "An Olympic bar weighs 20 kg. Use the plate calculator below." },
    { id: "kettlebell", name: "Kettlebell", opt: "Kettlebell", moves: ["Goblet squat", "Kettlebell deadlift", "Overhead press"], tip: "Swing from the hips, not the arms." },
    { id: "band", name: "Resistance band", opt: "Resistance band", moves: ["Band row", "Band curl", "Band pull-apart"], tip: "Cheap, light and travels anywhere." },
    { id: "bench", name: "Bench", opt: "Bench", moves: ["Bench press", "Step-up", "Incline push-up"], tip: "Check the bench is steady before lying on it." },
    { id: "mat", name: "Yoga mat", opt: "Yoga mat", moves: ["Plank", "Glute bridge", "Crunch", "Mountain climber"], tip: "Floor work is easier on the knees with a mat." },
    { id: "chair", name: "Chair", opt: "Chair", moves: ["Sit to stand", "Wall push-up", "Chair squat"], tip: "Use a chair without wheels, pushed against a wall." },
    { id: "legpress", name: "Leg press", opt: "Machines", moves: ["Leg press"], tip: "Never lock your knees at the top." },
    { id: "pulldown", name: "Lat pulldown", opt: "Machines", moves: ["Lat pulldown"], tip: "Pull the bar to your upper chest, not behind your neck." },
    { id: "cable", name: "Cable row", opt: "Machines", moves: ["Seated cable row"], tip: "Keep your back straight; pull with your elbows." },
    { id: "treadmill", name: "Treadmill", opt: "Machines", moves: ["Treadmill walk"], tip: "Clip the safety key to your clothes." },
    { id: "bike", name: "Exercise bike", opt: "Machines", moves: ["Stationary bike"], tip: "Seat at hip height when you stand next to it." },
  ];

  // Small 3D-style SVG icons (shared gradients are in #gym-defs).
  const G = 'fill="url(#gm-metal)"', P = 'fill="url(#gm-plate)"', O = 'fill="url(#gm-orange)"';
  const ICONS = {
    dumbbells: `<rect x="14" y="29" width="36" height="6" rx="3" ${G}/><rect x="8" y="20" width="8" height="24" rx="3" ${P}/><rect x="48" y="20" width="8" height="24" rx="3" ${P}/><rect x="3" y="24" width="6" height="16" rx="2" ${P}/><rect x="55" y="24" width="6" height="16" rx="2" ${P}/>`,
    barbell: `<rect x="2" y="30" width="60" height="4" rx="2" ${G}/><rect x="10" y="16" width="6" height="32" rx="2" ${O}/><rect x="48" y="16" width="6" height="32" rx="2" ${O}/><rect x="17" y="21" width="4" height="22" rx="1.5" ${P}/><rect x="43" y="21" width="4" height="22" rx="1.5" ${P}/>`,
    kettlebell: `<path d="M22 22 a10 10 0 0 1 20 0" fill="none" stroke="url(#gm-metal)" stroke-width="5"/><circle cx="32" cy="38" r="16" ${P}/><ellipse cx="27" cy="32" rx="5" ry="3" fill="rgba(255,255,255,.25)"/>`,
    band: `<path d="M10 40 C 20 10, 44 10, 54 40" fill="none" stroke="url(#gm-orange)" stroke-width="6" stroke-linecap="round"/><rect x="4" y="38" width="12" height="8" rx="3" ${P}/><rect x="48" y="38" width="12" height="8" rx="3" ${P}/>`,
    bench: `<rect x="6" y="24" width="52" height="9" rx="4" ${O}/><rect x="12" y="33" width="5" height="18" ${G}/><rect x="47" y="33" width="5" height="18" ${G}/><rect x="8" y="49" width="13" height="4" rx="2" ${P}/><rect x="43" y="49" width="13" height="4" rx="2" ${P}/>`,
    mat: `<rect x="6" y="30" width="44" height="14" rx="3" style="fill:var(--accent)"/><ellipse cx="50" cy="37" rx="8" ry="7" style="fill:color-mix(in srgb, var(--accent) 70%, #fff)"/><ellipse cx="50" cy="37" rx="3" ry="3" style="fill:color-mix(in srgb, var(--accent) 60%, #000)"/>`,
    chair: `<rect x="16" y="8" width="6" height="30" rx="2" ${O}/><rect x="16" y="32" width="30" height="6" rx="2" ${O}/><rect x="17" y="38" width="4" height="18" ${G}/><rect x="41" y="38" width="4" height="18" ${G}/>`,
    legpress: `<path d="M8 52 L40 14" stroke="url(#gm-metal)" stroke-width="5"/><rect x="34" y="8" width="20" height="10" rx="3" transform="rotate(40 44 13)" ${O}/><rect x="8" y="42" width="22" height="8" rx="3" ${P}/><rect x="46" y="36" width="6" height="16" rx="2" ${P}/>`,
    pulldown: `<rect x="30" y="4" width="4" height="40" ${G}/><rect x="12" y="12" width="40" height="4" rx="2" ${O}/><rect x="22" y="44" width="20" height="6" rx="2" ${P}/><rect x="30" y="50" width="4" height="10" ${G}/>`,
    cable: `<rect x="46" y="6" width="10" height="50" rx="2" ${P}/><path d="M46 36 L18 36" stroke="#ddd" stroke-width="2"/><rect x="12" y="32" width="8" height="8" rx="2" ${O}/><rect x="6" y="48" width="30" height="6" rx="2" ${G}/>`,
    treadmill: `<path d="M6 48 L52 48 L58 20" fill="none" stroke="url(#gm-metal)" stroke-width="4" stroke-linecap="round"/><rect x="4" y="44" width="50" height="8" rx="4" ${P}/><rect x="52" y="14" width="10" height="7" rx="2" ${O}/>`,
    bike: `<circle cx="24" cy="44" r="12" fill="none" stroke="url(#gm-metal)" stroke-width="4"/><path d="M24 44 L36 18 L48 18 M30 30 L44 44" stroke="url(#gm-metal)" stroke-width="4" fill="none"/><rect x="28" y="12" width="14" height="6" rx="3" ${O}/><rect x="40" y="42" width="14" height="5" rx="2" ${P}/>`,
  };
  const icon = (id) => `<svg viewBox="0 0 64 64" class="eq-icon" aria-hidden="true">${ICONS[id]}</svg>`;

  function renderLibrary() {
    const mine = new Set(state.myGym || []);
    $("eq-grid").innerHTML = EQUIPMENT.map((e) => `
      <div class="eq-card card3d ${mine.has(e.id) ? "have" : ""}" data-id="${e.id}">
        <button type="button" class="eq-main" data-act="open">${icon(e.id)}<b>${esc(e.name)}</b><small>${e.moves.length} move${e.moves.length > 1 ? "s" : ""}</small></button>
        <button type="button" class="eq-have" data-act="have" aria-pressed="${mine.has(e.id)}">${mine.has(e.id) ? "✓ In my gym" : "+ I have this"}</button>
      </div>`).join("");
    $("eq-mine").textContent = mine.size ? `My gym: ${EQUIPMENT.filter((e) => mine.has(e.id)).map((e) => e.name).join(", ")}` : "Tick what you have and plans will only use that.";
    $("eq-use").disabled = !mine.size;
    window.AkhadaHome?.tilt($("eq-grid"));
  }

  let demo = null;
  function openItem(id) {
    const e = EQUIPMENT.find((x) => x.id === id);
    $("eq-sheet").classList.remove("hidden");
    $("eq-title").innerHTML = `${icon(e.id)} ${esc(e.name)}`;
    $("eq-tip").textContent = e.tip;
    $("eq-moves").innerHTML = e.moves.map((m, i) => `<button type="button" class="${i ? "" : "on"}" data-m="${esc(m)}">${esc(m)}</button>`).join("");
    play(e.moves[0]);
  }
  function play(move) {
    demo?.destroy?.();
    const steps = ["Set up", "Move with control", "Squeeze", "Return slowly"];
    demo = window.AkhadaDemos.player($("eq-demo"), move, { steps, reps: 3 });
    demo.play?.();
    $("eq-now").textContent = move;
  }
  function closeSheet() { demo?.destroy?.(); demo = null; $("eq-sheet").classList.add("hidden"); }

  $("eq-grid").addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    const id = b.closest(".eq-card").dataset.id;
    if (b.dataset.act === "open") return openItem(id);
    const mine = new Set(state.myGym || []);
    mine.has(id) ? mine.delete(id) : mine.add(id);
    state.myGym = [...mine]; save(); renderLibrary();
  });
  $("eq-moves").addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    $("eq-moves").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    play(b.dataset.m);
  });
  $("eq-close").onclick = closeSheet;
  $("eq-sheet").addEventListener("click", (ev) => { if (ev.target.id === "eq-sheet") closeSheet(); });
  $("eq-use").onclick = () => {
    const opts = [...new Set(EQUIPMENT.filter((e) => (state.myGym || []).includes(e.id)).map((e) => e.opt))];
    state.workout.equipment = opts;
    state.workout.location = opts.includes("Machines") || opts.includes("Barbell") ? "Gym" : "Home";
    save(); repaintSegs(); showTab("workout");
    $("builder").scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // ---------- plate calculator ----------
  // Real IWF bumper-plate colours, so they match the plates in a gym (not theme colours).
  const PLATES = [
    { kg: 25, color: "#d32f2f", h: 64 }, { kg: 20, color: "#1e5bd8", h: 64 }, { kg: 15, color: "#f2b705", h: 58 },
    { kg: 10, color: "#2e9d57", h: 52 }, { kg: 5, color: "#eeeeee", h: 40 }, { kg: 2.5, color: "#c62828", h: 32 },
    { kg: 1.25, color: "#9e9e9e", h: 26 },
  ];
  function plateMath(target, bar) {
    let side = (target - bar) / 2;
    if (side < 0) return null;
    const out = [];
    for (const p of PLATES) while (side >= p.kg - 1e-9) { out.push(p); side -= p.kg; }
    return { plates: out, left: Math.round(side * 2 * 100) / 100 };
  }
  function renderPlates() {
    const target = parseFloat($("pc-kg").value) || 0, bar = parseFloat($("pc-bar").value);
    const r = plateMath(target, bar);
    if (!r) { $("pc-out").innerHTML = `<p class="note">The bar alone weighs ${bar} kg.</p>`; return; }
    const side = (list, dir) => list.map((p) => `<i class="plate" style="--c:${p.color};--h:${p.h}px" title="${p.kg} kg"><span>${p.kg}</span></i>`)[dir]();
    const loaded = r.plates.reduce((a, p) => a + p.kg * 2, 0) + bar;
    $("pc-out").innerHTML = `
      <div class="barbell">${side(r.plates, "reverse").join("")}<i class="bar"></i>${side(r.plates, "slice").join("")}</div>
      <p class="pc-say">${r.plates.length ? `Each side: <b>${r.plates.map((p) => p.kg).join(" + ")}</b> kg` : "Just the bar."}
      ${r.left ? `<br><small>Closest you can load: ${loaded} kg (${r.left} kg short).</small>` : ""}</p>`;
  }
  ["pc-kg", "pc-bar"].forEach((id) => $(id).addEventListener("input", renderPlates));
  $("pc-steps").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $("pc-kg").value = Math.max(0, (parseFloat($("pc-kg").value) || 0) + parseFloat(b.dataset.d)); renderPlates();
  });

  // ---------- 1RM (Epley) ----------
  const oneRm = (kg, reps) => reps <= 1 ? kg : kg * (1 + reps / 30);
  function renderOneRm() {
    const kg = parseFloat($("rm-kg").value), reps = parseInt($("rm-reps").value, 10);
    if (!(kg > 0 && reps > 0 && reps <= 20)) { $("rm-out").innerHTML = '<p class="note">Enter a weight and 1–20 reps.</p>'; return; }
    const max = oneRm(kg, reps);
    const rows = [[95, 2], [90, 4], [85, 6], [80, 8], [75, 10], [70, 12], [60, 15]];
    $("rm-out").innerHTML = `<div class="rm-big"><b>${Math.round(max * 2) / 2}</b> kg<small>estimated 1 rep max</small></div>
      <div class="rm-table">${rows.map(([pc, r]) => `<div><b>${Math.round(max * pc / 100 * 2) / 2} kg</b><small>${pc}% · ~${r} reps</small></div>`).join("")}</div>`;
  }
  ["rm-kg", "rm-reps"].forEach((id) => $(id).addEventListener("input", renderOneRm));

  // ---------- personal records ----------
  // From voice set logs in workouts, plus lifts typed in here.
  function allLifts() {
    const out = (state.lifts || []).map((l) => ({ ...l }));
    for (const h of state.history) for (const s of h.sets || []) {
      if (s.exercise && s.weight_kg > 0) out.push({ exercise: s.exercise, kg: +s.weight_kg, reps: +s.reps || 1, date: h.date });
    }
    return out;
  }
  const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, " ");
  function records() {
    const best = new Map();
    for (const l of allLifts()) {
      const k = norm(l.exercise), e1 = oneRm(l.kg, l.reps);
      const cur = best.get(k);
      if (!cur || e1 > cur.e1) best.set(k, { ...l, e1 });
    }
    return [...best.values()].sort((a, b) => b.e1 - a.e1);
  }
  function renderPRs() {
    const r = records();
    $("pr-list").innerHTML = r.length ? r.map((x) => `
      <div class="pr-row"><span class="pr-medal">${ic("award")}</span><div><b>${esc(x.exercise)}</b><small>${x.kg} kg × ${x.reps} · ${esc(x.date)}</small></div>
      <em>${Math.round(x.e1 * 2) / 2}<small>kg 1RM</small></em></div>`).join("")
      : '<p class="note">No lifts yet. Log one below, or say your weight with “Log by voice” during a workout.</p>';
  }
  $("pr-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const exercise = $("pr-ex").value.trim(), kg = parseFloat($("pr-kg").value), reps = parseInt($("pr-reps").value, 10);
    if (!exercise || !(kg > 0) || !(reps > 0)) return;
    const before = records().find((x) => norm(x.exercise) === norm(exercise));
    state.lifts = [...(state.lifts || []), { exercise, kg, reps, date: today() }].slice(-300);
    const isPR = !before || oneRm(kg, reps) > before.e1;
    if (isPR) { state.stats.pr = (state.stats.pr || 0) + 1; window.AkhadaFx?.confetti(); window.AkhadaFx?.toast(`New personal record: ${exercise}`); }
    save(); renderPRs(); window.renderHome?.();
    $("pr-kg").value = ""; $("pr-reps").value = "";
  });

  function renderAll() { renderLibrary(); renderPlates(); renderOneRm(); renderPRs(); }
  window.AkhadaGym = { renderAll, renderPRs, plateMath, oneRm, records };
})();
