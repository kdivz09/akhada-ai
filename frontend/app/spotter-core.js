// AI Spotter rep counter: pure logic, no camera, so it can be tested in Node.
//
// Feed it one frame of MediaPipe pose landmarks (33 points, normalised x/y,
// plus visibility) at a time. It returns events: {type: "rep", count},
// {type: "cue", key} for form problems, and {type: "status", visible}.

(function (root) {
  const I = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
    lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };

  function angle(a, b, c) {   // angle ABC in degrees
    const ab = [a.x - b.x, a.y - b.y], cb = [c.x - b.x, c.y - b.y];
    const dot = ab[0] * cb[0] + ab[1] * cb[1];
    const m = Math.hypot(...ab) * Math.hypot(...cb) || 1e-6;
    return Math.acos(Math.max(-1, Math.min(1, dot / m))) * 180 / Math.PI;
  }
  const vis = (lm, ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0) / ids.length;
  // the body side the camera sees better
  function side(lm, left, right) { return vis(lm, left) >= vis(lm, right) ? left : right; }

  const knee = (lm) => { const [h, k, a] = side(lm, [I.lHip, I.lKn, I.lAn], [I.rHip, I.rKn, I.rAn]); return angle(lm[h], lm[k], lm[a]); };
  const elbow = (lm) => { const [s, e, w] = side(lm, [I.lSh, I.lEl, I.lWr], [I.rSh, I.rEl, I.rWr]); return angle(lm[s], lm[e], lm[w]); };
  const bodyLine = (lm) => { const [s, h, a] = side(lm, [I.lSh, I.lHip, I.lAn], [I.rSh, I.rHip, I.rAn]); return angle(lm[s], lm[h], lm[a]); };
  const minKnee = (lm) => Math.min(angle(lm[I.lHip], lm[I.lKn], lm[I.lAn]), angle(lm[I.rHip], lm[I.rKn], lm[I.rAn]));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  // metric: a number per frame. Rep = go below `bottom`, then back above `top`
  // (or the reverse when `invert`). `partial`: went past it but not to bottom.
  const MODES = {
    squat: { metric: knee, top: 160, bottom: 100, partial: 140, need: [I.lHip, I.lKn, I.lAn], shallow: "deeper",
      check: (lm, phase) => phase === "down" && Math.abs(lm[I.lKn].x - lm[I.rKn].x) < 0.7 * Math.abs(lm[I.lAn].x - lm[I.rAn].x)
        && vis(lm, [I.lKn, I.rKn, I.lAn, I.rAn]) > 0.7 ? "knees_out" : null },
    lunge: { metric: minKnee, top: 155, bottom: 105, partial: 135, need: [I.lHip, I.lKn, I.lAn], shallow: "deeper" },
    sitstand: { metric: knee, top: 155, bottom: 110, partial: 135, need: [I.lHip, I.lKn, I.lAn], shallow: "full_range" },
    pushup: { metric: elbow, top: 150, bottom: 100, partial: 130, need: [I.lSh, I.lEl, I.lWr], shallow: "deeper",
      check: (lm) => bodyLine(lm) < 150 ? "back_straight" : null },
    wallpush: { metric: elbow, top: 150, bottom: 110, partial: 135, need: [I.lSh, I.lEl, I.lWr], shallow: "full_range" },
    press: { metric: elbow, top: 150, bottom: 100, partial: 125, need: [I.lSh, I.lEl, I.lWr], shallow: "full_range" },
    curl: { metric: elbow, top: 150, bottom: 60, partial: 100, need: [I.lSh, I.lEl, I.lWr], shallow: "full_range" },
    jack: {
      metric: (lm) => {   // 180 = closed (arms down, feet together), 0 = open
        const hip = dist(lm[I.lHip], lm[I.rHip]) || 0.1;
        const feet = dist(lm[I.lAn], lm[I.rAn]) / hip;
        const armsUp = (lm[I.lWr].y < lm[I.lSh].y) + (lm[I.rWr].y < lm[I.rSh].y);
        return armsUp === 2 && feet > 1.6 ? 0 : armsUp === 0 && feet < 1.3 ? 180 : 90;
      },
      top: 150, bottom: 30, partial: 100, need: [I.lSh, I.lWr, I.lAn, I.rAn], shallow: null },
  };

  const SUPPORTED = Object.keys(MODES);

  function createCounter(mode, target = 10) {
    const m = MODES[mode];
    if (!m) throw new Error(`No spotter for ${mode}`);
    let phase = "up", count = 0, low = 999, repStart = 0, visible = true, hidden = 0, lastCue = -1e9, sinceCue = 0;
    const cueGap = 3500;

    function cue(key, t, out) {
      if (!key || t - lastCue < cueGap) return;
      lastCue = t; sinceCue = 0; out.push({ type: "cue", key });
    }

    // lm: 33 landmarks; t: time in ms
    function step(lm, t) {
      const out = [];
      const seen = lm && vis(lm, m.need) > 0.5;
      if (!seen) {
        hidden += 1;
        if (visible && hidden > 15) { visible = false; out.push({ type: "status", visible: false }); cue("step_back", t, out); }
        return out;
      }
      hidden = 0;
      if (!visible) { visible = true; out.push({ type: "status", visible: true }); }
      const v = m.metric(lm);
      if (phase === "up") {
        if (v < m.partial) { phase = "moving"; low = v; repStart = t; }
      } else {
        low = Math.min(low, v);
        if (low < m.bottom && phase !== "down") phase = "down";
        if (m.check) cue(m.check(lm, phase), t, out);
        if (v > m.top) {   // back to the top: was it a full rep?
          if (phase === "down") {
            count += 1; sinceCue += 1;
            out.push({ type: "rep", count });
            if (t - repStart < 900) cue("slow_down", t, out);
            else if (count === target - 1 && target > 2) { lastCue = -1e9; cue("last_one", t, out); }
            else if (count === Math.ceil(target / 2) && target >= 6) { lastCue = -1e9; cue("halfway", t, out); }
            else if (sinceCue >= 3) cue("good", t, out);
            if (count >= target) { lastCue = -1e9; cue("done", t, out); }
          } else if (m.shallow) {
            cue(m.shallow, t, out);
          }
          phase = "up"; low = 999;
        }
      }
      return out;
    }
    return { step, get count() { return count; } };
  }

  const api = { createCounter, SUPPORTED, MODES, angle, I };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AkhadaSpotterCore = api;
})(typeof window !== "undefined" ? window : globalThis);
