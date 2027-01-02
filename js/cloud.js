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
     4. Firestore rules: allow read/write on /saves/{id} and /invites/{id},
        public profiles on /profiles/{uid}, and shared /guilds/{docId}
        docs for signed-in users (see README).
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

  // Invite safety: keep the invite code, the entered friend code and the
  // paid friend list between the local save and a cloud copy, so a sync
  // never loses a claimed invite or pays the same friend twice.
  Cloud.mergeInvite = function (state, remote) {
    if (!state || typeof State === "undefined" || !State.mergeInvite) return state;
    State.mergeInvite(state, remote);
    return state;
  };

  // Keep claimed Hall collection rewards and the newer boss battle card on
  // upload, so one device cannot pay the same collection reward twice.
  Cloud.mergeCollection = function (state, remote) {
    if (!state || typeof State === "undefined" || !State.mergeCollection) return state;
    State.mergeCollection(state, remote);
    return state;
  };

  function config() {
    const cfg = global.VR_CLOUD_CONFIG;
    if (!cfg || !cfg.apiKey || !cfg.projectId || !cfg.appId) return null;
    return cfg;
  }
  Cloud.configured = function () { return !!config(); };
  // Signed-in anonymous user ID after the SDK is ready (used by tests/tools).
  Cloud.currentUid = async function () {
    const m = await ensure();
    return m.uid;
  };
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
      // Tests (and local emulator runs) can supply the SDK modules and an
      // emulator block in the config: emulator: { host, firestorePort, authPort }.
      const sdk = global.VR_CLOUD_SDK;
      const [appMod, authMod, fsMod] = sdk
        ? [sdk.app, sdk.auth, sdk.firestore]
        : await Promise.all([
          import(SDK + "firebase-app.js"),
          import(SDK + "firebase-auth.js"),
          import(SDK + "firebase-firestore.js"),
        ]);
      const em = (cfg.emulator && typeof cfg.emulator === "object") ? cfg.emulator : null;
      const app = appMod.initializeApp(cfg);
      auth = authMod.getAuth(app);
      if (em && em.host && em.authPort && typeof authMod.connectAuthEmulator === "function") {
        try { authMod.connectAuthEmulator(auth, "http://" + em.host + ":" + em.authPort, { disableWarnings: true }); } catch (e) {}
      }
      try {
        if (!auth.currentUser) await authMod.signInAnonymously(auth);
      } catch (e) {
        throw new Error("cloud-auth-failed");
      }
      db = fsMod.getFirestore(app);
      if (em && em.host && em.firestorePort && typeof fsMod.connectFirestoreEmulator === "function") {
        try { fsMod.connectFirestoreEmulator(db, em.host, em.firestorePort); } catch (e) {}
      }
      mods = { fs: fsMod, uid: (auth.currentUser && auth.currentUser.uid) || "" };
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
  // Hash the whole namespaced text. Do not run it through normalizeCode:
  // that strips the namespace and keeps only the first 16 letters, which
  // made every invite code (and every guild code) share one document.
  function hashText(text) {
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
  function docId(code) {
    return hashText("vikingraid-cloud:" + Cloud.normalizeCode(code));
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
        Cloud.mergeInvite(state, remote);
        Cloud.mergeCollection(state, remote);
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

  // --- Invite a friend (Firestore /invites/{id}) ----------------------
  // A separate document keeps the inviter's sync code secret. The invitee
  // writes its anonymous ID under entries.<uid>; the inviter's device reads
  // the entries, marks them claimed, then pays the reward locally.
  Cloud._inviteDocId = function (code) {
    return hashText("vikingraid-invite:" + Cloud.normalizeCode(code));
  };
  Cloud.sendInvite = async function (code) {
    const c = Cloud.normalizeCode(code);
    if (!validCode(c)) throw new Error("bad-code");
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    // One invite code per anonymous Firebase ID. The /invitePlayers/{uid}
    // document is created once, so a cleared save on the same device is
    // blocked here too (the Firestore rule allows create only).
    const usedRef = m.fs.doc(db, "invitePlayers", uid);
    const usedSnap = await m.fs.getDoc(usedRef);
    if (usedSnap && usedSnap.exists()) throw new Error("invite-used");
    const ref = m.fs.doc(db, "invites", Cloud._inviteDocId(c));
    const patch = {};
    patch[uid] = m.fs.serverTimestamp();
    await m.fs.setDoc(ref, { entries: patch }, { merge: true });
    await m.fs.setDoc(usedRef, { code: c, at: m.fs.serverTimestamp() });
    return uid;
  };
  // Atomically pick and mark new friends as paid, then return their IDs.
  // A Firestore transaction retries on conflict, so two devices on the same
  // inviter save cannot both get paid for the same friend. The reward is
  // paid locally only after this commit succeeds.
  Cloud.claimInvites = async function (code, skipIds, max) {
    const c = Cloud.normalizeCode(code);
    if (!validCode(c)) throw new Error("bad-code");
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    const ref = m.fs.doc(db, "invites", Cloud._inviteDocId(c));
    const skip = Array.isArray(skipIds) ? skipIds : [];
    const cap = Math.max(0, Math.floor(Number(max) || 0));
    const picked = await m.fs.runTransaction(db, async function (tx) {
      const snap = await tx.get(ref);
      const data = (snap && snap.exists()) ? (snap.data() || {}) : {};
      const entries = (data.entries && typeof data.entries === "object") ? Object.keys(data.entries) : [];
      const claimed = (data.claimed && typeof data.claimed === "object") ? data.claimed : {};
      const already = Object.keys(claimed).filter(function (k) { return claimed[k]; }).length;
      const room = Math.max(0, cap - already);
      const pick = entries.filter(function (id) { return !claimed[id] && skip.indexOf(id) < 0; }).slice(0, room);
      if (pick.length) {
        const patch = {};
        pick.forEach(function (id) { patch[id] = true; });
        const update = { claimed: patch };
        // The inviter may claim before it has published a profile: set the
        // owner once in the same write when the invite document has none yet.
        if (!data.owner) update.owner = uid;
        tx.set(ref, update, { merge: true });
      }
      return pick;
    });
    return Array.isArray(picked) ? picked : [];
  };

  // --- Friends list (Firestore /profiles/{uid} + invite docs) ----------
  // A display name from the anonymous ID only. No email or real name.
  Cloud._raiderName = function (uid) {
    const id = String(uid || "").replace(/[^A-Za-z0-9]/g, "");
    return "Raider " + (id.slice(-4).toUpperCase() || "????");
  };
  // Publish this device's public profile and invite owner link, then read
  // the friends it is linked to: invitees of its own code (entries) and the
  // owner of the friend code it entered. Returns [{ uid, name, region, level, at }].
  Cloud.syncFriends = async function (state) {
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    const ownCode = (state && state.invite && state.invite.code) ? Cloud.normalizeCode(state.invite.code) : "";
    const friendCode = (state && state.invite && state.invite.invitedBy) ? Cloud.normalizeCode(state.invite.invitedBy) : "";
    await m.fs.setDoc(m.fs.doc(db, "profiles", uid), {
      name: Cloud._raiderName(uid),
      region: Math.max(0, Math.floor(Number(state && state.region) || 0)),
      level: Math.max(1, Math.floor(Number(state && state.level) || 1)),
      at: m.fs.serverTimestamp(),
    }, { merge: true });
    const uids = [];
    const max = CONFIG.FRIENDS_FETCH_MAX || 30;
    const addUid = function (id) {
      if (typeof id === "string" && id && id !== uid && uids.indexOf(id) < 0 && uids.length < max) uids.push(id);
    };
    if (ownCode && validCode(ownCode)) {
      // Keep the first owner set for this invite code, so a second device on
      // the same save does not take the owner spot away from the first one.
      const ownRef = m.fs.doc(db, "invites", Cloud._inviteDocId(ownCode));
      const ownSnap = await m.fs.getDoc(ownRef);
      const ownData = (ownSnap && ownSnap.exists()) ? (ownSnap.data() || {}) : {};
      if (!ownData.owner) await m.fs.setDoc(ownRef, { owner: uid }, { merge: true });
      const e = ownData.entries;
      if (e && typeof e === "object") Object.keys(e).forEach(addUid);
    }
    if (friendCode && validCode(friendCode)) {
      const snap = await m.fs.getDoc(m.fs.doc(db, "invites", Cloud._inviteDocId(friendCode)));
      if (snap && snap.exists()) addUid((snap.data() || {}).owner);
    }
    const snaps = await Promise.all(uids.map(function (id) {
      return m.fs.getDoc(m.fs.doc(db, "profiles", id));
    }));
    const list = [];
    snaps.forEach(function (ps, i) {
      if (!ps || !ps.exists()) return;
      const d = ps.data() || {};
      list.push({
        uid: uids[i],
        name: (typeof d.name === "string" && d.name) ? d.name.slice(0, 32) : Cloud._raiderName(uids[i]),
        region: Math.max(0, Math.floor(Number(d.region) || 0)),
        level: Math.max(1, Math.floor(Number(d.level) || 1)),
        at: (d.at && typeof d.at.toMillis === "function") ? d.at.toMillis() : (Number(d.at) || 0),
      });
    });
    return list;
  };

  // --- Guild Longship (Firestore /guilds/{docId}) ----------------------
  // A small crew shares a weekly goal of villages cleared. Each member
  // writes only its own member entry; the chest claim is one transaction so
  // a member can be paid only once per UTC week, even on two devices.
  Cloud._guildDocId = function (code) {
    return hashText("vikingraid-guild:" + Cloud.normalizeCode(code));
  };
  Cloud._guildName = function (code) {
    return "Longship " + Cloud.normalizeCode(code).slice(-4);
  };
  Cloud.createGuild = async function () {
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    const code = Cloud.generateCode();
    const name = Cloud._guildName(code);
    await m.fs.setDoc(m.fs.doc(db, "guilds", Cloud._guildDocId(code)), {
      code: code, name: name, owner: uid,
      createdAt: m.fs.serverTimestamp(),
      members: {}, claims: {},
    });
    return { code: code, name: name };
  };
  Cloud.findGuild = async function (code) {
    const c = Cloud.normalizeCode(code);
    if (!validCode(c)) throw new Error("bad-code");
    const m = await ensure();
    const snap = await m.fs.getDoc(m.fs.doc(db, "guilds", Cloud._guildDocId(c)));
    if (!snap || !snap.exists()) return { found: false, code: c };
    const d = snap.data() || {};
    return { found: true, code: c, name: (typeof d.name === "string" && d.name) ? d.name.slice(0, 40) : Cloud._guildName(c) };
  };
  Cloud.syncGuild = async function (state) {
    const code = Cloud.normalizeCode((state && state.guild && state.guild.code) || "");
    if (!validCode(code)) throw new Error("bad-code");
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    const wk = State.weekKey();
    const cleared = Math.max(0, Math.floor(Number(state.guild.cleared) || 0));
    const ref = m.fs.doc(db, "guilds", Cloud._guildDocId(code));
    return await m.fs.runTransaction(db, async function (tx) {
      const snap = await tx.get(ref);
      if (!snap || !snap.exists()) throw new Error("guild-not-found");
      const data = snap.data() || {};
      const members = (data.members && typeof data.members === "object") ? data.members : {};
      const ids = Object.keys(members);
      if (ids.indexOf(uid) < 0 && ids.length >= (CONFIG.GUILD_MAX_MEMBERS || 12)) throw new Error("guild-full");
      const entry = {
        name: Cloud._raiderName(uid),
        region: Math.max(0, Math.floor(Number(state.region) || 0)),
        level: Math.max(1, Math.floor(Number(state.level) || 1)),
        week: wk, raids: cleared,
      };
      const patch = {};
      patch[uid] = entry;
      tx.set(ref, { members: patch }, { merge: true });
      const all = Object.assign({}, members);
      all[uid] = entry;
      const list = [];
      let total = 0;
      Object.keys(all).forEach(function (id) {
        const e = all[id] || {};
        const raids = (e.week === wk) ? Math.max(0, Math.floor(Number(e.raids) || 0)) : 0;
        total += raids;
        list.push({
          uid: id,
          name: (typeof e.name === "string" && e.name) ? e.name.slice(0, 32) : Cloud._raiderName(id),
          region: Math.max(0, Math.floor(Number(e.region) || 0)),
          level: Math.max(1, Math.floor(Number(e.level) || 1)),
          raids: raids,
        });
      });
      const claims = (data.claims && typeof data.claims === "object") ? data.claims : {};
      return {
        code: code,
        name: (typeof data.name === "string" && data.name) ? data.name.slice(0, 40) : Cloud._guildName(code),
        week: wk, total: total, goal: CONFIG.GUILD_WEEKLY_GOAL || 0,
        members: list, claimed: claims[uid] === wk,
      };
    });
  };
  Cloud.claimGuildChest = async function (code, week) {
    const c = Cloud.normalizeCode(code);
    if (!validCode(c)) throw new Error("bad-code");
    const m = await ensure();
    const uid = m.uid;
    if (!uid) throw new Error("cloud-auth-failed");
    const wk = week || State.weekKey();
    const ref = m.fs.doc(db, "guilds", Cloud._guildDocId(c));
    return await m.fs.runTransaction(db, async function (tx) {
      const snap = await tx.get(ref);
      if (!snap || !snap.exists()) throw new Error("guild-not-found");
      const data = snap.data() || {};
      const members = (data.members && typeof data.members === "object") ? data.members : {};
      let total = 0;
      Object.keys(members).forEach(function (id) {
        const e = members[id] || {};
        if (e.week === wk) total += Math.max(0, Math.floor(Number(e.raids) || 0));
      });
      const claims = (data.claims && typeof data.claims === "object") ? data.claims : {};
      if (total < (CONFIG.GUILD_WEEKLY_GOAL || 0) || claims[uid] === wk) return false;
      const patch = {};
      patch[uid] = wk;
      tx.set(ref, { claims: patch }, { merge: true });
      return true;
    });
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
