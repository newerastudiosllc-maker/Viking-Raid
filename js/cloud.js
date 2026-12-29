/* ============================================================
   VIKING RAID — cloud.js
   Optional cloud save sync with Firebase (anonymous auth + Firestore).
   Offline-first: nothing loads until the player links a sync code.
   After linking, the game checks for a newer cloud save at boot.
   The game stays fully playable without it.

   Safety model:
   - A sync code is stored on this device ONLY after the player
     confirms a download or a successful upload.
   - If the cloud copy is newer than the local save, auto-upload is
     blocked until the player downloads it or uploads on purpose.
   - Erase All Progress clears the local link (the cloud copy stays).

   Setup (one time):
     1. Create a Firebase project + Firestore database.
     2. Enable Anonymous sign-in (Authentication -> Sign-in method).
     3. Copy js/cloud-config.example.js to js/cloud-config.js and fill
        in the web app config from Firebase Project settings.
     4. Firestore rules: allow read/write on /saves/{id} for signed-in users.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Cloud = (global.Cloud = {});
  const CODE_KEY = "vikingraid.cloud.code";
  const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O or 1/I

  let mods = null;
  let auth = null;
  let db = null;
  let loading = null;
  let lastAutoSave = 0;
  let configTried = false;

  Cloud.remoteNewer = false;
  Cloud.checkingNewer = false;

  function lsGet(key) {
    try { return global.localStorage.getItem(key) || ""; } catch (e) { return ""; }
  }
  function lsSet(key, val) {
    try {
      if (val) global.localStorage.setItem(key, val);
      else global.localStorage.removeItem(key);
    } catch (e) {}
  }

  Cloud.normalizeCode = function (code) {
    const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
    return clean.replace(/(.{4})/g, "$1-").replace(/-$/, "");
  };
  function validCode(c) {
    return !!c && c.replace(/-/g, "").length >= 8;
  }

  Cloud.generateCode = function () {
    const bytes = new Uint8Array(16);
    let filled = false;
    try {
      if (global.crypto && typeof global.crypto.getRandomValues === "function") {
        global.crypto.getRandomValues(bytes);
        filled = true;
      }
    } catch (e) {}
    if (!filled) {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let out = "";
    for (let i = 0; i < bytes.length; i++) out += ALPHABET[bytes[i] & 31]; // 256 is a multiple of 32
    return Cloud.normalizeCode(out);
  };

  Cloud.getCode = function () { return Cloud.normalizeCode(lsGet(CODE_KEY)); };
  Cloud.setCode = function (code) {
    const c = Cloud.normalizeCode(code);
    lsSet(CODE_KEY, c);
    Cloud.remoteNewer = false;
    return c;
  };
  Cloud.clearCode = function () { lsSet(CODE_KEY, ""); Cloud.remoteNewer = false; };
  Cloud.isLinked = function () { return !!Cloud.getCode(); };

  // Paid boost safety: keep the later Odin's Favor end time between the
  // local save and a cloud copy. Used before uploads so one device cannot
  // cut short time bought on another device.
  Cloud.mergeBoostTime = function (state, remote) {
    if (!state || typeof State === "undefined" || !State.keepBoost) return state;
    const until = remote && typeof State.boostUntil === "function" ? State.boostUntil(remote) : 0;
    if (until > 0) State.keepBoost(state, until);
    return state;
  };

  function config() {
    const cfg = global.VR_CLOUD_CONFIG;
    if (!cfg || !cfg.apiKey || !cfg.projectId || !cfg.appId) return null;
    return cfg;
  }
  Cloud.configured = function () { return !!config(); };
  Cloud.ensureConfig = async function () {
    await loadConfigScript();
    return Cloud.configured();
  };

  function loadConfigScript() {
    return new Promise(function (resolve) {
      if (config() || configTried) { resolve(); return; }
      if (typeof document === "undefined") { resolve(); return; }
      configTried = true;
      const s = document.createElement("script");
      s.src = "js/cloud-config.js";
      s.onload = function () { resolve(); };
      s.onerror = function () { resolve(); };
      document.head.appendChild(s);
    });
  }

  async function ensure() {
    if (mods) return mods;
    if (loading) return loading;
    loading = (async function () {
      await loadConfigScript();
      const cfg = config();
      if (!cfg) throw new Error("cloud-not-configured");
      const [appMod, authMod, fsMod] = await Promise.all([
        import(SDK + "firebase-app.js"),
        import(SDK + "firebase-auth.js"),
        import(SDK + "firebase-firestore.js"),
      ]);
      const app = appMod.initializeApp(cfg);
      auth = authMod.getAuth(app);
      try {
        if (!auth.currentUser) await authMod.signInAnonymously(auth);
      } catch (e) {
        throw new Error("cloud-auth-failed");
      }
      db = fsMod.getFirestore(app);
      mods = { fs: fsMod };
      return mods;
    })();
    try {
      return await loading;
    } catch (e) {
      loading = null;
      throw e;
    }
  }

  // Stable 128-bit-ish document ID derived from the sync code. Pure JS so
  // every device (including old WebViews without crypto.subtle) maps the
  // same code to the same Firestore document.
  function docId(code) {
    const text = "vikingraid-cloud:" + Cloud.normalizeCode(code);
    let out = "";
    for (let seed = 0; seed < 4; seed++) {
      let h = (2166136261 ^ Math.imul(seed + 1, 0x9e3779b1)) >>> 0;
      for (let i = 0; i < text.length; i++) {
        h ^= (text.charCodeAt(i) + seed * 31) & 0xff;
        h = Math.imul(h, 16777619) >>> 0;
      }
      out += h.toString(16).padStart(8, "0");
    }
    return out;
  }
  Cloud._docId = docId;

  async function fetchSave(code) {
    const m = await ensure();
    const id = docId(code);
    const ref = m.fs.doc(db, "saves", id);
    const snap = await m.fs.getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    let parsed;
    try {
      parsed = typeof data.state === "string" ? JSON.parse(data.state) : data.state;
    } catch (e) {
      throw new Error("cloud-save-damaged");
    }
    if (!parsed) throw new Error("cloud-save-damaged");
    const state = State.heal(parsed);
    let updatedAt = 0;
    const u = data.updatedAt;
    if (u && typeof u.toMillis === "function") updatedAt = u.toMillis();
    else if (typeof u === "number") updatedAt = u;
    return { state: state, updatedAt: updatedAt, code: Cloud.normalizeCode(code) };
  }

  // Read-only lookup. Does NOT change the linked code on this device.
  Cloud.load = async function (code) {
    const c = Cloud.normalizeCode(code || Cloud.getCode());
    if (!c) throw new Error("no-code");
    if (!validCode(c)) throw new Error("bad-code");
    return fetchSave(c);
  };

  // Upload the given state under the given code. Does NOT change the
  // linked code by itself — the UI links only after the upload succeeds.
  Cloud.save = async function (state, code) {
    if (!state) throw new Error("no-state");
    const c = Cloud.normalizeCode(code || Cloud.getCode());
    if (!c) throw new Error("no-code");
    if (!validCode(c)) throw new Error("bad-code");
    const m = await ensure();
    const id = docId(c);
    const ref = m.fs.doc(db, "saves", id);
    // Read the cloud copy first and keep a later paid boost end time.
    try {
      const snap = await m.fs.getDoc(ref);
      if (snap && snap.exists()) {
        const data = snap.data() || {};
        let remote = null;
        try { remote = typeof data.state === "string" ? JSON.parse(data.state) : data.state; } catch (e) { remote = null; }
        Cloud.mergeBoostTime(state, remote);
      }
    } catch (e) { /* read failed: save the local state as it is */ }
    await m.fs.setDoc(ref, {
      state: JSON.stringify(state),
      updatedAt: m.fs.serverTimestamp(),
      version: CONFIG.VERSION || "1.0.0",
    });
    lastAutoSave = Date.now();
    Cloud.remoteNewer = false;
    return c;
  };

  // Read-only lookup for linking. If a cloud save exists, return it.
  // If not, return found:false; the UI asks before creating a new one.
  Cloud.connect = async function (code) {
    const c = Cloud.normalizeCode(code);
    if (!validCode(c)) throw new Error("bad-code");
    const remote = await fetchSave(c);
    if (remote) return { found: true, code: c, state: remote.state, updatedAt: remote.updatedAt };
    return { found: false, code: c };
  };

  // Compare the cloud copy with the local last-saved time. Marks
  // remoteNewer so auto-upload cannot overwrite a newer cloud save.
  Cloud.checkNewer = async function (state) {
    if (!Cloud.isLinked() || !state) return null;
    Cloud.checkingNewer = true;
    try {
      if (!Cloud.configured()) await Cloud.ensureConfig();
      if (!Cloud.configured()) return null;
      const remote = await Cloud.load(Cloud.getCode());
      if (!remote) { Cloud.remoteNewer = false; return null; }
      const local = (state.meta && state.meta.lastSaved) || 0;
      if (remote.updatedAt > local + 2000) {
        Cloud.remoteNewer = true;
        return remote;
      }
      Cloud.remoteNewer = false;
      return null;
    } catch (e) { return null; }
    finally { Cloud.checkingNewer = false; }
  };

  // Background auto-upload, throttled. Never runs during the Weekly Challenge,
  // and never overwrites a newer remote save.
  Cloud.autosave = function (state) {
    if (!state || (global.G && G.challengeActive)) return;
    if (!Cloud.isLinked() || !Cloud.configured() || Cloud.remoteNewer || Cloud.checkingNewer) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    if (Date.now() - lastAutoSave < CONFIG.CLOUD_AUTOSAVE_MS) return;
    lastAutoSave = Date.now();
    Cloud.save(state).catch(function () {});
  };
})(typeof window !== "undefined" ? window : this);
