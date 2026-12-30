/* ============================================================
   VIKING RAID — state.js
   Game state shape, persistence (localStorage), rolling backup,
   offline detection, weekly challenge saves, export/import.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const KEY = CONFIG.SAVE_KEY;
  const BACKUP_KEY = KEY + ".backup";
  const CHALLENGE_KEY = KEY + ".challenge";
  const CHALLENGE_BEST_KEY = KEY + ".challenge.best";
  const CHALLENGE_RIVAL_KEY = KEY + ".challenge.rival";

  // Save-shape version. Saves without a version are treated as version 0.
  // Step N of MIGRATIONS upgrades a version-N save to version N+1. Never edit
  // a released step; add a new one and raise SAVE_VERSION instead.
  const SAVE_VERSION = 4;
  const MIGRATIONS = {
    // 0 -> 1: saves written before save versioning. They had no music toggle,
    // no text-size setting, and no rival duel record.
    0: function (s) {
      if (s.settings && typeof s.settings === "object") {
        if (typeof s.settings.music !== "boolean") s.settings.music = true;
        if (s.settings.textSize !== "large") s.settings.textSize = "normal";
      }
      if (s.rival && typeof s.rival === "object") {
        if (typeof s.rival.duelWins !== "number" || s.rival.duelWins < 0) s.rival.duelWins = 0;
        if (typeof s.rival.duelRegion !== "number") s.rival.duelRegion = -1;
      }
      return s;
    },
    // 1 -> 2: unit counts became rosters (rarity tiers, train level, boost
    // timer). Each old count becomes that many Common units.
    1: function (s) {
      const u = (s && s.units) || {};
      const out = {};
      DATA.UNITS.forEach(function (def) { out[def.id] = Roster.copy(u[def.id]); });
      s.units = out;
      return s;
    },
    // 2 -> 3: paid unlock bucket in the save (first version held a boolean).
    2: function (s) {
      if (!s.purchases || typeof s.purchases !== "object") s.purchases = { yieldsX3: false };
      if (typeof s.purchases.yieldsX3 !== "boolean") s.purchases.yieldsX3 = false;
      return s;
    },
    // 3 -> 4: the paid ×3 boost is now a 24-hour timed boost, not permanent.
    // The end time (ms) replaces the old boolean; old saves start with no boost.
    3: function (s) {
      s.purchases = { yieldsX3Until: 0 };
      return s;
    },
  };

  // Paid boost helpers (Odin's Favor): purchases.yieldsX3Until is a ms end time.
  // purchases.yieldsX3Redeemed holds purchase IDs already granted (newest last),
  // so a repeated purchased update cannot grant again after a reload.
  const REDEEMED_ID_LIMIT = 100;
  function parseUntil(v) {
    const n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function parseRedeemedIds(v) {
    const out = [];
    if (!Array.isArray(v)) return out;
    v.forEach(function (id) {
      if (typeof id !== "string" && typeof id !== "number") return;
      const key = String(id).trim();
      if (!key || out.indexOf(key) >= 0) return;
      out.push(key);
    });
    while (out.length > REDEEMED_ID_LIMIT) out.shift();
    return out;
  }
  function boostUntil(s) {
    return (s && s.purchases && typeof s.purchases === "object") ? parseUntil(s.purchases.yieldsX3Until) : 0;
  }
  // Merge paid boost time when two saves meet (cloud sync, import):
  // keep the later end time so paid time is never cut short.
  function mergePurchases(current, incoming) {
    const out = heal(incoming);
    out.purchases.yieldsX3Until = Math.max(boostUntil(current), boostUntil(out));
    const curIds = (current && current.purchases && Array.isArray(current.purchases.yieldsX3Redeemed))
      ? current.purchases.yieldsX3Redeemed : [];
    out.purchases.yieldsX3Redeemed = parseRedeemedIds(curIds.concat(out.purchases.yieldsX3Redeemed || []));
    return out;
  }
  // Raise a save's boost end time to at least `until`; never lowers it.
  function keepBoost(state, until) {
    if (!state.purchases || typeof state.purchases !== "object") state.purchases = { yieldsX3Until: 0, yieldsX3Redeemed: [] };
    state.purchases.yieldsX3Until = Math.max(boostUntil(state), parseUntil(until));
    return state.purchases.yieldsX3Until;
  }

  function defaultRivalId(createdAt) {
    const list = (typeof DATA !== "undefined" && DATA.RIVALS) || [];
    if (!list.length) return "hrafn";
    const day = Math.floor((Number(createdAt) || 0) / 86400000);
    return list[Math.abs(day) % list.length].id;
  }

  function freshSagaUpgrades() {
    const o = {};
    DATA.SAGA.forEach((s) => (o[s.id] = 0));
    return o;
  }
  function freshUpgrades() {
    const o = {};
    DATA.UPGRADES.forEach((u) => (o[u.id] = 0));
    return o;
  }
  function freshUnits() {
    const o = {};
    DATA.UNITS.forEach((u) => (o[u.id] = Roster.empty()));
    return o;
  }
  function freshAbilities() {
    const o = {};
    Object.keys(CONFIG.ABILITIES).forEach((id) => {
      o[id] = { cdLeft: 0, activeLeft: 0 };
    });
    return o;
  }

  function freshEquipped() {
    const o = {};
    DATA.SLOTS.forEach((s) => (o[s.id] = null));
    return o;
  }

  function defaults() {
    return {
      meta: {
        version: CONFIG.VERSION,
        saveVersion: SAVE_VERSION,
        createdAt: Date.now(),
        playtimeS: 0,
        lastSaved: Date.now(),
        lastExportAt: 0,
        lastBackupReminderAt: 0,
        loginStreak: 0,
        loginClaimedDay: "",
        seenBuild: 0,
      },
      gold: 0,
      xp: 0,
      level: 1,
      unspentStatPoints: 0,
      stats: { str: 0, led: 0, vit: 0, fot: 0 },
      upgrades: freshUpgrades(),
      units: freshUnits(),
      route: "calm",        // active expedition route for the current region
      routeStats: { storm: 0, cursed: 0 }, // lifetime risky-route picks
      oath: "none",         // active region oath (rule twist) for the current region
      oathStats: {},        // lifetime oath picks by id
      offlineGoal: "gold",  // away goal: gold | depth | loot
      saga: {
        shards: 0,
        totalEarned: 0,
        upgrades: freshSagaUpgrades(),
      },
      valhalla: {
        marks: 0,            // ⚡ unspent Marks of Valhalla
        totalMarks: 0,       // lifetime marks earned
        ascensions: 0,       // times ascended
        shardsAtAscend: 0,   // saga.totalEarned snapshot at last ascension
        boons: {},           // boonId -> rank
      },
      region: 0,
      villageIndex: 0,
      highestRegion: 0,
      shipHp: -1, // -1 => set to max on first load
      abilities: freshAbilities(),
      hornGoldBuff: 0, // bonus gold fraction on next raid from Raid Horn
      totals: {
        goldEarned: 0,
        raids: 0,
        bosses: 0,
        taps: 0,
        crits: 0,
        maxCombo: 0,
        caches: 0,
        maxFrenzy: 0,
        challenges: 0,
        eventBosses: 0,
        regionMilestones: 0,
      },
      loot: {
        inventory: [],
        equipped: freshEquipped(),
        runes: 0,
        totalRunes: 0,
        totalDrops: 0,
        bestRarity: 0,
        bestEnchant: 0,
        uid: 1,
      },
      achievements: [], // unlocked achievement ids
      collection: { jarls: {}, rarity: [0, 0, 0, 0, 0, 0], mods: {}, uniques: {}, eventBosses: {} }, // Hall of Legends
      milestones: [], // region indexes that paid a milestone reward
      tipsSeen: {}, // one-time guide tip keys already shown
      sagaPath: { claimed: [] }, // Saga Path chapters, in order
      rival: { id: defaultRivalId(Date.now()), defeats: 0, duelWins: 0, duelRegion: -1 }, // recurring rival Jarl
      eventBoss: { week: "", defeated: false }, // weekly event boss (one reward per UTC week)
      chronicle: [], // Saga Chronicle lines { t, text }
      cosmetics: { skin: "default", title: "none", palette: "gold" },
      purchases: { yieldsX3Until: 0, yieldsX3Redeemed: [] }, // paid boost: Odin's Favor (x3 yields until this time)
      onboarding: { step: 0, dismissed: false },
      welcomeBack: { until: 0, pending: 0 }, // boost end time + deferred boost time (ms)
      streakRepair: { week: "", used: 0 }, // daily streak repairs used this UTC week
      dailies: null, // generated lazily by Sys.dailyRollover()
      settings: {
        sfx: true, haptics: true, reducedFx: false, notifsBoss: true,
        music: true, autoEquip: false, notifications: false, batterySaver: false,
        textSize: "normal", autoTap: false,
      },
      seenIntro: false,
    };
  }

  function normalizeItem(it) {
    if (it && typeof it.locked !== "boolean") it.locked = false;
    return it;
  }

  // Migrate / heal an older or partial save into the current shape.
  function heal(s) {
    if (!s || typeof s !== "object") s = {};
    const incoming = Math.max(0, Math.floor(Number(s.meta && s.meta.saveVersion) || 0));
    let ver = incoming;
    while (ver < SAVE_VERSION) {
      const step = MIGRATIONS[ver];
      if (step) s = step(s) || s;
      ver++;
    }
    const d = defaults();
    const out = Object.assign({}, d, s);
    out.meta = Object.assign({}, d.meta, s.meta || {});
    out.meta.saveVersion = Math.max(SAVE_VERSION, incoming);
    out.stats = Object.assign({}, d.stats, s.stats || {});
    out.upgrades = Object.assign(freshUpgrades(), s.upgrades || {});
    const inUnits = s.units || {};
    out.units = {};
    DATA.UNITS.forEach(function (def) { out.units[def.id] = Roster.copy(inUnits[def.id]); });
    if (typeof out.route !== "string" || !out.route) out.route = "calm";
    out.routeStats = Object.assign({ storm: 0, cursed: 0 }, s.routeStats || {});
    out.oath = (typeof s.oath === "string" && DATA.OATH_BY_ID && DATA.OATH_BY_ID[s.oath]) ? s.oath : "none";
    out.oathStats = Object.assign({}, s.oathStats || {});
    Object.keys(out.oathStats).forEach(function (k) { if (typeof out.oathStats[k] !== "number" || out.oathStats[k] < 0) out.oathStats[k] = 0; });
    out.offlineGoal = (DATA.AWAY_GOAL_BY_ID && DATA.AWAY_GOAL_BY_ID[s.offlineGoal]) ? s.offlineGoal : "gold";
    out.rival = Object.assign({ id: defaultRivalId(out.meta.createdAt), defeats: 0, duelWins: 0, duelRegion: -1 }, s.rival || {});
    if (!DATA.RIVAL_BY_ID || !DATA.RIVAL_BY_ID[out.rival.id]) out.rival.id = defaultRivalId(out.meta.createdAt);
    if (typeof out.rival.defeats !== "number" || out.rival.defeats < 0) out.rival.defeats = 0;
    if (typeof out.rival.duelWins !== "number" || out.rival.duelWins < 0) out.rival.duelWins = 0;
    if (typeof out.rival.duelRegion !== "number") out.rival.duelRegion = -1;
    out.eventBoss = Object.assign({ week: "", defeated: false }, s.eventBoss || {});
    if (typeof out.eventBoss.week !== "string") out.eventBoss.week = "";
    out.eventBoss.defeated = !!out.eventBoss.defeated;
    out.chronicle = Array.isArray(s.chronicle)
      ? s.chronicle.filter(function (e) { return e && typeof e.text === "string"; }).slice(-80)
      : [];
    const sp = s.sagaPath || {};
    const claimed = Array.isArray(sp.claimed) ? sp.claimed : [];
    const ordered = (DATA.SAGA_PATH || []).filter(function (c) { return claimed.indexOf(c.id) >= 0; }).map(function (c) { return c.id; });
    out.sagaPath = { claimed: ordered };
    const cos = Object.assign({ skin: "default", title: "none", palette: "gold" }, s.cosmetics || {});
    if (!DATA.SKIN_BY_ID || !DATA.SKIN_BY_ID[cos.skin]) cos.skin = "default";
    if (!DATA.TITLE_BY_ID || !DATA.TITLE_BY_ID[cos.title]) cos.title = "none";
    if (!DATA.PALETTE_BY_ID || !DATA.PALETTE_BY_ID[cos.palette]) cos.palette = "gold";
    out.cosmetics = { skin: cos.skin, title: cos.title, palette: cos.palette };
    const pur = (s.purchases && typeof s.purchases === "object") ? s.purchases : {};
    out.purchases = { yieldsX3Until: parseUntil(pur.yieldsX3Until), yieldsX3Redeemed: parseRedeemedIds(pur.yieldsX3Redeemed) };
    out.saga = Object.assign({}, d.saga, s.saga || {});
    out.saga.upgrades = Object.assign(freshSagaUpgrades(), (s.saga && s.saga.upgrades) || {});
    out.valhalla = Object.assign({ marks: 0, totalMarks: 0, ascensions: 0, shardsAtAscend: 0, boons: {} }, s.valhalla || {});
    if (!out.valhalla.boons || typeof out.valhalla.boons !== "object") out.valhalla.boons = {};
    out.abilities = Object.assign(freshAbilities(), s.abilities || {});
    Object.keys(d.abilities).forEach((id) => {
      out.abilities[id] = Object.assign({ cdLeft: 0, activeLeft: 0 }, out.abilities[id] || {});
    });
    out.totals = Object.assign({}, d.totals, s.totals || {});
    out.settings = Object.assign({}, d.settings, s.settings || {});
    if (out.settings.textSize !== "large") out.settings.textSize = "normal";
    if (typeof out.settings.autoTap !== "boolean") out.settings.autoTap = false;
    if (typeof out.meta.loginStreak !== "number") out.meta.loginStreak = 0;
    if (typeof out.meta.loginClaimedDay !== "string") out.meta.loginClaimedDay = "";
    if (typeof out.meta.seenBuild !== "number" || out.meta.seenBuild < 0) out.meta.seenBuild = 0;
    out.achievements = Array.isArray(s.achievements) ? s.achievements : [];
    out.collection = Object.assign({ jarls: {}, rarity: [0, 0, 0, 0, 0, 0], mods: {} }, s.collection || {});
    if (!out.collection.jarls || typeof out.collection.jarls !== "object") out.collection.jarls = {};
    if (!Array.isArray(out.collection.rarity) || out.collection.rarity.length !== 6) out.collection.rarity = [0, 0, 0, 0, 0, 0];
    if (!out.collection.mods || typeof out.collection.mods !== "object") out.collection.mods = {};
    if (!out.collection.uniques || typeof out.collection.uniques !== "object") out.collection.uniques = {};
    if (!out.collection.eventBosses || typeof out.collection.eventBosses !== "object") out.collection.eventBosses = {};
    out.milestones = Array.isArray(s.milestones) ? s.milestones.filter(function (n) { return typeof n === "number" && n >= 0; }) : [];
    out.tipsSeen = (s.tipsSeen && typeof s.tipsSeen === "object") ? s.tipsSeen : {};
    out.onboarding = Object.assign({}, d.onboarding, s.onboarding || {});
    // loot
    out.loot = Object.assign({}, d.loot, s.loot || {});
    out.loot.equipped = Object.assign(freshEquipped(), (s.loot && s.loot.equipped) || {});
    out.loot.inventory = Array.isArray(out.loot.inventory) ? out.loot.inventory : [];
    out.loot.inventory.forEach(normalizeItem);
    Object.keys(out.loot.equipped).forEach((slot) => normalizeItem(out.loot.equipped[slot]));
    if (typeof out.loot.runes !== "number") out.loot.runes = 0;
    if (typeof out.loot.uid !== "number") out.loot.uid = 1 + out.loot.inventory.length;
    if (typeof out.loot.bestEnchant !== "number") out.loot.bestEnchant = 0;
    out.welcomeBack = Object.assign({ until: 0, pending: 0 }, s.welcomeBack || {});
    if (!(out.welcomeBack.until > 0)) out.welcomeBack.until = 0;
    if (!(out.welcomeBack.pending > 0)) out.welcomeBack.pending = 0;
    out.streakRepair = Object.assign({ week: "", used: 0 }, s.streakRepair || {});
    if (typeof out.streakRepair.used !== "number" || out.streakRepair.used < 0) out.streakRepair.used = 0;
    // dailies left as-is (validated/rolled by Sys); ensure object if present
    out.dailies = s.dailies || null;
    if (typeof out.unspentStatPoints !== "number") out.unspentStatPoints = 0;
    return out;
  }

  function storageKeyFor(state) {
    return state && state.meta && state.meta.challengeWeek ? CHALLENGE_KEY : KEY;
  }

  function parseRaw(raw) {
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") throw new Error("Save is not an object");
    return heal(parsed);
  }

  function save(state) {
    const key = storageKeyFor(state);
    try {
      state.meta.lastSaved = Date.now();
      state.meta.saveVersion = Math.max(SAVE_VERSION, Number(state.meta.saveVersion) || 0);
      const payload = JSON.stringify(state);
      if (key === KEY) {
        // Rolling backup: keep the last valid primary save before overwriting.
        try {
          const prev = localStorage.getItem(KEY);
          if (prev) {
            JSON.parse(prev); // only back up valid JSON
            localStorage.setItem(BACKUP_KEY, prev);
          }
        } catch (e) { /* don't let a corrupt primary overwrite the backup */ }
      } else if (key === CHALLENGE_KEY) {
        // A new week's challenge replaces the old one: record the old run's
        // best score first so an unfinished prior week is never lost.
        try {
          const prevRaw = localStorage.getItem(CHALLENGE_KEY);
          if (prevRaw) {
            const prev = parseRaw(prevRaw);
            if (prev.meta && prev.meta.challengeWeek && prev.meta.challengeWeek !== state.meta.challengeWeek) {
              recordChallengeBest(prev.meta.challengeWeek, {
                highestRegion: prev.highestRegion || 0,
                villageIndex: prev.villageIndex || 0,
                level: prev.level || 1,
                raids: (prev.totals && prev.totals.raids) || 0,
                bosses: (prev.totals && prev.totals.bosses) || 0,
              });
            }
          }
        } catch (e) { /* a damaged old challenge save must not block the new one */ }
      }
      localStorage.setItem(key, payload);
      return true;
    } catch (e) {
      console.warn("Save failed:", e);
      return false;
    }
  }

  // Returns { state, offlineMs, restoredFromBackup? } or null if no save.
  function load() {
    let raw = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
    if (raw) {
      try {
        const state = parseRaw(raw);
        const offlineMs = Math.max(0, Date.now() - (state.meta.lastSaved || Date.now()));
        return { state, offlineMs };
      } catch (e) {
        console.warn("Primary save is damaged, trying backup:", e);
      }
    }
    // Primary is damaged or missing: recover the rolling backup if one exists.
    let backup = null;
    try {
      backup = localStorage.getItem(BACKUP_KEY);
    } catch (e) { return null; }
    if (!backup) return null;
    try {
      const state = parseRaw(backup);
      const offlineMs = Math.max(0, Date.now() - (state.meta.lastSaved || Date.now()));
      return { state, offlineMs, restoredFromBackup: true };
    } catch (e) {
      console.warn("Backup save is damaged too:", e);
      return null;
    }
  }

  function loadChallenge(weekKey) {
    let raw = null;
    try {
      raw = localStorage.getItem(CHALLENGE_KEY);
    } catch (e) { return null; }
    if (!raw) return null;
    try {
      const state = parseRaw(raw);
      if (!state.meta.challengeWeek || state.meta.challengeWeek !== weekKey) return null;
      return { state, offlineMs: 0 };
    } catch (e) {
      console.warn("Challenge save is damaged:", e);
      return null;
    }
  }

  function wipe() {
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(BACKUP_KEY);
      localStorage.removeItem(CHALLENGE_KEY);
      localStorage.removeItem(CHALLENGE_BEST_KEY);
      localStorage.removeItem(CHALLENGE_RIVAL_KEY);
    } catch (e) {}
  }

  // --- Weekly challenge helpers -------------------------------------
  // weekKey is the UTC Monday date, e.g. "2026-12-21". Same for all players.
  function weekKey(now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    const day = d.getUTCDay() || 7; // Mon=1 .. Sun=7
    const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (day - 1)));
    const m = String(mon.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(mon.getUTCDate()).padStart(2, "0");
    return mon.getUTCFullYear() + "-" + m + "-" + dd;
  }
  function weekLabel(week) {
    const parts = String(week).split("-").map(Number);
    if (parts.length !== 3) return week;
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return months[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear();
  }
  function weekSeed(week) {
    const str = "vikingraid:" + week;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function challengeCode(result, week) {
    const short = String(week || (result && result.week) || "").replace(/-/g, "").slice(2);
    const r = result || {};
    return "VRWC-" + short + "-R" + ((r.highestRegion || 0) + 1) + "-V" + ((r.villageIndex || 0) + 1) + "-L" + (r.level || 1);
  }
  function challengeBests() {
    try {
      const raw = localStorage.getItem(CHALLENGE_BEST_KEY);
      const o = raw ? JSON.parse(raw) : {};
      return o && typeof o === "object" ? o : {};
    } catch (e) { return {}; }
  }
  function challengeBest(week) {
    return challengeBests()[week] || null;
  }
  function recordChallengeBest(week, result) {
    if (!week || !result) return null;
    const all = challengeBests();
    const cur = all[week];
    const score = (x) => (x.highestRegion || 0) * 1e6 + (x.villageIndex || 0) * 1e3 + (x.level || 1);
    const entry = {
      week: week,
      highestRegion: result.highestRegion || 0,
      villageIndex: result.villageIndex || 0,
      level: result.level || 1,
      raids: result.raids || 0,
      bosses: result.bosses || 0,
      at: Date.now(),
    };
    entry.code = challengeCode(entry, week);
    if (!cur || score(entry) > score(cur)) {
      all[week] = entry;
      // keep the file small: retain the last 8 weeks
      const keys = Object.keys(all).sort();
      while (keys.length > 8) { delete all[keys.shift()]; }
      try { localStorage.setItem(CHALLENGE_BEST_KEY, JSON.stringify(all)); } catch (e) {}
      return entry;
    }
    return cur;
  }

  // Parse a shared VRWC score code, e.g. "VRWC-261221-R3-V5-L12".
  // Returns { code, week, highestRegion, villageIndex, level } or null.
  function parseChallengeCode(code) {
    if (code == null) return null;
    const m = String(code).trim().toUpperCase().match(/^VRWC-(\d{2})(\d{2})(\d{2})-R(\d{1,4})-V(\d{1,3})-L(\d{1,5})$/);
    if (!m) return null;
    const year = 2000 + Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(Date.UTC(year, month - 1, day));
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
    const r = Number(m[4]), v = Number(m[5]), l = Number(m[6]);
    if (!(r >= 1) || !(v >= 1) || !(l >= 1)) return null;
    const week = year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    return {
      code: "VRWC-" + m[1] + m[2] + m[3] + "-R" + r + "-V" + v + "-L" + l,
      week: week, highestRegion: r - 1, villageIndex: v - 1, level: l,
    };
  }
  function challengeScoreOf(x) {
    return ((x && x.highestRegion) || 0) * 1e6 + ((x && x.villageIndex) || 0) * 1e3 + ((x && x.level) || 1);
  }

  // --- Rivals (friend score codes to race, stored per week) ----------
  // Each week holds a list of rivals, up to MAX_CHALLENGE_RIVALS. Older
  // saves hold one rival object; they load as a one-row board.
  const MAX_CHALLENGE_RIVALS = 10;
  function challengeRivals() {
    try {
      const raw = localStorage.getItem(CHALLENGE_RIVAL_KEY);
      const o = raw ? JSON.parse(raw) : {};
      return o && typeof o === "object" ? o : {};
    } catch (e) { return {}; }
  }
  function rivalEntry(value) {
    return value && typeof value === "object" && value.code ? value : null;
  }
  function rivalsForWeek(all, week) {
    const value = all[week];
    if (Array.isArray(value)) return value.map(rivalEntry).filter(Boolean);
    const one = rivalEntry(value);
    return one ? [one] : [];
  }
  function saveRivals(all) {
    const keys = Object.keys(all).sort();
    while (keys.length > 8) delete all[keys.shift()];
    try { localStorage.setItem(CHALLENGE_RIVAL_KEY, JSON.stringify(all)); } catch (e) {}
  }
  function sortRivals(list) {
    return list.slice().sort(function (a, b) {
      const diff = challengeScoreOf(b) - challengeScoreOf(a);
      return diff !== 0 ? diff : ((b.at || 0) - (a.at || 0));
    });
  }
  function challengeRivalsFor(week) {
    return sortRivals(rivalsForWeek(challengeRivals(), week));
  }
  function challengeRival(week) {
    return challengeRivalsFor(week)[0] || null;
  }
  // Weekly house rivals give every player a target, even with no friends added.
  // They are derived from the week seed (same for all players) and never saved.
  function houseRivals(week) {
    if (!week) return [];
    const seed = weekSeed(week);
    const names = ["Ivar", "Astrid", "Bjorn"];
    const start = seed % names.length;
    const targets = [
      { highestRegion: 0, villageIndex: 3 + (seed % 3), level: 4 + ((seed >>> 3) % 4) },
      { highestRegion: 1 + ((seed >>> 5) % 2), villageIndex: (seed >>> 7) % 6, level: 8 + ((seed >>> 10) % 5) },
      { highestRegion: 2 + ((seed >>> 12) % 2), villageIndex: (seed >>> 14) % 5, level: 12 + ((seed >>> 17) % 6) },
    ];
    return targets.map(function (t, i) {
      const r = {
        week: week, highestRegion: t.highestRegion, villageIndex: t.villageIndex,
        level: t.level, label: "House " + names[(start + i) % names.length], house: true,
      };
      r.code = challengeCode(r, week);
      return r;
    });
  }
  // Saved friend rivals plus weekly house rivals, sorted best first, no code repeats.
  function allRivalsFor(week) {
    const saved = challengeRivalsFor(week);
    const seen = {};
    saved.forEach(function (r) { seen[r.code] = true; });
    const extra = houseRivals(week).filter(function (r) { return !seen[r.code]; });
    return sortRivals(saved.concat(extra));
  }
  function prevWeek(week) {
    const parts = String(week || "").split("-").map(Number);
    if (parts.length !== 3) return "";
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - 7));
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    return d.getUTCFullYear() + "-" + m + "-" + dd;
  }
  // Last week's result against last week's rivals, for the Monday recap card.
  function challengeRecap(week) {
    const prev = prevWeek(week);
    if (!prev) return null;
    const best = challengeBest(prev);
    const saved = challengeRivalsFor(prev);
    if (!best && !saved.length) return null;
    const rivals = allRivalsFor(prev);
    const mine = best ? challengeScoreOf(best) : -1;
    let passed = 0, ahead = 0, ties = 0;
    rivals.forEach(function (r) {
      const s = challengeScoreOf(r);
      if (mine > s) passed++;
      else if (s > mine) ahead++;
      else if (best) ties++;
    });
    return { week: prev, best: best, passed: passed, ties: ties, rank: best ? ahead + 1 : 0, total: rivals.length + (best ? 1 : 0) };
  }
  function setChallengeRival(week, code, label) {
    const parsed = typeof code === "string" ? parseChallengeCode(code) : code;
    if (!week || !parsed || parsed.week !== week) return null;
    const all = challengeRivals();
    const list = rivalsForWeek(all, week);
    const name = label ? String(label).trim().slice(0, 16) : "";
    const index = list.findIndex(function (r) { return r.code === parsed.code; });
    if (index >= 0) {
      const old = list[index];
      const sameScore = challengeScoreOf(old) === challengeScoreOf(parsed);
      const updated = {
        week: week, code: parsed.code,
        highestRegion: parsed.highestRegion, villageIndex: parsed.villageIndex, level: parsed.level,
        label: name || old.label || "", at: Date.now(),
      };
      if (sameScore && old.beatAt) updated.beatAt = old.beatAt;
      list[index] = updated;
      all[week] = list;
      saveRivals(all);
      return updated;
    }
    if (list.length >= MAX_CHALLENGE_RIVALS) return null;
    const entry = {
      week: week, code: parsed.code,
      highestRegion: parsed.highestRegion, villageIndex: parsed.villageIndex, level: parsed.level,
      label: name, at: Date.now(),
    };
    list.push(entry);
    all[week] = list;
    saveRivals(all);
    return entry;
  }
  // Remove one code, or the whole week when code is left out.
  function removeChallengeRival(week, code) {
    const all = challengeRivals();
    if (!(week in all)) return false;
    if (!code) {
      delete all[week];
      saveRivals(all);
      return true;
    }
    const list = rivalsForWeek(all, week);
    const next = list.filter(function (r) { return r.code !== code; });
    if (next.length === list.length) return false;
    if (next.length) all[week] = next;
    else delete all[week];
    saveRivals(all);
    return true;
  }
  function clearChallengeRival(week) {
    return removeChallengeRival(week);
  }
  // Flag each rival as beaten once per week when a run passes their score.
  function checkRivalBeaten(week, result) {
    if (!result) return null;
    const all = challengeRivals();
    const list = rivalsForWeek(all, week);
    if (!list.length) return null;
    const mine = challengeScoreOf(result);
    let first = null;
    list.forEach(function (r) {
      if (r.beatAt) return;
      if (mine > challengeScoreOf(r)) {
        r.beatAt = Date.now();
        if (!first) first = r;
      }
    });
    if (!first) return null;
    all[week] = list;
    saveRivals(all);
    return first;
  }

  // Past weeks and the all-time best for the leaderboard window.
  function challengeHistory(week) {
    const all = challengeBests();
    return Object.keys(all).filter(function (k) { return k !== week; }).sort().reverse()
      .map(function (k) { return all[k]; });
  }
  function challengeAllTime() {
    const all = challengeBests();
    let top = null;
    Object.keys(all).forEach(function (k) {
      if (!top || challengeScoreOf(all[k]) > challengeScoreOf(top)) top = all[k];
    });
    return top;
  }

  // --- Export / import (base64 backup code) -------------------------
  function exportCode(state) {
    try {
      const json = JSON.stringify(state);
      // base64url-safe, UTF-8 friendly
      const b64 = btoa(unescape(encodeURIComponent(json)));
      return "VR1-" + b64;
    } catch (e) {
      return "";
    }
  }

  // Import a VR1- code. With a current save, keep the later paid boost end time.
  function importCode(code, current) {
    try {
      const trimmed = String(code).trim().replace(/^VR1-/, "");
      const json = decodeURIComponent(escape(atob(trimmed)));
      const parsed = JSON.parse(json);
      if (parsed && parsed.meta) delete parsed.meta.challengeWeek;
      if (current) return mergePurchases(current, parsed);
      return heal(parsed);
    } catch (e) {
      return null;
    }
  }

  global.State = {
    SAVE_VERSION, defaults, heal, save, load, wipe, exportCode, importCode,
    boostUntil, mergePurchases, keepBoost,
    freshAbilities, freshSagaUpgrades, freshUnits,
    loadChallenge, weekKey, weekLabel, weekSeed, challengeCode,
    challengeBest, recordChallengeBest, storageKeyFor,
    parseChallengeCode, challengeScoreOf,
    challengeRival, challengeRivalsFor, allRivalsFor, houseRivals, prevWeek, challengeRecap,
    setChallengeRival, removeChallengeRival,
    clearChallengeRival, checkRivalBeaten, challengeHistory, challengeAllTime,
    MAX_CHALLENGE_RIVALS,
    KEYS: { KEY: KEY, BACKUP_KEY: BACKUP_KEY, CHALLENGE_KEY: CHALLENGE_KEY, CHALLENGE_BEST_KEY: CHALLENGE_BEST_KEY, CHALLENGE_RIVAL_KEY: CHALLENGE_RIVAL_KEY },
  };
})(typeof window !== "undefined" ? window : this);
