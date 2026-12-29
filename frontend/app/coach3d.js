// 3D coach character for the exercise demos (three.js, loaded only when a demo opens).
//
// Original artwork: the character is built in code from simple rounded shapes
// (spheres and tapered cylinders), no outside models or textures. three.js r188
// is bundled in vendor/three (MIT licence, see vendor/three/LICENSE).
//
// It is driven by the same joint poses as the stick figure in demos.js, so every
// move, prop and camera view stays in step. demos.js calls attach(); the handle's
// update() gets the 3D joint positions each frame and draws.
import * as THREE from "/static/vendor/three/three.module.js";

const COL = {
  skin: 0xC68642, shirt: 0x0F766E, shorts: 0x2A2430, shoe: 0xF5F3EF, sole: 0xC2410C,
  hair: 0x1A1210, eye: 0x1C1917, lip: 0xA2403F, blush: 0xD9826E, tie: 0xC2410C, gold: 0xD4A017,
  metal: 0x3A3633, frame: 0x57534E, pad: 0x292524, glow: 0xF97316,
};

// Pose space: x forward, y down (0..200), sideways depth l. Three: X forward, Y up, Z sideways.
const v3 = ([f, y, l]) => new THREE.Vector3(f, 200 - y, l);

function material(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0, ...opts });
}

// A rounded limb segment: tapered cylinder with ball ends, laid between two points.
class Segment {
  constructor(parent, rA, rB, mat) {
    this.g = new THREE.Group();
    this.cyl = new THREE.Mesh(new THREE.CylinderGeometry(rB, rA, 1, 20, 1, true), mat);
    this.a = new THREE.Mesh(new THREE.SphereGeometry(rA, 20, 14), mat);
    this.b = new THREE.Mesh(new THREE.SphereGeometry(rB, 20, 14), mat);
    this.g.add(this.cyl, this.a, this.b);
    parent.add(this.g);
    this.mat = mat;
  }
  set(A, B, flat = 1) {
    this.last = [A, B, flat];
    const dir = new THREE.Vector3().subVectors(B, A), len = Math.max(dir.length(), 0.001);
    dir.divideScalar(len);
    // keep the sideways axis steady so flattened parts (torso) face the right way
    let z = new THREE.Vector3(0, 0, 1);
    if (Math.abs(dir.dot(z)) > 0.95) z = new THREE.Vector3(1, 0, 0);
    const x = new THREE.Vector3().crossVectors(dir, z).normalize();
    z = new THREE.Vector3().crossVectors(x, dir).normalize();
    this.g.matrix.makeBasis(x, dir, z);
    this.g.matrix.setPosition(new THREE.Vector3().addVectors(A, B).multiplyScalar(0.5));
    this.g.matrixAutoUpdate = false;
    this.g.matrix.multiply(new THREE.Matrix4().makeScale(flat, 1, 1));
    this.cyl.scale.y = len;
    this.a.position.y = -len / 2; this.b.position.y = len / 2;
  }
}

function buildHead(mats) {
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(12, 28, 20), mats.skin);
  skull.scale.set(0.93, 1.06, 0.88);
  head.add(skull);
  // hair: a cap over the top and back, a side-swept fringe, and a ponytail
  const cap = new THREE.Mesh(new THREE.SphereGeometry(12.8, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.45), mats.hair);
  cap.rotation.z = 0.32; cap.position.set(-0.9, 0.9, 0); cap.scale.set(0.97, 1.06, 0.93);
  const back = new THREE.Mesh(new THREE.SphereGeometry(12.5, 24, 18, -Math.PI * 0.5, Math.PI, 0, Math.PI * 0.74), mats.hair);
  back.position.set(-0.8, 0.4, 0); back.scale.set(0.96, 1.08, 0.92);
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(6.2, 18, 12), mats.hair);
  fringe.position.set(8.2, 7.6, 2.6); fringe.scale.set(0.55, 0.5, 1.25); fringe.rotation.x = 0.35;
  // side locks frame the face down to the jaw
  for (const z of [-1, 1]) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), mats.hair);
    lock.position.set(2.5, -1.5, z * 10.2); lock.scale.set(1.1, 2.1, 0.5); lock.rotation.z = -0.15; head.add(lock);
  }
  head.add(cap, back, fringe);
  const tail = new THREE.Group(); tail.position.set(-11.2, 4.5, 0);
  const tie = new THREE.Mesh(new THREE.TorusGeometry(2.6, 1, 8, 16), mats.tie); tie.rotation.y = Math.PI / 2; tail.add(tie);
  // a smooth tapered ponytail: a curve swept into a tube, rounded at the tip
  const curve = new THREE.CatmullRomCurve3([[0, 0], [-3.5, -3], [-5.5, -9], [-6, -15], [-5.4, -21]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const tube = new THREE.TubeGeometry(curve, 24, 3.6, 12, false);
  const pos = tube.attributes.position, n = tube.parameters.tubularSegments + 1, radial = tube.parameters.radialSegments + 1;
  for (let i = 0; i < n; i++) {                       // taper from 1 to 0.45 along the length
    const c = curve.getPointAt(i / (n - 1)), k = 1 - 0.55 * (i / (n - 1));
    for (let j = 0; j < radial; j++) {
      const idx = i * radial + j;
      pos.setXYZ(idx, c.x + (pos.getX(idx) - c.x) * k, c.y + (pos.getY(idx) - c.y) * k, (pos.getZ(idx) - c.z) * k * 0.9);
    }
  }
  tube.computeVertexNormals();
  tail.add(new THREE.Mesh(tube, mats.hair));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), mats.hair); tip.position.set(-5.4, -21, 0); tail.add(tip);
  const root = new THREE.Mesh(new THREE.SphereGeometry(3.8, 12, 10), mats.hair); tail.add(root);
  head.add(tail);
  head.userData.tail = tail;
  // face looks along +X
  const eyeG = new THREE.SphereGeometry(1.6, 12, 10);
  for (const z of [-4, 4]) {
    const e = new THREE.Mesh(eyeG, mats.eye); e.position.set(10.1, 1.4, z); head.add(e);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 3.6), mats.eye); lash.position.set(10.6, 3, z); lash.rotation.x = z > 0 ? -0.25 : 0.25; head.add(lash);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.6, 3.4), mats.hair); brow.position.set(10.5, 5.2, z); brow.rotation.x = z > 0 ? -0.15 : 0.15; head.add(brow);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(2, 12, 8), mats.blush); cheek.position.set(9.6, -2.4, z * 1.55); cheek.scale.set(0.35, 0.7, 1); head.add(cheek);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), mats.skin); ear.position.set(0, 0.5, z * 2.6); ear.scale.set(0.7, 1, 0.5); head.add(ear);
    const ring = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), mats.gold); ring.position.set(0, -2.4, z * 2.68); head.add(ring);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.3, 12, 10), mats.skin); nose.position.set(11.4, -0.9, 0); head.add(nose);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.62, 8, 20, Math.PI), mats.lip);
  smile.position.set(10.1, -4, 0); smile.rotation.set(0, Math.PI / 2, Math.PI); head.add(smile);
  return head;
}

function buildProps(scene, props, mats) {
  const out = { dumbbells: null, bar: null };
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; };
  const post = (x, y0, y1, z, r, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 14), mat); m.position.set(x, (y0 + y1) / 2, z); scene.add(m); return m; };
  if (props.includes("dumbbells")) {
    const one = () => {
      const g = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 13, 10), mats.metal); handle.rotation.x = Math.PI / 2;
      g.add(handle);
      for (const z of [-6.5, 6.5]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 3.6, 20), mats.metal);
        plate.rotation.x = Math.PI / 2; plate.position.z = z; g.add(plate);
      }
      scene.add(g); return g;
    };
    out.dumbbells = [one(), one()];
  }
  if (props.includes("seat")) {           // machine seat; with a bar it is the lat pulldown
    box(42, 6, 30, mats.pad, -5, 54, 0);
    post(-5, 0, 51, 0, 2.2, mats.frame);
    box(30, 4, 34, mats.frame, -5, 2, 0);
  }
  if (props.includes("seat") && !props.includes("bar")) {   // leg extension / curl: a roller pad at the shins
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 34, 16), mats.pad); roller.rotation.x = Math.PI / 2;
    roller.position.set(40, 26, 0); scene.add(roller); out.roller = roller;
    post(20, 0, 51, 0, 1.8, mats.frame);
  }
  if (props.includes("seat") && props.includes("bar")) {
    box(14, 7, 34, mats.pad, 32, 71, 0);                     // thigh pad
    post(32, 52, 68, 0, 1.6, mats.frame);
    post(-46, 0, 205, 0, 3, mats.frame);                     // column
    const beam = new THREE.Mesh(new THREE.BoxGeometry(62, 4, 4), mats.frame); beam.position.set(-15, 205, 0); scene.add(beam);
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 16), mats.metal); pulley.rotation.x = Math.PI / 2; pulley.position.set(10, 203, 0); scene.add(pulley);
  }
  if (props.includes("bar")) {
    const g = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 64, 10), mats.metal); bar.rotation.x = Math.PI / 2; g.add(bar);
    for (const s of [-1, 1]) {
      const end = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 12, 10), mats.metal);
      end.position.set(0, -3, s * 35); end.rotation.x = s * 0.55 + Math.PI / 2; g.add(end);
    }
    scene.add(g);
    const anchor = props.includes("seat") ? new THREE.Vector3(10, 203, 0)        // lat pulldown: top pulley
      : props.includes("lowseat") ? new THREE.Vector3(54, 50, 0) : null;          // cable row: low pulley in front
    let cable = null;
    if (anchor) { cable = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6), mats.frame); scene.add(cable); }
    out.bar = { g, cable, anchor };
  }
  const tilted = (w, h, d, mat, x, y, z, rz) => { const m = box(w, h, d, mat, x, y, z); m.rotation.z = rz; return m; };
  if (props.includes("wall")) {                 // see-through, so the front view still shows her
    const wall = new THREE.MeshStandardMaterial({ color: COL.frame, transparent: true, opacity: 0.28, depthWrite: false });
    box(8, 200, 90, wall, 76, 100, 0);
  }
  if (props.includes("bench")) {                 // flat bench, top at y 148
    box(112, 7, 26, mats.pad, 0, 50, 0);
    for (const x of [-42, 42]) { post(x, 0, 47, 0, 2.2, mats.frame); box(4, 3, 26, mats.frame, x, 2, 0); }
  }
  if (props.includes("lowseat")) {               // seated cable row
    box(62, 6, 28, mats.pad, -17, 42, 0);
    for (const x of [-38, 4]) post(x, 0, 39, 0, 2, mats.frame);
    box(5, 34, 30, mats.frame, 54, 45, 0);                                       // foot plate and pulley post
    box(120, 4, 10, mats.frame, 0, 2, 0);
  }
  if (props.includes("backrest")) {              // chest press machine
    box(42, 6, 30, mats.pad, -5, 54, 0);
    post(-5, 0, 51, 0, 2.2, mats.frame);
    box(30, 4, 34, mats.frame, -5, 2, 0);
    box(6, 64, 30, mats.pad, -29, 88, 0);
    post(66, 0, 120, 16, 2.4, mats.frame); post(66, 0, 120, -16, 2.4, mats.frame);
  }
  if (props.includes("legseat")) {               // leg press: reclined back, seat, angled platform
    tilted(84, 6, 30, mats.pad, -34, 86, 0, Math.atan2(70, -48) - Math.PI);
    box(24, 6, 30, mats.pad, 4, 48, 0);
    post(0, 0, 45, 0, 2.4, mats.frame);
    tilted(6, 40, 40, mats.metal, 64, 114, 0, Math.atan2(26, 32) - Math.PI / 2);
    tilted(130, 4, 8, mats.frame, 10, 40, 0, 0.55);
  }
  if (props.includes("treadmill")) {
    box(124, 7, 34, mats.pad, 0, 10, 0);
    for (const z of [-17, 17]) tilted(4, 72, 4, mats.frame, 57, 48, z, -0.2);
    box(14, 6, 38, mats.frame, 66, 84, 0);
  }
  if (props.includes("bike")) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 5, 28), mats.metal); wheel.rotation.x = Math.PI / 2; wheel.position.set(10, 35, 0); scene.add(wheel);
    box(24, 5, 14, mats.pad, -9, 85, 0);
    tilted(4, 54, 4, mats.frame, 0, 60, 0, 0.35);
    tilted(4, 70, 4, mats.frame, 23, 68, 0, -0.38);
    box(14, 4, 26, mats.frame, 40, 100, 0);
    box(60, 4, 30, mats.frame, -8, 2, 0);
  }
  if (props.includes("chair")) {
    box(40, 4, 34, mats.pad, -28, 60, 0);
    for (const [x, z] of [[-46, -14], [-46, 14], [-10, -14], [-10, 14]]) post(x, 0, 58, z, 1.6, mats.frame);
    box(4, 46, 34, mats.pad, -46, 84, 0);
  }
  return out;
}

export function supported() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}

// el: the demo container. svg: the stick-figure svg (kept for size, drag and fallback).
export function attach(el, svg, { props = [], working = new Set(), tips = null, face = "side" } = {}) {
  if (!supported()) return null;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); }
  catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = "coach3d";
  canvas.setAttribute("aria-hidden", "true");
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  el.appendChild(canvas);
  el.classList.add("has-3d");

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(120, 260, 160); scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffd7b0, 0.6); rim.position.set(-160, 120, -120); scene.add(rim);

  const mats = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, material(c, k === "metal" ? { metalness: 0.5, roughness: 0.35 } : {})]));
  // parts keep their real colours; working ones get an orange outline (see shells below)
  const M = {
    lUpper: mats.skin, rUpper: mats.skin, lFore: mats.skin, rFore: mats.skin,
    lThigh: mats.shorts, rThigh: mats.shorts, lShin: mats.shorts, rShin: mats.shorts, torso: mats.shirt,
    lSleeve: mats.shirt, rSleeve: mats.shirt,
  };
  const COVER = { lUpper: "lSleeve", rUpper: "rSleeve" };
  // GROUP indices from demos.js: upper [0,6], fore [1,7], thigh [2,8], shin [3,9], torso [5]
  const GLOW = { 0: "rUpper", 6: "lUpper", 1: "rFore", 7: "lFore", 2: "rThigh", 8: "lThigh", 3: "rShin", 9: "lShin", 5: "torso" };
  const glowNames = [...new Set([...working].flatMap((i) => [GLOW[i], COVER[GLOW[i]]]).filter(Boolean))];

  const body = new THREE.Group(); scene.add(body);
  const seg = {
    torso: new Segment(body, 10, 13.2, M.torso),
    pelvis: new Segment(body, 8.6, 8.6, mats.shorts),
    neck: new Segment(body, 4, 3.8, mats.skin),
    lUpper: new Segment(body, 4.6, 4, M.lUpper), rUpper: new Segment(body, 4.6, 4, M.rUpper),
    lSleeve: new Segment(body, 5.6, 5.3, M.lSleeve), rSleeve: new Segment(body, 5.6, 5.3, M.rSleeve),
    lFore: new Segment(body, 3.9, 3.3, M.lFore), rFore: new Segment(body, 3.9, 3.3, M.rFore),
    lThigh: new Segment(body, 7.2, 5.4, M.lThigh), rThigh: new Segment(body, 7.2, 5.4, M.rThigh),
    lShin: new Segment(body, 5.2, 3.8, M.lShin), rShin: new Segment(body, 5.2, 3.8, M.rShin),
  };
  // working muscles: a slightly bigger orange shell drawn inside-out, so it reads as a glowing outline
  const glowShell = new THREE.MeshBasicMaterial({ color: COL.glow, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false });
  const shells = Object.fromEntries(glowNames.map((n) => {
    const g = seg[n].cyl.geometry.parameters, grow = n === "torso" ? 2.2 : 1.8;
    return [n, new Segment(body, g.radiusBottom + grow, g.radiusTop + grow, glowShell)];
  }));
  const ball = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat); body.add(m); return m; };
  const hands = [ball(4, mats.skin), ball(4, mats.skin)];
  const shoes = [0, 1].map(() => {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.SphereGeometry(6, 18, 12), mats.shoe); top.scale.set(1.7, 0.75, 0.95);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(19, 2, 10), mats.sole); sole.position.y = -3.6;
    g.add(top, sole); body.add(g); return g;
  });
  const head = buildHead(mats); body.add(head);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 10.2; scene.add(shadow);
  const P = buildProps(scene, props, mats);

  const camera = new THREE.OrthographicCamera(-100, 100, 112, -88, 1, 2000);
  const pivot = new THREE.Vector3(0, 88, 0);   // the svg turns the figure about y = 112

  // speech bubble, one at a time, pointing at a body part
  const bubble = document.createElement("div");
  bubble.className = "c3d-bubble hidden"; bubble.setAttribute("role", "status");
  el.appendChild(bubble);
  let shown = "", last = {};

  function size() {
    const r = svg.getBoundingClientRect(), e = el.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) return null;
    canvas.style.left = `${r.left - e.left + el.scrollLeft}px`; canvas.style.top = `${r.top - e.top + el.scrollTop}px`;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.style.width !== `${w}px`) renderer.setSize(w, h);
    return { w, h, left: r.left - e.left, top: r.top - e.top, ew: e.width };
  }

  function placeBubble(text, kind, partPos, box) {
    if (!text) { bubble.classList.add("hidden"); shown = ""; return; }
    if (shown !== text + kind) {
      shown = text + kind;
      bubble.textContent = text;
      bubble.dataset.kind = kind;
      bubble.classList.remove("hidden", "pop"); void bubble.offsetWidth; bubble.classList.add("pop");
    }
    const p = partPos.clone().project(camera);
    const x = box.left + (p.x + 1) / 2 * box.w, y = box.top + (1 - p.y) / 2 * box.h;
    const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    // sit beside the part, on whichever side has room, and point at it
    const right = x < box.left + box.w / 2;
    let bx = right ? x + 14 : x - 14 - bw;
    bx = Math.max(4, Math.min(box.ew - bw - 4, bx));
    const by = Math.max(4, y - bh - 8);
    bubble.style.left = `${bx}px`; bubble.style.top = `${by}px`;
    bubble.style.setProperty("--tail", `${Math.max(10, Math.min(bw - 10, x - bx))}px`);
  }

  function dispose() {
    renderer.dispose(); renderer.forceContextLoss?.();
    canvas.remove(); bubble.remove(); el.classList.remove("has-3d");
  }

  // j: joint -> [forward, down, sideways] in pose units. view: {yaw, pitch}. t: ms. say: {text, kind, part} or null.
  function update(j, view, t, say) {
    if (!el.isConnected || !canvas.isConnected) { dispose(); return false; }
    const box = size(); if (!box) return true;
    const p = {}; for (const k of Object.keys(j)) p[k] = v3(j[k]);
    // shoulders and hip joints sit to the sides of the spine
    const spine = new THREE.Vector3().subVectors(p.hip, p.neck);
    const sh = p.neck.clone().addScaledVector(spine, 0.12);
    const side = (pt, z) => pt.clone().add(new THREE.Vector3(0, 0, z));
    if (face !== "front") {          // side-view poses: arms a little wider than the 2D figure, clear of the body
      for (const [k, w] of [["lElbow", 19], ["lHand", 20], ["rElbow", -19], ["rHand", -20]]) p[k].z = w;
    }
    const sL = Math.sign(p.lElbow.z) || 1, sR = Math.sign(p.rElbow.z) || -1;
    const lSh = side(sh, 15 * sL), rSh = side(sh, 15 * sR);
    const lHip = side(p.hip, 6 * (Math.sign(p.lKnee.z) || 1)), rHip = side(p.hip, 6 * (Math.sign(p.rKnee.z) || -1));
    const chest = p.neck.clone().addScaledVector(spine, 0.08);
    seg.torso.set(p.hip.clone().addScaledVector(spine, -0.08), chest, 0.72);
    seg.pelvis.set(lHip, rHip, 1);
    const up = new THREE.Vector3().subVectors(p.head, p.neck).normalize();
    seg.neck.set(sh, p.neck.clone().addScaledVector(up, 4));
    seg.lUpper.set(lSh, p.lElbow); seg.rUpper.set(rSh, p.rElbow);
    seg.lSleeve.set(lSh, lSh.clone().lerp(p.lElbow, 0.42)); seg.rSleeve.set(rSh, rSh.clone().lerp(p.rElbow, 0.42));
    seg.lFore.set(p.lElbow, p.lHand); seg.rFore.set(p.rElbow, p.rHand);
    seg.lThigh.set(lHip, p.lKnee); seg.rThigh.set(rHip, p.rKnee);
    seg.lShin.set(p.lKnee, p.lFoot); seg.rShin.set(p.rKnee, p.rFoot);
    hands[0].position.copy(p.lHand); hands[1].position.copy(p.rHand);
    // shoes point forward, flat on the floor at the ankle
    const toes = face === "front" ? -1 : 1;
    [[shoes[0], p.lFoot], [shoes[1], p.rFoot]].forEach(([s, f]) => {
      s.position.set(f.x + 4 * toes, Math.max(f.y - 1, 14), f.z); s.rotation.y = toes < 0 ? Math.PI : 0;
    });
    // head: face forward, square to the spine
    let fwd = face === "front" ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(up.y, -up.x, 0);
    if (face === "supine") fwd.negate();
    if (face === "front") { fwd.addScaledVector(up, -fwd.dot(up)).normalize(); }
    const zAx = new THREE.Vector3().crossVectors(fwd, up).normalize();
    head.matrixAutoUpdate = false;
    head.matrix.makeBasis(fwd, up, zAx).setPosition(p.head);
    // the ponytail hangs down and swings a little with the movement
    const tail = head.userData.tail;
    tail.rotation.z = Math.atan2(up.x, up.y) * (fwd.x > 0 ? 1 : -1) * 0.8 + Math.sin(t / 320) * 0.12;
    // held equipment stays in the hands
    if (P.dumbbells) { P.dumbbells[0].position.copy(p.lHand); P.dumbbells[1].position.copy(p.rHand); }
    if (P.bar) {
      const mid = p.lHand.clone().lerp(p.rHand, 0.5); mid.z = 0;
      P.bar.g.position.copy(mid);
      if (P.bar.cable) {
        const top = P.bar.anchor, len = top.distanceTo(mid);
        P.bar.cable.position.copy(mid.clone().lerp(top, 0.5)); P.bar.cable.scale.y = len;
        P.bar.cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(mid).normalize());
      }
    }
    if (P.roller) { const f = p.lFoot.clone().lerp(p.lKnee, 0.18); P.roller.position.set(f.x + 5, f.y, 0); }
    shadow.position.x = (p.lFoot.x + p.rFoot.x + p.hip.x) / 3;
    // working muscles glow and gently pulse
    const pulse = 0.28 + 0.2 * Math.sin(t / 260);
    glowShell.opacity = 0.3 + pulse * 0.9;
    for (const [n, sh] of Object.entries(shells)) if (seg[n].last) sh.set(...seg[n].last);
    // camera turns about the same pivot as the svg
    const yaw = view.yaw * Math.PI / 180, pitch = view.pitch * Math.PI / 180;
    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.copy(pivot).addScaledVector(dir, 600);
    camera.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.999) camera.up.set(0, 0, -1);
    camera.lookAt(pivot);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    if (say && p[say.part]) placeBubble(say.text, say.kind, p[say.part], box);
    else placeBubble("", "", null, box);
    last = p;
    return true;
  }

  return { update, dispose, tips };
}
