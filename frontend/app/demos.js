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

  // a fall, for the AI Spotter demo: [pose, ms to reach it]
  const FALL = [
    [P([84, 86], [88, 104], [78, 150], [110, 98], [130, 84], [106, 102], [126, 90], [104, 150], [114, 188], [100, 152], [110, 188]), 380],
    [P([58, 124], [66, 142], [82, 180], [58, 162], [50, 184], [60, 164], [54, 186], [110, 158], [132, 186], [106, 160], [128, 187]), 420],
    [P([28, 172], [46, 176], [92, 178], [60, 184], [74, 187], [58, 182], [72, 186], [120, 162], [142, 187], [116, 164], [138, 187]), 700],
  ];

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
    [hip[0] - 2, hip[1] - 24], [hip[0] + 6, hip[1] - 2], [hip[0] + 38, hip[1]], [hip[0] + 38, hip[1] + 46], [hip[0] + 36, hip[1]], [hip[0] + 34, hip[1] + 46]);   // feet on the floor (y 186)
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

  // ---------- 3D view ----------
  // Poses are drawn side-on (x = forward, y = up). Each joint also gets a
  // sideways depth (left limbs nearer, right limbs farther), so the figure can
  // be turned to any angle and seen from the front, back, side or above.
  // Front-on moves (jack, press, stretch) use x as the sideways axis instead.
  const LAT = { head: 0, neck: 0, hip: 0, lElbow: 15, lHand: 17, rElbow: -15, rHand: -17, lKnee: 9, lFoot: 10, rKnee: -9, rFoot: -10 };
  const DEG = Math.PI / 180;
  const VIEWS = { side: [90, 0], front: [0, 0], back: [180, 0], top: [55, 62] };   // [yaw from facing the viewer, pitch]

  // ---------- 3D coach character (prototype moves) ----------
  // Loads coach3d.js + three.js only when a demo opens; without WebGL the stick figure stays.
  const SUPINE = new Set(["bridge", "crunch", "bench"]);   // lying on the back: the face looks up
  const want3d = (key) => !!MOVES[key] && !/[?&]figure=stick\b/.test(location.search);
  let coach3d = null;
  const TIP_VOICE = new Map();          // tip|language|coach -> Promise of {text, audio_wav_base64}
  const TIP_AUDIO = new Audio();
  const loadCoach3d = () => (coach3d ||= import("/static/coach3d.js").catch(() => null));

  // the user's injuries and health-report rules, to pick a gentler variation
  function healthText() {
    try {
      const st = typeof state !== "undefined" ? state : null;
      if (!st) return "";
      const who = st.who === "parent" ? st.parent : st.profile;   // Ghar Ka Gym follows the parent's health
      return [who?.injuries || "", who?.conditions || "", who?.health || ""].join(" ");
    } catch { return ""; }
  }
  function gentler(key) {
    const g = window.AkhadaCoachTips?.[key]?.gentler || [];
    const text = healthText();
    if (!text) return null;
    return g.find((x) => x.when.test(text)) || null;
  }

  // Build the figure in `el`; returns draw(t) for time t in ms.
  function makeFigure(el, key, extraHtml = "", { asIs = false } = {}) {
    const asked = key;
    const easier = asIs ? null : gentler(key);   // asIs: show exactly this move (the spotter is counting it)
    if (easier && MOVES[easier.move]) key = easier.move;
    const tipsFor = window.AkhadaCoachTips?.[key] || null;
    const use3d = want3d(key);
    if (use3d) {
      const extras = [];
      if (easier) extras.push(`<div class="coach-gentle">${window.AkhadaCoachTips?.text?.(`${asked}.gentle`, easier.note) || easier.note}</div>`);
      if (tipsFor?.mistake) extras.push(`<button type="button" class="coach-compare" aria-pressed="false">✗ See the common mistake</button>`);
      extraHtml = extras.join("") + extraHtml;
    }
    const move = MOVES[key];
    const [work, phases] = INFO[key] || ["", []];
    const working = new Set(work.split(" ").filter(Boolean).flatMap((g) => GROUP[g] || []));
    const props = (move.props || []).filter((p) => PROPS[p]).map((p) => PROPS[p]).join("");
    const isFront = FRONT.has(key);
    const sided = (i, b) => b[1].startsWith("r") || b[1].startsWith("l");
    const cls = (i) => [i === 5 ? "torso" : "", working.has(i) ? "work" : ""].filter(Boolean).join(" ");
    const lines = BONES.map((b, i) => `<line data-b="${i}" class="${cls(i)}"/>`).join("");
    const ghostLines = BONES.map((_, i) => `<line data-g="${i}"/>`).join("") + '<circle r="12" data-gh="1"/>';
    const held = (move.props || []).some((p) => p === "dumbbells" || p === "bar");
    const bells = held ? '<rect data-d="l" class="bell" width="18" height="8" rx="2"/><rect data-d="r" class="bell far" width="18" height="8" rx="2"/>' : "";
    const dots = ["lElbow", "lHand", "lKnee", "lFoot"].map((j) => `<circle class="joint" r="3.5" data-j="${j}"/>`).join("");
    const viewBar = `<div class="view-bar" role="group" aria-label="Camera angle">
        ${["side", "front", "back", "top"].map((v) => `<button type="button" data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}
        <button type="button" data-view="spin" title="Turn all the way round">⟳ 360°</button></div>`;
    el.innerHTML = `
      <svg viewBox="0 0 200 200" class="demo-svg" role="img" aria-label="${move.label} demo. Drag to turn.">
        <defs><filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.5" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
        <ellipse class="ground-disc" cx="100" cy="190" rx="66" ry="2"/>
        <ellipse class="shadow" cx="100" cy="191" rx="34" ry="4"/>
        <g class="props">${props}</g>
        <g class="ghost">${ghostLines}</g>
        <g class="fig">${lines}${dots}<circle r="12" class="head" data-head="1"/><circle r="2.2" class="eye" data-eye="1"/><circle r="2.2" class="eye" data-eye2="1"/></g>
        ${bells}
      </svg>
      ${viewBar}
      ${phases.length ? '<div class="demo-phase" data-phase="1"></div>' : ""}
      <div class="demo-label">${move.label}${work ? ` · <span class="work-key">orange = working</span>` : ""}<span class="drag-hint"> · drag to turn</span></div>${extraHtml}`;
    const svg = el.querySelector("svg");
    const lineEls = [...svg.querySelectorAll("[data-b]")], ghostEls = [...svg.querySelectorAll("[data-g]")];
    const ghostHead = svg.querySelector("[data-gh]");
    const head = svg.querySelector("[data-head]"), eye = svg.querySelector("[data-eye]"), eye2 = svg.querySelector("[data-eye2]");
    const phaseEl = el.querySelector("[data-phase]"), shadow = svg.querySelector(".shadow"), ground = svg.querySelector(".ground-disc");
    const propsEl = svg.querySelector(".props");
    const jointEls = [...svg.querySelectorAll("[data-j]")];
    const bl = svg.querySelector('[data-d="l"]'), br = svg.querySelector('[data-d="r"]');
    const period = move.period || 2200;
    let poses = move.poses;
    // ✓ correct / ✗ wrong: swap the end pose for the common mistake
    let wrong = false, char = null, voiceOn = false, spoken = "";
    const wrongAt = Math.min(tipsFor?.mistake?.index ?? 1, move.poses.length - 1);
    const wrongPoses = tipsFor?.mistake ? move.poses.map((q, i) => (i === wrongAt ? tipsFor.mistake.pose(q) : q)) : null;
    const cmpBtn = el.querySelector(".coach-compare");
    function setWrong(on) {
      wrong = on; poses = on && wrongPoses ? wrongPoses : move.poses;
      spoken = "";
      if (cmpBtn) {
        cmpBtn.setAttribute("aria-pressed", String(on));
        cmpBtn.textContent = on ? "✓ Show the right way" : "✗ See the common mistake";
        cmpBtn.classList.toggle("on", on);
      }
      if (on) { prefetch([`${tipsFor.mistake.id}.title`, `${tipsFor.mistake.id}.fix`]); }
      if (typeof redraw === "function") redraw();
    }
    cmpBtn?.addEventListener("click", () => setWrong(!wrong));

    // ---- voice: each tip spoken by the selected coach in the app's language (POST /api/tip, cached) ----
    function coachReq() {
      const c = typeof currentCoach === "function" ? currentCoach() : null;
      const lang = typeof state !== "undefined" ? state.language : "en-IN";
      if (c?.custom) return { language: lang, coach: "dadi", custom_coach: typeof coachPayload === "function" ? coachPayload(c) : null, k: `c:${c.id}` };
      return { language: lang, coach: c?.key || "dadi", custom_coach: null, k: c?.key || "dadi" };
    }
    const tipKey = (id) => { const r = coachReq(); return `${id}|${r.language}|${r.k}`; };
    function prefetch(ids) {
      if (typeof api !== "function" || window.AKHADA_DEMO) return;   // the walkthrough makes no live calls
      ids.reduce((chain, id) => chain.then(() => {
        const k = tipKey(id);
        if (TIP_VOICE.has(k) || !el.isConnected) return;
        const { k: _, ...body } = coachReq();
        const req = api("/api/tip", { tip: id, ...body }).catch(() => null);
        TIP_VOICE.set(k, req);
        return req;
      }), Promise.resolve());
    }
    async function speakTip(id) {
      const req = TIP_VOICE.get(tipKey(id));
      if (!req) return prefetch([id]);
      const d = await req;
      if (!d?.audio_wav_base64 || !el.isConnected) return;
      TIP_AUDIO.pause();
      TIP_AUDIO.src = `data:audio/wav;base64,${d.audio_wav_base64}`;
      TIP_AUDIO.play().catch(() => {});
    }
    // the player turns tip voice on while it plays (and the coach isn't already talking)
    function setVoice(on) {
      if (on && !voiceOn && tipsFor) prefetch(tipsFor.tips.map((x) => x.id));
      voiceOn = on;
      if (!on && !wrong) TIP_AUDIO.pause();
    }
    const label = (id, english) => window.AkhadaCoachTips?.text?.(id, english) || english;

    if (use3d) {
      loadCoach3d().then((m) => {
        if (!m || !el.isConnected || !svg.isConnected) return;
        char = m.attach(el, svg, { props: move.props || [], working, tips: tipsFor, face: isFront ? "front" : SUPINE.has(key) ? "supine" : "side" });
        if (char) redraw();
      });
    }
    // which bubble to show: one tip per rep, timed to its point in the rep
    function bubbleAt(t) {
      if (!tipsFor) return null;
      let say = null;
      if (wrong && tipsFor.mistake) {
        const m = tipsFor.mistake, f = ((t % period) + period) % period / period;
        // the wrong pose is at the far end of the rep (f = 0.5): show ✗ there, the fix on the way back
        const centre = wrongAt / move.poses.length, dist = Math.min(Math.abs(f - centre), 1 - Math.abs(f - centre));
        say = dist < 0.25
          ? { id: `${m.id}.title`, text: `✗ ${label(`${m.id}.title`, m.title)}`, kind: "wrong", part: m.part }
          : { id: `${m.id}.fix`, text: `✓ ${label(`${m.id}.fix`, m.fix)}`, kind: "right", part: m.part };
      } else {
        const list = tipsFor.tips;
        if (!list.length) return null;
        const rep = Math.floor(t / period), f = ((t % period) + period) % period / period;
        const tip = list[((rep % list.length) + list.length) % list.length];
        const end = tip.at + 0.55;
        const inWin = (f >= tip.at && f < end) || (end > 1 && f < end - 1);
        if (inWin) say = { ...tip, text: label(tip.id, tip.text) };
      }
      // speak each bubble once as it appears: always in the comparison, in the player while it plays
      const key = say ? `${say.id}@${Math.floor(t / period)}` : "";
      if (say && key !== spoken && (wrong || voiceOn)) { spoken = key; speakTip(say.id); }
      return say;
    }
    let lastPhase = -1, lastT = 0;

    // Camera. `facing` is the yaw at which the figure looks straight at you.
    const facing = isFront ? 90 : -90;
    const view = { yaw: (isFront ? 0 : 90) + facing, pitch: 0, name: isFront ? "front" : "side" };
    const home = { yaw: view.yaw, pitch: 0 };
    const to3 = (j, p) => (isFront ? [0, p[1], p[0] - 100] : [p[0] - 100, p[1], LAT[j]]);   // [forward, up, sideways]
    function proj([f, y, l]) {
      const c = Math.cos(view.yaw * DEG), s = Math.sin(view.yaw * DEG), cp = Math.cos(view.pitch * DEG), sp = Math.sin(view.pitch * DEG);
      const d = -f * s + l * c;   // towards you
      return [100 + f * c + l * s, 112 + (y - 112) * cp + d * sp, d];
    }

    function drawGhost() {
      const end = poses[1] || poses[0];
      const q = {};
      for (const j of Object.keys(end)) q[j] = proj(to3(j, end[j]));
      BONES.forEach(([j1, j2], k) => {
        const g = ghostEls[k];
        g.setAttribute("x1", q[j1][0]); g.setAttribute("y1", q[j1][1]); g.setAttribute("x2", q[j2][0]); g.setAttribute("y2", q[j2][1]);
      });
      ghostHead.setAttribute("cx", q.head[0]); ghostHead.setAttribute("cy", q.head[1]);
      const sp = Math.sin(view.pitch * DEG), gy = 112 + (190 - 112) * Math.cos(view.pitch * DEG);
      ground.setAttribute("cy", gy); ground.setAttribute("ry", 2 + 56 * sp);
      propsEl.style.opacity = Math.abs(view.yaw - home.yaw) < 1 && view.pitch === 0 ? 1 : 0;
      el.querySelectorAll(".view-bar [data-view]").forEach((b) => b.classList.toggle("on", b.dataset.view === view.name));
    }

    let fallAt = null, fallFrom = null;
    function fall() { fallAt = lastT; fallFrom = null; }
    function draw(t) {
      lastT = t;
      const n = poses.length;
      const phase = ((t % period) + period) % period / period * n;   // walk through poses, then back to the first
      const i = Math.floor(phase) % n, f = phase - Math.floor(phase);
      const ease = (1 - Math.cos(Math.PI * f)) / 2;
      const a = poses[i], b = poses[(i + 1) % n];
      let at2 = (j) => [a[j][0] + (b[j][0] - a[j][0]) * ease, a[j][1] + (b[j][1] - a[j][1]) * ease];
      if (fallAt !== null) {          // falling: from wherever the move was, through FALL, then lie still
        if (!fallFrom) { const now = at2; fallFrom = Object.fromEntries(Object.keys(a).map((j) => [j, now(j)])); }
        let e = Math.max(0, t - fallAt), from = fallFrom, to = FALL[FALL.length - 1][0], k = 1;
        for (const [pose, ms] of FALL) { if (e < ms) { to = pose; k = (1 - Math.cos(Math.PI * e / ms)) / 2; break; } e -= ms; from = pose; }
        const A = from, B = to, kk = k;
        at2 = (j) => [A[j][0] + (B[j][0] - A[j][0]) * kk, A[j][1] + (B[j][1] - A[j][1]) * kk];
      }
      const cache = {};
      const at = (j) => (cache[j] ||= proj(to3(j, at2(j))));
      BONES.forEach(([j1, j2], k) => {
        const p1 = at(j1), p2 = at(j2);
        const ln = lineEls[k];
        ln.setAttribute("x1", p1[0]); ln.setAttribute("y1", p1[1]);
        ln.setAttribute("x2", p2[0]); ln.setAttribute("y2", p2[1]);
        ln.classList.toggle("far", sided(k, BONES[k]) && (p1[2] + p2[2]) / 2 < -3);   // the limb behind is dimmer
      });
      const h = at("head");
      head.setAttribute("cx", h[0]); head.setAttribute("cy", h[1]);
      // Eyes sit on the face: hidden when the figure looks away from you.
      let faceDir, eyes;
      if (isFront) { faceDir = [-1, 0, 0]; eyes = [[-6, -1, -4], [-6, -1, 4]]; }
      else {
        const h2 = at2("head"), hip2 = at2("hip");
        const ux = h2[0] - hip2[0], uy = h2[1] - hip2[1], len = Math.hypot(ux, uy) || 1;
        const up = [ux / len, uy / len], fc = [-up[1], up[0]];
        faceDir = [fc[0], fc[1], 0];
        eyes = [[fc[0] * 6 + up[0] * 2, fc[1] * 6 + up[1] * 2, 3.5], [fc[0] * 6 + up[0] * 2, fc[1] * 6 + up[1] * 2, -3.5]];
      }
      const h3 = to3("head", at2("head"));
      const towards = proj([faceDir[0], 112 + faceDir[1], faceDir[2]])[2] - proj([0, 112, 0])[2];
      [eye, eye2].forEach((e, k) => {
        const q = proj([h3[0] + eyes[k][0], h3[1] + eyes[k][1], h3[2] + eyes[k][2]]);
        e.setAttribute("cx", q[0]); e.setAttribute("cy", q[1]);
        e.style.opacity = towards > -0.2 && (k === 0 || isFront || Math.abs(towards) > 0.3) ? 1 : 0;
      });
      jointEls.forEach((c) => { const q = at(c.dataset.j); c.setAttribute("cx", q[0]); c.setAttribute("cy", q[1]); });
      const gy = 112 + (190 - 112) * Math.cos(view.pitch * DEG);
      shadow.setAttribute("cx", (at("lFoot")[0] + at("rFoot")[0] + at("hip")[0]) / 3);
      shadow.setAttribute("cy", gy + 1); shadow.setAttribute("ry", 4 + 26 * Math.sin(view.pitch * DEG));
      if (bl) {
        const l = at("lHand"), r = at("rHand");
        bl.setAttribute("x", l[0] - 9); bl.setAttribute("y", l[1] - 4);
        br.setAttribute("x", r[0] - 9); br.setAttribute("y", r[1] - 4);
      }
      if (phaseEl && i !== lastPhase) { lastPhase = i; phaseEl.textContent = phases[i % phases.length] || ""; }
      if (char) {
        const j3 = {};
        for (const k of Object.keys(a)) j3[k] = to3(k, at2(k));
        if (!char.update(j3, view, t, bubbleAt(t))) char = null;
      }
    }

    // ---- camera controls: buttons, drag, 360° spin ----
    let spin = 0, spinLast = 0;
    const redraw = () => { drawGhost(); draw(lastT); };
    function stopSpin() { cancelAnimationFrame(spin); spin = 0; el.querySelector('[data-view="spin"]')?.classList.remove("on"); }
    function setView(name) {
      stopSpin();
      const [y, p] = VIEWS[name];
      // turn the short way round to the new angle, animated
      const from = { ...view }, to = { yaw: facing + y, pitch: p };
      let dy = ((to.yaw - from.yaw) % 360 + 540) % 360 - 180;
      view.name = name;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min((now - t0) / 450, 1), e = (1 - Math.cos(Math.PI * k)) / 2;
        view.yaw = from.yaw + dy * e; view.pitch = from.pitch + (to.pitch - from.pitch) * e;
        redraw();
        if (k < 1 && el.isConnected) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    el.querySelector(".view-bar").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.view !== "spin") return setView(b.dataset.view);
      if (spin) return stopSpin();
      b.classList.add("on"); view.name = "spin"; spinLast = performance.now();
      el.querySelectorAll(".view-bar [data-view]").forEach((x) => x.classList.toggle("on", x === b));
      const turn = (now) => {
        view.yaw += (now - spinLast) * 0.065; spinLast = now;   // one turn in ~5.5 s
        redraw();
        if (spin && el.isConnected) spin = requestAnimationFrame(turn);
      };
      spin = requestAnimationFrame(turn);
    });
    let drag = null;
    svg.addEventListener("pointerdown", (e) => { stopSpin(); drag = { x: e.clientX, y: e.clientY }; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener("pointermove", (e) => {
      if (!drag) return;
      view.yaw -= (e.clientX - drag.x) * 0.9;
      view.pitch = Math.max(-10, Math.min(80, view.pitch + (e.clientY - drag.y) * 0.6));
      drag = { x: e.clientX, y: e.clientY }; view.name = "";
      redraw();
    });
    const endDrag = () => { drag = null; };
    svg.addEventListener("pointerup", endDrag); svg.addEventListener("pointercancel", endDrag);

    drawGhost();
    return { draw, period, move, setView, setVoice, fall };
  }

  let raf = 0, current = null;
  const reduce = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Looping demo (guided mode).
  function mount(el, name, type, opts) {
    cancelAnimationFrame(raf);
    const key = pick(name, type);
    const fig = makeFigure(el, key, "", opts);
    current = fig;
    const loop = (t) => { fig.draw(reduce() ? 0 : t); if (!reduce() && el.isConnected) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return key;
  }

  function stop() { cancelAnimationFrame(raf); TIP_AUDIO.pause(); }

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
      fig.setVoice(playing && withVoice && (!audio || audio.paused || audio.ended));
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
    function pause() { playing = false; cancelAnimationFrame(frame); audio?.pause(); fig.setVoice(false); onState?.(state()); }
    function replay() { elapsed = 0; if (audio) audio.currentTime = 0; paint(); play(); }
    function setSpeed(x) { speed = x; if (audio) audio.playbackRate = x; }
    function setVoice(on) { withVoice = on; if (!on) audio?.pause(); else if (playing && audio) audio.play().catch(() => {}); }
    function destroy() { pause(); }
    stop();          // the looping demo and the player never run at once
    paint();
    return { play, pause, toggle: () => (playing ? pause() : play()), replay, setSpeed, setVoice, destroy, key };
  }

  window.AkhadaDemos = { mount, stop, pick, player, MOVES, fall: () => current?.fall(), period: () => current?.period || 2200 };
})();
