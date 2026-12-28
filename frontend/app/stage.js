// The training hall: the 3D stage behind the app.
//
// Daylight falls through a hexagonal jaali screen into a concrete hall. The equipment for
// today's focus is the subject: a loaded barbell, dumbbells or a kettlebell. The seven plates
// on the bar carry a thin light line each, lit for the days you trained this week.
//
// Everything is generated in code: no models, no image files, no licences.
//   * PBR textures (albedo, normal, roughness, metalness, AO) are baked on the GPU at start-up
//   * wall panels, slabs, screen cells, plates, dumbbells and dust are instanced
//   * light shafts are ray-marched through the sun's real shadow map
//   * bloom is a mip chain fed by HDR emissive (plate lines, light strip, sky)
//   * one neutral colour grade (white balance, ASC-CDL, AgX, split tone); the coach only shifts its warmth
//
// The page works without it: no WebGL2, data saver or a very small device keep the
// CSS backdrop. It pauses when it can't be seen, and renders one still frame when the
// user prefers reduced motion.

(() => {
  const want = { coach: "dadi", move: "squat", week: [0, 0, 0, 0, 0, 0, 0], haze: 0, busy: false, paused: false };
  let live = null;   // set once the scene is running

  window.AkhadaStage = {
    set(patch) { Object.assign(want, patch); live?.changed(patch); },
    celebrate() { live?.celebrate(); },
    snapshot(w, h, cx, cy) { return live?.snapshot(w, h, cx, cy) || null; },
    get running() { return !!live; },
    get stats() { return live?.stats(); },
  };

  // ---------- the coach's voice drives the light ----------
  // The loudness curve is read from the WAV itself, so playback is never rerouted.

  const voice = { el: null, env: null, rate: 50 };
  document.addEventListener("play", (e) => {
    const src = e.target.src || "";
    voice.el = e.target; voice.env = null;
    if (!src.startsWith("data:audio/wav;base64,")) return;
    setTimeout(() => { try { voice.env = envelope(src); } catch { voice.env = null; } }, 0);
  }, true);

  function envelope(src) {
    const bin = atob(src.slice(src.indexOf(",") + 1));
    const u16 = (i) => bin.charCodeAt(i) | (bin.charCodeAt(i + 1) << 8);
    const u32 = (i) => (u16(i) | (u16(i + 2) << 16)) >>> 0;
    let p = 12, ch = 1, hz = 22050, bits = 16, data = 0, len = 0;
    while (p + 8 <= bin.length) {
      const id = bin.substr(p, 4), size = u32(p + 4);
      if (id === "fmt ") { ch = u16(p + 10); hz = u32(p + 12); bits = u16(p + 22); }
      if (id === "data") { data = p + 8; len = Math.min(size, bin.length - data); break; }
      p += 8 + size + (size & 1);
    }
    if (!data || bits !== 16) return null;
    const frame = 2 * ch, hop = Math.floor(hz / voice.rate), n = Math.floor(len / frame / hop), out = new Float32Array(n);
    let peak = 0.05;
    for (let i = 0; i < n; i++) {
      let sum = 0, count = 0;
      for (let k = 0; k < hop; k += 8, count++) {
        let s = u16(data + (i * hop + k) * frame); if (s > 32767) s -= 65536;
        sum += (s / 32768) ** 2;
      }
      out[i] = Math.sqrt(sum / count); peak = Math.max(peak, out[i]);
    }
    return out.map((x) => x / peak);
  }
  function loudness() {
    const { el, env } = voice;
    if (!el || el.paused || !env) return 0;
    return env[Math.min(env.length - 1, Math.floor(el.currentTime * voice.rate))] || 0;
  }

  const ACCENT = "#ff9a4a";

  // ---------- start only where it will run well ----------

  const canvas = document.getElementById("stage");
  const hero = document.getElementById("hero");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  let gl = null;
  function capable() {
    if (!canvas || !hero || navigator.connection?.saveData || (navigator.deviceMemory || 8) < 2) return false;
    if (new URLSearchParams(location.search).has("voice")) return false;   // a parent's phone goes straight to voice-only
    gl = canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" });   // starting a context is slow: make one, and keep it
    return !!gl?.getExtension("EXT_color_buffer_float");
  }

  function boot() {
    if (!capable()) return;
    const lib = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = "/static/vendor/three.min.js"; s.onload = ok; s.onerror = () => fail(new Error("three.js did not load"));
      document.head.append(s);
    });
    lib.then(async () => { live = await start(window.THREE); document.body.classList.add("stage-live"); })
      .catch((err) => console.warn("Akhada stage is off:", err));
  }
  // After first paint, so the form is usable before any 3D is downloaded.
  if (document.readyState === "complete") setTimeout(boot, 60);
  else window.addEventListener("load", () => setTimeout(boot, 60));

  // ---------- moods: one light and grade per coach ----------

  const NEUTRAL = { sun: "#ffe9d2", sky: "#8d98a8", power: 1, haze: 1, sat: 0.92, slope: [1.0, 1.0, 1.0], lift: [0.000, 0.0005, 0.0015], cool: [0.96, 0.99, 1.05], warm: [1.03, 1.0, 0.96] };
  const MOODS = {
    dadi: { ...NEUTRAL, sun: "#ffdfc0" },
    major: { ...NEUTRAL, sun: "#f6f1e6", haze: 0.85 },
    hero: { ...NEUTRAL, sun: "#ffd8bd", power: 1.08 },
    guru: { ...NEUTRAL, sun: "#ffecd8", haze: 1.3, power: 0.94 },
    gully: { ...NEUTRAL, sun: "#eef2f7", power: 1.05 },
    custom: NEUTRAL,
  };

  async function start(T) {
    const V3 = T.Vector3;
    const small = Math.min(screen.width, screen.height) < 700;   // phone
    const rng = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(20261228);
    const between = (a, b) => a + (b - a) * rng();

    const renderer = new T.WebGLRenderer({ canvas, context: gl });
    renderer.toneMapping = T.NoToneMapping;       // graded in our own final pass
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");   // asking makes the page wait for the GPU
    renderer.info.autoReset = false;              // count the whole frame, not the last pass

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(34, 1, 0.3, 40);

    // ---------- full-screen passes ----------

    const quadScene = new T.Scene(), quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    quad.frustumCulled = false; quadScene.add(quad);
    const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const pass = (fragmentShader, uniforms, defines = {}) => new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: T.NoBlending });
    function run(material, target) {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(quadScene, quadCam);
    }

    // Compile shaders on the driver's own threads. Without this the page freezes for seconds on a first visit.
    const linear = new T.WebGLRenderTarget(1, 1);
    async function warm(materials, target = linear) {
      const group = new T.Scene();
      for (const m of materials) group.add(new T.Mesh(quad.geometry, m));
      renderer.setRenderTarget(target);           // the output colour space is part of the shader
      await renderer.compileAsync(group, quadCam);
    }

    // ---------- PBR textures, baked on the GPU ----------

    // Each material is one height map; albedo, normal and occlusion/roughness/metalness
    // are derived from it, so they always line up (and the shaders stay quick to compile).
    const HEIGHT = `
      varying vec2 vUv;
      vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float g1(vec2 i, vec2 f, vec2 o, vec2 per){ return dot(h2(mod(i + o, per)) * 2. - 1., f - o); }
      float gn(vec2 p, vec2 per){                       // tileable gradient noise
        vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.);
        return mix(mix(g1(i, f, vec2(0,0), per), g1(i, f, vec2(1,0), per), u.x), mix(g1(i, f, vec2(0,1), per), g1(i, f, vec2(1,1), per), u.x), u.y);
      }
      float fbm(vec2 uv, vec2 f){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * gn(uv * f, f); f *= 2.; a *= .5; } return s; }
      float cell(vec2 uv, float f){                     // tileable Worley: distance to the nearest point
        vec2 p = uv * f, i = floor(p), r = p - i; float a = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 o = vec2(x, y); a = min(a, length(o + h2(mod(i + o, vec2(f))) - r)); }
        return a;
      }
      void main(){
        vec2 uv = vUv; float h;
        #if MAT == 0                                    // cast concrete: smooth, a few air holes
          h = .6 + .1 * fbm(uv, vec2(5.)) + .035 * fbm(uv, vec2(60.)) - .3 * smoothstep(.07, .02, cell(uv, 34.)) * smoothstep(.12, .3, fbm(uv + .37, vec2(4.)));
        #elif MAT == 1                                  // powder-coated iron: fine orange peel
          h = .5 + .22 * fbm(uv, vec2(64.)) + .05 * fbm(uv, vec2(7.));
        #elif MAT == 2                                  // brushed steel
          h = .5 + .12 * gn(uv * vec2(5., 240.), vec2(5., 240.)) + .06 * gn(uv * vec2(11., 120.), vec2(11., 120.));
        #else                                           // knurled grip: crossed diagonal cuts
          vec2 k = uv * 24.; float a = abs(fract(k.x + k.y) - .5), b = abs(fract(k.x - k.y) - .5); h = .25 + 1.2 * min(a, b);
        #endif
        gl_FragColor = vec4(h, fbm(uv, vec2(3.)), fbm(uv, vec2(4.)), 1.);
      }`;
    const SURFACE = `
      varying vec2 vUv; uniform sampler2D tHeight; uniform float uTexel;
      float H(vec2 o){ return texture2D(tHeight, vUv + o * uTexel).r; }
      void main(){
        vec3 t = texture2D(tHeight, vUv).rgb; float h = t.r, n = t.g;
        float cavity = clamp(((H(vec2(6., 0.)) + H(vec2(-6., 0.)) + H(vec2(0., 6.)) + H(vec2(0., -6.))) * .25 - h) * 6., 0., 1.);
        #if OUT == 0                                    // albedo
          #if MAT == 0
            vec3 c = mix(vec3(.23, .228, .222), vec3(.36, .355, .345), clamp(.5 + n * .9 + t.b * .5, 0., 1.));
          #elif MAT == 1
            vec3 c = vec3(.028, .029, .031) * (1. + .3 * n);
          #else
            vec3 c = vec3(.60, .60, .61) * (1. + .1 * n);
          #endif
          gl_FragColor = vec4(c * (1. - .55 * cavity), 1.);
        #elif OUT == 1                                  // tangent-space normal
          float s = MAT == 0 ? .02 : MAT == 1 ? .004 : MAT == 2 ? .0016 : .02;
          vec2 d = vec2(H(vec2(1., 0.)) - H(vec2(-1., 0.)), H(vec2(0., 1.)) - H(vec2(0., -1.))) / (2. * uTexel);
          gl_FragColor = vec4(normalize(vec3(-d * s, 1.)) * .5 + .5, 1.);
        #else                                           // occlusion, roughness, metalness
          #if MAT == 0
            float rough = .74 + .3 * n, metal = 0.;
          #elif MAT == 1
            float rough = .5 + .12 * t.b, metal = .25;
          #else
            float rough = .3 + .2 * t.b + .1 * (t.r - .5), metal = 1.;
          #endif
          gl_FragColor = vec4(1. - .75 * cavity, rough, metal, 1.);
        #endif
      }`;
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const heights = {};
    const TEX = small ? 512 : 1024;

    function bake(mat, out, repeat = 1) {
      const tile = { depthBuffer: false, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping };
      if (!heights[mat]) {
        heights[mat] = new T.WebGLRenderTarget(TEX, TEX, { ...tile, minFilter: T.LinearFilter, type: T.HalfFloatType });
        const m = pass(HEIGHT, {}, { MAT: mat }); run(m, heights[mat]); m.dispose();
      }
      const rt = new T.WebGLRenderTarget(TEX, TEX, { ...tile, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: aniso,
        type: out === 0 ? T.HalfFloatType : T.UnsignedByteType });
      const m = pass(SURFACE, { tHeight: { value: heights[mat].texture }, uTexel: { value: 1 / TEX } }, { MAT: mat, OUT: out });
      run(m, rt); m.dispose();
      rt.texture.repeat.set(repeat, repeat);
      return rt.texture;
    }
    function pbr(mat, extra = {}, repeat = 1) {
      const orm = bake(mat, 2, repeat);
      return new T.MeshStandardMaterial({ map: bake(mat, 0, repeat), normalMap: bake(mat, 1, repeat), roughnessMap: orm, metalnessMap: orm, aoMap: orm,
        roughness: 1, metalness: 1, ...extra });
    }
    const variant = (m, props) => { const c = m.clone(); for (const [k, v] of Object.entries(props)) c[k]?.isColor ? c[k].set(v) : (c[k] = v); return c; };

    const surface = (mat, out) => pass(SURFACE, { tHeight: { value: null }, uTexel: { value: 1 / TEX } }, { MAT: mat, OUT: out });
    const baking = [0, 1, 2, 3].map((mat) => pass(HEIGHT, {}, { MAT: mat }));
    for (const mat of [0, 1, 2, 3]) for (const out of [0, 1, 2]) baking.push(surface(mat, out));
    await warm(baking);

    const concrete = pbr(0);
    const slab = variant(concrete, { color: "#8f8f90", roughness: 0.62 });
    const iron = pbr(1, {}, 2);
    const steel = pbr(2);
    const knurl = pbr(3, {}, 1);
    const rubber = variant(iron, { color: "#c8c8c8", metalness: 0, roughness: 1.5 });

    // ---------- light ----------

    const WALL_Z = -2.7, WIN = { x0: 0.35, x1: 2.75, y0: 0, y1: 3.6 };   // a floor-to-ceiling opening
    const sunDir = new V3(-0.5, -0.6, 0.86).normalize();
    const sun = new T.DirectionalLight("#fff", 1);
    sun.target.position.set(-0.3, 0.5, -0.2);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, -12);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -3.7, right: 3.7, top: 3.7, bottom: -3.7, near: 1, far: 20 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3.5;
    scene.add(sun, sun.target);

    const sky = new T.HemisphereLight("#fff", "#15161a", 0.5);
    scene.add(sky);
    // Soft fills: a key from the front, a kicker on the right, and the light strip on the wall
    const lamps = [[-1.4, 2.0, 2.4, 6.5], [2.4, 1.3, 1.6, 4.0], [-2.6, 2.4, -2.1, 3.4], [-0.8, 2.4, -2.1, 3.4]].map(([x, y, z, power], i) => {
      const l = new T.PointLight(i < 2 ? "#fff1e2" : "#ffdcb8", power, 9, 2);
      l.position.set(x, y, z); l.userData.power = power; scene.add(l); return l;
    });

    // Reflections for the steel: a photographer's studio of soft boxes
    {
      const env = new T.Scene();
      const panel = (color, k, x, y, z, w, h) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
      };
      env.add(new T.Mesh(new T.SphereGeometry(20, 24, 12), new T.MeshBasicMaterial({ color: "#1b1d21", side: T.BackSide })));
      panel("#fff0de", 11, 4, 6, -9, 4, 9); panel("#ffffff", 5, -7, 8, 4, 9, 1.6); panel("#e8eefc", 2.6, 9, 3, 5, 2.4, 9); panel("#ffffff", 1.2, 0, 10, 2, 12, 5);
      panel("#3a3c42", 1, 0, -8, 0, 18, 18);
      const pm = new T.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(env, 0, 0.1, 100, { size: 128 }).texture;
      scene.environmentIntensity = 0.55;
      pm.dispose();
    }

    // ---------- instancing helper ----------

    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P = new V3(), S = new V3(), C = new T.Color();
    let instanceTotal = 0;
    function instances(geometry, material, list, shadows = true) {
      const mesh = new T.InstancedMesh(geometry, material, list.length);
      list.forEach((o, i) => {
        Q.setFromEuler(E.set(...(o.r || [0, 0, 0])));
        mesh.setMatrixAt(i, M.compose(P.set(...o.p), Q, S.set(...(Array.isArray(o.s) ? o.s : [o.s ?? 1, o.s ?? 1, o.s ?? 1]))));
        if (o.c) mesh.setColorAt(i, C.set(o.c).multiplyScalar(o.k ?? 1));
      });
      mesh.castShadow = mesh.receiveShadow = shadows;
      mesh.frustumCulled = false;
      instanceTotal += list.length;
      scene.add(mesh);
      return mesh;
    }

    // A box with softened edges, so every block catches a highlight
    function block(bevel) {
      const b = bevel, s = new T.Shape();
      s.moveTo(-0.5 + b, -0.5); s.lineTo(0.5 - b, -0.5); s.lineTo(0.5, -0.5 + b); s.lineTo(0.5, 0.5 - b); s.lineTo(0.5 - b, 0.5);
      s.lineTo(-0.5 + b, 0.5); s.lineTo(-0.5, 0.5 - b); s.lineTo(-0.5, -0.5 + b);
      const g = new T.ExtrudeGeometry(s, { depth: 1 - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 });
      g.translate(0, 0, -0.5 + b);
      return g;
    }

    // A box at its real size with an even texture scale on every side
    function slabOf(w, h, d, bevel, density) {
      const g = block(bevel); g.scale(w, h, d); g.computeVertexNormals();
      const a = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < a.count; i++) {
        const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
        ny > nx && ny > nz ? uv.setXY(i, a.getX(i) * density, a.getZ(i) * density) : nx > nz ? uv.setXY(i, a.getZ(i) * density, a.getY(i) * density) : uv.setXY(i, a.getX(i) * density, a.getY(i) * density);
      }
      return g;
    }

    // ---------- the hall ----------

    {   // the wall behind the panels, with the opening cut out: this is what shapes the sunlight
      const s = new T.Shape(); s.moveTo(-9, -1); s.lineTo(9, -1); s.lineTo(9, 9); s.lineTo(-9, 9);
      const h = new T.Path(); h.moveTo(WIN.x0, WIN.y0); h.lineTo(WIN.x0, WIN.y1); h.lineTo(WIN.x1, WIN.y1); h.lineTo(WIN.x1, WIN.y0); s.holes.push(h);
      const wall = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }), variant(concrete, { color: "#3a3a3c" }));
      wall.position.z = WALL_Z - 0.4; wall.castShadow = wall.receiveShadow = true; scene.add(wall);
    }

    {   // cast panels with shadow gaps and tie holes
      const panels = [], ties = [], W = 1.18, H = 0.9;
      const add = (x0, x1, y) => {
        panels.push({ p: [(x0 + x1) / 2, y, WALL_Z], s: [x1 - x0 - 0.012, H - 0.012, 0.2], c: "#ffffff", k: between(0.86, 1.02) });
        if (x1 - x0 > 0.8) for (const tx of [0.2, 0.8]) for (const ty of [-0.27, 0.27]) ties.push({ p: [x0 + (x1 - x0) * tx, y + ty, WALL_Z + 0.101], r: [Math.PI / 2, 0, 0] });
      };
      for (let row = 0; row < 6; row++) {
        const y = (row + 0.5) * H;
        for (let i = 0; i < 6; i++) add(WIN.x0 - (i + 1) * W, WIN.x0 - i * W, y);
        for (let i = 0; i < 3; i++) add(WIN.x1 + i * W, WIN.x1 + (i + 1) * W, y);
        if (y > WIN.y1) for (let i = 0; i < 2; i++) add(WIN.x0 + i * W * 1.017, WIN.x0 + (i + 1) * W * 1.017, y);
      }
      instances(block(0.012), concrete, panels);
      instances(new T.CylinderGeometry(0.016, 0.016, 0.004, 18), new T.MeshStandardMaterial({ color: "#0d0d0e", roughness: 0.9 }), ties, false);
    }

    {   // the jaali: one hexagonal cell, repeated
      const R = 0.108, ring = (rad) => Array.from({ length: 6 }, (_, i) => [Math.sin(i * Math.PI / 3) * rad, Math.cos(i * Math.PI / 3) * rad]);
      const cell = new T.Shape(), hole = new T.Path();
      ring(R).forEach((q, i) => (i ? cell.lineTo(...q) : cell.moveTo(...q))); ring(R * 0.8).forEach((q, i) => (i ? hole.lineTo(...q) : hole.moveTo(...q)));
      cell.holes.push(hole);
      const g = new T.ExtrudeGeometry(cell, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 1 });
      const list = [], dx = R * Math.sqrt(3), dy = R * 1.5;
      for (let j = 0, y = WIN.y0; y < WIN.y1 + dy; j++, y += dy) for (let x = WIN.x0 + (j % 2) * dx / 2; x < WIN.x1 + dx / 2; x += dx) list.push({ p: [x, y, WALL_Z - 0.16], c: "#ffffff", k: 0.95 });
      instances(g, concrete, list);
    }

    const skyMat = new T.MeshBasicMaterial({ color: "#fff" });   // daylight behind the screen
    { const m = new T.Mesh(new T.PlaneGeometry(5, 6), skyMat); m.position.set((WIN.x0 + WIN.x1) / 2, 2, WALL_Z - 1.1); scene.add(m); }

    {   // floor slabs, and the lifting platform the equipment stands on
      const list = [];
      for (let x = -6; x <= 6; x += 1.5) for (let z = -3.3; z <= 5; z += 1.5) list.push({ p: [x, -0.12, z], r: [0, Math.floor(rng() * 4) * Math.PI / 2, 0], c: "#ffffff", k: between(0.9, 1.02) });
      instances(slabOf(1.494, 0.16, 1.494, 0.006, 0.45), slab, list);
      const deck = new T.Mesh(slabOf(3.9, 0.04, 2.9, 0.003, 1.6), rubber); deck.position.set(0.1, -0.02, 0.2); deck.receiveShadow = deck.castShadow = true; scene.add(deck);
    }

    const time = { value: 0 }, breath = { value: 0 };   // breath = the coach's voice, 0..1
    const stripMat = new T.MeshBasicMaterial({ color: "#fff" });
    { const m = new T.Mesh(new T.BoxGeometry(3.4, 0.018, 0.02), stripMat); m.position.set(-1.65, 2.7, WALL_Z + 0.11); scene.add(m); }

    // ---------- the equipment ----------

    const lathe = (prof, seg = small ? 40 : 72) => new T.LatheGeometry(prof.map(([x, y]) => new T.Vector2(x, y)), seg);
    const GROUND = 0;
    function solid(geometry, material, parent, at = [0, 0, 0], turn = [0, 0, 0]) {
      const m = new T.Mesh(geometry, material); m.position.set(...at); m.rotation.set(...turn); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
    }
    // A round bar swept along a path (the kettlebell's handle)
    function tube(path, radius, sides = 20) {
      const pos = [], uv = [], idx = [], t = new V3(), n = new V3(), b = new V3(0, 0, 1);
      path.forEach((q, i) => {
        t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize(); n.crossVectors(b, t);
        const k = typeof radius === "function" ? radius(i / (path.length - 1)) : radius;
        for (let j = 0; j <= sides; j++) {
          const a = j / sides * Math.PI * 2; P.copy(q).addScaledVector(n, Math.cos(a) * k).addScaledVector(b, Math.sin(a) * k); pos.push(P.x, P.y, P.z); uv.push(j / sides, i / 8);
          if (i < path.length - 1 && j < sides) { const c = i * (sides + 1) + j; idx.push(c, c + 1, c + sides + 1, c + 1, c + sides + 2, c + sides + 1); }
        }
      });
      const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    }

    // Barbell: 7 plates a side, largest inside. Built along Y (lathes are), then laid down.
    const PLATES = [0.225, 0.206, 0.187, 0.168, 0.149, 0.13, 0.111], THICK = [0.056, 0.046, 0.04, 0.036, 0.032, 0.028, 0.026];
    const barbell = new T.Group(); scene.add(barbell);
    const week = new Float32Array(7), lines = [];
    {
      barbell.position.set(0.12, 0.225 + GROUND, -0.12); barbell.rotation.set(0, -0.98, 0);
      const bar = new T.Group(); bar.rotation.z = -Math.PI / 2; barbell.add(bar);
      solid(new T.CylinderGeometry(0.0142, 0.0142, 1.31, 28), knurl, bar);
      for (const e of [-1, 1]) {
        const end = new T.Group(); end.scale.y = 1; end.rotation.x = e < 0 ? Math.PI : 0; bar.add(end);
        solid(lathe([[0, 0.65], [0.03, 0.65], [0.038, 0.655], [0.038, 0.68], [0.034, 0.685], [0.025, 0.685], [0.025, 1.092], [0.022, 1.1], [0, 1.1]]), steel, end);
        let y = 0.686;
        PLATES.forEach((R, i) => {
          const w = THICK[i], b = 0.0045, hub = Math.min(R * 0.42, 0.075), lip = R - Math.max(0.018, R * 0.14), d = w * 0.2;
          // rim, recessed face, raised hub: both sides, then the bore
          solid(lathe([[0.0255, 0.003], [hub - 0.004, 0.003], [hub, 0.006], [hub + 0.006, d], [lip - 0.006, d], [lip, 0.002], [lip + 0.004, 0], [R - b, 0], [R - b * 0.3, b * 0.3], [R, b],
            [R, w - b], [R - b * 0.3, w - b * 0.3], [R - b, w], [lip + 0.004, w], [lip, w - 0.002], [lip - 0.006, w - d], [hub + 0.006, w - d], [hub, w - 0.006], [hub - 0.004, w - 0.003], [0.0255, w - 0.003]]), iron, end, [0, y, 0]);
          solid(lathe([[hub * 0.62, w - 0.006], [hub * 0.62, w - 0.002], [0.0252, w - 0.002]]), steel, end, [0, y, 0]);
          lines.push({ i, end, y: y + w, r: lip + 0.003 });
          y += w + 0.0015;
        });
        solid(lathe([[0.0255, 0], [0.043, 0], [0.045, 0.002], [0.045, 0.026], [0.043, 0.028], [0.0255, 0.028]]), steel, end, [0, y, 0]);   // lock collar
      }
    }
    // One hairline of light on the shoulder of each plate
    const lineMats = PLATES.map(() => new T.MeshBasicMaterial({ color: "#000" }));
    lines.forEach(({ i, end, y, r }) => { const m = new T.Mesh(new T.TorusGeometry(r, 0.0011, 6, 120), lineMats[i]); m.rotation.x = Math.PI / 2; m.position.y = y; end.add(m); });

    // Dumbbells: hexagonal heads, contoured steel handle
    const hexHead = (R, w) => {
      const s = new T.Shape(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; i ? s.lineTo(Math.cos(a) * R, Math.sin(a) * R) : s.moveTo(R, 0); }
      const g = new T.ExtrudeGeometry(s, { depth: w - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 3 });
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 3);
      g.translate(0, 0, -(w - 0.02) / 2); return g;
    };
    const grip = lathe([[0.0125, -0.07], [0.0145, -0.045], [0.0165, 0], [0.0145, 0.045], [0.0125, 0.07]], 28);
    const headGeo = hexHead(0.076, 0.082);
    function dumbbell(parent, at, turn) {
      const g = new T.Group(); g.position.set(...at); g.rotation.set(0, turn, 0); parent.add(g);
      solid(grip, knurl, g, [0, 0, 0], [Math.PI / 2, 0, 0]);
      for (const e of [-1, 1]) { solid(headGeo, iron, g, [0, 0, e * 0.108]); solid(lathe([[0.028, 0], [0.028, 0.002], [0.027, 0.003], [0, 0.003]], 40), steel, g, [0, 0, e * 0.149], [e * Math.PI / 2, 0, 0]); }
    }
    dumbbell(scene, [-1.06, 0.066, 0.68], 0.95); dumbbell(scene, [-0.68, 0.066, 0.92], 0.8);

    {   // the dumbbell rack along the wall, for depth
      const heads = [], grips = [], K = 9;
      for (const [row, y] of [[0, 0.52], [1, 0.98]]) for (let i = 0; i < K; i++) {
        const x = -3.35 + i * 0.36, s = 0.78 + i * 0.045 - row * 0.12;
        for (const e of [-1, 1]) heads.push({ p: [x, y + 0.066 * s, WALL_Z + 0.42 + e * 0.108 * s], s, c: "#ffffff" });
        grips.push({ p: [x, y + 0.066 * s, WALL_Z + 0.42], r: [Math.PI / 2, 0, 0], s, c: "#ffffff" });
      }
      instances(headGeo, iron, heads); instances(grip, steel, grips);
      const rails = [];
      for (const y of [0.5, 0.96]) for (const z of [-0.1, 0.1]) rails.push({ p: [-1.91, y, WALL_Z + 0.42 + z], s: [3.5, 0.035, 0.05], c: "#ffffff" });
      for (const x of [-3.68, -0.14]) for (const z of [-0.17, 0.17]) rails.push({ p: [x, 0.52, WALL_Z + 0.42 + z], s: [0.05, 1.04, 0.05], c: "#ffffff" });
      instances(block(0.06), iron, rails);
    }

    {   // kettlebell
      const g = new T.Group(); g.position.set(1.42, 0, -0.7); g.rotation.y = -0.35; scene.add(g);
      const R = 0.104, prof = [[0, 0], [0.058, 0], [0.066, 0.003]];
      for (let a = -52; a <= 90; a += 4) prof.push([Math.max(Math.cos(a * Math.PI / 180) * R, 0), 0.09 + Math.sin(a * Math.PI / 180) * R]);
      solid(lathe(prof), iron, g);
      const path = [];
      for (let i = 0; i <= 48; i++) { const t = i / 48 * Math.PI, c = Math.cos(t), q = Math.sin(t); path.push(new V3(Math.sign(c) * Math.pow(Math.abs(c), 0.62) * 0.082 * (1 - 0.12 * (1 - q)), 0.152 + Math.pow(q, 0.55) * 0.125, 0)); }
      solid(tube(path, (t) => 0.0165 + 0.007 * Math.pow(Math.abs(t * 2 - 1), 6)), iron, g);
      solid(lathe([[0.0415, 0], [0.0415, 0.012], [0.04, 0.0135], [0, 0.0135]], 48), steel, g, [0, 0.09, 0.0935], [Math.PI / 2, 0, 0]);
    }

    // ---------- where the camera goes for each kind of training ----------

    const Demos = window.AkhadaDemos;
    const accent = new T.Color(ACCENT);
    const SHOTS = {   // look at, height, distance, angle around the subject
      barbell: { at: [0.42, 0.33, 0.35], up: 0.34, far: 2.75, turn: 0.2 },
      dumbbells: { at: [-0.86, 0.17, 0.74], up: 0.5, far: 1.75, turn: 0.12 },
      kettlebell: { at: [1.42, 0.24, -0.7], up: 0.2, far: 1.85, turn: -0.22 },
    };
    let shot = SHOTS.barbell;
    function setMove(key) {
      const props = Demos.MOVES[key]?.props || [];
      act = { key };
      shot = props.includes("dumbbells") ? SHOTS.dumbbells
        : ["pushup", "plank", "climber", "crunch", "bridge", "jack", "stretch", "warmup", "cooldown"].includes(key) ? SHOTS.kettlebell : SHOTS.barbell;
    }
    let act = null;
    const cam = { at: new V3(...shot.at), up: shot.up, far: shot.far, turn: shot.turn };
    const goal = new V3();
    function moveCamera(k) {
      cam.at.lerp(goal.set(...shot.at), k); for (const f of ["up", "far", "turn"]) cam[f] += (shot[f] - cam[f]) * k;
      const a = cam.turn + pointer.sx * 0.06 + Math.sin(time.value * 0.11) * 0.035;      // a slow drift keeps reflections alive
      camera.position.set(cam.at.x + Math.sin(a) * cam.far, cam.at.y + cam.up - pointer.sy * 0.05, cam.at.z + Math.cos(a) * cam.far);
      camera.lookAt(cam.at);
    }

    let flash = 0;   // 1 when a workout is finished, fading out
    function lightPlates(k, dt) {
      flash = Math.max(0, flash - dt / 2.4);
      lineMats.forEach((m, i) => {
        week[i] += ((want.week[i] ? 1 : 0) - week[i]) * k;
        const sweep = busy * Math.pow(0.5 + 0.5 * Math.sin(time.value * 3 - i * 0.7), 3);
        m.color.copy(accent).multiplyScalar(0.05 + 2.6 * week[i] * (1 + 0.5 * breath.value) + 3 * sweep + 5 * flash);
      });
    }

    // ---------- dust: only visible where the sun reaches it ----------

    const shadowU = { map: { value: null }, matrix: { value: sun.shadow.matrix } };
    const dustColour = { value: new T.Color() };
    {
      const n = small ? 260 : 620, pos = new Float32Array(n * 3), seed = new Float32Array(n);
      for (let i = 0; i < n; i++) { pos.set([between(-2.2, 2.4), between(0, 3), between(-2.4, 2.4)], i * 3); seed[i] = rng(); }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("aSeed", new T.BufferAttribute(seed, 1));
      const dust = new T.Points(g, new T.ShaderMaterial({
        uniforms: { uTime: time, uMap: shadowU.map, uMatrix: shadowU.matrix, uColour: dustColour, uPx: { value: 1 } },
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        // The shadow lookup is in the fragment shader: Direct3D can't compare depths in a vertex shader.
        vertexShader: `attribute float aSeed; uniform float uTime, uPx; uniform mat4 uMatrix; varying float vA; varying vec3 vS;
          void main(){ vec3 p = position; float t = uTime * (.05 + .06 * aSeed), k = aSeed * 40.;
            p += vec3(sin(t * 2.1 + k), sin(t * 1.3 + k * 2.), cos(t * 1.7 + k * 3.)) * .28; p.y = mod(p.y - t * .35, 3.6);
            vec4 s = uMatrix * vec4(p, 1.); vS = s.xyz / s.w - vec3(0., 0., .002);
            vA = (.35 + .65 * fract(aSeed * 17.)) * (.6 + .4 * sin(uTime * 1.5 + k));
            vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * (.6 + aSeed) / -v.z; }`,
        fragmentShader: `precision highp sampler2DShadow; varying float vA; varying vec3 vS; uniform sampler2DShadow uMap; uniform vec3 uColour;
          void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColour * vA * texture(uMap, vS) * smoothstep(.5, .0, d), 1.); }`,
      }));
      dust.frustumCulled = false; dust.renderOrder = 6; scene.add(dust); instanceTotal += n;
      dust.onBeforeRender = () => { dust.material.uniforms.uPx.value = rtScene ? rtScene.height * 0.009 : 12; };
    }

    // ---------- render targets and post ----------

    let rtScene = null, rtVol = null, rtVol2 = null, bloom = [];
    const half = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    const steps = small ? 22 : 40;
    const volMat = pass(`
      precision highp sampler2DShadow;
      varying vec2 vUv; uniform sampler2D tDepth; uniform sampler2DShadow uMap; uniform mat4 uMatrix, uInvProj, uCamWorld;
      uniform vec3 uSunDir, uSun, uAmbient; uniform float uTime, uDensity, uJitter; uniform vec4 uLamp[4];
      float smoke(vec3 p){ p += .35 * sin(p.zxy * 1.7 + uTime * .16); return .62 + .38 * sin(p.x * 2.3 + uTime * .2) * sin(p.y * 2.9 - uTime * .13) * sin(p.z * 2.1) + .2 * sin(p.x * 6.1 - p.y * 4.7 + uTime * .3) * sin(p.z * 5.3); }
      void main(){
        vec4 v = uInvProj * vec4(vUv * 2. - 1., texture2D(tDepth, vUv).r * 2. - 1., 1.); v.xyz /= v.w;
        vec3 ro = uCamWorld[3].xyz, rd = mat3(uCamWorld) * v.xyz; float far = min(length(rd), 13.); rd = normalize(rd);
        float near = 1.6, ds = max(far - near, 0.) / float(STEPS);
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJitter);
        float c = dot(uSunDir, -rd), g = .62, hg = (1. - g*g) / pow(1. + g*g - 2.*g*c, 1.5) * .0796 + .035;
        vec3 sum = vec3(0.); float T = 1.;
        for (int i = 0; i < STEPS; i++){
          vec3 p = ro + rd * (near + (float(i) + n) * ds);
          float d = uDensity * smoke(p) * (.55 + .9 * exp(-max(p.y, 0.) * .55));
          vec3 s = (uMatrix * vec4(p, 1.)).xyz;
          float inside = step(abs(s.x - .5), .497) * step(abs(s.y - .5), .497) * step(s.z, 1.);
          float lit = inside * texture(uMap, vec3(s.xy, s.z - .0015));
          float a = exp(-d * ds);
          sum += T * (1. - a) * (uSun * hg * lit + uAmbient);
          T *= a;
        }
        for (int i = 0; i < 4; i++){                   // lamp haze has a closed form, no marching needed
          vec3 q = ro - uLamp[i].xyz; float b = dot(q, rd), h = sqrt(max(dot(q, q) - b*b, .02));
          sum += vec3(1., .82, .62) * uLamp[i].w * uDensity * (atan((far + b) / h) - atan(b / h)) / h;
        }
        gl_FragColor = vec4(sum, T);
      }`, { tDepth: { value: null }, uMap: shadowU.map, uMatrix: shadowU.matrix, uInvProj: { value: camera.projectionMatrixInverse }, uCamWorld: { value: camera.matrixWorld },
      uSunDir: { value: sunDir }, uSun: { value: new T.Color() }, uAmbient: { value: new T.Color() }, uTime: time, uDensity: { value: 0.1 }, uJitter: { value: 0 },
      uLamp: { value: lamps.map((l) => new T.Vector4(l.position.x, l.position.y, l.position.z, 0)) } }, { STEPS: steps });

    const blurMat = pass(`   // depth-aware, so shafts don't smear over the equipment
      varying vec2 vUv; uniform sampler2D tMap, tDepth; uniform vec2 uStep; uniform vec2 uNF;
      float z(vec2 u){ float d = texture2D(tDepth, u).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
      void main(){ float z0 = z(vUv), w = 0.; vec4 s = vec4(0.);
        for (int i = -4; i <= 4; i++){ vec2 u = vUv + uStep * float(i); float k = exp(-float(i*i) * .09) * exp(-abs(z(u) - z0) * 5.); s += texture2D(tMap, u) * k; w += k; }
        gl_FragColor = s / w; }`, { tMap: { value: null }, tDepth: { value: null }, uStep: { value: new T.Vector2() }, uNF: { value: new T.Vector2(camera.near, camera.far) } });

    const downMat = pass(`   // 13-tap downsample; the first level keeps only what is brighter than white
      varying vec2 vUv; uniform sampler2D tMap, tVol; uniform vec2 uTexel; uniform float uFirst;
      vec3 f(vec2 o){ vec2 u = vUv + o * uTexel; vec3 c = texture2D(tMap, u).rgb;
        if (uFirst > .5){ vec4 v = texture2D(tVol, u); c = min(c * v.a + v.rgb, vec3(24.)); float l = max(c.r, max(c.g, c.b)), k = clamp(l - .75, 0., .7); k = max(k*k / 1.4, l - 1.1) / max(l, 1e-4); c *= k; c /= 1. + l * .06; }
        return c; }
      void main(){ vec3 a = f(vec2(-2,-2)) + f(vec2(2,-2)) + f(vec2(-2,2)) + f(vec2(2,2)), b = f(vec2(0,-2)) + f(vec2(-2,0)) + f(vec2(2,0)) + f(vec2(0,2)), c = f(vec2(-1,-1)) + f(vec2(1,-1)) + f(vec2(-1,1)) + f(vec2(1,1));
        gl_FragColor = vec4(f(vec2(0.)) * .125 + a * .03125 + b * .0625 + c * .125, 1.); }`, { tMap: { value: null }, tVol: { value: null }, uTexel: { value: new T.Vector2() }, uFirst: { value: 0 } });
    const upMat = pass(`   // tent upsample, added to the level above
      varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uK;
      void main(){ vec2 d = uTexel; vec3 s = texture2D(tMap, vUv).rgb * 4.;
        s += (texture2D(tMap, vUv + vec2(d.x, 0.)).rgb + texture2D(tMap, vUv - vec2(d.x, 0.)).rgb + texture2D(tMap, vUv + vec2(0., d.y)).rgb + texture2D(tMap, vUv - vec2(0., d.y)).rgb) * 2.;
        s += texture2D(tMap, vUv + d).rgb + texture2D(tMap, vUv - d).rgb + texture2D(tMap, vUv + vec2(d.x, -d.y)).rgb + texture2D(tMap, vUv + vec2(-d.x, d.y)).rgb;
        gl_FragColor = vec4(s / 16. * uK, 1.); }`, { tMap: { value: null }, uTexel: { value: new T.Vector2() }, uK: { value: 1 } });
    upMat.blending = T.AdditiveBlending; upMat.transparent = true;

    const gradeMat = pass(`
      varying vec2 vUv; uniform sampler2D tMap, tVol, tBloom; uniform vec3 uSlope, uLift, uCool, uWarm; uniform float uSat, uExposure, uBloom, uTime; uniform vec2 uCentre;
      vec3 agx(vec3 c){                                 // AgX (Troy Sobotka), Benjamin Wrensch's polynomial fit
        c = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104) * c;
        c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c*c, x4 = x2*x2;
        c = 15.5*x4*x2 - 40.14*x4*c + 31.96*x4 - 6.868*x2*c + .4298*x2 + .1191*c - .00232;
        // "punchy" look, in log space
        c = pow(max(c, 0.), vec3(1.22)); float l = dot(c, vec3(.2126, .7152, .0722)); c = l + 1.16 * (c - l);
        c = mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116) * c;
        return clamp(c, 0., 1.);                        // already display-encoded
      }
      void main(){
        vec2 o = vUv - uCentre; float r2 = dot(o, o);
        vec3 c = vec3(texture2D(tMap, vUv - o * r2 * .006).r, texture2D(tMap, vUv).g, texture2D(tMap, vUv + o * r2 * .006).b);
        vec4 v = texture2D(tVol, vUv); c = c * v.a + v.rgb;
        c += texture2D(tBloom, vUv).rgb * uBloom;
        c = max(c * uExposure * uSlope + uLift, 0.);    // white balance and lift, scene-linear
        c = agx(c);
        float l = dot(c, vec3(.2126, .7152, .0722));
        c *= mix(uCool, uWarm, smoothstep(.06, .62, l)); // split tone: cool shadows, warm light
        c = mix(vec3(l), c, uSat);
        c *= 1. - .5 * smoothstep(.12, .95, r2 * 1.5);
        c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .016;   // grain, which also hides banding
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`, { tMap: { value: null }, tVol: { value: null }, tBloom: { value: null }, uSlope: { value: new V3() }, uLift: { value: new V3() }, uCool: { value: new V3() }, uWarm: { value: new V3() },
      uSat: { value: 1 }, uExposure: { value: 1 }, uBloom: { value: 0.85 }, uTime: time, uCentre: { value: new T.Vector2(0.5, 0.5) } });

    // ---------- size, framing, quality ----------

    const TIERS = [1.5, 1.2, 1, 0.8, 0.62];
    let tier = small ? 1 : 0, frozen = false;
    const view = { cx: 0, cy: 0, w: 1, h: 1 };

    let shoot = null;                                    // {w, h, cx, cy} while taking a picture for the share card

    function resize() {
      const w = shoot?.w || canvas.clientWidth, h = shoot?.h || canvas.clientHeight; if (!w || !h) return;
      const ratio = shoot ? 1 : Math.min(window.devicePixelRatio || 1, TIERS[tier]);
      renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
      const W = Math.max(2, Math.floor(w * ratio)), H = Math.max(2, Math.floor(h * ratio));
      for (const t of [rtScene, rtVol, rtVol2, ...bloom]) { t?.depthTexture?.dispose(); t?.dispose(); }
      rtScene = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: small ? 2 : 4, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
      rtScene.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType);
      rtVol = new T.WebGLRenderTarget(W >> 1, H >> 1, half); rtVol2 = rtVol.clone();
      bloom = [];
      for (let i = 0, bw = W >> 1, bh = H >> 1; i < 6 && bw > 8 && bh > 8; i++, bw >>= 1, bh >>= 1) bloom.push(new T.WebGLRenderTarget(bw, bh, half));

      // Place the equipment in the free part of the page: right of the headline when it's wide, above it when it's tall.
      const rw = shoot ? w : Math.min(hero.clientWidth, w), aspect = rw / h, wide = aspect > 0.8;
      view.cx = rw * (shoot?.cx || (wide ? 0.66 : 0.56)); view.cy = h * (shoot?.cy || (wide ? 0.44 : 0.37)); view.w = w; view.h = h;
      const tall = Math.max(3.15, 2.45 / aspect);        // metres of scene to fit in the frame height
      camera.fov = 2 * Math.atan(tall / 2 / DIST) * 180 / Math.PI; camera.aspect = w / h;
      camera.setViewOffset(w, h, w / 2 - view.cx, h / 2 - view.cy, w, h);
      gradeMat.uniforms.uCentre.value.set(view.cx / w, 1 - view.cy / h);
      camera.updateProjectionMatrix();
      dirty = true;
    }
    const DIST = 6.2;

    // ---------- mood ----------

    const mood = {}, target = {};
    const vec = (a) => new V3(...a);
    function read(out, m) {
      Object.assign(out, { sun: new T.Color(m.sun), sky: new T.Color(m.sky), slope: vec(m.slope), lift: vec(m.lift), cool: vec(m.cool), warm: vec(m.warm), power: m.power, haze: m.haze, sat: m.sat });
    }
    const moodFor = (c) => MOODS[c] || MOODS.custom;
    read(mood, moodFor(want.coach)); read(target, moodFor(want.coach));

    let haze = 0, busy = 0;
    function applyMood(k) {
      for (const key in mood) typeof mood[key] === "number" ? (mood[key] += (target[key] - mood[key]) * k) : mood[key].lerp(target[key], k);
      haze += (want.haze - haze) * k; busy += ((want.busy ? 1 : 0) - busy) * k;
      const v = breath.value, pulse = busy * (0.35 + 0.35 * Math.sin(time.value * 3.2));
      sun.color.copy(mood.sun); sun.intensity = 26 * mood.power * (1 + 0.25 * v + 0.35 * pulse);
      sky.color.copy(mood.sky); sky.intensity = 0.28;
      skyMat.color.copy(mood.sun).multiplyScalar(3.0 * mood.power);
      dustColour.value.copy(mood.sun).multiplyScalar(0.9 + pulse);
      volMat.uniforms.uSun.value.copy(mood.sun).multiplyScalar(46 * mood.power * (1 + 0.4 * v + 0.6 * pulse));
      volMat.uniforms.uAmbient.value.copy(mood.sky).multiplyScalar(0.035);
      volMat.uniforms.uDensity.value = 0.026 * mood.haze * (1 + 1.5 * haze);
      lamps.forEach((l, i) => { l.intensity = l.userData.power * (1 + 0.12 * v); volMat.uniforms.uLamp.value[i].w = i < 2 ? 0 : 0.006 * l.userData.power; });
      stripMat.color.setRGB(3.4, 2.75, 2.1);
      const g = gradeMat.uniforms;
      g.uSlope.value.copy(mood.slope); g.uLift.value.copy(mood.lift); g.uCool.value.copy(mood.cool); g.uWarm.value.copy(mood.warm); g.uSat.value = mood.sat; g.uExposure.value = 1.02;
    }

    // ---------- frame ----------

    let dirty = true, last = 0, raf = 0, slow = 0, seen = 0, drawn = { calls: 0, tris: 0 };
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    window.addEventListener("pointermove", (e) => { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1; }, { passive: true });

    function draw(ms, dt) {
      time.value = (ms / 1000) % 3600;
      const settle = dt ? 1 - Math.exp(-dt * 3.2) : 1;
      breath.value += (loudness() - breath.value) * (dt ? Math.min(1, dt * 14) : 1);
      pointer.sx += (pointer.x - pointer.sx) * settle * 0.6; pointer.sy += (pointer.y - pointer.sy) * settle * 0.6;
      moveCamera(dt ? 1 - Math.exp(-dt * 1.7) : 1); applyMood(settle); lightPlates(settle, dt);

      renderer.info.reset();
      renderer.setRenderTarget(rtScene); renderer.render(scene, camera);
      if (!shadowU.map.value) { shadowU.map.value = sun.shadow.map.depthTexture; renderer.setRenderTarget(rtScene); renderer.render(scene, camera); }
      volMat.uniforms.tDepth.value = blurMat.uniforms.tDepth.value = rtScene.depthTexture;
      volMat.uniforms.uJitter.value = 0;
      run(volMat, rtVol);
      blurMat.uniforms.tMap.value = rtVol.texture; blurMat.uniforms.uStep.value.set(1 / rtVol.width, 0); run(blurMat, rtVol2);
      blurMat.uniforms.tMap.value = rtVol2.texture; blurMat.uniforms.uStep.value.set(0, 1 / rtVol.height); run(blurMat, rtVol);

      const d = downMat.uniforms, u = upMat.uniforms; d.tVol.value = rtVol.texture;
      let src = rtScene;
      bloom.forEach((t, i) => { d.tMap.value = src.texture; d.uTexel.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i ? 0 : 1; run(downMat, t); src = t; });
      renderer.autoClear = false;
      for (let i = bloom.length - 1; i > 0; i--) { u.tMap.value = bloom[i].texture; u.uTexel.value.set(1 / bloom[i].width, 1 / bloom[i].height); u.uK.value = 0.82; run(upMat, bloom[i - 1]); }
      renderer.autoClear = true;
      const g = gradeMat.uniforms; g.tMap.value = rtScene.texture; g.tVol.value = rtVol.texture; g.tBloom.value = bloom[0].texture;
      run(gradeMat, null);
      drawn = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    }

    const still = () => reduced.matches || want.paused || frozen;
    function hidden() {   // covered by the sheet, a full-screen overlay, or another tab
      return document.hidden || document.body.classList.contains("vo-mode") || !document.getElementById("spotter").classList.contains("hidden")
        || hero.getBoundingClientRect().bottom < 40;
    }
    function frame(ms) {
      raf = requestAnimationFrame(frame);
      if (hidden()) { last = 0; return; }
      if (still()) { last = 0; if (dirty) { dirty = false; draw(ms, 0); } return; }
      const gap = last ? ms - last : 16; last = ms; dirty = false;
      draw(ms, Math.min(gap / 1000, 0.1));
      // Step the resolution down on slow GPUs; if even that crawls, hold a still frame.
      if (++seen === 40) slow = gap; else if (seen > 40 && gap < 400) slow = slow * 0.94 + gap * 0.06;   // skip shader warm-up
      if (seen > 110 && slow > 25) { seen = 0; slow = 0; if (tier < TIERS.length - 1) { tier++; resize(); } else if (gap > 50) { frozen = true; dirty = true; } }
    }

    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); document.body.classList.remove("stage-live"); live = null; });
    new ResizeObserver(resize).observe(canvas); new ResizeObserver(resize).observe(hero);
    reduced.addEventListener("change", () => { dirty = true; });

    setMove(want.move); resize();
    baking.forEach((m) => m.dispose());
    await Promise.all([
      warm([volMat, blurMat, downMat, upMat]), warm([gradeMat], null),
      (renderer.setRenderTarget(rtScene), renderer.compileAsync(scene, camera)),
    ]);
    setMove(want.move);          // the user may have moved on while we were compiling
    read(mood, moodFor(want.coach)); read(target, moodFor(want.coach)); dirty = true;
    raf = requestAnimationFrame(frame);

    return {
      changed(patch) {
        if ("move" in patch && patch.move !== act?.key) setMove(want.move);
        if ("coach" in patch) read(target, moodFor(want.coach));
        dirty = true;
      },
      // A clean picture of the scene, as a data URL. Read back in the same task, before the browser clears the canvas.
      snapshot(w, h, cx, cy) {
        shoot = { w, h, cx, cy };
        try { resize(); draw(performance.now(), 0); return canvas.toDataURL("image/jpeg", 0.92); }
        finally { shoot = null; resize(); draw(performance.now(), 0); }
      },
      celebrate() { shot = SHOTS.barbell; dirty = true; if (!still()) flash = 1; },   // cut to the bar as every plate lights up
      stats: () => ({ instances: instanceTotal, ...drawn, tier, frozen, ms: +slow.toFixed(1), size: [rtScene.width, rtScene.height] }),
    };
  }
})();
