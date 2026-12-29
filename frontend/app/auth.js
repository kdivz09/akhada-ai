// Sign in / sign up, and syncing the app's saved data to the account.
// Starts the app (window.startApp from app.js) once it knows who is here.
// Without an account ("just look around") data stays in this browser only.

(() => {
  const $ = (id) => document.getElementById(id);
  const GUEST_KEY = "akhada:guest";
  const Auth = { user: null };
  window.AkhadaAuth = Auth;

  // Same rules as the server (backend/akhada/accounts.py), shown live as a checklist.
  const RULES = [
    ["At least 8 characters", (p) => p.length >= 8],
    ["A lowercase letter", (p) => /[a-z]/.test(p)],
    ["An uppercase letter", (p) => /[A-Z]/.test(p)],
    ["A number", (p) => /\d/.test(p)],
    ["A symbol, like ! @ # or -", (p) => /[^A-Za-z0-9]/.test(p)],
    ["Not your username", (p, u) => !(u.length >= 3 && p.toLowerCase().includes(u.toLowerCase()))],
  ];

  let mode = "login";

  // ---------- sync: the account keeps a copy of the app state ----------
  // Own-voice recordings never leave the browser, so they're stripped before upload.
  function forServer(st) {
    const copy = JSON.parse(JSON.stringify(st));
    copy.customCoaches = (copy.customCoaches || []).map(({ voiceClip, ...c }) => c);
    delete copy.air;   // derived from location: keep on this device only
    return copy;
  }
  function keepLocalClips(server, local) {
    const clips = new Map((local.customCoaches || []).filter((c) => c.voiceClip).map((c) => [c.id, c]));
    server.customCoaches = (server.customCoaches || []).map((c) =>
      clips.has(c.id) ? { ...c, voiceClip: clips.get(c.id).voiceClip, voiceClipMime: clips.get(c.id).voiceClipMime } : c);
    return server;
  }

  let syncTimer = 0;
  function queueSync() {
    if (!Auth.user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try {
        await fetch("/api/me/state", { method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ state: forServer(state) }) });
      } catch { /* offline: the next save tries again */ }
    }, 1200);
  }

  async function loadAccountState() {
    const r = await fetch("/api/me/state");
    if (!r.ok) return;
    const { state: server } = await r.json();
    const local = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    if (server) {
      localStorage.setItem(STORE_KEY, JSON.stringify(keepLocalClips(server, local)));
    } else if (local && Object.keys(local).length) {
      // First sign-in on this device: keep what the user already did as a guest.
      await fetch("/api/me/state", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: forServer(local) }) });
    }
    state = load();   // app.js's global
  }

  // ---------- account menu ----------
  function paintAccount() {
    $("acct").innerHTML = Auth.user ? esc(Auth.user[0].toUpperCase()) : ic("user");
    $("acct").classList.toggle("signed", !!Auth.user);
    $("acct-name").textContent = Auth.user ? `Signed in as ${Auth.user}` : "Guest: saved in this browser only";
    $("acct-logout").classList.toggle("hidden", !Auth.user);
    $("acct-login").classList.toggle("hidden", !!Auth.user);
  }
  $("acct").onclick = (e) => { e.stopPropagation(); $("acct-menu").classList.toggle("hidden"); };
  document.addEventListener("click", (e) => { if (!e.target.closest("#acct-menu")) $("acct-menu").classList.add("hidden"); });
  $("acct-tour").onclick = () => { $("acct-menu").classList.add("hidden"); window.AkhadaTour?.start(); };
  $("acct-login").onclick = () => { localStorage.removeItem(GUEST_KEY); location.reload(); };
  $("acct-logout").onclick = async () => {
    clearTimeout(syncTimer);
    await fetch("/api/me/state", { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state: forServer(state) }) }).catch(() => {});
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem(STORE_KEY);   // the next person on this device starts clean
    localStorage.removeItem(GUEST_KEY);
    location.hash = ""; location.reload();
  };

  // ---------- sign in screen ----------
  function setMode(m) {
    mode = m;
    document.querySelectorAll("#auth-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === m));
    const reg = m === "register";
    $("au-go").textContent = reg ? "Create my account ▶" : "Log in ▶";
    $("au-pass").autocomplete = reg ? "new-password" : "current-password";
    $("au-pass2-wrap").classList.toggle("hidden", !reg);
    $("au-rules").classList.toggle("hidden", !reg);
    $("au-user-hint").textContent = reg ? "3 to 20 letters, numbers, _ or ." : "";
    $("au-user-hint").className = "au-hint";
    $("au-error").classList.add("hidden");
    paintRules();
    if (reg && $("au-user").value) checkName();
  }
  $("auth-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setMode(b.dataset.v); });

  // entry screen: Watch Demo (the main way in), Log in, Sign up, or just look around
  function showForms(m) {
    $("auth-entry").classList.add("hidden");
    $("auth-forms").classList.remove("hidden");
    setMode(m);
    $("au-user").focus();
  }
  function showEntry(focus = true) {
    $("auth-forms").classList.add("hidden");
    $("auth-entry").classList.remove("hidden");
    if (focus) $("au-demo").focus();
  }
  $("au-to-login").onclick = () => showForms("login");
  $("au-to-register").onclick = () => showForms("register");
  $("au-back").onclick = () => showEntry();
  // Watch Demo: pick a language first, then the walkthrough plays in it
  const LANG_EN = { "hi-IN": "Hindi", "en-IN": "English", "ta-IN": "Tamil", "bn-IN": "Bengali", "mr-IN": "Marathi",
    "te-IN": "Telugu", "gu-IN": "Gujarati", "kn-IN": "Kannada", "ml-IN": "Malayalam", "pa-IN": "Punjabi", "od-IN": "Odia" };
  function showLanguages() {
    const current = (typeof state !== "undefined" && state.language) || "hi-IN";
    $("au-lang-grid").innerHTML = Object.keys(LANG_EN).map((code) =>
      `<button type="button" class="lang-pick${code === current ? " on" : ""}" data-lang="${code}" lang="${code.slice(0, 2)}">
        <b>${esc(LANGUAGE_LABELS[code] || code)}</b><small>${LANG_EN[code]}</small></button>`).join("");
    $("auth-entry").classList.add("hidden");
    $("auth-lang").classList.remove("hidden");
    $("au-lang-grid").querySelector(".on")?.focus();
  }
  function startDemo(language) {
    if (window.AkhadaDemo) return window.AkhadaDemo.start({ language });
    // until the walkthrough is built: look around in that language with the tour
    state.language = language; save();
    $("au-guest").click();
    setTimeout(() => { $("language").value = language; window.AkhadaTour?.start(); }, 600);
  }
  $("au-demo").onclick = showLanguages;
  $("au-lang-back").onclick = () => { $("auth-lang").classList.add("hidden"); showEntry(); };
  $("au-lang-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang]");
    if (!b) return;
    $("auth-lang").classList.add("hidden");
    startDemo(b.dataset.lang);
  });

  function paintRules() {
    const p = $("au-pass").value, u = $("au-user").value.trim();
    $("au-rules").innerHTML = RULES.map(([t, ok]) => `<li class="${ok(p, u) ? "ok" : ""}">${ok(p, u) ? "✓" : "○"} ${t}</li>`).join("") +
      (mode === "register" && $("au-pass2").value
        ? `<li class="${$("au-pass2").value === p ? "ok" : "bad"}">${$("au-pass2").value === p ? "✓ Passwords match" : "✗ Passwords don't match"}</li>` : "");
  }
  $("au-pass").addEventListener("input", paintRules);
  $("au-pass2").addEventListener("input", paintRules);
  $("au-eye").onclick = () => {
    const show = $("au-pass").type === "password";
    $("au-pass").type = $("au-pass2").type = show ? "text" : "password";
    $("au-eye").innerHTML = ic(show ? "eyeoff" : "eye");
    $("au-eye").setAttribute("aria-label", show ? "Hide password" : "Show password");
  };

  let nameTimer = 0;
  function checkName() {
    clearTimeout(nameTimer);
    const u = $("au-user").value.trim();
    if (mode !== "register" || !u) return;
    nameTimer = setTimeout(async () => {
      const d = await fetch(`/api/auth/check?username=${encodeURIComponent(u)}`).then((r) => r.json()).catch(() => null);
      if (!d || $("au-user").value.trim() !== u) return;
      $("au-user-hint").textContent = d.reason;
      $("au-user-hint").className = `au-hint ${d.ok ? "ok" : "bad"}`;
    }, 350);
  }
  $("au-user").addEventListener("input", () => { checkName(); paintRules(); });

  $("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const username = $("au-user").value.trim(), password = $("au-pass").value;
    const err = (m) => { $("au-error").textContent = m; $("au-error").classList.remove("hidden"); };
    if (!username || !password) return err("Enter a username and password.");
    if (mode === "register") {
      const missing = RULES.filter(([, ok]) => !ok(password, username)).map(([t]) => t.toLowerCase());
      if (missing.length) return err(`Password needs: ${missing.join(", ")}.`);
      if (password !== $("au-pass2").value) return err("The two passwords don't match.");
    }
    $("au-go").disabled = true;
    try {
      const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return err(d.detail || "Something went wrong. Try again.");
      Auth.user = d.username;
      localStorage.removeItem(GUEST_KEY);
      await loadAccountState();
      if (d.new && !state.profile.name) { state.profile.name = username; save(); }
      $("auth").classList.add("hidden");
      await enter(d.new);
    } catch { err("Can't reach the server. Check your internet and try again."); }
    finally { $("au-go").disabled = false; }
  });

  $("au-guest").onclick = async () => {
    localStorage.setItem(GUEST_KEY, "1");
    $("auth").classList.add("hidden");
    await enter(false);
  };

  // ---------- boot ----------
  async function enter(isNew) {
    document.body.classList.remove("auth-open");
    paintAccount();
    window.onSaved = queueSync;
    document.querySelectorAll(".report-box").forEach((b) => window.renderReportBox?.(b));   // account's health rules
    window.__akhadaStarted = true;
    await window.startApp();
    if (isNew || (Auth.user && !state.tourDone)) setTimeout(() => window.AkhadaTour?.start(), 500);
  }

  async function boot() {
    window.AkhadaHome?.dumbbell($("auth-db"));
    const voiceOnly = new URLSearchParams(location.search).has("voice");   // a parent's phone: no sign-in step
    let me = null;
    try {
      const r = await fetch("/api/auth/me");
      if (r.ok) me = await r.json();
    } catch { /* offline: carry on as guest */ }
    if (me) {
      Auth.user = me.username;
      await loadAccountState().catch(() => {});
      return enter(false);
    }
    if (voiceOnly || localStorage.getItem(GUEST_KEY)) return enter(false);
    document.body.classList.add("auth-open");
    $("auth").classList.remove("hidden");
    setMode("login");
    showEntry(false);
  }

  // ---------- install as an app ----------
  let installEvt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("acct-install").classList.remove("hidden"); });
  $("acct-install").onclick = async () => {
    $("acct-menu").classList.add("hidden");
    if (!installEvt) return;
    installEvt.prompt(); await installEvt.userChoice.catch(() => {});
    installEvt = null; $("acct-install").classList.add("hidden");
  };
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }

  boot();
})();
