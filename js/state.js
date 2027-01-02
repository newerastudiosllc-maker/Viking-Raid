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
  // One invite code per device. This key is outside the save, so wiping the
  // save does not clear it (and a fresh save cannot enter a code again).
  const INVITE_USED_KEY = "vikingraid.invite.used";

  // Save-shape version. Saves without a version are treated as version 0.
  // Step N of MIGRATIONS upgrades a version-N save to version N+1. Never edit
  // a released step; add a new one and raise SAVE_VERSION instead.
  const SAVE_VERSION = 11;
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
    // 4 -> 5: rewarded video ad boost (×2 yields for 2h) + the last ad time
    // (drives the reward cooldown). Old saves start with none.
    4: function (s) {
      s.boosts = { adX2Until: 0, lastAdAt: 0 };
      return s;
    },
    // 5 -> 6: the ad reward is now 💎 gems with a daily video limit, not a
    // timed ×2 yield boost. Drop the old boost block; old saves start with
    // no gems and no videos watched today.
    5: function (s) {
      delete s.boosts;
      if (typeof s.gems !== "number" || !isFinite(s.gems) || s.gems < 0) s.gems = 0;
      s.adDaily = { day: "", count: 0 };
      return s;
    },
    // 6 -> 7: invite-a-friend record. A save keeps one personal invite code,
    // the friend code it entered, and the list of friends already paid.
    6: function (s) {
      s.invite = { code: "", invitedBy: "", claimed: [] };
      return s;
    },
    // 7 -> 8: daily raid chest, boss bounty, Hall collection rewards and the
    // last boss kill card. Old saves start with empty records.
    7: function (s) {
      s.dailyChest = { day: "", cleared: 0, claimed: false, streak: 0, streakDay: "" };
      s.bounty = { day: "", claimed: false };
      s.collectionRewards = [];
      s.lastBoss = null;
      return s;
    },
    // 8 -> 9: Rune Shop perks, gear loadouts and the Season Pass.
    // Old saves start with none.
    8: function (s) {
      s.runeShop = {};
      s.loadouts = defaultLoadouts();
      s.seasonPass = defaultSeasonPass();
      return s;
    },
    // 9 -> 10: friends list cache and Guild Longship record.
    9: function (s) {
      s.friends = [];
      s.guild = defaultGuild();
      return s;
    },
    // 10 -> 11: best level ever reached, used for level unlocks.
    10: function (s) {
      if (!s.meta || typeof s.meta !== "object") s.meta = {};
      s.meta.bestLevel = Math.max(1, Math.floor(Number(s.meta.bestLevel) || Number(s.level) || 1));
      return s;
    },
  };

  // Paid boost helpers (Odin's Favor): purchases.yieldsX3Until is a ms end time.
  function parseUntil(v) {
    const n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }
  function boostUntil(s) {
    return (s && s.purchases && typeof s.purchases === "object") ? parseUntil(s.purchases.yieldsX3Until) : 0;
  }
  // Merge paid boost time when two saves meet (cloud sync, import):
  // keep the later end time so paid time is never cut short.
  function mergePurchases(current, incoming) {
    const out = heal(incoming);
    out.purchases.yieldsX3Until = Math.max(boostUntil(current), boostUntil(out));
    // Gems come from watching videos: never remove gems the other save has.
    out.gems = Math.max(Number(current && current.gems) || 0, Number(out.gems) || 0);
    mergeInvite(out, current);
    mergeCollection(out, current);
    return out;
  }
  // Keep Hall collection rewards and the newer boss card when two saves meet.
  function mergeCollection(current, incoming) {
    if (!current) return current;
    const cr = [];
    ((current.collectionRewards) || []).concat((incoming && incoming.collectionRewards) || []).forEach(function (id) {
      if (typeof id === "string" && id && cr.indexOf(id) < 0) cr.push(id);
    });
    current.collectionRewards = cr;
    const lbA = current.lastBoss;
    const lbB = incoming && incoming.lastBoss;
    if (lbB && (!lbA || (lbB.at || 0) > (lbA.at || 0))) current.lastBoss = lbB;
    // Rune Shop: keep the higher level per perk.
    const rsA = (current.runeShop && typeof current.runeShop === "object") ? current.runeShop : {};
    const rsB = (incoming && incoming.runeShop && typeof incoming.runeShop === "object") ? incoming.runeShop : {};
    const rsOut = {};
    (DATA.RUNE_SHOP || []).forEach(function (p) {
      rsOut[p.id] = Math.min(p.cap, Math.max(Math.floor(Number(rsA[p.id]) || 0), Math.floor(Number(rsB[p.id]) || 0)));
    });
    current.runeShop = rsOut;
    // Loadouts: keep a saved set when the other save has none for it.
    const loA = Array.isArray(current.loadouts) ? current.loadouts : [];
    const loB = (incoming && Array.isArray(incoming.loadouts)) ? incoming.loadouts : [];
    current.loadouts = defaultLoadouts().map(function (def) {
      const a = loA.find(function (l) { return l && l.id === def.id; }) || { items: {} };
      const b = loB.find(function (l) { return l && l.id === def.id; }) || { items: {} };
      const aItems = (a.items && Object.keys(a.items).length) ? a.items : null;
      const bItems = (b.items && Object.keys(b.items).length) ? b.items : null;
      return { id: def.id, name: def.name, items: Object.assign({}, aItems || bItems || {}) };
    });
    // Season Pass: same season keeps the higher points and all claims;
    // different seasons keep the newer season. The title stays earned.
    const spA = (current.seasonPass && typeof current.seasonPass === "object") ? current.seasonPass : {};
    const spB = (incoming && incoming.seasonPass && typeof incoming.seasonPass === "object") ? incoming.seasonPass : {};
    const titleEarned = !!(spA.titleEarned || spB.titleEarned);
    let spOut;
    if (spA.key && spB.key && spA.key !== spB.key) spOut = spA.key > spB.key ? spA : spB;
    else if (!spA.key && spB.key) spOut = spB;
    else if (spA.key && !spB.key) spOut = spA;
    else {
      const claimed = [];
      ((Array.isArray(spA.claimed) ? spA.claimed : []).concat(Array.isArray(spB.claimed) ? spB.claimed : [])).forEach(function (t) {
        if (claimed.indexOf(t) < 0) claimed.push(t);
      });
      spOut = {
        key: spA.key || spB.key || "",
        xp: Math.max(Number(spA.xp) || 0, Number(spB.xp) || 0),
        claimed: claimed,
        weeklyWeek: spA.weeklyWeek || spB.weeklyWeek || "",
      };
    }
    current.seasonPass = {
      key: spOut.key || "",
      xp: Math.floor(Number(spOut.xp) || 0),
      claimed: (Array.isArray(spOut.claimed) ? spOut.claimed : []).slice(),
      titleEarned: titleEarned,
      weeklyWeek: spOut.weeklyWeek || "",
    };
    // Friends list cache: union by uid, keep the newer profile.
    const frA = Array.isArray(current.friends) ? current.friends : [];
    const frB = (incoming && Array.isArray(incoming.friends)) ? incoming.friends : [];
    const frMap = {};
    frA.concat(frB).forEach(function (f) {
      if (!f || typeof f.uid !== "string" || !f.uid) return;
      const prev = frMap[f.uid];
      if (!prev || (Number(f.at) || 0) > (Number(prev.at) || 0)) frMap[f.uid] = f;
    });
    current.friends = Object.keys(frMap).map(function (k) { return frMap[k]; }).slice(0, CONFIG.FRIENDS_CACHE_MAX || 50);
    // Guild Longship: keep the current guild; fill it from the other save if empty.
    const ga = (current.guild && typeof current.guild === "object") ? current.guild : null;
    const gb = (incoming && incoming.guild && typeof incoming.guild === "object") ? incoming.guild : null;
    if ((!ga || !ga.code) && gb && gb.code) {
      current.guild = { code: gb.code, name: gb.name || "", week: gb.week || "", cleared: Number(gb.cleared) || 0, claimedWeek: gb.claimedWeek || "" };
    } else if (ga && gb && ga.code && ga.code === gb.code && ga.week && ga.week === gb.week) {
      ga.cleared = Math.max(Number(ga.cleared) || 0, Number(gb.cleared) || 0);
    }
    // Level unlocks use the best level ever reached: keep the higher one.
    if (current.meta && typeof current.meta === "object") {
      const bl = Math.max(
        Number(current.meta.bestLevel) || 1,
        Number(incoming && incoming.meta && incoming.meta.bestLevel) || 1,
        Number(current.level) || 1
      );
      current.meta.bestLevel = Math.max(1, Math.floor(bl));
    }
    return current;
  }
  // Keep the invite code, the entered friend code and the paid list when two
  // saves meet (cloud sync, import). Never lose a claimed invite.
  function mergeInvite(current, incoming) {
    if (!current) return current;
    if (!current.invite || typeof current.invite !== "object") current.invite = { code: "", invitedBy: "", claimed: [] };
    const inc = (incoming && incoming.invite && typeof incoming.invite === "object") ? incoming.invite : {};
    const cur = current.invite;
    if (!cur.code && typeof inc.code === "string") cur.code = inc.code;
    if (!cur.invitedBy && typeof inc.invitedBy === "string") cur.invitedBy = inc.invitedBy;
    const claimed = Array.isArray(cur.claimed) ? cur.claimed.slice() : [];
    (Array.isArray(inc.claimed) ? inc.claimed : []).forEach(function (id) {
      if (typeof id === "string" && id && claimed.indexOf(id) < 0) claimed.push(id);
    });
    cur.claimed = claimed.slice(-100);
    return current;
  }
  // Raise a save's boost end time to at least `until`; never lowers it.
  function keepBoost(state, until) {
    if (!state.purchases || typeof state.purchases !== "object") state.purchases = { yieldsX3Until: 0 };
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
  function defaultLoadouts() {
    return [
      { id: "raid", name: "Raid Set", items: {} },
      { id: "gold", name: "Gold Set", items: {} },
    ];
  }
  function defaultSeasonPass() {
    return { key: "", xp: 0, claimed: [], titleEarned: false, weeklyWeek: "" };
  }
  function defaultGuild() {
    return { code: "", name: "", week: "", cleared: 0, claimedWeek: "" };
  }

  function defaults() {
    return {
      meta: {
        bestLevel: 1,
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
        sharedWeek: "", // UTC week whose share reward was claimed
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
      collection: { jarls: {}, rarity: [0, 0, 0, 0, 0, 0], mods: {}, uniques: {} }, // Hall of Legends
      sagaPath: { claimed: [] }, // Saga Path chapters, in order
      rival: { id: defaultRivalId(Date.now()), defeats: 0, duelWins: 0, duelRegion: -1 }, // recurring rival Jarl
      chronicle: [], // Saga Chronicle lines { t, text }
      cosmetics: { skin: "default", title: "none", palette: "gold" },
      purchases: { yieldsX3Until: 0 }, // paid boost: Odin's Favor (x3 yields until this time)
      gems: 0, // 💎 gems from rewarded videos (spent on stat points)
      adDaily: { day: "", count: 0 }, // rewarded videos watched in this UTC day
      invite: { code: "", invitedBy: "", claimed: [] }, // invite-a-friend code, entered friend code, paid friends
      dailyChest: { day: "", cleared: 0, claimed: false, streak: 0, streakDay: "" }, // daily raid chest progress
      bounty: { day: "", claimed: false }, // daily boss bounty (first boss lair pays x2 runes)
      collectionRewards: [], // claimed Hall of Legends collection reward ids
      lastBoss: null, // last sacked boss lair: { name, region, timeS, level, at }
      runeShop: {}, // Rune Shop perk levels (permanent)
      loadouts: defaultLoadouts(), // saved gear sets (Raid Set, Gold Set)
      seasonPass: defaultSeasonPass(), // free 30-day Season Pass progress
      friends: [], // cached friend profiles from Firebase: { uid, name, region, level, at }
      guild: defaultGuild(), // Guild Longship: code, name, week, own weekly clears, claimed week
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
    out.meta.bestLevel = Math.max(1, Math.floor(Number(out.meta.bestLevel) || 1), Math.floor(Number(out.level) || 1));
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
    out.purchases = { yieldsX3Until: parseUntil(pur.yieldsX3Until) };
    if (typeof out.gems !== "number" || !isFinite(out.gems) || out.gems < 0) out.gems = 0;
    out.gems = Math.floor(out.gems);
    const ad = (s.adDaily && typeof s.adDaily === "object") ? s.adDaily : {};
    const adDay = (typeof ad.day === "string") ? ad.day : "";
    const adCount = (typeof ad.count === "number" && isFinite(ad.count) && ad.count > 0) ? Math.floor(ad.count) : 0;
    out.adDaily = { day: adDay, count: adCount };
    if ("boosts" in out) delete out.boosts;
    const inv = (s.invite && typeof s.invite === "object") ? s.invite : {};
    const invClaimed = [];
    (Array.isArray(inv.claimed) ? inv.claimed : []).forEach(function (x) {
      if (typeof x === "string" && x && invClaimed.indexOf(x) < 0) invClaimed.push(x);
    });
    out.invite = {
      code: typeof inv.code === "string" ? inv.code : "",
      invitedBy: typeof inv.invitedBy === "string" ? inv.invitedBy : "",
      claimed: invClaimed.slice(-100),
    };
    const dc = (s.dailyChest && typeof s.dailyChest === "object") ? s.dailyChest : {};
    out.dailyChest = {
      day: typeof dc.day === "string" ? dc.day : "",
      cleared: (typeof dc.cleared === "number" && isFinite(dc.cleared) && dc.cleared > 0) ? Math.floor(dc.cleared) : 0,
      claimed: !!dc.claimed,
      streak: (typeof dc.streak === "number" && isFinite(dc.streak) && dc.streak > 0) ? Math.floor(dc.streak) : 0,
      streakDay: typeof dc.streakDay === "string" ? dc.streakDay : "",
    };
    const bn = (s.bounty && typeof s.bounty === "object") ? s.bounty : {};
    out.bounty = { day: typeof bn.day === "string" ? bn.day : "", claimed: !!bn.claimed };
    const colRw = [];
    (Array.isArray(s.collectionRewards) ? s.collectionRewards : []).forEach(function (x) {
      if (typeof x === "string" && x && colRw.indexOf(x) < 0) colRw.push(x);
    });
    out.collectionRewards = colRw;
    const lb = (s.lastBoss && typeof s.lastBoss === "object") ? s.lastBoss : null;
    if (lb && typeof lb.name === "string" && lb.name) {
      out.lastBoss = {
        name: lb.name,
        region: (typeof lb.region === "number" && lb.region >= 0) ? Math.floor(lb.region) : 0,
        timeS: (typeof lb.timeS === "number" && lb.timeS > 0) ? Math.round(lb.timeS) : 1,
        level: (typeof lb.level === "number" && lb.level > 0) ? Math.floor(lb.level) : 1,
        at: (typeof lb.at === "number" && lb.at > 0) ? lb.at : Date.now(),
      };
    } else out.lastBoss = null;
    // Rune Shop: keep only known perks, whole levels within each cap.
    const rsIn = (s.runeShop && typeof s.runeShop === "object") ? s.runeShop : {};
    out.runeShop = {};
    (DATA.RUNE_SHOP || []).forEach(function (p) {
      const lv = Math.floor(Number(rsIn[p.id]) || 0);
      out.runeShop[p.id] = Math.max(0, Math.min(p.cap, lv));
    });
    // Loadouts: keep only valid slots with positive item ids.
    const loIn = Array.isArray(s.loadouts) ? s.loadouts : [];
    out.loadouts = defaultLoadouts().map(function (def) {
      const src = loIn.find(function (l) { return l && l.id === def.id; });
      const items = {};
      if (src && src.items && typeof src.items === "object") {
        Object.keys(freshEquipped()).forEach(function (slot) {
          const uid = Math.floor(Number(src.items[slot]));
          if (isFinite(uid) && uid > 0) items[slot] = uid;
        });
      }
      return { id: def.id, name: def.name, items: items };
    });
    // Season Pass: keep known tier numbers and the permanent title flag.
    const spIn = (s.seasonPass && typeof s.seasonPass === "object") ? s.seasonPass : {};
    const spClaimed = [];
    const maxTier = (DATA.SEASON_TIERS || []).length;
    (Array.isArray(spIn.claimed) ? spIn.claimed : []).forEach(function (t) {
      const n = Math.floor(Number(t));
      if (n >= 1 && n <= maxTier && spClaimed.indexOf(n) < 0) spClaimed.push(n);
    });
    out.seasonPass = {
      key: typeof spIn.key === "string" ? spIn.key : "",
      xp: (typeof spIn.xp === "number" && isFinite(spIn.xp) && spIn.xp > 0) ? Math.floor(spIn.xp) : 0,
      claimed: spClaimed,
      titleEarned: !!spIn.titleEarned,
      weeklyWeek: typeof spIn.weeklyWeek === "string" ? spIn.weeklyWeek : "",
    };
    // Friends list cache: known profile shape, one entry per uid.
    const frIn = Array.isArray(s.friends) ? s.friends : [];
    const frOut = [];
    frIn.forEach(function (f) {
      if (!f || typeof f !== "object" || typeof f.uid !== "string" || !f.uid) return;
      if (frOut.some(function (x) { return x.uid === f.uid; })) return;
      if (frOut.length >= (CONFIG.FRIENDS_CACHE_MAX || 50)) return;
      frOut.push({
        uid: f.uid.slice(0, 128),
        name: (typeof f.name === "string" && f.name) ? f.name.slice(0, 32) : "Raider",
        region: Math.max(0, Math.floor(Number(f.region) || 0)),
        level: Math.max(1, Math.floor(Number(f.level) || 1)),
        at: (typeof f.at === "number" && isFinite(f.at) && f.at > 0) ? f.at : 0,
      });
    });
    out.friends = frOut;
    // Guild Longship local record.
    const gu = (s.guild && typeof s.guild === "object") ? s.guild : {};
    out.guild = {
      code: typeof gu.code === "string" ? gu.code : "",
      name: typeof gu.name === "string" ? gu.name.slice(0, 40) : "",
      week: typeof gu.week === "string" ? gu.week : "",
      cleared: (typeof gu.cleared === "number" && isFinite(gu.cleared) && gu.cleared > 0) ? Math.floor(gu.cleared) : 0,
      claimedWeek: typeof gu.claimedWeek === "string" ? gu.claimedWeek : "",
    };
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
    if (typeof out.meta.sharedWeek !== "string") out.meta.sharedWeek = "";
    out.achievements = Array.isArray(s.achievements) ? s.achievements : [];
    out.collection = Object.assign({ jarls: {}, rarity: [0, 0, 0, 0, 0, 0], mods: {} }, s.collection || {});
    if (!out.collection.jarls || typeof out.collection.jarls !== "object") out.collection.jarls = {};
    if (!Array.isArray(out.collection.rarity) || out.collection.rarity.length !== 6) out.collection.rarity = [0, 0, 0, 0, 0, 0];
    if (!out.collection.mods || typeof out.collection.mods !== "object") out.collection.mods = {};
    if (!out.collection.uniques || typeof out.collection.uniques !== "object") out.collection.uniques = {};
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
      // INVITE_USED_KEY is kept on purpose: one invite code per device.
    } catch (e) {}
  }
  function inviteUsed() {
    try { return !!localStorage.getItem(INVITE_USED_KEY); } catch (e) { return false; }
  }
  function markInviteUsed(code) {
    try { localStorage.setItem(INVITE_USED_KEY, String(code || "1")); } catch (e) {}
  }
  function clearInviteUsed() {
    try { localStorage.removeItem(INVITE_USED_KEY); } catch (e) {}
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
  // Past weekly bests, newest week first (up to 8 weeks kept).
  function challengeHistory() {
    const all = challengeBests();
    return Object.keys(all).sort().reverse().map(function (k) { return all[k]; });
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

  // --- Rivals (a friend's score code to race, stored per week) -------
  function challengeRivals() {
    try {
      const raw = localStorage.getItem(CHALLENGE_RIVAL_KEY);
      const o = raw ? JSON.parse(raw) : {};
      return o && typeof o === "object" ? o : {};
    } catch (e) { return {}; }
  }
  function challengeRival(week) {
    const r = challengeRivals()[week];
    return r && typeof r === "object" ? r : null;
  }
  function setChallengeRival(week, code, label) {
    const parsed = typeof code === "string" ? parseChallengeCode(code) : code;
    if (!week || !parsed || parsed.week !== week) return null;
    const all = challengeRivals();
    const entry = {
      week: week, code: parsed.code,
      highestRegion: parsed.highestRegion, villageIndex: parsed.villageIndex, level: parsed.level,
      label: label ? String(label).slice(0, 16) : "", at: Date.now(),
    };
    all[week] = entry;
    const keys = Object.keys(all).sort();
    while (keys.length > 8) delete all[keys.shift()];
    try { localStorage.setItem(CHALLENGE_RIVAL_KEY, JSON.stringify(all)); } catch (e) {}
    return entry;
  }
  function clearChallengeRival(week) {
    const all = challengeRivals();
    if (!(week in all)) return false;
    delete all[week];
    try { localStorage.setItem(CHALLENGE_RIVAL_KEY, JSON.stringify(all)); } catch (e) {}
    return true;
  }
  // Flag a rival as beaten once per week when a run passes their score.
  function checkRivalBeaten(week, result) {
    const all = challengeRivals();
    const r = all[week];
    if (!r || !result || r.beatAt) return null;
    if (!(challengeScoreOf(result) > challengeScoreOf(r))) return null;
    r.beatAt = Date.now();
    all[week] = r;
    try { localStorage.setItem(CHALLENGE_RIVAL_KEY, JSON.stringify(all)); } catch (e) {}
    return r;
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
    boostUntil, mergePurchases, keepBoost, mergeInvite, mergeCollection,
    inviteUsed, markInviteUsed, clearInviteUsed,
    freshAbilities, freshSagaUpgrades, freshUnits,
    loadChallenge, weekKey, weekLabel, weekSeed, challengeCode,
    challengeBest, challengeHistory, recordChallengeBest, storageKeyFor,
    parseChallengeCode, challengeScoreOf,
    challengeRival, setChallengeRival, clearChallengeRival, checkRivalBeaten,
    KEYS: { KEY: KEY, BACKUP_KEY: BACKUP_KEY, CHALLENGE_KEY: CHALLENGE_KEY, CHALLENGE_BEST_KEY: CHALLENGE_BEST_KEY, CHALLENGE_RIVAL_KEY: CHALLENGE_RIVAL_KEY },
  };
})(typeof window !== "undefined" ? window : this);
