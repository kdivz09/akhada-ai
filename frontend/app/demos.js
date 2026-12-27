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

  // Order matters: specific names before general ones.
  const RULES = [
    [/wall\s*push|incline\s*push/i, "wallpush"],
    [/push[\s-]?up|press[\s-]?up|dand/i, "pushup"],
    [/bench|chest\s*press|floor\s*press|fly|flye/i, "bench"],
    [/sit[\s-]*to[\s-]*stand|chair\s*(squat|stand)/i, "sitstand"],
    [/squat|uthkatasana|utkatasana|chair\s*pose|baithak/i, "squat"],
    [/lunge|split\s*squat|step[\s-]?up/i, "lunge"],
    [/mountain\s*climb|climber/i, "climber"],
    [/plank|kumbhakasana/i, "plank"],
    [/jumping\s*jack|star\s*jump|jack|burpee/i, "jack"],
    [/shoulder\s*press|overhead|military|arnold|lateral\s*raise|front\s*raise/i, "press"],
    [/curl|bicep|hammer/i, "curl"],
    [/row|pull/i, "row"],
    [/deadlift|rdl|good\s*morning|hinge/i, "deadlift"],
    [/bridge|hip\s*thrust|setu/i, "bridge"],
    [/crunch|sit[\s-]?up|leg\s*raise|bicycle|russian\s*twist|v[\s-]?up/i, "crunch"],
    [/march|high\s*knee|knee\s*lift|jog|walk/i, "march"],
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
  };

  let raf = 0;

  function mount(el, name, type) {
    cancelAnimationFrame(raf);
    const key = pick(name, type);
    const move = MOVES[key];
    const props = (move.props || []).filter((p) => PROPS[p]).map((p) => PROPS[p]).join("");
    // right-side limbs are drawn dimmer, as the far side of the body
    const lines = BONES.map((b, i) => `<line data-b="${i}"${b[1].startsWith("r") ? ' class="far"' : ""}/>`).join("");
    const bells = (move.props || []).includes("dumbbells") ? '<rect data-d="l" class="bell" width="16" height="7" rx="2"/><rect data-d="r" class="bell" width="16" height="7" rx="2"/>' : "";
    el.innerHTML = `
      <svg viewBox="0 0 200 200" class="demo-svg" role="img" aria-label="${move.label} demo">
        <line x1="10" y1="190" x2="190" y2="190" class="ground"/>
        ${props}
        <g class="fig">${lines}<circle r="11" data-head="1"/></g>
        ${bells}
      </svg>
      <div class="demo-label">${move.label}</div>`;
    const svg = el.querySelector("svg");
    const lineEls = [...svg.querySelectorAll("[data-b]")];
    const head = svg.querySelector("[data-head]");
    const bl = svg.querySelector('[data-d="l"]'), br = svg.querySelector('[data-d="r"]');
    const period = move.period || 2200;
    const poses = move.poses;
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function draw(t) {
      const n = poses.length;
      const phase = reduce ? 0 : (t % period) / period * n;          // walk through poses, then back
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
      const h = at("head"); head.setAttribute("cx", h[0]); head.setAttribute("cy", h[1]);
      if (bl) {
        const l = at("lHand"), r = at("rHand");
        bl.setAttribute("x", l[0] - 8); bl.setAttribute("y", l[1] - 3.5);
        br.setAttribute("x", r[0] - 8); br.setAttribute("y", r[1] - 3.5);
      }
      if (!reduce && el.isConnected) raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return key;
  }

  function stop() { cancelAnimationFrame(raf); }

  window.AkhadaDemos = { mount, stop, pick, MOVES };
})();
