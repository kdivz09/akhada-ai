// AI Spotter: the phone camera counts your reps and checks your form.
//
// Pose detection (MediaPipe Pose Landmarker) runs entirely in the browser, so
// the video never leaves the device. The rep logic lives in spotter-core.js.
// Form cues are spoken in the coach's voice and the user's language: Mayura
// translates them and Bulbul voices them once per coach and language
// (/api/cues), then they are cached.

(() => {
  const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0";
  const MODEL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
  const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
    [23, 25], [25, 27], [24, 26], [26, 28]];

  let landmarker = null, stream = null, raf = 0, counter = null, onDone = null, finished = false;
  let falls = null, fallTimer = 0, alarm = null, watchOnly = false;
  const cueCache = new Map();
  const cueAudio = new Audio();
  let cues = null;
  const $ = (id) => document.getElementById(id);

  let landmarkerPromise = null;
  function loadLandmarker() {
    landmarkerPromise ||= createLandmarker().catch((e) => { landmarkerPromise = null; throw e; });
    return landmarkerPromise;
  }

  async function createLandmarker() {
    if (landmarker) return landmarker;
    const { FilesetResolver, PoseLandmarker } = await import(`${MP}/vision_bundle.mjs`);
    const files = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numPoses: 1,
    });
    try { landmarker = await make("GPU"); } catch { landmarker = await make("CPU"); }
    return landmarker;
  }

  async function loadCues() {
    const c = currentCoach();
    const key = `${c.custom ? c.id + c.speaker + c.pace : c.key}|${state.language}`;
    if (!cueCache.has(key)) {
      const d = await api("/api/cues", {
        language: state.language, coach: c.custom ? "dadi" : c.key,
        custom_coach: c.custom ? coachPayload(c) : null,
      });
      cueCache.set(key, d.cues);
    }
    return cueCache.get(key);
  }

  function say(key) {
    const cue = cues?.[key];
    $("sp-msg").textContent = cue?.text || key.replace("_", " ");
    $("sp-msg").classList.add("flash");
    setTimeout(() => $("sp-msg").classList.remove("flash"), 600);
    if (cue && (cueAudio.paused || key === "done")) {
      cueAudio.src = `data:audio/wav;base64,${cue.audio_wav_base64}`;
      cueAudio.play().catch(() => {});
    }
  }

  function draw(lm) {
    const cv = $("sp-canvas"), v = $("sp-video");
    if (cv.width !== v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; }
    const g = cv.getContext("2d");
    g.clearRect(0, 0, cv.width, cv.height);
    if (!lm) return;
    g.lineWidth = 6; g.lineCap = "round"; g.strokeStyle = window.themeColor("--primary"); g.fillStyle = "#fff";  // white joints over the camera image
    for (const [a, b] of BONES) {
      if (lm[a].visibility < 0.4 || lm[b].visibility < 0.4) continue;
      g.beginPath(); g.moveTo(lm[a].x * cv.width, lm[a].y * cv.height); g.lineTo(lm[b].x * cv.width, lm[b].y * cv.height); g.stroke();
    }
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
      if (lm[i].visibility < 0.4) continue;
      g.beginPath(); g.arc(lm[i].x * cv.width, lm[i].y * cv.height, 6, 0, 7); g.fill();
    }
  }

  let lastVideoTime = -1;
  function loop() {
    const v = $("sp-video");
    if (landmarker && v.readyState >= 2 && v.currentTime !== lastVideoTime) {
      lastVideoTime = v.currentTime;
      const now = performance.now();
      const lm = landmarker.detectForVideo(v, now).landmarks?.[0];
      draw(lm);
      for (const e of falls.step(lm, now)) {
        if (e.type === "fall") fallAlert();
        else if (e.type === "recovered") fallClear(true);
      }
      if (watchOnly) { if (!lm && falls.state === "watch") $("sp-msg").textContent = "Fall watch is on. Keep your whole body in view."; }
      else for (const e of counter.step(lm, now)) {
        if (e.type === "rep") { $("sp-count").textContent = e.count; beep(1200, 70); }
        else if (e.type === "status") $("sp-msg").textContent = e.visible ? "I can see you. Go!" : "Step back so I can see your whole body";
        else if (e.type === "cue") {
          say(e.key);
          if (e.key === "done" && !finished) { finished = true; setTimeout(() => finish(true), 2600); }
        }
      }
    }
    raf = requestAnimationFrame(loop);
  }

  // ---------- fall alert ----------
  // Ask first (voice + big buttons), count down, then sound an alarm and offer
  // one-tap call / WhatsApp to the emergency contact. A web page can't place a
  // call by itself, so the alarm is loud enough for people nearby to hear.
  function fallAlert() {
    if (!$("fall-alert").classList.contains("hidden")) return;
    $("fall-alert").classList.remove("hidden", "urgent");
    $("fall-contact").classList.add("hidden");
    $("fall-title").textContent = "Are you okay?";
    $("fall-text").textContent = "It looks like you fell. Tap \u201cI'm okay\u201d or stand up.";
    say("fall_check");
    navigator.vibrate?.([400, 200, 400]);
    let left = 20;
    $("fall-count").textContent = left;
    clearInterval(fallTimer);
    fallTimer = setInterval(() => {
      left -= 1; $("fall-count").textContent = left;
      if (left <= 0) getHelp();
    }, 1000);
  }
  function getHelp() {
    clearInterval(fallTimer);
    $("fall-alert").classList.add("urgent");
    $("fall-title").textContent = "Getting help";
    $("fall-text").textContent = "Alarm on. Call your emergency contact, or ask someone nearby. In India, dial 112.";
    $("fall-count").textContent = "SOS";
    say("fall_help");
    startAlarm();
    const p = state.profile, phone = (p.ecPhone || "").replace(/[^\d+]/g, "");
    const who = p.ecName?.trim() || "your emergency contact";
    const msg = encodeURIComponent(`Akhada AI alert: ${p.name || "I"} may have fallen while exercising and didn't respond. Please check on them now.`);
    $("fall-contact").innerHTML = phone
      ? `<a class="go" href="tel:${phone}">Call ${esc(who)}</a><a class="ghost" href="https://wa.me/${phone.replace("+", "")}?text=${msg}" target="_blank" rel="noopener">WhatsApp ${esc(who)}</a><a class="ghost" href="tel:112">Call 112</a>`
      : `<a class="go" href="tel:112">Call 112</a><p class="note">Add an emergency contact in your profile so this can call them in one tap.</p>`;
    $("fall-contact").classList.remove("hidden");
  }
  function startAlarm() {
    if (alarm) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; g.gain.value = 0.25; o.connect(g).connect(ctx.destination); o.start();
      const iv = setInterval(() => { o.frequency.value = o.frequency.value > 900 ? 700 : 1100; }, 400);
      alarm = { stop() { clearInterval(iv); o.stop(); ctx.close(); } };
    } catch { /* no audio: the screen still shows the alert */ }
  }
  function fallClear(gotUp) {
    clearInterval(fallTimer);
    alarm?.stop(); alarm = null;
    if ($("fall-alert").classList.contains("hidden")) return;
    $("fall-alert").classList.add("hidden");
    falls?.reset();
    say("fall_ok");
    $("sp-msg").textContent = gotUp ? "You're up. Take a moment before you carry on." : "Okay. Take it easy.";
  }

  async function open({ exercise, reps, done, watchOnly: watch = false }) {
    watchOnly = watch;
    falls = AkhadaSpotterCore.createFallDetector();
    onDone = done || null; finished = false; cues = null; lastVideoTime = -1;
    if (watchOnly) {
      counter = null;
      $("sp-name").textContent = "Fall watch";
      $("sp-count").textContent = "On";
      $("sp-target").textContent = "";
    } else {
    const mode = AkhadaDemos.pick(exercise, "exercise");
    if (!AkhadaSpotterCore.SUPPORTED.includes(mode)) throw new Error("The AI Spotter can't track this move yet.");
    const target = Math.min(Math.max(parseInt(reps, 10) || 10, 1), 50);
    counter = AkhadaSpotterCore.createCounter(mode, target);
    $("sp-name").textContent = `${exercise} · ${AkhadaDemos.MOVES[mode].label}`;
    $("sp-count").textContent = "0";
    $("sp-target").textContent = `/ ${target}`;
    }
    $("spotter").classList.toggle("watch", watchOnly);
    $("sp-msg").textContent = "Starting your camera…";
    $("spotter").classList.remove("hidden");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: 640, height: 480 }, audio: false });
      $("sp-video").srcObject = stream;
      await $("sp-video").play();
      $("sp-msg").textContent = "Loading the AI Spotter (about 14 MB the first time, then instant)…";
      loadCues().then((c) => { cues = c; }).catch(() => {});   // voice cues arrive when ready
      await loadLandmarker();
      $("sp-msg").textContent = watchOnly ? "Fall watch is on. Keep your whole body in view." : "Stand side-on, whole body in view. Go!";
      raf = requestAnimationFrame(loop);
    } catch (err) {
      close();
      throw new Error(err.name === "NotAllowedError" ? "Allow camera access to use the AI Spotter." : `AI Spotter: ${err.message}`);
    }
  }

  function close() {
    fallClear(false);
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    cueAudio.pause();
    $("spotter").classList.add("hidden");
  }

  function finish(completed) {
    const cb = onDone; close();
    if (completed && cb && counter) cb(counter.count);
  }

  function supports(exercise) {
    return AkhadaSpotterCore.SUPPORTED.includes(AkhadaDemos.pick(exercise, "exercise"));
  }

  // Start the big downloads early (about 14 MB of pose model, cached by the browser afterwards).
  function preload() {
    loadLandmarker().catch(() => {});
    loadCues().catch(() => {});
  }

  $("fall-ok").onclick = () => fallClear(false);
  $("fall-help").onclick = getHelp;

  window.AkhadaSpotter = { open, close, finish, supports, preload, _fallAlert: () => fallAlert() };
})();
