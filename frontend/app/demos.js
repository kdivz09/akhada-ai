// Animated stick-figure exercise demos for the guided player.
//
// Each move is two (or more) poses of joint positions in a 200x200 box; the
// figure eases between them. Original artwork, no video or licensing needed,
// and tiny enough for the free server. Unknown exercises fall back to a
// gentle stretch so the panel is never empty.

(() => {
  const P = (head, neck, hip, lElbow, lHand, rElbow, rHand, lKnee, lFoot, rKnee, rFoot) =>
    ({ head, neck, hip, lElbow, lHand, rElbow, rHand, lKnee, lFoot, rKnee, rFoot });

  // side-view standing pose, reused by several moves
  const STAND = P([100, 38], [100, 58], [100, 110], [104, 85], [109, 110], [96, 85], [93, 110],
    [103, 150], [104, 188], [97, 150], [96, 188]);

  const MOVES = {
    squat: {
      label: "Squat", poses: [STAND,
        P([112, 70], [106, 86], [78, 138], [126, 92], [148, 92], [126, 92], [148, 92], [118, 150], [104, 188], [118, 150], [104, 188])],
    },
    sitstand: {
      label: "Sit to stand", props: ["chair"], poses: [
        P([108, 66], [104, 84], [74, 136], [118, 100], [128, 116], [118, 100], [128, 116], [112, 140], [110, 188], [112, 140], [110, 188]),
        STAND],
    },
    lunge: {
      label: "Lunge", poses: [STAND,
        P([100, 62], [100, 82], [98, 132], [100, 106], [100, 130], [100, 106], [100, 130], [128, 150], [132, 188], [80, 176], [56, 186])],
    },
    pushup: {
      label: "Push-up", poses: [
        P([156, 112], [142, 122], [88, 138], [140, 148], [142, 176], [140, 148], [142, 176], [60, 148], [30, 160], [60, 148], [30, 160]),
        P([158, 148], [142, 156], [88, 162], [120, 160], [142, 176], [120, 160], [142, 176], [60, 164], [30, 168], [60, 164], [30, 168])],
    },
    wallpush: {
      label: "Wall push-up", props: ["wall"], poses: [
        P([128, 50], [122, 66], [96, 116], [146, 70], [168, 70], [146, 70], [168, 70], [88, 152], [80, 188], [88, 152], [80, 188]),
        P([146, 54], [138, 70], [104, 118], [150, 88], [168, 70], [150, 88], [168, 70], [92, 152], [80, 188], [92, 152], [80, 188])],
    },
    plank: {
      label: "Plank", period: 3600, poses: [
        P([156, 128], [142, 136], [88, 144], [138, 160], [138, 176], [138, 160], [150, 176], [60, 152], [30, 162], [60, 152], [30, 162]),
        P([156, 126], [142, 134], [88, 140], [138, 160], [138, 176], [138, 160], [150, 176], [60, 150], [30, 162], [60, 150], [30, 162])],
    },
    climber: {
      label: "Mountain climber", period: 1200, poses: [
        P([156, 112], [142, 122], [88, 138], [140, 148], [142, 176], [140, 148], [142, 176], [118, 150], [108, 170], [60, 150], [30, 162]),
        P([156, 112], [142, 122], [88, 138], [140, 148], [142, 176], [140, 148], [142, 176], [60, 150], [30, 162], [118, 150], [108, 170])],
    },
    jack: {
      label: "Jumping jack", period: 1100, poses: [
        P([100, 38], [100, 58], [100, 110], [90, 84], [88, 110], [110, 84], [112, 110], [96, 150], [94, 188], [104, 150], [106, 188]),
        P([100, 34], [100, 54], [100, 106], [74, 40], [66, 16], [126, 40], [134, 16], [82, 146], [66, 184], [118, 146], [134, 184])],
    },
    press: {
      label: "Shoulder press", props: ["dumbbells"], poses: [
        P([100, 38], [100, 58], [100, 110], [74, 70], [76, 50], [126, 70], [124, 50], [96, 150], [94, 188], [104, 150], [106, 188]),
        P([100, 38], [100, 58], [100, 110], [82, 34], [84, 10], [118, 34], [116, 10], [96, 150], [94, 188], [104, 150], [106, 188])],
    },
    curl: {
      label: "Bicep curl", props: ["dumbbells"], poses: [STAND,
        P([100, 38], [100, 58], [100, 110], [100, 86], [120, 70], [100, 86], [120, 70], [100, 150], [100, 188], [100, 150], [100, 188])],
    },
    row: {
      label: "Bent-over row", props: ["dumbbells"], poses: [
        P([140, 72], [128, 82], [86, 112], [128, 108], [128, 132], [128, 108], [128, 132], [98, 150], [92, 188], [98, 150], [92, 188]),
        P([140, 72], [128, 82], [86, 112], [104, 96], [114, 112], [104, 96], [114, 112], [98, 150], [92, 188], [98, 150], [92, 188])],
    },
    deadlift: {
      label: "Deadlift", props: ["dumbbells"], poses: [
        P([138, 92], [128, 100], [86, 118], [130, 126], [130, 152], [130, 126], [130, 152], [104, 154], [96, 188], [104, 154], [96, 188]),
        STAND],
    },
    bench: {
      label: "Chest press", props: ["bench", "dumbbells"], poses: [
        P([152, 126], [138, 130], [84, 132], [124, 150], [126, 128], [124, 150], [126, 128], [62, 112], [54, 150], [62, 112], [54, 150]),
        P([152, 126], [138, 130], [84, 132], [134, 108], [134, 84], [134, 108], [134, 84], [62, 112], [54, 150], [62, 112], [54, 150])],
    },
    bridge: {
      label: "Glute bridge", poses: [
        P([160, 170], [146, 172], [96, 176], [128, 182], [104, 184], [128, 182], [104, 184], [72, 146], [56, 184], [72, 146], [56, 184]),
        P([160, 170], [146, 170], [98, 140], [128, 182], [104, 184], [128, 182], [104, 184], [72, 134], [56, 184], [72, 134], [56, 184])],
    },
    crunch: {
      label: "Crunch", poses: [
        P([158, 168], [144, 170], [96, 176], [150, 158], [160, 150], [150, 158], [160, 150], [72, 146], [56, 184], [72, 146], [56, 184]),
        P([136, 132], [128, 144], [96, 176], [138, 130], [150, 124], [138, 130], [150, 124], [72, 146], [56, 184], [72, 146], [56, 184])],
    },
    march: {
      label: "Marching", period: 1200, poses: [
        P([100, 38], [100, 58], [100, 110], [108, 84], [118, 104], [92, 84], [86, 108], [124, 118], [120, 156], [100, 150], [100, 188]),
        P([100, 38], [100, 58], [100, 110], [92, 84], [86, 108], [108, 84], [118, 104], [100, 150], [100, 188], [124, 118], [120, 156])],
    },
    stretch: {
      label: "Stretch", period: 3200, poses: [
        P([100, 38], [100, 58], [100, 110], [86, 34], [92, 10], [114, 34], [108, 10], [96, 150], [94, 188], [104, 150], [106, 188]),
        P([86, 42], [92, 60], [100, 110], [70, 42], [64, 20], [94, 34], [80, 12], [96, 150], [94, 188], [104, 150], [106, 188])],
    },
  };

  // Gym machines (for Gym Lens). Side view, facing right.
  const SEAT = (hip) => P([hip[0] - 2, hip[1] - 68], [hip[0] - 2, hip[1] - 50], hip, [hip[0] + 2, hip[1] - 24], [hip[0] + 10, hip[1] - 2],
    [hip[0] - 2, hip[1] - 24], [hip[0] + 6, hip[1] - 2], [hip[0] + 38, hip[1]], [hip[0] + 38, hip[1] + 40], [hip[0] + 36, hip[1]], [hip[0] + 34, hip[1] + 40]);
  const tweak = (base, changes) => ({ ...base, ...changes });
  const seated = SEAT([92, 140]);

  Object.assign(MOVES, {
    legpress: {
      label: "Leg press", props: ["legseat"], poses: [
        P([52, 84], [64, 98], [96, 142], [84, 120], [100, 136], [80, 120], [96, 136], [100, 102], [134, 110], [98, 104], [132, 112]),
        P([52, 84], [64, 98], [96, 142], [84, 120], [100, 136], [80, 120], [96, 136], [127, 113], [156, 89], [125, 115], [154, 91])],
    },
    pulldown: {
      label: "Lat pulldown", props: ["seat", "bar"], poses: [
        tweak(seated, { lElbow: [104, 58], lHand: [110, 28], rElbow: [98, 58], rHand: [104, 28] }),
        tweak(seated, { lElbow: [86, 112], lHand: [108, 86], rElbow: [80, 112], rHand: [102, 86] })],
    },
    legext: {
      label: "Leg extension", props: ["seat"], poses: [
        seated,
        tweak(seated, { lFoot: [168, 132], rFoot: [166, 134] })],
    },
    legcurl: {
      label: "Leg curl", props: ["seat"], poses: [
        tweak(seated, { lFoot: [168, 132], rFoot: [166, 134] }),
        tweak(seated, { lFoot: [114, 168], rFoot: [112, 170] })],
    },
    seatedpress: {
      label: "Chest press machine", props: ["backrest", "bar"], poses: [
        tweak(seated, { lElbow: [72, 108], lHand: [100, 100], rElbow: [68, 108], rHand: [96, 100] }),
        tweak(seated, { lElbow: [118, 96], lHand: [148, 96], rElbow: [114, 96], rHand: [144, 96] })],
    },
    cablerow: {
      label: "Seated cable row", props: ["lowseat", "bar"], poses: [
        P([108, 86], [104, 104], [80, 150], [122, 116], [146, 122], [118, 116], [142, 122], [112, 136], [146, 152], [110, 138], [144, 154]),
        P([94, 82], [92, 100], [80, 150], [68, 118], [100, 120], [64, 118], [96, 120], [112, 136], [146, 152], [110, 138], [144, 154])],
    },
    treadmill: {
      label: "Treadmill", props: ["treadmill"], period: 900, poses: [
        P([104, 36], [102, 56], [98, 108], [112, 80], [122, 96], [90, 80], [80, 100], [116, 146], [124, 182], [86, 144], [70, 176]),
        P([104, 38], [102, 58], [98, 110], [90, 80], [80, 100], [112, 80], [122, 96], [86, 144], [70, 176], [116, 146], [124, 182])],
    },
    bike: {
      label: "Exercise bike", props: ["bike"], period: 1600, poses: [
        P([124, 52], [114, 68], [92, 114], [128, 84], [142, 98], [126, 84], [140, 98], [124, 124], [110, 146], [118, 150], [110, 184]),
        P([124, 52], [114, 68], [92, 114], [128, 84], [142, 98], [126, 84], [140, 98], [130, 138], [128, 166], [112, 134], [92, 166]),
        P([124, 52], [114, 68], [92, 114], [128, 84], [142, 98], [126, 84], [140, 98], [118, 150], [110, 184], [124, 124], [110, 146]),
        P([124, 52], [114, 68], [92, 114], [128, 84], [142, 98], [126, 84], [140, 98], [112, 134], [92, 166], [130, 138], [128, 166])],
    },
  });

  // Order matters: specific names before general ones.
  const RULES = [
    [/leg\s*press|hack\s*squat|sled/i, "legpress"],
    [/pull[\s-]?down|lat\s*pull|lat\s*machine/i, "pulldown"],
    [/leg\s*extension|quad\s*extension/i, "legext"],
    [/leg\s*curl|hamstring\s*curl/i, "legcurl"],
    [/cable\s*row|seated\s*row|row(ing)?\s*machine|low\s*row/i, "cablerow"],
    [/chest\s*press\s*machine|machine\s*chest|seated\s*chest|pec\s*deck|butterfly/i, "seatedpress"],
    [/treadmill|running|run\b|jog/i, "treadmill"],
    [/exercise\s*bike|stationary\s*bike|spin|cycl|elliptical|cross\s*trainer/i, "bike"],
    [/wall\s*push|incline\s*push/i, "wallpush"],
    [/push[\s-]?up|press[\s-]?up|dand/i, "pushup"],
    [/bench|chest\s*press|floor\s*press|fly|flye/i, "bench"],
    [/sit[\s-]*to[\s-]*stand|chair\s*(squat|stand)/i, "sitstand"],
    [/squat|smith|uthkatasana|utkatasana|chair\s*pose|baithak/i, "squat"],
    [/lunge|split\s*squat|step[\s-]?up/i, "lunge"],
    [/mountain\s*climb|climber/i, "climber"],
    [/plank|kumbhakasana/i, "plank"],
    [/jumping\s*jack|star\s*jump|jack|burpee/i, "jack"],
    [/shoulder\s*press|overhead|military|arnold|lateral\s*raise|front\s*raise/i, "press"],
    [/curl|bicep|hammer/i, "curl"],
    [/row|pull/i, "row"],
    [/deadlift|rdl|good\s*morning|hinge/i, "deadlift"],
    [/bridge|hip\s*thrust|setu/i, "bridge"],
    [/crunch|sit[\s-]?up|leg\s*raise|bicycle\s*crunch|russian\s*twist|v[\s-]?up/i, "crunch"],
    [/march|high\s*knee|knee\s*lift|walk/i, "march"],
  ];

  function pick(name, type) {
    if (type === "exercise" && name) {
      for (const [re, key] of RULES) if (re.test(name)) return key;
    }
    return "stretch";
  }

  // far-side (right) limbs first, so the near side draws on top
  const BONES = [["neck", "rElbow"], ["rElbow", "rHand"], ["hip", "rKnee"], ["rKnee", "rFoot"],
    ["head", "neck"], ["neck", "hip"], ["neck", "lElbow"], ["lElbow", "lHand"], ["hip", "lKnee"], ["lKnee", "lFoot"]];

  const PROPS = {
    chair: '<path d="M52 140 h40 M56 140 v48 M88 140 v48 M56 140 v-46" class="prop"/>',
    bench: '<path d="M44 148 h112 M58 148 v40 M142 148 v40" class="prop"/>',
    wall: '<path d="M172 6 v184" class="prop" stroke-width="6"/>',
    seat: '<path d="M74 146 h42 M95 146 v42" class="prop"/>',
    lowseat: '<path d="M52 156 h62 M62 156 v32 M104 156 v32 M154 138 v34" class="prop"/>',
    backrest: '<path d="M74 146 h42 M95 146 v42 M74 146 v-64" class="prop"/>',
    legseat: '<path d="M44 80 L92 150 h22 M100 150 v38 M150 70 l26 32" class="prop"/>',
    treadmill: '<path d="M40 186 h120 M150 186 l14 -70 h14" class="prop"/>',
    bike: '<path d="M80 116 h22 M92 116 L110 165 L136 100 h12 M110 165 h-36" class="prop"/><circle cx="110" cy="165" r="20" class="prop"/>',
  };

  // What each move works (glows orange) and what each half of the motion is called.
  // Bone groups: upper arm, forearm, thigh, shin, torso.
  const INFO = {
    squat: ["thigh", ["▼ Sit back and down", "▲ Drive up through your heels"]],
    sitstand: ["thigh", ["▲ Stand up tall", "▼ Sit back slowly"]],
    lunge: ["thigh", ["▼ Step and lower", "▲ Push back up"]],
    pushup: ["upper", ["▼ Lower your chest", "▲ Push up"]],
    wallpush: ["upper", ["▼ Lean in", "▲ Push away"]],
    plank: ["torso", ["● Hold strong", "● Keep breathing"]],
    climber: ["thigh", ["▶ Knee in", "◀ Switch legs"]],
    jack: ["upper thigh", ["▲ Jump out", "▼ Jump in"]],
    press: ["upper fore", ["▲ Press up", "▼ Lower slowly"]],
    curl: ["fore", ["▲ Curl up", "▼ Lower slowly"]],
    row: ["upper", ["▲ Pull to your waist", "▼ Lower slowly"]],
    deadlift: ["torso thigh", ["▲ Stand up, hips forward", "▼ Hinge back down"]],
    bench: ["upper fore", ["▲ Press up", "▼ Lower to your chest"]],
    bridge: ["thigh torso", ["▲ Lift your hips", "▼ Lower slowly"]],
    crunch: ["torso", ["▲ Curl up", "▼ Lower back down"]],
    march: ["thigh", ["▲ Lift the knee", "▲ Switch legs"]],
    stretch: ["torso", ["▲ Reach up", "◀ Lean to the side"]],
    legpress: ["thigh shin", ["▶ Push the platform", "◀ Bend your knees slowly"]],
    pulldown: ["upper", ["▼ Pull to your chest", "▲ Let it rise slowly"]],
    legext: ["shin", ["▲ Kick out straight", "▼ Lower slowly"]],
    legcurl: ["shin", ["▼ Curl your heels back", "▲ Extend slowly"]],
    seatedpress: ["upper fore", ["▶ Push forward", "◀ Bring back slowly"]],
    cablerow: ["upper", ["◀ Pull to your belly", "▶ Reach forward"]],
    treadmill: ["thigh shin", ["▶ Run tall", "▶ Run tall"]],
    bike: ["thigh", ["▼ Push down", "◀ Pull back", "▲ Lift", "▶ Push over the top"]],
  };
  const FRONT = new Set(["jack", "press", "stretch"]);   // seen from the front: no single facing direction
  const GROUP = { upper: [0, 6], fore: [1, 7], thigh: [2, 8], shin: [3, 9], torso: [5] };

  // Build the figure in `el`; returns draw(t) for time t in ms.
  function makeFigure(el, key, extraHtml = "") {
    const move = MOVES[key];
    const [work, phases] = INFO[key] || ["", []];
    const working = new Set(work.split(" ").filter(Boolean).flatMap((g) => GROUP[g] || []));
    const props = (move.props || []).filter((p) => PROPS[p]).map((p) => PROPS[p]).join("");
    const cls = (i, b) => [b[1].startsWith("r") ? "far" : "", i === 5 ? "torso" : "", working.has(i) ? "work" : ""].filter(Boolean).join(" ");
    const lines = BONES.map((b, i) => `<line data-b="${i}" class="${cls(i, b)}"/>`).join("");
    // faint "ghost" of where the move ends, so the range of motion is visible
    const end = move.poses[1] || move.poses[0];
    const ghost = BONES.map(([j1, j2]) => `<line x1="${end[j1][0]}" y1="${end[j1][1]}" x2="${end[j2][0]}" y2="${end[j2][1]}"/>`).join("")
      + `<circle cx="${end.head[0]}" cy="${end.head[1]}" r="12"/>`;
    const held = (move.props || []).some((p) => p === "dumbbells" || p === "bar");
    const bells = held ? '<rect data-d="l" class="bell" width="18" height="8" rx="2"/><rect data-d="r" class="bell far" width="18" height="8" rx="2"/>' : "";
    const dots = ["lElbow", "lHand", "lKnee", "lFoot"].map((j) => `<circle class="joint" r="3.5" data-j="${j}"/>`).join("");
    el.innerHTML = `
      <svg viewBox="0 0 200 200" class="demo-svg" role="img" aria-label="${move.label} demo">
        <defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
        <ellipse class="shadow" cx="100" cy="191" rx="34" ry="4"/>
        <line x1="10" y1="190" x2="190" y2="190" class="ground"/>
        ${props}
        <g class="ghost">${ghost}</g>
        <g class="fig">${lines}${dots}<circle r="12" class="head" data-head="1"/><circle r="2.2" class="eye" data-eye="1"/>${FRONT.has(key) ? '<circle r="2.2" class="eye" data-eye2="1"/>' : ""}</g>
        ${bells}
      </svg>
      ${phases.length ? '<div class="demo-phase" data-phase="1"></div>' : ""}
      <div class="demo-label">${move.label}${work ? ` · <span class="work-key">orange = working</span>` : ""}</div>${extraHtml}`;
    const svg = el.querySelector("svg");
    const lineEls = [...svg.querySelectorAll("[data-b]")];
    const head = svg.querySelector("[data-head]"), eye = svg.querySelector("[data-eye]"), eye2 = svg.querySelector("[data-eye2]");
    const phaseEl = el.querySelector("[data-phase]"), shadow = svg.querySelector(".shadow");
    const jointEls = [...svg.querySelectorAll("[data-j]")];
    const bl = svg.querySelector('[data-d="l"]'), br = svg.querySelector('[data-d="r"]');
    const period = move.period || 2200;
    const poses = move.poses;
    let lastPhase = -1;

    function draw(t) {
      const n = poses.length;
      const phase = ((t % period) + period) % period / period * n;   // walk through poses, then back to the first
      const i = Math.floor(phase) % n, f = phase - Math.floor(phase);
      const ease = (1 - Math.cos(Math.PI * f)) / 2;
      const a = poses[i], b = poses[(i + 1) % n];
      const at = (j) => [a[j][0] + (b[j][0] - a[j][0]) * ease, a[j][1] + (b[j][1] - a[j][1]) * ease];
      BONES.forEach(([j1, j2], k) => {
        const p1 = at(j1), p2 = at(j2);
        const ln = lineEls[k];
        ln.setAttribute("x1", p1[0]); ln.setAttribute("y1", p1[1]);
        ln.setAttribute("x2", p2[0]); ln.setAttribute("y2", p2[1]);
      });
      const h = at("head"), hip = at("hip");
      head.setAttribute("cx", h[0]); head.setAttribute("cy", h[1]);
      // eye: towards the facing side (right), square to the spine
      const ux = h[0] - hip[0], uy = h[1] - hip[1], len = Math.hypot(ux, uy) || 1;
      const up = [ux / len, uy / len], face = [-up[1], up[0]];
      if (eye2) {
        eye.setAttribute("cx", h[0] - 4); eye.setAttribute("cy", h[1] - 1);
        eye2.setAttribute("cx", h[0] + 4); eye2.setAttribute("cy", h[1] - 1);
      } else {
        eye.setAttribute("cx", h[0] + face[0] * 6 + up[0] * 2); eye.setAttribute("cy", h[1] + face[1] * 6 + up[1] * 2);
      }
      jointEls.forEach((c) => { const q = at(c.dataset.j); c.setAttribute("cx", q[0]); c.setAttribute("cy", q[1]); });
      shadow.setAttribute("cx", (at("lFoot")[0] + at("rFoot")[0] + hip[0]) / 3);
      if (bl) {
        const l = at("lHand"), r = at("rHand");
        bl.setAttribute("x", l[0] - 9); bl.setAttribute("y", l[1] - 4);
        br.setAttribute("x", r[0] - 9); br.setAttribute("y", r[1] - 4);
      }
      if (phaseEl && i !== lastPhase) { lastPhase = i; phaseEl.textContent = phases[i % phases.length] || ""; }
    }
    return { draw, period, move };
  }

  let raf = 0;
  const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Looping demo (guided mode).
  function mount(el, name, type) {
    cancelAnimationFrame(raf);
    const key = pick(name, type);
    const fig = makeFigure(el, key);
    const loop = (t) => { fig.draw(reduce() ? 0 : t); if (!reduce() && el.isConnected) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return key;
  }

  function stop() { cancelAnimationFrame(raf); }

  // A demo "video": plays a set number of reps with step-by-step captions,
  // with play / pause / replay / speed, and can play the coach's voice along.
  function player(el, name, { steps = [], reps = 4, audio = null, onState = null } = {}) {
    const key = pick(name, "exercise");
    const fig = makeFigure(el, key, '<div class="dp-rep"></div>');
    const repEl = el.querySelector(".dp-rep");
    let speed = 1, elapsed = 0, playing = false, last = 0, frame = 0, withVoice = true;
    const repTotal = () => Math.max(reps * fig.period, steps.length * 3200);
    const total = () => Math.max(repTotal(), withVoice && audio && isFinite(audio.duration) ? audio.duration * 1000 : 0);
    const state = () => ({ playing, done: elapsed >= total(), progress: Math.min(elapsed / total(), 1),
      caption: steps.length ? steps[Math.min(Math.floor(elapsed / total() * steps.length), steps.length - 1)] : fig.move.label,
      step: steps.length ? Math.min(Math.floor(elapsed / total() * steps.length), steps.length - 1) + 1 : 0 });

    function paint() {
      fig.draw(elapsed);
      const rep = Math.min(Math.floor(elapsed / fig.period) + 1, Math.ceil(total() / fig.period));
      repEl.textContent = elapsed > 0 ? `Rep ${rep}` : "";
      onState?.(state());
    }
    function tick(now) {
      if (!playing) return;
      elapsed += Math.max(0, now - last) * speed; last = Math.max(last, now);   // rAF time can be just before play()
      if (elapsed >= total()) { elapsed = total(); playing = false; audio?.pause(); }
      paint();
      if (playing) frame = requestAnimationFrame(tick);
    }
    function play() {
      if (elapsed >= total()) return replay();
      playing = true; last = performance.now();
      if (withVoice && audio) { audio.playbackRate = speed; audio.play().catch(() => {}); }
      cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
      onState?.(state());
    }
    function pause() { playing = false; cancelAnimationFrame(frame); audio?.pause(); onState?.(state()); }
    function replay() { elapsed = 0; if (audio) audio.currentTime = 0; paint(); play(); }
    function setSpeed(x) { speed = x; if (audio) audio.playbackRate = x; }
    function setVoice(on) { withVoice = on; if (!on) audio?.pause(); else if (playing && audio) audio.play().catch(() => {}); }
    function destroy() { pause(); }
    stop();          // the looping demo and the player never run at once
    paint();
    return { play, pause, toggle: () => (playing ? pause() : play()), replay, setSpeed, setVoice, destroy, key };
  }

  window.AkhadaDemos = { mount, stop, pick, player, MOVES };
})();
