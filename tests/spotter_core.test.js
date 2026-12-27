// Node tests for the AI Spotter rep counter, using synthetic poses.
const assert = require("node:assert");
const { createCounter, I } = require("../frontend/app/spotter-core.js");

// Build 33 landmarks for a side-on person with the given knee and elbow angles.
function pose({ knee = 175, elbow = 170, hipSag = 0, visible = 1 } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: visible }));
  const rad = (d) => d * Math.PI / 180;
  const put = (i, x, y) => { lm[i] = { x, y, z: 0, visibility: visible }; };
  for (const [h, k, a] of [[I.lHip, I.lKn, I.lAn], [I.rHip, I.rKn, I.rAn]]) {
    put(a, 0.5, 0.9); put(k, 0.5, 0.7);
    const t = rad(180 - knee);   // thigh rotates away from straight
    put(h, 0.5 + 0.2 * Math.sin(t), 0.7 - 0.2 * Math.cos(t));
  }
  for (const [s, e, w] of [[I.lSh, I.lEl, I.lWr], [I.rSh, I.rEl, I.rWr]]) {
    put(s, 0.5, 0.3 + hipSag); put(e, 0.5, 0.45);
    const t = rad(180 - elbow);
    put(w, 0.5 + 0.15 * Math.sin(t), 0.45 + 0.15 * Math.cos(t));
  }
  return lm;
}

function run(mode, frames, target = 10) {
  const c = createCounter(mode, target);
  const events = [];
  frames.forEach((f, i) => events.push(...c.step(f, i * 100)));   // 10 fps
  return { count: c.count, events };
}
const ramp = (from, to, n, key) => Array.from({ length: n }, (_, i) => pose({ [key]: from + (to - from) * i / (n - 1) }));
const rep = (key, top, bottom, n = 10) => [...ramp(top, bottom, n, key), ...ramp(bottom, top, n, key)];

// three full squats count three reps
let r = run("squat", [...rep("knee", 175, 80), ...rep("knee", 175, 80), ...rep("knee", 175, 80)]);
assert.strictEqual(r.count, 3, "three squats");

// a half squat is not counted and earns a "deeper" cue
r = run("squat", rep("knee", 175, 125));
assert.strictEqual(r.count, 0, "half squat not counted");
assert.ok(r.events.some((e) => e.type === "cue" && e.key === "deeper"), "deeper cue");

// a too-fast rep earns "slow_down"
r = run("squat", rep("knee", 175, 80, 3));
assert.strictEqual(r.count, 1);
assert.ok(r.events.some((e) => e.key === "slow_down"), "slow down cue");

// push-ups count with the elbow; curls count too
assert.strictEqual(run("pushup", [...rep("elbow", 170, 80), ...rep("elbow", 170, 80)]).count, 2, "push-ups");
assert.strictEqual(run("curl", [...rep("elbow", 170, 40), ...rep("elbow", 170, 40)]).count, 2, "curls");

// reaching the target says "done"
r = run("squat", [...rep("knee", 175, 80), ...rep("knee", 175, 80)], 2);
assert.ok(r.events.some((e) => e.key === "done"), "done cue");

// nobody in frame: ask to step back, count nothing
r = run("squat", Array.from({ length: 30 }, () => pose({ visible: 0.1 })));
assert.strictEqual(r.count, 0);
assert.ok(r.events.some((e) => e.key === "step_back"), "step back cue");

console.log("spotter core: all tests passed");
