/* ============================================================
   VIKING RAID — systems.js
   The simulation: derived stats, village generation, combat,
   leveling, upgrades, abilities, prestige, offline progress.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const G = (global.G = global.G || {
    state: null,
    village: null,
    derived: null,
    dirty: true,
    paused: false,
    listeners: {},
    fx: null, // filled by render.js
  });

  // --- Tiny event bus ----------------------------------------------
  G.on = function (ev, cb) {
    (G.listeners[ev] = G.listeners[ev] || []).push(cb);
  };
  G.emit = function (ev, data) {
    (G.listeners[ev] || []).forEach(function (cb) {
      try { cb(data); } catch (e) { console.warn(e); }
    });
  };

  const Sys = (global.Sys = {});

  // Rune Shop perk level helper (0 when the perk is unknown).
  function runeShopLvl(s, id) {
    const def = DATA.RUNE_SHOP_BY_ID && DATA.RUNE_SHOP_BY_ID[id];
    if (!def || !s) return 0;
    const v = s.runeShop ? s.runeShop[id] : 0;
    return Math.max(0, Math.min(def.cap, Math.floor(Number(v) || 0)));
  }

  // --- Randomness (deterministic seeds in the Weekly Challenge) -----
  Sys.rand = function () {
    return G.rng ? G.rng() : Math.random();
  };

  // --- Saga bonus helpers ------------------------------------------
  function sagaBonus(kind) {
    let total = 0;
    DATA.SAGA.forEach(function (s) {
      if (s.kind === kind) total += (G.state.saga.upgrades[s.id] || 0) * s.bonusPerLevel;
    });
    return total;
  }

  function boonBonus(kind) {
    const v = G.state.valhalla;
    if (!v || !v.boons) return 0;
    let total = 0;
    DATA.BOONS.forEach(function (b) {
      if (b.kind === kind) total += (v.boons[b.id] || 0) * b.perRank;
    });
    return total;
  }
  Sys.boonBonus = boonBonus;
  Sys.offlineCapHours = function () {
    const rsOff = (G.state && !G.challengeActive && Sys.unlocked("runeshop", G.state)) ? runeShopLvl(G.state, "offline") : 0;
    return CONFIG.OFFLINE_CAP_HOURS + boonBonus("offline") + rsOff * CONFIG.RUNE_SHOP_OFFLINE_MIN / 60;
  };

  // ===========================================================
  //  REGION OATHS, SAGA PATH, RIVAL & CHRONICLE, COSMETICS
  // ===========================================================
  Sys.currentOath = function (state) {
    const s = state || G.state;
    const id = (s && s.oath) || "none";
    return (DATA.OATH_BY_ID && DATA.OATH_BY_ID[id]) || DATA.OATHS[0];
  };
  function oathFx() {
    const o = Sys.currentOath();
    return (o && o.effects) || {};
  }
  Sys.abilitySealed = function (id) {
    return oathFx().sealAbility === id;
  };

  // --- Level unlocks: features open in a gradual order of level -----
  // Uses the best level ever reached, so Set Sail and Valhalla never lock
  // a feature again. A Weekly Challenge run starts at level 1, so all stay off.
  Sys.playerLevel = function (state) {
    const s = state || G.state;
    if (!s) return 1;
    return Math.max(1, Math.floor(Number(s.level) || 1), Math.floor(Number(s.meta && s.meta.bestLevel) || 1));
  };
  Sys.unlockDef = function (id) {
    return (DATA.UNLOCK_BY_ID && DATA.UNLOCK_BY_ID[id]) || null;
  };
  Sys.unlockLevel = function (id) {
    const d = Sys.unlockDef(id);
    return d ? d.level : 0;
  };
  Sys.unlocked = function (id, state) {
    const def = Sys.unlockDef(id);
    if (!def) return true;
    return Sys.playerLevel(state) >= def.level;
  };
  Sys.nextUnlock = function (state) {
    const lvl = Sys.playerLevel(state);
    const list = DATA.UNLOCK_TRACK || [];
    for (let i = 0; i < list.length; i++) if (lvl < list[i].level) return list[i];
    return null;
  };
  Sys.unlockList = function (state) {
    const lvl = Sys.playerLevel(state);
    return (DATA.UNLOCK_TRACK || []).map(function (u) {
      return Object.assign({ unlocked: lvl >= u.level }, u);
    });
  };
  Sys.pathRevealed = function (feature, state) {
    const s = state || G.state;
    if (!s) return true;
    const claimed = (s.sagaPath && s.sagaPath.claimed) || [];
    const has = function (id) { return claimed.indexOf(id) >= 0; };
    if (feature === "storms") {
      return has("route") || has("cache") || has("sail") ||
        ((s.routeStats && ((s.routeStats.storm || 0) + (s.routeStats.cursed || 0)) > 0) || (s.highestRegion || 0) >= 1);
    }
    if (feature === "weekly") {
      if (has("cache") || has("warband") || has("sail") ||
        (s.meta && s.meta.challengeWeek) || (s.totals && (s.totals.challenges || 0) > 0)) return true;
      // Legacy saves that already played the Weekly Challenge keep the mode visible.
      try {
        if (global.State && State.challengeBest && State.loadChallenge) {
          const wk = State.weekKey();
          if (State.challengeBest(wk) || State.loadChallenge(wk)) return true;
        }
      } catch (e) {}
      return false;
    }
    if (feature === "valhalla") {
      return has("sail") || (s.saga && s.saga.totalEarned > 0) ||
        (s.valhalla && ((s.valhalla.ascensions || 0) > 0 || (s.valhalla.marks || 0) > 0));
    }
    return true;
  };

  // Claim Saga Path chapters in order; each completed chapter pays a reward.
  Sys.checkSagaPath = function () {
    const s = G.state;
    if (G.challengeActive) return []; // Weekly Challenge is a closed economy
    if (!s || !s.sagaPath || !Array.isArray(s.sagaPath.claimed) || !DATA.SAGA_PATH) return [];
    const newly = [];
    let guard = 0;
    while (guard++ < DATA.SAGA_PATH.length) {
      const next = DATA.SAGA_PATH.find(function (c) { return s.sagaPath.claimed.indexOf(c.id) < 0; });
      if (!next) break;
      let done = false;
      try { done = !!next.check(s); } catch (e) { done = false; }
      if (!done) break;
      s.sagaPath.claimed.push(next.id);
      const r = next.reward || {};
      if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
      if (r.shards) s.saga.shards += r.shards;
      if (r.goldFactor) {
        const g = Math.ceil(F.villageGold(s.region || 0, 0) * r.goldFactor);
        s.gold += g; s.totals.goldEarned += g;
      }
      newly.push(next);
    }
    if (newly.length) G.emit("path", newly);
    return newly;
  };
  Sys.pathStatus = function () {
    const s = G.state;
    const claimed = (s && s.sagaPath && s.sagaPath.claimed) || [];
    let currentFound = false;
    return DATA.SAGA_PATH.map(function (c, i) {
      const done = claimed.indexOf(c.id) >= 0;
      let cls = "locked";
      if (done) cls = "done";
      else if (!currentFound) { cls = "current"; currentFound = true; }
      let progress = done ? 1 : 0;
      if (!done && cls === "current") {
        try { progress = Math.max(0, Math.min(1, c.progress ? c.progress(s) : 0)); } catch (e) { progress = 0; }
      }
      return { id: c.id, index: i, chapter: c, state: cls, progress: progress };
    });
  };
  Sys.pathClaimed = function (id) {
    const s = G.state;
    return !!(s && s.sagaPath && s.sagaPath.claimed && s.sagaPath.claimed.indexOf(id) >= 0);
  };

  // Recurring rival Jarl + Saga Chronicle
  Sys.rival = function (state) {
    const s = state || G.state;
    const id = (s && s.rival && s.rival.id) || "hrafn";
    return (DATA.RIVAL_BY_ID && DATA.RIVAL_BY_ID[id]) || DATA.RIVALS[0];
  };
  Sys.rivalLine = function (kind, region) {
    const r = Sys.rival();
    const lines = (kind === "slain" ? r.slain : r.taunt) || [""];
    const s = G.state;
    const n = Math.max(0, (s && s.rival && s.rival.defeats) || 0);
    const idx = Math.abs(Math.floor(region || 0) + n + (kind === "slain" ? 1 : 0)) % lines.length;
    return lines[idx];
  };

  // Rival Jarl ambush: an optional duel once per region (not in the Weekly
  // Challenge). Each rival brings one rule; winning pays runes and a
  // Chronicle line, losing spends the ambush for that region.
  Sys.rivalRule = function (rival) {
    const r = rival || Sys.rival();
    return (r && r.duel) || { name: "Duel", desc: "A straight fight." };
  };
  Sys.rivalDuelReady = function () {
    const s = G.state;
    if (!s || G.challengeActive) return false;
    const v = G.village;
    if (!v || v.isBoss || v.isDuel) return false;
    if ((s.region || 0) < 1) return false;
    return !s.rival || s.rival.duelRegion !== s.region;
  };
  Sys.startRivalDuel = function () {
    if (!Sys.rivalDuelReady()) return false;
    const s = G.state;
    const r = Sys.rival();
    const rule = Sys.rivalRule(r);
    const v = Sys.genVillage(s.region, s.villageIndex);
    v.name = r.name;
    v.isBoss = false;
    v.isDuel = true;
    v.maxHp = Math.round(v.maxHp * CONFIG.RIVAL_DUEL_HP_MULT * (rule.hpMult || 1));
    v.hp = v.maxHp;
    v.dps = v.dps * CONFIG.RIVAL_DUEL_DPS_MULT * (rule.dpsMult || 1);
    v.gold = Math.ceil(v.gold * CONFIG.RIVAL_DUEL_REWARD_MULT);
    v.xp = Math.ceil(v.xp * CONFIG.RIVAL_DUEL_XP_MULT);
    v.mod = { id: "duel", name: rule.name, gold: 1, xp: 1, dps: 1 };
    if (rule.noCrit) v.mod.crit = false;
    v.tell = 0; v.tellCd = 0; v.braced = false;
    G.village = v;
    if (global.Render && global.Render.resetCombat) global.Render.resetCombat();
    G.emit("rivalDuel", { rival: r, rule: rule, region: s.region });
    return true;
  };
  Sys.addChronicle = function (text, now) {
    const s = G.state;
    if (!s || !text) return null;
    if (!Array.isArray(s.chronicle)) s.chronicle = [];
    const entry = { t: now != null ? now : Date.now(), text: String(text).slice(0, 180) };
    s.chronicle.push(entry);
    if (s.chronicle.length > 80) s.chronicle.splice(0, s.chronicle.length - 80);
    G.emit("chronicle", entry);
    return entry;
  };

  // Cosmetics (earned, no purchase needed)
  Sys.skinUnlocked = function (id, state) {
    const s = state || G.state;
    const def = DATA.SKIN_BY_ID && DATA.SKIN_BY_ID[id];
    if (!def || !s) return false;
    try { return !!def.check(s); } catch (e) { return false; }
  };
  Sys.currentSkin = function (state) {
    const s = state || (G && G.state);
    const id = (s && s.cosmetics && s.cosmetics.skin) || "default";
    if (DATA.SKIN_BY_ID[id] && (Sys.skinUnlocked(id, s) || id === "default")) return DATA.SKIN_BY_ID[id];
    return DATA.SKINS[0];
  };
  Sys.currentAccent = function () {
    try { return Sys.currentSkin().accent || "#92dbff"; } catch (e) { return "#92dbff"; }
  };
  Sys.equipSkin = function (id) {
    const s = G.state;
    if (!s || !DATA.SKIN_BY_ID[id]) return false;
    if (!Sys.skinUnlocked(id)) return false;
    if (!s.cosmetics) s.cosmetics = { skin: "default", title: "none" };
    s.cosmetics.skin = id;
    G.emit("cosmetic", { kind: "skin", id: id });
    return true;
  };
  // Profile colors (whole-game palettes). Saved in the profile, so they follow
  // export, import and cloud save. Five palettes unlock from progress.
  Sys.paletteUnlocked = function (id, state) {
    const s = state || G.state;
    const def = DATA.PALETTE_BY_ID && DATA.PALETTE_BY_ID[id];
    if (!def || !s) return false;
    try { return !!def.check(s); } catch (e) { return false; }
  };
  Sys.currentPalette = function (state) {
    const s = state || (G && G.state);
    const id = (s && s.cosmetics && s.cosmetics.palette) || "gold";
    if (DATA.PALETTE_BY_ID && DATA.PALETTE_BY_ID[id] && (id === "gold" || Sys.paletteUnlocked(id, s))) return DATA.PALETTE_BY_ID[id];
    return (DATA.PALETTE_BY_ID && DATA.PALETTE_BY_ID.gold) || DATA.PALETTES[0];
  };
  Sys.equipPalette = function (id) {
    const s = G.state;
    if (!s || !DATA.PALETTE_BY_ID || !DATA.PALETTE_BY_ID[id]) return false;
    if (!Sys.paletteUnlocked(id)) return false;
    if (!s.cosmetics) s.cosmetics = { skin: "default", title: "none", palette: "gold" };
    s.cosmetics.palette = id;
    G.emit("cosmetic", { kind: "palette", id: id });
    return true;
  };
  Sys.titleUnlocked = function (id, state) {
    const s = state || G.state;
    const def = DATA.TITLE_BY_ID && DATA.TITLE_BY_ID[id];
    if (!def || !s) return false;
    try { return !!def.check(s); } catch (e) { return false; }
  };
  Sys.currentTitle = function () {
    const s = G.state;
    const id = (s && s.cosmetics && s.cosmetics.title) || "none";
    if (DATA.TITLE_BY_ID[id] && Sys.titleUnlocked(id)) return DATA.TITLE_BY_ID[id];
    return DATA.TITLE_BY_ID.none;
  };
  Sys.equipTitle = function (id) {
    const s = G.state;
    if (!s || !DATA.TITLE_BY_ID[id]) return false;
    if (!Sys.titleUnlocked(id)) return false;
    if (!s.cosmetics) s.cosmetics = { skin: "default", title: "none" };
    s.cosmetics.title = id;
    G.emit("cosmetic", { kind: "title", id: id });
    return true;
  };

  // ===========================================================
  //  LOOT & EQUIPMENT
  // ===========================================================
  // Sum of equipped affix bonuses (recomputed each recompute()).
  function applySetBonus(b, bonus) {
    if (!bonus) return;
    ["tapPct", "crewPct", "hpPct", "crit", "critDmg", "gold", "tapFlat", "regen", "dmgReduce"].forEach(function (k) {
      if (typeof bonus[k] === "number") b[k] = (b[k] || 0) + bonus[k];
    });
  }
  function countsEquippedSets(eq) {
    const counts = {};
    for (const slot in eq) {
      const it = eq[slot];
      if (it && it.set) counts[it.set] = (counts[it.set] || 0) + 1;
    }
    return counts;
  }
  function computeEquipBonus() {
    const b = { tapPct: 0, crewPct: 0, hpPct: 0, crit: 0, critDmg: 0, gold: 0, regen: 0, tapFlat: 0, dmgReduce: 0, sets: {} };
    const eq = G.state.loot.equipped;
    for (const slot in eq) {
      const it = eq[slot];
      if (!it) continue;
      it.affixes.forEach(function (a) {
        if (!DATA.AFFIX_BY_ID[a.stat]) return;
        const v = DATA.affixValue(a, it.level);
        b[a.stat] = (b[a.stat] || 0) + v;
      });
    }
    // gear set bonuses: 2 pieces and 3 pieces
    const counts = countsEquippedSets(eq);
    for (const id in counts) {
      const def = DATA.GEAR_SET_BY_ID && DATA.GEAR_SET_BY_ID[id];
      if (!def) continue;
      if (counts[id] >= 2) applySetBonus(b, def.bonus2);
      if (counts[id] >= 3) applySetBonus(b, def.bonus3);
    }
    b.sets = counts;
    return b;
  }
  Sys.equipBonus = computeEquipBonus;
  Sys.equippedSetCounts = function () {
    return countsEquippedSets(G.state.loot.equipped);
  };

  // Special powers from equipped unique relics.
  function computeEquipPowers() {
    const powers = {};
    const eq = G.state.loot.equipped;
    for (const slot in eq) {
      const it = eq[slot];
      if (it && it.unique && DATA.UNIQUE_BY_ID && DATA.UNIQUE_BY_ID[it.unique]) {
        const p = DATA.UNIQUE_BY_ID[it.unique].power;
        if (p) powers[p] = true;
      }
    }
    return powers;
  }
  Sys.relicPower = function (power) {
    const d = ensureDerived();
    return !!(d && d.powers && d.powers[power]);
  };

  Sys.itemPower = function (it) {
    let p = 0;
    it.affixes.forEach(function (a) { p += DATA.affixValue(a, it.level); });
    p = p * (1 + it.rarity * 0.5) * (1 + it.level * 0.1);
    if (it.unique) p *= 1.25;
    return p;
  };

  Sys.genItem = function (region, opts) {
    opts = opts || {};
    const s = G.state;
    const rng = opts.rng || Sys.rand;
    const slot = DATA.SLOTS[Math.floor(rng() * DATA.SLOTS.length)].id;
    // rarity via chained promotion rolls, boosted by region depth + Fortune + bonus
    const luck = region * 0.5 + s.stats.fot * 0.1 + (opts.rarityBonus || 0);
    let tier = 0, guard = 0;
    while (tier < DATA.RARITY.length - 1 && guard++ < 50) {
      const chance = CONFIG.LOOT_PROMOTE[tier] * (1 + luck * 0.1);
      if (rng() < chance) tier++; else break;
    }
    tier = Math.min(DATA.RARITY.length - 1, tier + Math.floor(opts.rarityBonus || 0));
    const R = DATA.RARITY[tier];
    // distinct affixes
    const pool = DATA.AFFIXES.slice();
    const affixes = [];
    for (let i = 0; i < R.affixes && pool.length; i++) {
      const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      const base = pick.min + rng() * (pick.max - pick.min);
      affixes.push({ stat: pick.id, base: base, rarity: tier });
    }
    // gear set membership (never for relics; unique relics are rolled separately)
    let setId = null;
    if (slot !== "relic" && DATA.GEAR_SETS && DATA.GEAR_SETS.length && rng() < CONFIG.GEAR_SET_CHANCE) {
      setId = DATA.GEAR_SETS[Math.floor(rng() * DATA.GEAR_SETS.length)].id;
    }
    return {
      uid: s.loot.uid++,
      slot: slot,
      rarity: tier,
      level: 1,
      region: region,
      affixes: affixes,
      name: DATA.itemName(slot, tier, rng),
      locked: false,
      set: setId,
    };
  };

  // --- Unique relics: boss-drop trophies with one special power ----
  Sys.grantUnique = function (id, region) {
    const def = DATA.UNIQUE_BY_ID && DATA.UNIQUE_BY_ID[id];
    const s = G.state;
    if (!def || !s) return null;
    const rng = Sys.rand;
    const pool = DATA.AFFIXES.slice();
    const affixes = [];
    for (let i = 0; i < 3 && pool.length; i++) {
      const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      affixes.push({ stat: pick.id, base: pick.min + rng() * (pick.max - pick.min), rarity: 3 });
    }
    if (!s.collection.uniques) s.collection.uniques = {};
    s.collection.uniques[def.id] = (s.collection.uniques[def.id] || 0) + 1;
    return {
      uid: s.loot.uid++,
      slot: "relic",
      rarity: 4,
      level: 1,
      region: region || 0,
      affixes: affixes,
      name: def.name,
      locked: true,
      unique: def.id,
    };
  };
  Sys.rollUnique = function (region, opts) {
    const s = G.state;
    if (!s || !DATA.UNIQUE_RELICS) return null;
    const owned = s.collection.uniques || {};
    const pool = DATA.UNIQUE_RELICS.filter(function (u) { return !owned[u.id] && (u.minRegion || 0) <= (region || 0); });
    if (!pool.length) return null;
    const chance = (opts && opts.chance != null) ? opts.chance : CONFIG.UNIQUE_DROP_CHANCE;
    if (Sys.rand() > chance) return null;
    const def = pool[Math.floor(Sys.rand() * pool.length) % pool.length];
    return Sys.grantUnique(def.id, region);
  };

  Sys.rollDrop = function (region, isBoss) {
    const s = G.state;
    const fx = oathFx();
    const d = ensureDerived();
    let chance = isBoss ? CONFIG.LOOT_BOSS_DROP_CHANCE : CONFIG.LOOT_DROP_CHANCE;
    chance += s.stats.fot * 0.004; // Fortune = magic find
    const rt = DATA.ROUTE_BY_ID[s.route || "calm"];
    if (rt) chance += rt.dropBonus || 0;
    const st = Sys.activeStorm();
    if (st) chance += st.drop || 0;
    if (fx.dropMult) chance *= fx.dropMult;
    if (d && d.powers && d.powers.dropChance) chance *= 1.25;
    if (Sys.rand() > chance) return null;
    const rarityBonus = (isBoss ? CONFIG.LOOT_BOSS_RARITY_BONUS : 0) + (isBoss ? (fx.bossRarityBonus || 0) : 0);
    return Sys.genItem(region, { rarityBonus: rarityBonus });
  };

  function findWeakestIndex() {
    const inv = G.state.loot.inventory;
    let worstIdx = -1;
    for (let i = 0; i < inv.length; i++) {
      if (inv[i].locked || inv[i].unique) continue; // locked items and unique relics are never auto-salvaged
      if (worstIdx < 0 || Sys.itemPower(inv[i]) < Sys.itemPower(inv[worstIdx])) worstIdx = i;
    }
    return worstIdx;
  }
  function salvageInternal(it) {
    const runes = Sys.salvageValue(it);
    G.state.loot.runes += runes;
    G.state.loot.totalRunes += runes;
  }
  function makeRoom() {
    const inv = G.state.loot.inventory;
    if (inv.length < CONFIG.LOOT_INV_CAP) return true;
    const idx = findWeakestIndex();
    if (idx < 0) return false; // every slot is locked — allow a soft overflow
    const it = inv.splice(idx, 1)[0];
    salvageInternal(it);
    return true;
  }

  function addItem(item) {
    makeRoom();
    const s = G.state;
    s.loot.inventory.push(item);
    s.loot.totalDrops++;
    if (item.rarity > s.loot.bestRarity) s.loot.bestRarity = item.rarity;
    // Hall of Legends: rarity tally
    if (s.collection && s.collection.rarity) s.collection.rarity[item.rarity] = (s.collection.rarity[item.rarity] || 0) + 1;
    // auto-equip if enabled and the new item beats what's equipped
    if (s.settings.autoEquip) {
      const cur = s.loot.equipped[item.slot];
      if (!cur || Sys.itemPower(item) > Sys.itemPower(cur)) Sys.equipItem(item.uid);
    }
  }

  Sys.sellValue = function (it) {
    const R = DATA.RARITY[it.rarity];
    return Math.ceil(R.sell * (1 + 0.6 * it.level) * (1 + it.region * 0.15));
  };
  Sys.salvageValue = function (it) {
    return CONFIG.RUNES_SALVAGE_BASE + it.rarity + Math.floor(it.level / 3);
  };
  Sys.enchantCost = function (it) {
    const br = CONFIG.LOOT_ENCHANT_BASE_RUNES * (it.rarity + 1);
    const bg = CONFIG.LOOT_ENCHANT_BASE_GOLD * (it.rarity + 1);
    return {
      runes: Math.ceil(br * Math.pow(CONFIG.LOOT_ENCHANT_GROWTH, it.level - 1)),
      gold: Math.ceil(bg * Math.pow(CONFIG.LOOT_ENCHANT_GROWTH, it.level - 1) * (1 + it.region * 0.1)),
    };
  };

  function findItem(uid) {
    const s = G.state;
    const ii = s.loot.inventory.findIndex((i) => i.uid === uid);
    if (ii >= 0) return { item: s.loot.inventory[ii], loc: "inv", index: ii, slot: null };
    for (const sl in s.loot.equipped) {
      if (s.loot.equipped[sl] && s.loot.equipped[sl].uid === uid) {
        return { item: s.loot.equipped[sl], loc: "eq", index: -1, slot: sl };
      }
    }
    return null;
  }

  Sys.equipItem = function (uid) {
    const s = G.state;
    const f = findItem(uid);
    if (!f || f.loc !== "inv") return false;
    const item = f.item;
    const slot = item.slot;
    const prev = s.loot.equipped[slot];
    s.loot.equipped[slot] = item;
    s.loot.inventory.splice(f.index, 1);
    if (prev) s.loot.inventory.push(prev);
    G.dirty = true; Sys.syncShipHp(); G.emit("loot");
    return true;
  };
  Sys.unequip = function (slot) {
    const s = G.state;
    const cur = s.loot.equipped[slot];
    if (!cur) return false;
    makeRoom();
    s.loot.equipped[slot] = null;
    s.loot.inventory.push(cur);
    G.dirty = true; Sys.syncShipHp(); G.emit("loot");
    return true;
  };
  Sys.sellItem = function (uid) {
    const s = G.state;
    const f = findItem(uid);
    if (!f || f.loc !== "inv" || f.item.locked || f.item.unique) return false;
    const gold = Sys.sellValue(f.item);
    s.gold += gold;
    s.totals.goldEarned += gold;
    s.loot.inventory.splice(f.index, 1);
    G.emit("loot");
    return { gold: gold };
  };
  Sys.salvageItem = function (uid) {
    const s = G.state;
    const f = findItem(uid);
    if (!f || f.loc !== "inv" || f.item.locked || f.item.unique) return false;
    const runes = Sys.salvageValue(f.item);
    salvageInternal(f.item);
    s.loot.inventory.splice(f.index, 1);
    G.emit("loot");
    return { runes: runes };
  };

  // --- Rune Shop: permanent perks bought with runes -------------------
  Sys.runeShopLevel = function (id, state) {
    const s = state || G.state;
    return runeShopLvl(s, id);
  };
  Sys.runeShopCost = function (id, level) {
    const def = DATA.RUNE_SHOP_BY_ID && DATA.RUNE_SHOP_BY_ID[id];
    if (!def) return null;
    const lvl = (level != null) ? level : Sys.runeShopLevel(id);
    if (lvl >= def.cap) return null;
    return Math.ceil(CONFIG.RUNE_SHOP_BASE_RUNES * Math.pow(CONFIG.RUNE_SHOP_COST_GROWTH, lvl));
  };
  Sys.buyRuneShopPerk = function (id) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("runeshop", s)) return null;
    const def = DATA.RUNE_SHOP_BY_ID && DATA.RUNE_SHOP_BY_ID[id];
    if (!def) return null;
    const lvl = runeShopLvl(s, id);
    if (lvl >= def.cap) return null;
    const cost = Sys.runeShopCost(id, lvl);
    if (s.loot.runes < cost) return null;
    s.loot.runes -= cost;
    if (!s.runeShop || typeof s.runeShop !== "object") s.runeShop = {};
    s.runeShop[id] = lvl + 1;
    G.dirty = true;
    G.emit("loot");
    return { id: id, level: lvl + 1, cost: cost, name: def.name };
  };

  // --- Gear loadouts: save and swap equipped sets --------------------
  function loadoutById(s, id) {
    const arr = (s && Array.isArray(s.loadouts)) ? s.loadouts : [];
    return arr.find(function (l) { return l && l.id === id; }) || null;
  }
  Sys.loadoutCount = function (id, state) {
    const s = state || G.state;
    const lo = loadoutById(s, id);
    return (lo && lo.items) ? Object.keys(lo.items).length : 0;
  };
  Sys.saveLoadout = function (id) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("loadouts", s)) return null;
    const lo = loadoutById(s, id);
    if (!lo) return null;
    const items = {};
    Object.keys(s.loot.equipped).forEach(function (slot) {
      const it = s.loot.equipped[slot];
      if (it) items[slot] = it.uid;
    });
    const count = Object.keys(items).length;
    if (!count) return null;
    lo.items = items;
    G.dirty = true;
    return { id: id, name: lo.name, count: count };
  };
  Sys.useLoadout = function (id) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("loadouts", s)) return null;
    const lo = loadoutById(s, id);
    if (!lo || !lo.items || !Object.keys(lo.items).length) return null;
    const eq = s.loot.equipped;
    const slots = Object.keys(eq);
    // Pool every owned item by uid: inventory and equipped items.
    const owned = {};
    s.loot.inventory.forEach(function (it) { if (it) owned[it.uid] = it; });
    slots.forEach(function (sl) { if (eq[sl]) owned[eq[sl].uid] = eq[sl]; });
    const next = {};
    let equipped = 0, missing = 0;
    slots.forEach(function (sl) {
      next[sl] = null;
      const uid = lo.items[sl];
      if (uid == null) return;
      const it = owned[uid];
      if (it && it.slot === sl) { next[sl] = it; equipped++; }
      else missing++;
    });
    // Rebuild the inventory: every owned item not in the new set.
    // No item is salvaged, so a switch never destroys gear.
    const inNext = {};
    slots.forEach(function (sl) { if (next[sl]) inNext[next[sl].uid] = true; });
    const newInv = [];
    s.loot.inventory.forEach(function (it) { if (!inNext[it.uid]) newInv.push(it); });
    slots.forEach(function (sl) { const it = eq[sl]; if (it && !inNext[it.uid]) newInv.push(it); });
    s.loot.equipped = next;
    s.loot.inventory = newInv;
    G.dirty = true;
    Sys.syncShipHp();
    G.emit("loot");
    return { id: id, name: lo.name, equipped: equipped, missing: missing };
  };
  Sys.enchantItem = function (uid) {
    const s = G.state;
    const f = findItem(uid);
    if (!f) return false;
    const it = f.item;
    if (it.level >= CONFIG.LOOT_ENCHANT_MAX_LEVEL) return false;
    const cost = Sys.enchantCost(it);
    if (s.loot.runes < cost.runes || s.gold < cost.gold) return false;
    s.loot.runes -= cost.runes;
    s.gold -= cost.gold;
    it.level++;
    if (it.level > s.loot.bestEnchant) s.loot.bestEnchant = it.level;
    G.dirty = true; Sys.syncShipHp();
    Sys.daily("enchants", 1);
    G.emit("loot"); G.emit("enchant", it);
    return true;
  };
  // Toggle the protection lock on any item (inventory or equipped).
  Sys.toggleLock = function (uid) {
    const f = findItem(uid);
    if (!f) return false;
    f.item.locked = !f.item.locked;
    G.emit("loot");
    return f.item.locked;
  };

  // Preview the real stat change if this item replaces the equipped item.
  // Returns [{ key, name, before, after, delta }] for the key combat stats.
  Sys.compareEquip = function (it) {
    if (!it || !it.slot) return [];
    const s = G.state;
    const prev = s.loot.equipped[it.slot];
    const snap = function (d) {
      return {
        tapDmg: d.tapDmg, crewDps: d.crewDps, shipMaxHp: d.shipMaxHp,
        critChance: d.critChance, critMult: d.critMult, goldMult: d.goldMult,
        regenFrac: d.regenFrac, shipDmgReduce: d.shipDmgReduce || 0,
      };
    };
    const before = snap(ensureDerived());
    s.loot.equipped[it.slot] = it;
    G.dirty = true;
    const after = snap(ensureDerived());
    s.loot.equipped[it.slot] = prev;
    G.dirty = true;
    ensureDerived();
    const defs = [
      ["tapDmg", "Tap Damage"], ["crewDps", "Crew DPS"], ["shipMaxHp", "Longship HP"],
      ["critChance", "Crit Chance"], ["critMult", "Crit Damage"], ["goldMult", "Gold Bonus"],
      ["regenFrac", "Durability Regen"], ["shipDmgReduce", "Dmg Reduction"],
    ];
    return defs.map(function (x) {
      const b = before[x[0]], a = after[x[0]];
      return { key: x[0], name: x[1], before: b, after: a, delta: a - b };
    });
  };

  // expose for drop integration
  Sys._addItem = addItem;

  // ===========================================================
  //  DAILY SAGA QUESTS
  // ===========================================================
  Sys.todayKey = function (now) {
    const d = new Date(now != null ? now : Date.now());
    return d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1) + "-" + d.getUTCDate();
  };
  function dayNumber(key) {
    const p = String(key || "").split("-").map(Number);
    if (p.length !== 3 || !p[0] || !p[1] || !p[2]) return null;
    return Math.floor(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000);
  }
  Sys.genDailies = function (now) {
    const s = G.state;
    const pool = DATA.DAILY_POOL.slice();
    const quests = [];
    for (let i = 0; i < CONFIG.DAILY_QUEST_COUNT && pool.length; i++) {
      const idx = Math.floor(Sys.rand() * pool.length);
      const t = pool.splice(idx, 1)[0];
      let goal = t.goal;
      if (goal === 0) {
        const g = F.villageGold(s.region, Math.min(CONFIG.BOSS_INDEX, s.villageIndex));
        goal = Math.max(20, Math.floor(g * 8));
      }
      quests.push({
        id: t.id, track: t.track, verb: t.verb, noun: t.noun,
        goal: goal, reward: t.reward, progress: 0, claimed: false,
      });
    }
    const prevStreak = s.dailies ? s.dailies.streak : 0;
    return {
      date: Sys.todayKey(now),
      counters: { raids: 0, bosses: 0, taps: 0, gold: 0, upgrades: 0, enchants: 0 },
      quests: quests,
      streak: prevStreak,
      repair: null,
    };
  };
  Sys.streakRepairsLeft = function (now) {
    const s = G.state;
    if (!s) return 0;
    const wk = State.weekKey(now);
    const used = s.streakRepair && s.streakRepair.week === wk ? (s.streakRepair.used || 0) : 0;
    return Math.max(0, CONFIG.DAILY_STREAK_REPAIRS_PER_WEEK - used);
  };
  Sys.dailyRollover = function (now) {
    const s = G.state;
    const today = Sys.todayKey(now);
    if (!s.dailies) { s.dailies = Sys.genDailies(now); return; }
    if (s.dailies.date === today) return;
    const prev = s.dailies;
    const week = State.weekKey(now);
    const oldDay = dayNumber(prev.date);
    const newDay = dayNumber(today);
    const gap = oldDay != null && newDay != null ? Math.max(1, newDay - oldDay) : 1;
    const allClaimed = prev.quests && prev.quests.length > 0 && prev.quests.every((q) => q.claimed);
    const prevStreak = prev.streak || 0;
    const repairsLeft = Sys.streakRepairsLeft(now);
    let newStreak = 0;
    // An unused repair offer stays open through the same UTC week.
    let repair = prev.repair && prev.repair.week === week && repairsLeft > 0 ? prev.repair : null;
    if (gap === 1 && allClaimed) {
      newStreak = prevStreak + 1;
    } else {
      const brokenAt = allClaimed ? prevStreak + 1 : prevStreak;
      if (brokenAt > 0 && repairsLeft > 0 && (!repair || brokenAt > repair.streak)) {
        repair = { streak: brokenAt, missedDays: Math.max(1, gap - (allClaimed ? 1 : 0)), week: week };
      }
    }
    if (repair && newStreak >= repair.streak) repair = null;
    s.dailies = Sys.genDailies(now);
    s.dailies.streak = newStreak;
    s.dailies.repair = repair;
    G.emit("newDay", { repair: repair });
  };
  Sys.dailyLogin = function (now) {
    const s = G.state;
    if (!s || !s.meta) return null;
    const today = Sys.todayKey(now);
    if (s.meta.loginClaimedDay === today) return null;
    // streak continues only if the previous claim was yesterday
    const prevDay = s.meta.loginClaimedDay;
    const prevNum = prevDay ? dayNumber(prevDay) : null;
    const curNum = dayNumber(today);
    if (prevNum != null && curNum != null && curNum - prevNum === 1) {
      s.meta.loginStreak = (s.meta.loginStreak || 0) + 1;
    } else if (prevNum == null || curNum == null || curNum - prevNum > 1) {
      s.meta.loginStreak = 1;
    }
    if (s.meta.loginStreak > 7) s.meta.loginStreak = 1;
    const day = s.meta.loginStreak || 1;
    const gold = Math.ceil(50 * day * (1 + (s.region || 0) * 0.5));
    const runes = day % 3 === 0 ? 1 : 0;
    s.gold += gold;
    s.loot.runes += runes;
    s.meta.loginClaimedDay = today;
    G.emit("dailyLogin", { day: day, gold: gold, runes: runes });
    return { day: day, gold: gold, runes: runes };
  };
  Sys.repairDailyStreak = function (now) {
    const s = G.state;
    if (!s || !s.dailies || !s.dailies.repair) return null;
    if (Sys.streakRepairsLeft(now) <= 0) return null;
    const wk = State.weekKey(now);
    if (s.dailies.repair.week && s.dailies.repair.week !== wk) return null;
    if (!s.streakRepair || s.streakRepair.week !== wk) s.streakRepair = { week: wk, used: 0 };
    s.streakRepair.used = (s.streakRepair.used || 0) + 1;
    const restored = Math.max(s.dailies.streak || 0, s.dailies.repair.streak || 0);
    s.dailies.streak = restored;
    s.dailies.repair = null;
    G.emit("dailyRepair", { streak: restored });
    return { streak: restored, repairsLeft: Sys.streakRepairsLeft(now) };
  };
  Sys.daily = function (track, amount) {
    const s = G.state;
    if (!s.dailies) Sys.dailyRollover();
    if (!s.dailies) return;
    const c = s.dailies.counters;
    c[track] = (c[track] || 0) + (amount || 1);
    s.dailies.quests.forEach(function (q) {
      if (q.track === track) q.progress = Math.min(q.goal, (q.progress || 0) + (amount || 1));
    });
  };
  Sys.claimDaily = function (idx) {
    const s = G.state;
    if (!s.dailies || !s.dailies.quests[idx]) return null;
    const q = s.dailies.quests[idx];
    if (q.claimed || (q.progress || 0) < q.goal) return null;
    q.claimed = true;
    const r = q.reward || {};
    if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
    if (r.shards) s.saga.shards += r.shards;
    const bonusGold = Math.ceil(F.villageGold(s.region, 0) * 5);
    s.gold += bonusGold;
    s.totals.goldEarned += bonusGold;
    if (Sys.seasonAdd) Sys.seasonAdd(CONFIG.SEASON_POINTS_DAILY_QUEST);
    G.emit("dailyClaim", { quest: q, gold: bonusGold, runes: r.runes || 0, shards: r.shards || 0 });
    return { gold: bonusGold, runes: r.runes || 0, shards: r.shards || 0 };
  };

  // --- Daily raid chest ------------------------------------------------
  // Clear a few villages in a UTC day to fill the chest, then claim it.
  // Streak grows on back-to-back claim days; every Nth day pays gems too.
  Sys.ensureDailyChest = function (now) {
    const s = G.state;
    const today = Sys.todayKey(now);
    if (!s.dailyChest || typeof s.dailyChest !== "object") {
      s.dailyChest = { day: today, cleared: 0, claimed: false, streak: 0, streakDay: "" };
    }
    const c = s.dailyChest;
    if (c.day !== today) { c.day = today; c.cleared = 0; c.claimed = false; }
    return c;
  };
  Sys.raidChestKill = function (now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("chest", s)) return;
    const c = Sys.ensureDailyChest(now);
    const goal = CONFIG.DAILY_CHEST_GOAL || 3;
    if (c.cleared < goal) { c.cleared++; G.dirty = true; }
  };
  Sys.raidChestReward = function (state) {
    const s = state || G.state;
    if (!s) return { gold: 0, runes: 0 };
    return {
      gold: Math.ceil(F.villageGold(s.region || 0, 0) * (CONFIG.DAILY_CHEST_GOLD_FACTOR || 0)),
      runes: CONFIG.DAILY_CHEST_RUNES || 0,
    };
  };
  Sys.raidChestStatus = function (now) {
    const s = G.state;
    if (!s) return null;
    if (!G.challengeActive && !Sys.unlocked("chest", s)) {
      return { cleared: 0, goal: CONFIG.DAILY_CHEST_GOAL || 3, ready: false, claimed: false, streak: 0, challenge: false, locked: true, unlockLevel: Sys.unlockLevel("chest") };
    }
    const c = Sys.ensureDailyChest(now);
    const goal = CONFIG.DAILY_CHEST_GOAL || 3;
    // Show the streak as 0 after a missed day: the next claim starts again at 1.
    let streak = c.streak || 0;
    if (streak && c.streakDay) {
      const prevN = dayNumber(c.streakDay);
      const curN = dayNumber(Sys.todayKey(now));
      if (prevN != null && curN != null && curN - prevN > 1) streak = 0;
    }
    return {
      cleared: Math.min(goal, c.cleared || 0), goal: goal,
      ready: !G.challengeActive && (c.cleared || 0) >= goal && !c.claimed,
      claimed: !!c.claimed, streak: streak, challenge: !!G.challengeActive,
    };
  };
  Sys.claimRaidChest = function (now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("chest", s)) return null;
    const c = Sys.ensureDailyChest(now);
    const goal = CONFIG.DAILY_CHEST_GOAL || 3;
    if (c.claimed || (c.cleared || 0) < goal) return null;
    const today = Sys.todayKey(now);
    const prevN = c.streakDay ? dayNumber(c.streakDay) : null;
    const curN = dayNumber(today);
    c.streak = (prevN != null && curN != null && curN - prevN === 1) ? (c.streak || 0) + 1 : 1;
    c.streakDay = today;
    c.claimed = true;
    const rw = Sys.raidChestReward(s);
    const gems = (CONFIG.DAILY_CHEST_GEM_DAY && c.streak % CONFIG.DAILY_CHEST_GEM_DAY === 0) ? (CONFIG.DAILY_CHEST_GEMS || 0) : 0;
    if (rw.gold) { s.gold += rw.gold; s.totals.goldEarned += rw.gold; }
    if (rw.runes) { s.loot.runes += rw.runes; s.loot.totalRunes += rw.runes; }
    if (gems) s.gems = (s.gems || 0) + gems;
    if (Sys.seasonAdd) Sys.seasonAdd(CONFIG.SEASON_POINTS_DAILY_CHEST, now);
    G.dirty = true;
    G.emit("loot");
    return { gold: rw.gold, runes: rw.runes, gems: gems, streak: c.streak };
  };

  // --- Season Pass: free 30-day track ---------------------------------
  const SEASON_EPOCH_MS = Date.UTC(2026, 0, 1);
  Sys.seasonIndex = function (now) {
    const t = (now == null) ? Date.now() : now;
    const len = (CONFIG.SEASON_LENGTH_DAYS || 30) * 86400000;
    return Math.floor((t - SEASON_EPOCH_MS) / len);
  };
  Sys.seasonKey = function (now) {
    return "s" + Sys.seasonIndex(now);
  };
  Sys.seasonDaysLeft = function (now) {
    const t = (now == null) ? Date.now() : now;
    const len = (CONFIG.SEASON_LENGTH_DAYS || 30) * 86400000;
    const start = SEASON_EPOCH_MS + Sys.seasonIndex(t) * len;
    return Math.max(1, (CONFIG.SEASON_LENGTH_DAYS || 30) - Math.floor((t - start) / 86400000));
  };
  Sys.ensureSeason = function (now) {
    const s = G.state;
    if (!s) return null;
    const key = Sys.seasonKey(now);
    if (!s.seasonPass || typeof s.seasonPass !== "object") s.seasonPass = State.defaults().seasonPass;
    const sp = s.seasonPass;
    if (!sp.key) sp.key = key;
    else if (sp.key !== key) { sp.key = key; sp.xp = 0; sp.claimed = []; sp.weeklyWeek = ""; }
    if (!Array.isArray(sp.claimed)) sp.claimed = [];
    if (typeof sp.xp !== "number" || !isFinite(sp.xp) || sp.xp < 0) sp.xp = 0;
    if (typeof sp.weeklyWeek !== "string") sp.weeklyWeek = "";
    return sp;
  };
  Sys.seasonTierReward = function (tier, state) {
    const s = state || G.state;
    const def = (DATA.SEASON_TIERS || []).find(function (t) { return t.tier === tier; });
    if (!def || !s) return null;
    const r = def.reward || {};
    return {
      gold: r.goldMult ? Math.ceil(F.villageGold(s.region || 0, 0) * r.goldMult) : 0,
      runes: r.runes || 0,
      gems: r.gems || 0,
      title: def.title || "",
    };
  };
  Sys.seasonStatus = function (now) {
    const s = G.state;
    if (!s) return null;
    if (G.challengeActive) {
      return { challenge: true, key: Sys.seasonKey(now), xp: 0, daysLeft: Sys.seasonDaysLeft(now), tiers: [], ready: 0 };
    }
    if (!Sys.unlocked("season", s)) {
      return { challenge: false, locked: true, unlockLevel: Sys.unlockLevel("season"), key: Sys.seasonKey(now), xp: 0, daysLeft: Sys.seasonDaysLeft(now), tiers: [], ready: 0 };
    }
    const sp = Sys.ensureSeason(now);
    const tiers = (DATA.SEASON_TIERS || []).map(function (t) {
      const claimed = sp.claimed.indexOf(t.tier) >= 0;
      const unlocked = sp.xp >= t.points;
      return {
        tier: t.tier, points: t.points, unlocked: unlocked, claimed: claimed,
        ready: unlocked && !claimed, reward: Sys.seasonTierReward(t.tier, s),
      };
    });
    return {
      challenge: false, key: sp.key, xp: sp.xp, daysLeft: Sys.seasonDaysLeft(now),
      tiers: tiers, ready: tiers.filter(function (t) { return t.ready; }).length,
    };
  };
  Sys.seasonAdd = function (points, now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("season", s)) return 0;
    const add = Math.max(0, Math.floor(Number(points) || 0));
    if (!add) return 0;
    const sp = Sys.ensureSeason(now);
    const tiers = DATA.SEASON_TIERS || [];
    const cap = tiers.length ? tiers[tiers.length - 1].points : 0;
    const prev = sp.xp || 0;
    sp.xp = Math.min(cap, prev + add);
    return sp.xp - prev;
  };
  Sys.claimSeasonTier = function (tier, now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("season", s)) return null;
    const def = (DATA.SEASON_TIERS || []).find(function (t) { return t.tier === tier; });
    if (!def) return null;
    const sp = Sys.ensureSeason(now);
    if (sp.xp < def.points || sp.claimed.indexOf(tier) >= 0) return null;
    const rw = Sys.seasonTierReward(tier, s);
    if (rw.gold) { s.gold += rw.gold; s.totals.goldEarned += rw.gold; }
    if (rw.runes) { s.loot.runes += rw.runes; s.loot.totalRunes += rw.runes; }
    if (rw.gems) s.gems = (s.gems || 0) + rw.gems;
    if (def.title) sp.titleEarned = true;
    sp.claimed.push(tier);
    G.dirty = true;
    G.emit("loot");
    return { tier: tier, gold: rw.gold, runes: rw.runes, gems: rw.gems, title: def.title || "" };
  };
  // Weekly Challenge result: pays season points once per UTC week.
  Sys.claimSeasonWeekly = function (week, now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("season", s)) return 0;
    const sp = Sys.ensureSeason(now);
    const wk = week || State.weekKey(now);
    if (!wk || sp.weeklyWeek === wk) return 0;
    sp.weeklyWeek = wk;
    return Sys.seasonAdd(CONFIG.SEASON_POINTS_WEEKLY_CHALLENGE, now);
  };

  // --- Boss bounty of the day -----------------------------------------
  Sys.bossBountyReady = function (now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("bounty", s)) return false;
    const today = Sys.todayKey(now);
    const b = (s.bounty && typeof s.bounty === "object") ? s.bounty : null;
    return !(b && b.day === today && b.claimed);
  };
  Sys.bountyStatus = function (now) {
    const s = G.state;
    const locked = !!s && !G.challengeActive && !Sys.unlocked("bounty", s);
    return { available: Sys.bossBountyReady(now), mult: CONFIG.BOUNTY_RUNE_MULT || 2, challenge: !!G.challengeActive, locked: locked, unlockLevel: Sys.unlockLevel("bounty") };
  };
  Sys.claimBossBounty = function (now) {
    const s = G.state;
    if (!Sys.bossBountyReady(now)) return false;
    s.bounty = { day: Sys.todayKey(now), claimed: true };
    G.dirty = true;
    return true;
  };

  // --- Recompute all derived (static) stats -------------------------
  Sys.recompute = function () {
    const s = G.state;
    const C = CONFIG;
    const statMul = 1 + (s.saga.upgrades.allfather || 0) * 0.05;
    const strEff = s.stats.str * statMul;
    const ledEff = s.stats.led * statMul;
    const vitEff = s.stats.vit * statMul;
    const fotEff = s.stats.fot * statMul;
    const bannerMult = 1 + (s.upgrades.banner || 0) * 0.12;

    const tapBase = C.TAP_BASE + strEff * C.STR_PER_TAP;
    const tapDmg =
      tapBase *
      (1 + (s.upgrades.axe || 0) * C.AXE_TAP_PER_LEVEL) *
      bannerMult *
      (1 + sagaBonus("tap"));

    const crewDmg =
      (C.CREW_BASE_DPS + (s.upgrades.crew || 0) * C.CREW_DPS_PER_LEVEL) *
      (1 + ledEff * C.LED_CREW_BONUS) *
      bannerMult *
      (1 + sagaBonus("crew"));

    const shipMaxHp =
      (C.SHIP_BASE_HP + vitEff * C.VIT_PER_HP) *
      (1 + (s.upgrades.armor || 0) * C.ARMOR_HP_PER_LEVEL) *
      (1 + sagaBonus("hp"));

    // equipment affixes (loot system) + gear set bonuses + relic powers
    const eq = computeEquipBonus();
    const powers = computeEquipPowers();

    // warband specialists (crew units): effective power = rarity × train level × rally boost
    const wb = s.units || {};
    const unitCrewPct = Roster.power(wb.berserker) * C.CREW_BERSERKER_CREW_PCT;
    const unitTapPct = Roster.power(wb.archer) * C.CREW_ARCHER_TAP_PCT;
    const unitCrit = Roster.power(wb.archer) * C.CREW_ARCHER_CRIT;
    const shieldPower = Roster.power(wb.shieldmaiden);
    const shipDmgReduce = Math.min(C.CREW_SHIELD_REDUCE_CAP, shieldPower * C.CREW_SHIELD_REDUCE);
    const unitRegen = shieldPower * C.CREW_SHIELD_REGEN;

    // Rune Shop perks apply to the main saga only.
    const rsOn = !G.challengeActive && Sys.unlocked("runeshop", s);
    const rsTap = (rsOn ? runeShopLvl(s, "tap") : 0) * C.RUNE_SHOP_TAP_PCT;
    const rsGold = (rsOn ? runeShopLvl(s, "gold") : 0) * C.RUNE_SHOP_GOLD_PCT;
    const d = {
      statMul: statMul,
      tapDmg: (tapDmg * (1 + eq.tapPct + unitTapPct) + eq.tapFlat) * (1 + boonBonus("dmg")) * (1 + rsTap),
      crewDps: crewDmg * (1 + eq.crewPct + unitCrewPct) * (1 + boonBonus("dmg")),
      shipMaxHp: Math.max(1, shipMaxHp * (1 + eq.hpPct)),
      shipDmgReduce: Math.min(0.85, shipDmgReduce + boonBonus("guard") + (eq.dmgReduce || 0)),
      regenFrac:
        C.REGEN_BASE_FRAC + (s.upgrades.rations || 0) * C.RATIONS_REGEN_PER_LEVEL + eq.regen + unitRegen,
      critChance: Math.min(C.CRIT_CAP, C.CRIT_BASE_CHANCE + fotEff * C.FOT_CRIT_CHANCE + eq.crit + unitCrit),
      critMult: C.CRIT_BASE_MULT + (s.upgrades.mead || 0) * C.MEAD_CRIT_MULT_PER_LEVEL + eq.critDmg,
      goldMult: (1 + fotEff * C.FOT_GOLD_PER_LEVEL) * (1 + sagaBonus("gold")) * (1 + eq.gold) * (1 + boonBonus("gold")) * (1 + rsGold),
      crewInterval:
        C.CREW_BASE_INTERVAL_S * (1 - Math.min(0.6, (s.upgrades.drum || 0) * C.DRUM_SPEED_PER_LEVEL)),
      bannerMult: bannerMult,
      sagaTap: sagaBonus("tap"),
      sagaCrew: sagaBonus("crew"),
      sagaHp: sagaBonus("hp"),
      sagaGold: sagaBonus("gold"),
      equip: eq,
      powers: powers,
    };
    // Weekly Challenge mutator: one twist per week, same for every player.
    if (G.challengeActive && typeof Sys.challengeMutator === "function") {
      const mut = Sys.challengeMutator();
      if (mut) {
        d.tapDmg *= mut.tapMult;
        d.crewDps *= mut.crewMult;
        d.shipMaxHp = Math.max(1, d.shipMaxHp * mut.hpMult);
        d.goldMult *= mut.goldMult;
        d.crewInterval *= mut.crewSpeedMult;
      }
    }
    G.derived = d;
    G.dirty = false;
    return d;
  };
  function ensureDerived() {
    if (G.dirty || !G.derived) Sys.recompute();
    return G.derived;
  }

  // --- Village generation (deterministic per region/index) ---------
  Sys.genVillage = function (region, index) {
    const seed = (region * 1000 + index) * 7919 + 104729;
    const rng = DATA.rng(seed >>> 0);
    const isBoss = index === CONFIG.BOSS_INDEX;
    const type = DATA.VILLAGE_TYPES[Math.floor(rng() * DATA.VILLAGE_TYPES.length)];
    const mod = DATA.rollModifier(region, isBoss, rng);
    let name;
    if (isBoss) name = DATA.bossName(rng) + "'s Lair";
    else name = DATA.villageName(rng) + " " + type.word;

    const maxHp = F.villageHp(region, index) * type.hp * mod.hp;
    // active expedition route scales the whole region (risk-reward)
    const rt = DATA.ROUTE_BY_ID[(G.state && G.state.route) || "calm"] || DATA.ROUTES[0];
    const rHp = maxHp * rt.hp;
    const chMut = (G.challengeActive && typeof Sys.challengeMutator === "function") ? Sys.challengeMutator() : null;
    const chHp = rHp * ((isBoss && chMut) ? chMut.bossHpMult : 1);
    return {
      region: region,
      index: index,
      name: name,
      isBoss: isBoss,
      type: type,
      mod: mod,
      route: rt.id,
      maxHp: chHp,
      hp: chHp,
      gold: F.villageGold(region, index) * type.gold * mod.gold * rt.gold,
      xp: F.villageXp(region, index) * mod.xp * rt.xp,
      dps: F.villageDps(region, index) * mod.dps * rt.dps * (chMut ? chMut.dpsMult : 1),
      stagger: 0,
      staggered: false,
      fury: false,
      hitFlash: 0,
      wobble: 0,
      // boss heavy-strike warning state
      tell: 0,
      tellCd: isBoss ? CONFIG.BOSS_TELL_INTERVAL_S : 0,
      braced: false,
    };
  };

  // --- Initialize runtime from a state -----------------------------
  Sys.init = function (state) {
    G.state = state;
    // Level unlocks use the best level ever reached.
    state.meta = state.meta || {};
    const startLvl = Math.max(1, Math.floor(Number(state.level) || 1));
    if (startLvl > (Number(state.meta.bestLevel) || 0)) state.meta.bestLevel = startLvl;
    G.challengeActive = !!(state.meta && state.meta.challengeWeek);
    if (G.challengeActive) {
      // Deterministic RNG whose state persists in the save, so reloading the
      // app cannot reroll drops, crits, or daily quests.
      if (typeof state.meta.rngState !== "number") state.meta.rngState = State.weekSeed(state.meta.challengeWeek) || 1;
      G.rng = function () {
        let a = state.meta.rngState | 0;
        a = (a + 0x6d2b79f5) | 0;
        state.meta.rngState = a;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    } else {
      G.rng = null;
    }
    G.dirty = true;
    G.runtime = {
      combo: 0, comboTimer: 0, lastTap: 0, maxCombo: state.totals.maxCombo || 0,
      hitstop: 0, bossBanner: 0, regionWipe: 0, flash: 0, lastRegion: state.region,
      rage: 0, ragBuff: 0,
      frenzy: 0, frenzyTimer: 0, villageTime: 0,
    };
    ensureDerived();
    if (state.shipHp < 0 || state.shipHp > G.derived.shipMaxHp) {
      state.shipHp = G.derived.shipMaxHp;
    }
    Sys.setVillage(state.region, state.villageIndex);
    Sys.dailyRollover();
  };

  // Generate + assign the active village, triggering boss/region FX flags
  Sys.setVillage = function (region, index) {
    const prevRegion = G.runtime ? G.runtime.lastRegion : region;
    const v = Sys.genVillage(region, index);
    G.village = v;
    if (global.Render && global.Render.resetCombat) global.Render.resetCombat();
    if (G.runtime) {
      G.runtime.lastRegion = region;
      G.runtime.villageTime = 0;
      if (v.isBoss) G.runtime.bossBanner = 1.5;
      if (region !== prevRegion) G.runtime.regionWipe = 0.7;
    }
    if (v.isBoss) {
      G.emit("rivalTaunt", { rival: Sys.rival(), line: Sys.rivalLine("taunt", region), name: v.name, region: region });
    }
    return v;
  };

  // --- Current max ship HP accessor (used after recompute) ---------
  Sys.syncShipHp = function () {
    const max = ensureDerived().shipMaxHp;
    if (G.state.shipHp > max) G.state.shipHp = max;
    return G.state.shipHp;
  };

  // --- Boss tell / brace (timed defense) ----------------------------
  // A tap that lands in the final window of a boss's heavy-strike warn
  // braces the crew: the heavy blow is stopped and the boss staggers.
  // Braces cost the tap combo, so tap-spam has a real trade-off.
  Sys.brace = function () {
    const v = G.village;
    const rt = G.runtime;
    if (!v || !v.isBoss || !(v.tell > 0) || v.braced) return false;
    if (v.tell > CONFIG.BOSS_BRACE_WINDOW_S) return false;
    v.braced = true;
    if (rt) { rt.combo = 0; rt.comboTimer = 0; }
    G.emit("brace", v);
    return true;
  };
  Sys.isBossWarning = function () {
    const v = G.village;
    return !!(v && v.isBoss && v.tell > 0);
  };
  Sys.inBraceWindow = function () {
    const v = G.village;
    return !!(v && v.isBoss && v.tell > 0 && v.tell <= CONFIG.BOSS_BRACE_WINDOW_S && !v.braced);
  };
  Sys.bossHeavy = function (v) {
    v = v || G.village;
    if (!v) return false;
    const s = G.state;
    const d = ensureDerived();
    const shieldOn = !!(s.abilities.shield && s.abilities.shield.activeLeft > 0);
    const blocked = v.braced || shieldOn;
    v.braced = false;
    if (blocked) {
      // Oath of the Ironbound: bosses skip their stagger, even when braced.
      if (!oathFx().noStagger) v.stagger = Math.max(v.stagger || 0, CONFIG.BOSS_STAGGER_S);
      G.emit("bossBlocked", { village: v, byShield: shieldOn });
      return true;
    }
    const furyMult = v.fury ? CONFIG.BOSS_FURY_DPS_MULT : 1;
    const reduce = 1 - (d.shipDmgReduce || 0);
    const hit = v.dps * furyMult * reduce * CONFIG.BOSS_HEAVY_DPS_MULT;
    s.shipHp -= hit;
    if (G.runtime) G.runtime.flash = Math.max(G.runtime.flash || 0, 0.45);
    G.emit("bossHeavy", { village: v, dmg: hit });
    // A landed heavy strike can cost the warband one specialist.
    if (Sys.totalUnits() > 0) {
      const roll = G.rng || Math.random;
      if (roll() < CONFIG.UNIT_LOSS_BOSS_HEAVY) Sys.loseRandomUnit();
    }
    return false;
  };

  // --- Tap attack ---------------------------------------------------
  Sys.tap = function (px, py) {
    if (G.paused) return;
    const d = ensureDerived();
    const s = G.state;
    const v = G.village;
    const rt = G.runtime;

    // a well-timed tap braces against a boss heavy strike (no-op otherwise)
    if (v && v.isBoss) Sys.brace();

    // combo build
    rt.combo += 1;
    rt.comboTimer = CONFIG.COMBO_WINDOW_MS / 1000;
    rt.lastTap = performance.now();
    if (rt.combo > rt.maxCombo) { rt.maxCombo = rt.combo; s.totals.maxCombo = rt.maxCombo; }
    const comboMult = Math.min(CONFIG.COMBO_MULT_CAP, 1 + rt.combo * CONFIG.COMBO_MULT_PER_HIT);
    const rageMul = d.powers && d.powers.rageGain ? 1.3 : 1;
    rt.rage = Math.min(CONFIG.RAGE_CAP, rt.rage + CONFIG.RAGE_PER_TAP * rageMul);

    let dmg = d.tapDmg * comboMult * Sys.frenzyDmgMult();
    const _storm = Sys.activeStorm();
    if (_storm && _storm.dmg !== 1) dmg *= _storm.dmg;
    if (s.abilities.berserk.activeLeft > 0) dmg *= CONFIG.ABILITIES.berserk.mult;
    if (rt.ragBuff > 0) dmg *= CONFIG.RAGNAROK_BUFF_MULT;
    if (v.isBoss && v.stagger > 0) dmg *= CONFIG.BOSS_STAGGER_DMG_MULT;
    if (v.isBoss && d.powers && d.powers.bossDmg) dmg *= 1.15;
    const hexed = v.mod && v.mod.crit === false;
    const valk = s.abilities.valkyrie.activeLeft > 0;
    let crit = (!hexed || valk) && (Sys.rand() < d.critChance || valk);
    if (crit) dmg *= d.critMult;
    dmg = Math.max(1, dmg);

    v.hp -= dmg;
    v.hitFlash = 1;
    v.wobble = 1;
    s.totals.taps++;
    if (crit) s.totals.crits++;
    Sys.daily("taps", 1);

    if (G.fx) G.fx.tapImpact(px, py, dmg, crit, rt.combo);
    if (s.settings.haptics && navigator.vibrate) {
      navigator.vibrate(crit ? 22 : 8);
    }
    // combo milestone flourish
    if (rt.combo > 0 && rt.combo % CONFIG.COMBO_MILESTONE === 0 && G.fx) {
      G.fx.comboBurst(rt.combo);
      if (global.SFX && global.SFX.combo) global.SFX.combo(rt.combo);
    }
    if (crit && G.runtime) G.runtime.hitstop = Math.max(G.runtime.hitstop, CONFIG.HITSTOP_CRIT_MS / 1000);
    if (v.isBoss && G.runtime) G.runtime.hitstop = Math.max(G.runtime.hitstop, CONFIG.HITSTOP_BOSS_MS / 1000 * 0.35);
    if (G.runtime && v.hp <= 0) G.runtime.hitstop = Math.max(G.runtime.hitstop, v.isBoss ? CONFIG.HITSTOP_BOSS_MS / 1000 : CONFIG.HITSTOP_CLEAR_MS / 1000);
    if (v.hp <= 0) Sys.clearVillage();
  };

  Sys.comboMult = function () {
    const rt = G.runtime;
    if (!rt || rt.combo <= 0) return 1;
    return Math.min(CONFIG.COMBO_MULT_CAP, 1 + rt.combo * CONFIG.COMBO_MULT_PER_HIT);
  };

  // --- Ragnarök ultimate (Rage meter) -------------------------------
  Sys.rageFrac = function () { const rt = G.runtime; return rt ? Math.min(1, rt.rage / CONFIG.RAGE_CAP) : 0; };
  Sys.frenzyDmgMult = function () {
    const rt = G.runtime;
    if (!rt || rt.frenzy <= 0) return 1;
    return 1 + rt.frenzy * CONFIG.FRENZY_DMG_PER_STACK;
  };
  Sys.frenzyGoldMult = function () {
    const rt = G.runtime;
    if (!rt || rt.frenzy <= 0) return 1;
    return 1 + rt.frenzy * CONFIG.FRENZY_GOLD_PER_STACK;
  };
  Sys.frenzyWindowS = function () {
    const d = G.derived;
    return CONFIG.FRENZY_WINDOW_S + (d && d.powers && d.powers.frenzyWindow ? CONFIG.UNIQUE_FRENZY_BONUS_S : 0);
  };
  Sys.rageReady = function () { return Sys.rageFrac() >= 1; };
  Sys.ragnarokActive = function () { const rt = G.runtime; return !!(rt && rt.ragBuff > 0); };
  Sys.unleashRagnarok = function () {
    const rt = G.runtime;
    const s = G.state;
    if (!rt || rt.rage < CONFIG.RAGE_CAP || !G.village) return false;
    if (oathFx().sealRagnarok) return false;
    const d = G.derived;
    const v = G.village;
    let dmg = Math.max(v.maxHp * CONFIG.RAGNAROK_DMG_MIN_FRAC, d.crewDps * CONFIG.RAGNAROK_DMG_CREW_SECONDS);
    if (d.powers && d.powers.ragnarok) dmg *= 1.35;
    v.hp -= dmg;
    v.hitFlash = 1;
    rt.rage = 0;
    rt.ragBuff = CONFIG.RAGNAROK_BUFF_S;
    rt.flash = Math.max(rt.flash || 0, 0.85);
    if (G.fx) G.fx.ragnarok();
    if (s.settings.haptics && navigator.vibrate) navigator.vibrate([20, 40, 30, 60]);
    G.emit("ragnarok");
    if (v.hp <= 0) Sys.clearVillage();
    return true;
  };

  // --- Crew / defense simulation tick ------------------------------
  Sys.tick = function (dt) {
    if (G.paused) return;
    const rt = G.runtime;
    if (rt) rt.villageTime = (rt.villageTime || 0) + dt;
    // expire finished Rally boosts about once a second
    const nowMs = Date.now();
    if (!G._boostCheckAt || nowMs - G._boostCheckAt >= 1000) {
      G._boostCheckAt = nowMs;
      if (Sys.clearExpiredBoosts) Sys.clearExpiredBoosts(nowMs);
    }
    // hit-stop: freeze simulation briefly for impact weight
    if (rt && rt.hitstop > 0) {
      rt.hitstop = Math.max(0, rt.hitstop - dt);
      return;
    }
    // decay transient FX timers
    if (rt) {
      if (rt.bossBanner > 0) rt.bossBanner = Math.max(0, rt.bossBanner - dt);
      if (rt.regionWipe > 0) rt.regionWipe = Math.max(0, rt.regionWipe - dt);
      if (rt.flash > 0) rt.flash = Math.max(0, rt.flash - dt);
      if (rt.ragBuff > 0) rt.ragBuff = Math.max(0, rt.ragBuff - dt);
      // combo decay
      if (rt.combo > 0) {
        rt.comboTimer -= dt;
        if (rt.comboTimer <= 0) rt.combo = 0;
      }
      // plunder frenzy decay — keep clearing fast or lose the streak
      if (rt.frenzy > 0) {
        rt.frenzyTimer -= dt;
        if (rt.frenzyTimer <= 0) {
          rt.frenzy = 0;
          G.emit("frenzyEnd");
        }
      }
    }
    const d = ensureDerived();
    const s = G.state;
    const v = G.village;

    // ability timers
    Object.keys(s.abilities).forEach(function (id) {
      const a = s.abilities[id];
      if (a.activeLeft > 0) {
        a.activeLeft = Math.max(0, a.activeLeft - dt);
        if (a.activeLeft === 0) G.emit("abilityEnd", id);
      }
      if (a.cdLeft > 0) a.cdLeft = Math.max(0, a.cdLeft - dt);
    });

    // warband damage to village
    let crewDps = d.crewDps;
    let interval = d.crewInterval;
    if (s.abilities.berserk.activeLeft > 0) crewDps *= CONFIG.ABILITIES.berserk.mult;
    if (s.abilities.valkyrie.activeLeft > 0) {
      crewDps *= 1.6;
      interval *= 0.5;
    }
        const fx = oathFx();
    const powers = d.powers || {};
    let crewDmg = crewDps * dt * Sys.frenzyDmgMult();
    const _storm = Sys.activeStorm();
    if (_storm && _storm.dmg !== 1) crewDmg *= _storm.dmg;
    if (rt.ragBuff > 0) crewDmg *= CONFIG.RAGNAROK_BUFF_MULT;
    if (v.isBoss && v.stagger > 0) crewDmg *= CONFIG.BOSS_STAGGER_DMG_MULT;
    if (v.isBoss && powers.bossDmg) crewDmg *= 1.15;

    if (crewDmg > 0) {
      v.hp -= crewDmg;
      v.hitFlash = Math.min(1, v.hitFlash + 0.4);
    }

    // boss fury / stagger mechanic: below the fury threshold it staggers
    // (bonus damage window), then enrages (defenses hit far harder).
    // The Oath of the Ironbound skips the stagger and enrages early.
    if (v.isBoss) {
      const frac = Math.max(0, v.hp / v.maxHp);
      const furyFrac = fx.furyFrac || CONFIG.BOSS_FURY_HP_FRAC;
      if (fx.noStagger) {
        if (!v.fury && frac <= furyFrac) {
          v.fury = true; v.staggered = true; v.stagger = 0; v.tell = 0; v.braced = false;
          G.emit("bossFury", v);
        }
      } else {
        if (!v.staggered && !v.fury && frac <= furyFrac) {
          v.stagger = CONFIG.BOSS_STAGGER_S;
          v.staggered = true;
          v.tell = 0;
          v.tellCd = CONFIG.BOSS_TELL_INTERVAL_S;
          G.emit("bossStagger", v);
        }
        if (v.stagger > 0) {
          v.stagger = Math.max(0, v.stagger - dt);
          if (v.stagger === 0 && v.staggered && !v.fury) { v.fury = true; G.emit("bossFury", v); }
        }
      }
      // heavy-strike warning cycle (paused while staggered)
      if (v.hp > 0) {
        if (v.tell > 0) {
          const was = v.tell;
          v.tell = Math.max(0, v.tell - dt);
          // cue when the warning slides into the final brace window
          if (was > CONFIG.BOSS_BRACE_WINDOW_S && v.tell <= CONFIG.BOSS_BRACE_WINDOW_S && v.tell > 0) G.emit("braceOpen", v);
          if (v.tell === 0) Sys.bossHeavy(v);
        } else if (v.stagger <= 0) {
          v.tellCd = Math.max(0, (v.tellCd || 0) - dt);
          if (v.tellCd <= 0) {
            v.tellCd = CONFIG.BOSS_TELL_INTERVAL_S;
            v.tell = CONFIG.BOSS_TELL_WARN_S;
            v.braced = false;
            G.emit("bossTell", v);
          }
        }
      }
    }

    // enemy defense drains the longship (fury hits much harder;
    // shieldmaidens blunt the incoming damage)
    const shielded = s.abilities.shield.activeLeft > 0;
    if (!shielded) {
      const furyMult = v.fury ? CONFIG.BOSS_FURY_DPS_MULT : 1;
      const reduce = 1 - (d.shipDmgReduce || 0);
      s.shipHp -= v.dps * furyMult * reduce * dt;
    }

    // durability regen (sealed by some oaths; Yggdrasil Sprig speeds it up)
    if (!fx.noAutoHeal && s.shipHp < d.shipMaxHp) {
      const regenMul = powers.regen ? 1.6 : 1;
      s.shipHp = Math.min(d.shipMaxHp, s.shipHp + d.regenFrac * d.shipMaxHp * dt * regenMul);
    }

    // retreat / clear
    if (s.shipHp <= 0) Sys.onRetreat();
    else if (v.hp <= 0) Sys.clearVillage();
  };

  // --- Clear current village ---------------------------------------
  function clearRivalDuel(v, goldGain, xpGain) {
    const s = G.state;
    const rt = G.runtime;
    if (!s.rival) s.rival = { id: "hrafn", defeats: 0, duelWins: 0, duelRegion: -1 };
    if (typeof s.rival.duelWins !== "number") s.rival.duelWins = 0;
    s.rival.duelWins++;
    s.rival.duelRegion = v.region;
    const rival = Sys.rival();
    const rule = Sys.rivalRule(rival);
    const line = Sys.rivalLine("slain", v.region);
    const runes = Math.ceil(CONFIG.RIVAL_DUEL_RUNES_BASE + v.region * CONFIG.RIVAL_DUEL_RUNES_REGION) * Sys.yieldMult();
    s.loot.runes += runes;
    s.loot.totalRunes += runes;
    if (rt) {
      rt.hitstop = Math.max(rt.hitstop, CONFIG.HITSTOP_CLEAR_MS / 1000);
      rt.flash = 0.25;
    }
    Sys.daily("gold", goldGain);
    const drop = Sys.rollDrop(v.region, false);
    if (drop) { Sys._addItem(drop); G.emit("drop", drop); }
    Sys.addChronicle("Bestowed a duel on " + rival.name + " - " + rule.name + " (Region " + (v.region + 1) + ")");
    G.emit("clear", { gold: goldGain, xp: xpGain, boss: false, name: v.name });
    G.emit("rivalDuelWon", { rival: rival, rule: rule, line: line, runes: runes, region: v.region });
    Sys.checkLevel();
    Sys.setVillage(v.region, v.index);
    return true;
  }

  Sys.clearVillage = function () {
    const s = G.state;
    const v = G.village;
    if (!v || v.hp > 0) return;
    v.hp = 0;

    const storm = Sys.activeStorm();
    const wb = Sys.welcomeBoostMult();
    const fx = oathFx();
    const powers = (G.derived && G.derived.powers) || {};
    const ym = Sys.yieldMult();
    const wasBoss = v.isBoss;
    const eliteGold = (fx.goldMult || 1) * (wasBoss && powers.bossGold ? 1.5 : 1);
    const goldGain = Math.ceil(v.gold * G.derived.goldMult * (1 + s.hornGoldBuff) * Sys.frenzyGoldMult() * (storm ? storm.gold : 1) * wb * eliteGold * ym);
    const chMut = (G.challengeActive && typeof Sys.challengeMutator === "function") ? Sys.challengeMutator() : null;
    const xpGain = Math.ceil(v.xp * (storm ? storm.xp : 1) * wb * ym * (chMut ? chMut.xpMult : 1));
    s.gold += goldGain;
    s.xp += xpGain;
    s.totals.goldEarned += goldGain;
    s.totals.raids++;
    s.hornGoldBuff = 0;

    // Rival Jarl duel: pays a duel bounty and returns to the same village.
    if (v.isDuel) return clearRivalDuel(v, goldGain, xpGain);

    if (wasBoss) s.totals.bosses++;

    // Hall of Legends: record the fallen jarl + faced modifier
    if (s.collection) {
      if (wasBoss && s.collection.jarls) s.collection.jarls[v.name] = (s.collection.jarls[v.name] || 0) + 1;
      if (v.mod && v.mod.id !== "none" && s.collection.mods) s.collection.mods[v.mod.id] = (s.collection.mods[v.mod.id] || 0) + 1;
    }

    // impact feedback
    if (G.runtime) {
      G.runtime.hitstop = Math.max(G.runtime.hitstop, wasBoss ? CONFIG.HITSTOP_BOSS_MS / 1000 : CONFIG.HITSTOP_CLEAR_MS / 1000);
      G.runtime.flash = wasBoss ? 0.55 : 0.25;
      const rageMul = powers.rageGain ? 1.3 : 1;
      G.runtime.rage = Math.min(CONFIG.RAGE_CAP, G.runtime.rage + (wasBoss ? CONFIG.RAGE_PER_BOSS : CONFIG.RAGE_PER_CLEAR) * rageMul);
      // plunder frenzy: chain fast clears to stack the multiplier
      const rt = G.runtime;
      const inWindow = rt.frenzyTimer > 0;
      rt.frenzy = inWindow ? Math.min(CONFIG.FRENZY_MAX_STACKS, rt.frenzy + 1) : 1;
      rt.frenzyTimer = Sys.frenzyWindowS();
      if (rt.frenzy >= 2) G.emit("frenzy", rt.frenzy);
      if (rt.frenzy > (s.totals.maxFrenzy || 0)) s.totals.maxFrenzy = rt.frenzy;
    }

    // daily quest tracking + daily raid chest + guild longship clears
    Sys.daily("raids", 1);
    if (Sys.raidChestKill) Sys.raidChestKill();
    if (Sys.guildKill) Sys.guildKill();
    Sys.daily("gold", goldGain);
    if (wasBoss) {
      Sys.daily("bosses", 1);
      let runes = (Math.ceil((CONFIG.RUNES_PER_BOSS_BASE + Math.floor(v.region * CONFIG.RUNES_PER_BOSS_REGION)) * (storm ? storm.runes : 1)) +
        (fx.bossRunes || 0) + (powers.bossRunes ? 3 : 0)) * ym;
      // Boss bounty of the day: first boss lair each UTC day pays extra runes.
      let bountyRunes = 0;
      if (Sys.bossBountyReady && Sys.bossBountyReady()) {
        bountyRunes = runes * Math.max(0, (CONFIG.BOUNTY_RUNE_MULT || 2) - 1);
        runes += bountyRunes;
        if (Sys.claimBossBounty) Sys.claimBossBounty();
      }
      s.loot.runes += runes;
      s.loot.totalRunes += runes;
      if (bountyRunes) G.emit("bounty", { runes: bountyRunes, mult: CONFIG.BOUNTY_RUNE_MULT || 2, region: v.region });
      // Last boss kill card for the Summary tab share button (main saga only).
      if (!G.challengeActive) {
        s.lastBoss = {
          name: v.name,
          region: v.region,
          timeS: Math.max(1, Math.round((G.runtime && G.runtime.villageTime) || 1)),
          level: s.level || 1,
          at: Date.now(),
        };
      }
    }

    // loot drop (always after a clear; bosses always drop, rarer)
    const drop = Sys.rollDrop(v.region, wasBoss);
    if (drop) { Sys._addItem(drop); G.emit("drop", drop); }

    // treasure cache village: bonus plunder + runes (map reward)
    if (Sys.isCacheVillage(v.region, v.index)) {
      const cacheGold = Math.ceil(F.villageGold(v.region, v.index) * CONFIG.CACHE_GOLD_FACTOR * G.derived.goldMult * (fx.goldMult || 1) * wb * ym);
      const cacheRunes = (CONFIG.CACHE_RUNES_BASE + Math.floor(v.region * CONFIG.CACHE_RUNES_REGION)) * ym;
      s.gold += cacheGold;
      s.totals.goldEarned += cacheGold;
      s.loot.runes += cacheRunes;
      s.loot.totalRunes += cacheRunes;
      s.totals.caches = (s.totals.caches || 0) + 1;
      Sys.daily("caches", 1);
      G.emit("cache", { gold: cacheGold, runes: cacheRunes, name: v.name });
    }

    // region conquered: the Jarl's chest — huge gold + guaranteed item
    if (wasBoss) {
      const chestGold = Math.ceil(F.villageGold(v.region, v.index) * CONFIG.REGION_CHEST_GOLD_FACTOR * G.derived.goldMult * (fx.goldMult || 1) * wb * (fx.chestGoldMult || 1) * ym);
      s.gold += chestGold;
      s.totals.goldEarned += chestGold;
      const chestItem = Sys.genItem(v.region, { rarityBonus: CONFIG.LOOT_BOSS_RARITY_BONUS + CONFIG.REGION_CHEST_RARITY_BONUS + (fx.bossRarityBonus || 0) });
      Sys._addItem(chestItem);
      G.emit("regionChest", { gold: chestGold, item: chestItem, region: v.region });
      // unique relic trophy roll (bosses only)
      const uniq = Sys.rollUnique(v.region);
      if (uniq) {
        Sys._addItem(uniq);
        G.emit("uniqueDrop", uniq);
        G.emit("drop", uniq);
        Sys.addChronicle("Claimed the " + uniq.name + " from " + v.name + " (Region " + (v.region + 1) + ")");
      }
      // recurring rival Jarl + chronicle line
      if (!s.rival) s.rival = { id: "hrafn", defeats: 0 };
      s.rival.defeats = (s.rival.defeats || 0) + 1;
      const rival = Sys.rival();
      const line = Sys.rivalLine("slain", v.region);
      Sys.addChronicle("Slew " + rival.name + " at " + v.name + " (Region " + (v.region + 1) + ")");
      G.emit("rivalSlain", { rival: rival, line: line, name: v.name, region: v.region });
    }

    // heal ship on victory (sealed by the Oath of the Fair Wind)
    if (!fx.noAutoHeal) {
      const heal = G.derived.shipMaxHp * CONFIG.REGEN_ON_CLEAR_BONUS;
      s.shipHp = Math.min(G.derived.shipMaxHp, s.shipHp + heal);
    }

    G.emit("clear", { gold: goldGain, xp: xpGain, boss: wasBoss, name: v.name });

    // advance
    let idx = v.index + 1;
    let reg = v.region;
    if (idx >= CONFIG.VILLAGES_PER_REGION) {
      idx = 0;
      reg += 1;
    }
    s.region = reg;
    s.villageIndex = idx;
    if (reg > s.highestRegion) {
      s.highestRegion = reg;
      G.emit("newRegion", reg);
    }
    // entering a new region: the old oath ends and a new route + oath is offered
    if (idx === 0 && reg >= CONFIG.ROUTE_UNLOCK_REGION) {
      s.oath = "none";
      G.emit("routeChoice", reg);
    }

    Sys.checkLevel();
    Sys.setVillage(reg, idx);
  };

  // --- Expedition routes & region oaths ----------------------------
  Sys.chooseOath = function (id) {
    const o = DATA.OATH_BY_ID && DATA.OATH_BY_ID[id];
    if (!o) return false;
    const s = G.state;
    s.oath = id;
    if (id !== "none") {
      if (!s.oathStats) s.oathStats = {};
      s.oathStats[id] = (s.oathStats[id] || 0) + 1;
    }
    Sys.setVillage(s.region, s.villageIndex);
    G.dirty = true;
    G.emit("oath", o);
    return true;
  };
  Sys.chooseRoute = function (id) {
    const rt = DATA.ROUTE_BY_ID[id];
    if (!rt) return false;
    const s = G.state;
    s.route = id;
    if (id !== "calm") {
      if (!s.routeStats) s.routeStats = { storm: 0, cursed: 0 };
      s.routeStats[id] = (s.routeStats[id] || 0) + 1;
    }
    // re-generate the current village under the new route
    Sys.setVillage(s.region, s.villageIndex);
    G.dirty = true;
    G.emit("route", rt);
    return true;
  };

  Sys.currentRoute = function () {
    return DATA.ROUTE_BY_ID[G.state.route || "calm"] || DATA.ROUTES[0];
  };

  // --- Rune Storms (weekend events; deterministic from UTC clock) -----
  Sys.activeStorm = function (now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    if (CONFIG.STORM_ACTIVE_DAYS.indexOf(d.getUTCDay()) < 0) return null;
    // UTC week number rotates the storm; same for every player worldwide
    const week = Math.floor(t / (7 * 86400000));
    return DATA.STORMS[week % DATA.STORMS.length];
  };
  Sys.stormEndsIn = function (now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    // storm runs Fri 00:00 UTC → Mon 00:00 UTC; find next Monday 00:00 UTC
    const day = d.getUTCDay();
    const daysToMon = day === 0 ? 1 : (8 - day) % 7 || 7;
    const end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysToMon);
    return Math.max(0, end - t);
  };

  // --- Valhalla Ascension (meta-prestige above Saga) -------------------
  // Marks accrue from lifetime shards earned since the last ascension.
  Sys.marksAvailable = function () {
    const s = G.state;
    const earnedSince = Math.max(0, s.saga.totalEarned - (s.valhalla.shardsAtAscend || 0));
    return Math.floor(earnedSince / CONFIG.ASCEND_SHARDS_PER_MARK);
  };
  Sys.canAscend = function () {
    if (G.challengeActive) return false;
    return Sys.marksAvailable() >= 1;
  };
  // Ascension: sacrifice the ENTIRE saga (shards + boons tracks) for Marks.
  Sys.ascend = function () {
    if (!Sys.canAscend()) return false;
    const s = G.state;
    const gained = Sys.marksAvailable();
    s.valhalla.marks += gained;
    s.valhalla.totalMarks += gained;
    s.valhalla.ascensions += 1;
    s.valhalla.shardsAtAscend = s.saga.totalEarned;
    // burn the saga layer down with the run
    s.saga.shards = 0;
    s.saga.upgrades = State.freshSagaUpgrades ? State.freshSagaUpgrades() : {};
    DATA.SAGA.forEach(function (u) { s.saga.upgrades[u.id] = 0; });
    // full run reset (same scope as prestige)
    s.gold = 0; s.xp = 0; s.level = 1; s.unspentStatPoints = 0;
    s.stats = { str: 0, led: 0, vit: 0, fot: 0 };
    s.upgrades = {};
    DATA.UPGRADES.forEach(function (u) { s.upgrades[u.id] = 0; });
    s.units = State.freshUnits();
    s.route = "calm";
    s.oath = "none";
    if (s.rival) s.rival.duelRegion = -1;
    s.region = 0; s.villageIndex = 0; s.highestRegion = 0;
    s.shipHp = -1; s.hornGoldBuff = 0;
    s.abilities = State.freshAbilities();
    Sys.addChronicle("Ascended to Valhalla and claimed " + gained + " Mark" + (gained === 1 ? "" : "s"));
    G.dirty = true;
    Sys.init(s);
    G.emit("ascend", gained);
    return true;
  };
  Sys.boonRank = function (id) {
    return (G.state.valhalla && G.state.valhalla.boons[id]) || 0;
  };
  Sys.boonCost = function (id) {
    const b = DATA.BOON_BY_ID[id];
    return Math.ceil(b.cost * Math.pow(b.growth, Sys.boonRank(id)));
  };
  Sys.buyBoon = function (id) {
    const b = DATA.BOON_BY_ID[id];
    if (!b) return false;
    const s = G.state;
    const rank = Sys.boonRank(id);
    if (rank >= b.max) return false;
    const cost = Sys.boonCost(id);
    if (s.valhalla.marks < cost) return false;
    s.valhalla.marks -= cost;
    s.valhalla.boons[id] = rank + 1;
    G.dirty = true;
    G.emit("boon", { id: id, rank: rank + 1 });
    return true;
  };

  // --- Hall of Legends (collection log) -------------------------------
  Sys.collectionSummary = function () {
    const c = G.state.collection || { jarls: {}, rarity: [0,0,0,0,0,0], mods: {} };
    const jarlNames = Object.keys(c.jarls || {});
    let jarlKills = 0;
    jarlNames.forEach(function (n) { jarlKills += c.jarls[n]; });
    const raritiesFound = (c.rarity || []).filter(function (n) { return n > 0; }).length;
    const modsFaced = Object.keys(c.mods || {}).length;
    const modsTotal = DATA.MODIFIERS.filter(function (m) { return m.id !== "none"; }).length;
    return {
      jarlNames: jarlNames,
      jarlKills: jarlKills,
      raritiesFound: raritiesFound,
      modsFaced: modsFaced,
      modsTotal: modsTotal,
      // completion score: every trophy category weighs in
      score: jarlNames.length * 3 + raritiesFound * 2 + modsFaced,
    };
  };
  // Hall collection rewards: one-time claims for collection milestones.
  Sys.collectionRewardAvailable = function (id, state) {
    const s = state || G.state;
    const def = (DATA.COLLECTION_REWARDS || []).find(function (r) { return r.id === id; });
    if (!def || !s || G.challengeActive) return false;
    if ((s.collectionRewards || []).indexOf(id) >= 0) return false;
    try { return !!def.check(s); } catch (e) { return false; }
  };
  Sys.claimCollectionReward = function (id) {
    const s = G.state;
    if (!s || G.challengeActive) return null;
    if (!Sys.collectionRewardAvailable(id, s)) return null;
    const def = (DATA.COLLECTION_REWARDS || []).find(function (r) { return r.id === id; });
    const r = def.reward || {};
    if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
    if (r.gold) { s.gold += r.gold; s.totals.goldEarned += r.gold; }
    if (r.gems) s.gems = (s.gems || 0) + r.gems;
    if (!Array.isArray(s.collectionRewards)) s.collectionRewards = [];
    s.collectionRewards.push(id);
    G.dirty = true;
    G.emit("loot");
    return { id: id, name: def.name, runes: r.runes || 0, gold: r.gold || 0, gems: r.gems || 0, title: def.title || "" };
  };

  // --- Saga Chart (region map) ---------------------------------------
  // Deterministic treasure-cache villages for a region (never the boss).
  Sys.cacheIndices = function (region) {
    const rng = DATA.rng(((region + 13) * 15731 + 789221) >>> 0);
    const picks = [];
    while (picks.length < CONFIG.CACHES_PER_REGION) {
      const i = Math.floor(rng() * CONFIG.BOSS_INDEX); // 0..boss-1
      if (picks.indexOf(i) < 0) picks.push(i);
    }
    picks.sort(function (a, b) { return a - b; });
    return picks;
  };

  Sys.isCacheVillage = function (region, index) {
    return Sys.cacheIndices(region).indexOf(index) >= 0;
  };

  // Node list powering the map screen. Scouting: current + MAP_SCOUT_AHEAD
  // villages are revealed; the rest lie under fog (bosses always loom visible).
  Sys.regionNodes = function () {
    const s = G.state;
    const region = s.region;
    const caches = Sys.cacheIndices(region);
    const nodes = [];
    for (let i = 0; i < CONFIG.VILLAGES_PER_REGION; i++) {
      const v = Sys.genVillage(region, i);
      const cleared = i < s.villageIndex;
      const current = i === s.villageIndex;
      const scouted = v.isBoss || cleared || current || i <= s.villageIndex + CONFIG.MAP_SCOUT_AHEAD;
      nodes.push({
        index: i,
        name: scouted ? v.name : "Uncharted",
        isBoss: v.isBoss,
        cache: caches.indexOf(i) >= 0 && (scouted || cleared),
        mod: scouted && v.mod && v.mod.id !== "none" ? v.mod : null,
        gold: scouted ? v.gold : 0,
        cleared: cleared,
        current: current,
        scouted: scouted,
      });
    }
    return nodes;
  };

  // --- Retreat (longship overwhelmed) ------------------------------
  Sys.onRetreat = function () {
    const s = G.state;
    s.shipHp = G.derived.shipMaxHp * 0.6;
    // A retreat costs the warband a share of its specialists.
    const lostUnits = Sys.loseUnitsFraction(CONFIG.UNIT_LOSS_PER_RETREAT);
    const dv = G.village;
    if (dv && dv.isDuel) {
      // The ambush is spent for this region; the village you left waits again.
      if (!s.rival) s.rival = { id: "hrafn", defeats: 0, duelWins: 0, duelRegion: -1 };
      s.rival.duelRegion = dv.region;
      Sys.addChronicle(Sys.rival().name + " broke your duel and drove the warband back (Region " + (dv.region + 1) + ")");
      Sys.setVillage(dv.region, dv.index);
      G.emit("retreat", { lost: lostUnits.length });
      return;
    }
    if (G.village) {
      G.village.hp = G.village.maxHp; // must re-defeat
      G.village.hitFlash = 0;
    }
    G.emit("retreat", { lost: lostUnits.length });
  };

  // --- Instant repair (gold) ---------------------------------------
  Sys.repair = function () {
    const s = G.state;
    const d = ensureDerived();
    if (s.shipHp >= d.shipMaxHp) return false;
    const cost = Math.max(5, Math.ceil(F.villageGold(s.region, s.villageIndex) * CONFIG.REPAIR_GOLD_FRAC));
    if (s.gold < cost) return false;
    s.gold -= cost;
    s.shipHp = d.shipMaxHp;
    G.emit("repair");
    return true;
  };

  // --- Leveling ----------------------------------------------------
  Sys.checkLevel = function () {
    const s = G.state;
    let leveled = false;
    while (s.xp >= F.xpForLevel(s.level)) {
      s.xp -= F.xpForLevel(s.level);
      s.level++;
      s.unspentStatPoints += CONFIG.STAT_POINTS_PER_LEVEL;
      leveled = true;
    }
    s.meta = s.meta || {};
    if (s.level > (Number(s.meta.bestLevel) || 1)) s.meta.bestLevel = s.level;
    if (leveled) G.emit("levelup", s.level);
    return leveled;
  };

  Sys.allocStat = function (id) {
    const s = G.state;
    if (s.unspentStatPoints <= 0) return false;
    if (s.stats[id] == null) return false;
    s.stats[id]++;
    s.unspentStatPoints--;
    G.dirty = true;
    Sys.syncShipHp();
    G.emit("stat");
    return true;
  };

  // --- Upgrades ----------------------------------------------------
  Sys.upgradeCost = function (id, level) {
    const def = DATA.UPGRADES.find((u) => u.id === id);
    return F.upgradeCost(def.baseCost, def.growth, level);
  };

  // returns how many of an upgrade we can buy with current gold (max `cap`)
  Sys.maxAffordable = function (id, cap) {
    const s = G.state;
    const def = DATA.UPGRADES.find((u) => u.id === id);
    let lvl = s.upgrades[id] || 0;
    let gold = s.gold;
    let count = 0;
    cap = cap || 100000;
    while (count < cap) {
      const cost = F.upgradeCost(def.baseCost, def.growth, lvl);
      if (gold < cost) break;
      gold -= cost;
      lvl++;
      count++;
    }
    return { count: count, spent: s.gold - gold, nextCost: F.upgradeCost(def.baseCost, def.growth, lvl) };
  };

  Sys.buyUpgrade = function (id, qty) {
    const s = G.state;
    const def = DATA.UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const aff = Sys.maxAffordable(id, qty === "max" ? 100000 : qty || 1);
    if (aff.count <= 0) return false;
    s.gold -= aff.spent;
    s.upgrades[id] = (s.upgrades[id] || 0) + aff.count;
    Sys.daily("upgrades", aff.count);
    G.dirty = true;
    Sys.syncShipHp();
    G.emit("upgrade", { id: id, count: aff.count });
    return true;
  };

  // --- Warband specialists (crew units) ----------------------------
  // Each unit type is a Roster entry (see roster.js): counts per rarity
  // tier, a Train level and a temporary Rally boost. Units can be lost in
  // battle. The same Roster functions can back other collections later.
  function unitEntry(id) {
    const s = G.state;
    if (!s.units) s.units = {};
    const e = Roster.entry(s.units[id]);
    s.units[id] = e;
    return e;
  }
  function unitEntryRead(id, state) {
    const s = state || G.state;
    return Roster.entry(s && s.units && s.units[id]);
  }
  Sys.unitCount = function (id, state) { return Roster.count(unitEntryRead(id, state)); };
  Sys.unitPower = function (id, state, now) { return Roster.power(unitEntryRead(id, state), now); };
  Sys.unitLevel = function (id, state) { return unitEntryRead(id, state).level; };
  Sys.unitTiers = function (id, state) { return unitEntryRead(id, state).tiers.slice(); };

  Sys.unitCost = function (id, count) {
    const def = DATA.UNIT_BY_ID[id];
    return F.upgradeCost(def.baseCost, def.growth, count);
  };

  Sys.unitUnlocked = function (id) {
    const def = DATA.UNIT_BY_ID[id];
    return !!def && G.state.level >= def.unlockLevel;
  };

  // Better rarity odds as the saga grows: regions reached + bosses defeated.
  Sys.unitLuck = function (state) {
    const s = state || G.state;
    if (!s) return 0;
    const regionLuck = (s.highestRegion || 0) * CONFIG.UNIT_RARITY_LUCK_REGION;
    const bossLuck = Math.min(0.2, ((s.totals && s.totals.bosses) || 0) * CONFIG.UNIT_RARITY_LUCK_BOSS);
    return Math.min(1, regionLuck + bossLuck);
  };

  // how many of a unit we can hire with current gold (max `cap`)
  Sys.unitMaxAffordable = function (id, cap) {
    const s = G.state;
    const def = DATA.UNIT_BY_ID[id];
    let n = Sys.unitCount(id);
    let gold = s.gold;
    let count = 0;
    cap = cap || 100000;
    while (count < cap) {
      const cost = F.upgradeCost(def.baseCost, def.growth, n);
      if (gold < cost) break;
      gold -= cost;
      n++;
      count++;
    }
    return { count: count, spent: s.gold - gold, nextCost: F.upgradeCost(def.baseCost, def.growth, n) };
  };

  // Acquire: every hire rolls a rarity tier (luck improves with progress).
  Sys.hireUnit = function (id, qty) {
    const s = G.state;
    const def = DATA.UNIT_BY_ID[id];
    if (!def || !Sys.unitUnlocked(id)) return false;
    const aff = Sys.unitMaxAffordable(id, qty === "max" ? 100000 : qty || 1);
    if (aff.count <= 0) return false;
    s.gold -= aff.spent;
    const e = unitEntry(id);
    const roll = G.rng || Math.random;
    const luck = Sys.unitLuck();
    const rolled = [0, 0, 0, 0, 0, 0];
    let best = 0;
    for (let i = 0; i < aff.count; i++) {
      const r = Roster.rollRarity(roll, luck);
      Roster.add(e, r, 1);
      rolled[r] += 1;
      if (r > best) best = r;
    }
    Sys.lastHire = { id: id, count: aff.count, best: best, rolled: rolled };
    Sys.daily("hires", aff.count);
    G.dirty = true;
    G.emit("hire", { id: id, count: aff.count, best: best });
    return true;
  };

  Sys.totalUnits = function () {
    const s = G.state;
    let total = 0;
    DATA.UNITS.forEach(function (def) { total += Roster.count(s.units && s.units[def.id]); });
    return total;
  };

  // Upgrade: Train raises one unit type's level (+10% power per level).
  Sys.unitTrainCost = function (id) {
    const def = DATA.UNIT_BY_ID[id];
    if (!def) return Infinity;
    const e = unitEntryRead(id);
    return Math.ceil(def.baseCost * CONFIG.UNIT_TRAIN_BASE_MULT * Math.pow(CONFIG.UNIT_TRAIN_GROWTH, Math.max(0, e.level - 1)));
  };
  Sys.unitTrainMaxed = function (id) { return unitEntryRead(id).level >= CONFIG.UNIT_TRAIN_MAX; };
  Sys.unitTrain = function (id) {
    const s = G.state;
    if (!DATA.UNIT_BY_ID[id] || !Sys.unitUnlocked(id)) return false;
    const e = unitEntry(id);
    if (Roster.count(e) <= 0) return false;
    if (e.level >= CONFIG.UNIT_TRAIN_MAX) return false;
    const cost = Sys.unitTrainCost(id);
    if (s.gold < cost) return false;
    s.gold -= cost;
    e.level += 1;
    G.dirty = true;
    G.emit("unitTrain", { id: id, level: e.level });
    return true;
  };

  // Boost: Rally doubles that unit type's power for 10 minutes.
  Sys.unitBoostCost = function (id) {
    if (!DATA.UNIT_BY_ID[id]) return Infinity;
    const n = Sys.unitCount(id);
    return Math.max(50, Math.ceil(Sys.unitCost(id, n) * CONFIG.UNIT_BOOST_COST_MULT));
  };
  Sys.unitBoostLeft = function (id, now) {
    return Roster.boostLeft(unitEntryRead(id), now);
  };
  Sys.unitBoost = function (id) {
    const s = G.state;
    if (!DATA.UNIT_BY_ID[id] || !Sys.unitUnlocked(id)) return false;
    const e = unitEntry(id);
    if (Roster.count(e) <= 0) return false;
    if (Roster.isBoosted(e)) return false;
    const cost = Sys.unitBoostCost(id);
    if (s.gold < cost) return false;
    s.gold -= cost;
    Roster.boost(e, CONFIG.UNIT_BOOST_MS);
    G.dirty = true;
    G.emit("unitBoost", { id: id, until: e.boostUntil });
    return true;
  };

  // Drop a finished Rally boost so recompute stops doubling the power.
  Sys.clearExpiredBoosts = function (now) {
    const s = G.state;
    if (!s || !s.units) return 0;
    const t = now == null ? Date.now() : now;
    let changed = 0;
    DATA.UNITS.forEach(function (def) {
      const raw = s.units[def.id];
      if (raw && typeof raw === "object" && raw.boostUntil > 0 && raw.boostUntil <= t) {
        raw.boostUntil = 0;
        changed++;
      }
    });
    if (changed) G.dirty = true;
    return changed;
  };

  // Losses: one random living specialist falls (weighted across types/rarities).
  Sys.loseRandomUnit = function () {
    const s = G.state;
    let total = 0;
    DATA.UNITS.forEach(function (def) { total += Roster.count(s.units && s.units[def.id]); });
    if (total <= 0) return null;
    const roll = G.rng || Math.random;
    let pick = Math.floor(roll() * total);
    let id = null;
    for (let i = 0; i < DATA.UNITS.length; i++) {
      const def = DATA.UNITS[i];
      const n = Roster.count(s.units && s.units[def.id]);
      if (pick < n) { id = def.id; break; }
      pick -= n;
    }
    if (!id) return null;
    const e = unitEntry(id);
    const rarity = Roster.take(e, roll);
    if (rarity < 0) return null;
    G.dirty = true;
    G.emit("unitLost", { id: id, rarity: rarity });
    return { id: id, rarity: rarity };
  };
  // Lose a share of the warband (retreat). Returns the list of losses.
  Sys.loseUnitsFraction = function (frac) {
    const out = [];
    const total = Sys.totalUnits();
    if (total <= 0) return out;
    const count = Math.max(1, Math.ceil(total * Math.max(0, Number(frac) || 0)));
    for (let i = 0; i < count && i < total; i++) {
      const lost = Sys.loseRandomUnit();
      if (!lost) break;
      out.push(lost);
    }
    return out;
  };

  // --- Abilities ---------------------------------------------------
  Sys.abilityCooldown = function (id) {
    const def = CONFIG.ABILITIES[id];
    if (!def) return 0;
    const d = ensureDerived();
    const p = (d && d.powers) || {};
    const fx = oathFx();
    let cd = def.cooldownS * (fx.cooldownMult || 1);
    if (id === "horn" && p.hornCd) cd *= 0.75;
    if (id === "shield" && p.shieldCd) cd *= 0.75;
    return cd;
  };
  Sys.abilityReady = function (id) {
    const s = G.state;
    const def = CONFIG.ABILITIES[id];
    if (!def) return false;
    if (G.challengeActive && typeof Sys.challengeMutator === "function") {
      const mut = Sys.challengeMutator();
      if (mut && mut.noAbilities) return false;
    }
    if (Sys.abilitySealed(id)) return false;
    if (s.level < def.unlockLevel) return false;
    const a = s.abilities[id];
    return a.cdLeft <= 0 && a.activeLeft <= 0;
  };

  Sys.activateAbility = function (id) {
    const s = G.state;
    const def = CONFIG.ABILITIES[id];
    if (!def || !Sys.abilityReady(id)) return false;
    const a = s.abilities[id];
    a.activeLeft = def.durationS;
    a.cdLeft = Sys.abilityCooldown(id);
    if (s.settings.haptics && navigator.vibrate) navigator.vibrate([10, 30, 20]);

    if (id === "horn") {
      // instant burst of crew damage + gold buff on next clear
      const burst = G.derived.crewDps * 30;
      if (G.village) G.village.hp -= burst;
      s.hornGoldBuff = Math.max(s.hornGoldBuff, 0.6);
      if (G.fx && G.village) G.fx.abilityBurst(G.village);
      if (G.village && G.village.hp <= 0) Sys.clearVillage();
    } else if (id === "berserk" || id === "valkyrie") {
      if (G.fx) G.fx.abilityAura(id);
    }
    if (global.Render && global.Render.swingPlayer) global.Render.swingPlayer();
    G.emit("ability", id);
    return true;
  };

  // --- Prestige (Saga) ---------------------------------------------
  Sys.canPrestige = function () {
    if (G.challengeActive) return false; // Weekly Challenge score is the run itself
    return G.state.highestRegion >= CONFIG.SAGA_MIN_REGION;
  };
  Sys.sagaGain = function () {
    return Math.ceil(F.sagaShardsFor(G.state.highestRegion) * (1 + boonBonus("shards")));
  };

  Sys.doPrestige = function () {
    if (!Sys.canPrestige()) return false;
    const s = G.state;
    const gain = Sys.sagaGain();
    s.saga.shards += gain;
    s.saga.totalEarned += gain;

    // reset progression, keep saga + totals + settings + meta
    s.gold = 0;
    s.xp = 0;
    s.level = 1;
    s.unspentStatPoints = 0;
    s.stats = { str: 0, led: 0, vit: 0, fot: 0 };
    s.upgrades = {};
    DATA.UPGRADES.forEach((u) => (s.upgrades[u.id] = 0));
    s.units = State.freshUnits();
    s.route = "calm";
    s.oath = "none";
    if (s.rival) s.rival.duelRegion = -1;
    s.region = 0;
    s.villageIndex = 0;
    s.highestRegion = 0;
    s.shipHp = -1;
    s.hornGoldBuff = 0;
    s.abilities = State.freshAbilities();
    Sys.addChronicle("Set sail for new lands and earned " + gain + " Saga Shard" + (gain === 1 ? "" : "s"));
    G.dirty = true;
    Sys.init(s);
    G.emit("prestige", gain);
    return true;
  };

  // --- Saga upgrades -----------------------------------------------
  Sys.sagaCost = function (id, level) {
    const def = DATA.SAGA.find((u) => u.id === id);
    return Math.ceil(def.baseCost * Math.pow(CONFIG.SAGA_UPGRADE_COST_GROWTH, level));
  };
  Sys.buySaga = function (id) {
    const s = G.state;
    const lvl = s.saga.upgrades[id] || 0;
    const cost = Sys.sagaCost(id, lvl);
    if (s.saga.shards < cost) return false;
    s.saga.shards -= cost;
    s.saga.upgrades[id] = lvl + 1;
    G.dirty = true;
    Sys.syncShipHp();
    G.emit("sagaUpgrade", id);
    return true;
  };

  // --- Returning-player catch-up & offline progress -----------------
  Sys.activateWelcomeBoost = function (now) {
    const w = G.state && G.state.welcomeBack;
    if (!w || !(w.pending > 0)) return 0;
    const t = now != null ? now : Date.now();
    w.until = Math.max(w.until || 0, t + w.pending);
    w.pending = 0;
    return w.until;
  };
  Sys.welcomeBoostLeft = function (now) {
    const w = G.state && G.state.welcomeBack;
    if (!w || !w.until) return 0;
    const t = now != null ? now : Date.now();
    return Math.max(0, w.until - t);
  };
  Sys.welcomeBoostMult = function (now) {
    return Sys.welcomeBoostLeft(now) > 0 ? 1 + CONFIG.WELCOME_BACK_BONUS : 1;
  };

  // --- Paid boost: Odin's Favor (24h x3 yields, Google Play purchase) --
  Sys.yieldsX3Until = function () {
    const v = G.state && G.state.purchases && Number(G.state.purchases.yieldsX3Until);
    return isFinite(v) && v > 0 ? v : 0;
  };
  Sys.hasYieldsX3 = function (now) {
    const t = now != null ? now : Date.now();
    return Sys.yieldsX3Until() > t;
  };
  Sys.yieldsX3Left = function (now) {
    const t = now != null ? now : Date.now();
    return Math.max(0, Sys.yieldsX3Until() - t);
  };
  // --- Rewarded video gems (watched in the Play app) --------------------
  // Each completed video pays 💎 gems. The number of videos per UTC day is
  // capped by CONFIG.AD_DAILY_LIMIT and resets at 00:00 UTC.
  Sys.adDailyCount = function (now) {
    const t = now != null ? now : Date.now();
    const d = G.state && G.state.adDaily;
    if (!d || d.day !== Sys.todayKey(t)) return 0;
    return Math.max(0, Math.floor(Number(d.count) || 0));
  };
  Sys.adVideosLeft = function (now) {
    const limit = Math.max(0, Math.floor(CONFIG.AD_DAILY_LIMIT || 0));
    return Math.max(0, limit - Sys.adDailyCount(now));
  };
  Sys.adGemsReward = function () {
    return Math.max(1, Math.floor(CONFIG.AD_GEMS_REWARD || 1));
  };
  // A video can be watched when no Weekly Challenge run is active and the
  // daily limit is not reached. Odin's Favor does not block gems.
  Sys.adRewardReady = function (now) {
    if (G.challengeActive) return false;
    return Sys.adVideosLeft(now) > 0;
  };
  Sys.grantAdReward = function (now) {
    if (!Sys.adRewardReady(now)) return null;
    const t = now != null ? now : Date.now();
    const s = G.state;
    const day = Sys.todayKey(t);
    if (!s.adDaily || typeof s.adDaily !== "object" || s.adDaily.day !== day) {
      s.adDaily = { day: day, count: 0 };
    }
    const gems = Sys.adGemsReward();
    s.adDaily.count = Math.max(0, Math.floor(Number(s.adDaily.count) || 0)) + 1;
    s.gems = Math.max(0, Math.floor(Number(s.gems) || 0)) + gems;
    G.dirty = true;
    return { gems: gems, left: Sys.adVideosLeft(t) };
  };

  // --- Gems: spend them on stat points -----------------------------------
  // One gem price buys one stat point (unspentStatPoints). The player then
  // assigns it to Strength, Leadership, Vitality or Fortune with + like a
  // level-up point. Off in the Weekly Challenge (closed economy).
  Sys.gemStatCost = function () {
    return Math.max(1, Math.floor(CONFIG.GEM_STAT_COST || 1));
  };
  Sys.canBuyStatPoint = function () {
    if (G.challengeActive) return false;
    return (Number(G.state && G.state.gems) || 0) >= Sys.gemStatCost();
  };
  Sys.buyStatPoint = function () {
    if (!Sys.canBuyStatPoint()) return false;
    const s = G.state;
    s.gems -= Sys.gemStatCost();
    s.unspentStatPoints = (Number(s.unspentStatPoints) || 0) + 1;
    G.dirty = true;
    G.emit("stat");
    return true;
  };

  // Gold and XP yield multiplier: x3 while Odin's Favor runs, else x1.
  // Stays 1 in the Weekly Challenge so every run and score stays fair.
  Sys.yieldMult = function (now) {
    const t = now != null ? now : Date.now();
    if (G.challengeActive) return 1;
    if (Sys.yieldsX3Until() > t) return CONFIG.SHOP_YIELDS_X3_MULT || 3;
    return 1;
  };

  Sys.applyOffline = function (offlineMs, now, opts) {
    if (G.challengeActive) return null; // no offline progress inside the Weekly Challenge
    const t = now != null ? now : Date.now();
    const s = G.state;
    const capHours = Sys.offlineCapHours();
    const capped = Math.min(offlineMs, capHours * 3600 * 1000);
    const seconds = capped / 1000;
    if (seconds < 10) return null;
    const d = ensureDerived();
    // Offline haul: x3 if Odin's Favor was running when the player left
    // (the boost may run out during the break); else x1.
    const leftAt = t - Math.max(0, offlineMs);
    const boostPaid = Sys.yieldsX3Until() > leftAt;
    const ym = G.challengeActive ? 1 : (boostPaid ? (CONFIG.SHOP_YIELDS_X3_MULT || 3) : 1);
    const goal = (DATA.AWAY_GOAL_BY_ID && DATA.AWAY_GOAL_BY_ID[s.offlineGoal]) || DATA.AWAY_GOALS[0];
    const crew = d.crewDps * CONFIG.OFFLINE_EFFICIENCY;
    const rawGold = crew * seconds;
    // 60 villages' worth of gold at 8h, raised in step with Mimir's Vigil so
    // longer breaks pay out more. This is the haul brought home; the march
    // below handles depth, caches, runes, and gear.
    const cap = F.villageGold(s.region, s.villageIndex) * 60 * (capHours / CONFIG.OFFLINE_CAP_HOURS);
    const valueCapped = rawGold > cap;
    const baseGold = Math.floor(valueCapped ? cap : rawGold);
    const gold = Math.floor(baseGold * (goal.goldMult || 1) * ym);
    const xp = Math.floor(baseGold * 0.5 * ym);
    s.gold += gold;
    s.xp += xp;
    s.totals.goldEarned += gold;
    Sys.checkLevel();

    // --- Real offline raids: the crew marches, clears villages, opens
    // caches, and finds gear until the time budget or a boss wall stops it.
    const startRegion = s.region, startIndex = s.villageIndex;
    const power = Math.max(1e-6, d.crewDps * CONFIG.OFFLINE_EFFICIENCY * (goal.paceMult || 1));
    const maxClears = Math.max(1, Math.ceil(CONFIG.OFFLINE_MAX_VILLAGES_PER_8H * (capHours / CONFIG.OFFLINE_CAP_HOURS)));
    const maxDrops = Math.max(1, Math.ceil((goal.maxDrops || 3) * (capHours / CONFIG.OFFLINE_CAP_HOURS)));
    const roll = function () { return Sys.rand(); };
    let simR = s.region, simI = s.villageIndex;
    let remaining = seconds, elapsed = 0;
    let cleared = 0, caches = 0, bosses = 0, runes = 0, steps = 0;
    const items = [];
    const timeline = [];
    let heldBoss = null;
    const dropChance = Math.min(1, CONFIG.OFFLINE_DROP_CHANCE * (goal.dropMult || 1));
    while (remaining > 0 && steps < maxClears && steps < 500) {
      const sv = Sys.genVillage(simR, simI);
      let need = sv.maxHp / power;
      if (sv.isBoss) need *= CONFIG.OFFLINE_BOSS_PREP_MULT;
      if (remaining < need) {
        if (sv.isBoss) heldBoss = sv.name;
        break;
      }
      remaining -= need;
      elapsed += need;
      steps++;
      cleared++;
      if (Sys.isCacheVillage(simR, simI)) {
        caches++;
        const cr = (CONFIG.CACHE_RUNES_BASE + Math.floor(simR * CONFIG.CACHE_RUNES_REGION)) * ym;
        runes += cr;
        timeline.push({ at: Math.round(elapsed), text: "💰 Plundered the cache at " + sv.name + " (+" + cr + " 🔮)" });
      }
      if (sv.isBoss) {
        bosses++;
        const br = Math.ceil(CONFIG.RUNES_PER_BOSS_BASE + Math.floor(simR * CONFIG.RUNES_PER_BOSS_REGION)) * ym;
        runes += br;
        timeline.push({ at: Math.round(elapsed), text: "☠ Sacked " + sv.name + " — a Boss Lair fell" });
      }
      if (items.length < maxDrops && (sv.isBoss ? roll() < Math.min(1, dropChance * 2) : roll() < dropChance)) {
        const it = Sys.genItem(simR, { rng: roll, rarityBonus: sv.isBoss ? 1 : 0 });
        items.push(it);
        if (it.rarity >= 3) {
          timeline.push({ at: Math.round(elapsed), text: "🎒 Found " + it.name + " (" + DATA.RARITY[it.rarity].name + ")" });
        }
      }
      let ni = simI + 1, nr = simR;
      if (ni >= CONFIG.VILLAGES_PER_REGION) { ni = 0; nr += 1; }
      simR = nr; simI = ni;
      if (cleared % 5 === 0) timeline.push({ at: Math.round(elapsed), text: "⚔ Cleared " + cleared + " villages in all" });
    }
    if (heldBoss) timeline.push({ at: Math.round(elapsed), text: "🛡 Held at the gates of " + heldBoss + " (Boss Lair)" });
    const crossedRegion = simR !== startRegion;
    let routeChoice = false;
    if (cleared > 0) {
      s.region = simR;
      s.villageIndex = simI;
      if (simR > (s.highestRegion || 0)) s.highestRegion = simR;
      s.totals.raids = (s.totals.raids || 0) + cleared;
      s.totals.caches = (s.totals.caches || 0) + caches;
      s.totals.bosses = (s.totals.bosses || 0) + bosses;
      if (runes > 0) { s.loot.runes += runes; s.loot.totalRunes += runes; }
      items.forEach(function (it) { addItem(it); });
      if (bosses > 0) {
        if (!s.rival) s.rival = { id: "hrafn", defeats: 0 };
        s.rival.defeats = (s.rival.defeats || 0) + bosses;
        Sys.addChronicle("Crew sacked " + bosses + " Boss Lair" + (bosses === 1 ? "" : "s") + " while you were away");
      }
      // Crossing a region border leaves the old oath behind and offers a fresh
      // route choice, like clearing the border village in active play.
      if (crossedRegion) {
        s.oath = "none";
        if (s.region >= CONFIG.ROUTE_UNLOCK_REGION) s.route = "calm";
      }
      Sys.setVillage(s.region, s.villageIndex);
      routeChoice = crossedRegion && s.region >= CONFIG.ROUTE_UNLOCK_REGION;
      if (routeChoice) G.emit("routeChoice", s.region);
      G.emit("offlineRaids", { cleared: cleared, caches: caches, bosses: bosses });
    }

    let welcomeBoost = null;
    if (!G.challengeActive && offlineMs >= CONFIG.WELCOME_BACK_MIN_HOURS * 3600 * 1000) {
      const w = G.state.welcomeBack || (G.state.welcomeBack = { until: 0, pending: 0 });
      const durationMs = CONFIG.WELCOME_BACK_BOOST_MIN * 60000;
      const deferred = !!(opts && opts.deferBoost);
      if (deferred) w.pending = Math.max(w.pending || 0, durationMs);
      else w.until = Math.max(w.until || 0, t + durationMs);
      welcomeBoost = {
        minutes: CONFIG.WELCOME_BACK_BOOST_MIN,
        bonusPct: Math.round(CONFIG.WELCOME_BACK_BONUS * 100),
        until: deferred ? 0 : w.until,
        deferred: deferred,
      };
    }
    const timeCapped = capped < offlineMs;
    return {
      seconds: seconds,
      gold: gold,
      xp: xp,
      capped: timeCapped || valueCapped,
      timeCapped: timeCapped,
      valueCapped: valueCapped,
      capHours: capHours,
      welcomeBoost: welcomeBoost,
      goal: { id: goal.id, name: goal.name, icon: goal.icon },
      cleared: cleared,
      caches: caches,
      bosses: bosses,
      runes: runes,
      items: items.map(function (it) { return { name: it.name, rarity: it.rarity, slot: it.slot, unique: it.unique || null, set: it.set || null }; }),
      depth: { from: { region: startRegion, index: startIndex }, to: { region: s.region, index: s.villageIndex } },
      timeline: timeline.slice(-12),
      heldBoss: heldBoss,
      routeChoice: routeChoice,
    };
  };

  // expose helpers
  Sys.ensureDerived = ensureDerived;

  // ===========================================================
  //  ACHIEVEMENTS
  // ===========================================================
  Sys.checkAchievements = function () {
    const s = G.state;
    const have = {};
    s.achievements.forEach(function (id) { have[id] = true; });
    const newly = [];
    DATA.ACHIEVEMENTS.forEach(function (a) {
      if (have[a.id]) return;
      try {
        if (a.check(s)) {
          s.achievements.push(a.id);
          newly.push(a);
          const r = a.reward || {};
          if (r.shards) s.saga.shards += r.shards;
          if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
          if (r.goldFactor) {
            const g = Math.ceil(F.villageGold(s.region, 0) * r.goldFactor);
            s.gold += g; s.totals.goldEarned += g;
          }
        }
      } catch (e) {}
    });
    if (newly.length) G.emit("achievements", newly);
    return newly;
  };
  Sys.isUnlocked = function (id) { return G.state.achievements.indexOf(id) >= 0; };

  // ===========================================================
  //  QUALITY OF LIFE
  // ===========================================================
  Sys.autoEquipBest = function () {
    const s = G.state;
    let changed = 0;
    DATA.SLOTS.forEach(function (sl) {
      let best = null;
      s.loot.inventory.forEach(function (it) {
        if (it.slot === sl.id && (!best || Sys.itemPower(it) > Sys.itemPower(best))) best = it;
      });
      const cur = s.loot.equipped[sl.id];
      if (best && (!cur || Sys.itemPower(best) > Sys.itemPower(cur))) {
        Sys.equipItem(best.uid); changed++;
      }
    });
    return changed;
  };

  Sys.salvageBelowRarity = function (maxRarity) {
    const s = G.state;
    let runes = 0, count = 0;
    for (let i = s.loot.inventory.length - 1; i >= 0; i--) {
      if (s.loot.inventory[i].locked || s.loot.inventory[i].unique) continue;
      if (s.loot.inventory[i].rarity < maxRarity) {
        const it = s.loot.inventory.splice(i, 1)[0];
        runes += Sys.salvageValue(it); count++;
      }
    }
    if (count) { s.loot.runes += runes; s.loot.totalRunes += runes; G.emit("loot"); }
    return { runes: runes, count: count };
  };

  // --- Weekly Saga Challenge helpers --------------------------------
  // One mutator per UTC week, picked from the same week seed for every
  // player. It only applies while a Weekly Challenge run is active.
  Sys.challengeMutator = function (week) {
    const list = CONFIG.CHALLENGE_MUTATORS || [];
    if (!list.length) return null;
    const s = G.state;
    const wk = week || (s && s.meta && s.meta.challengeWeek) || State.weekKey();
    const seed = State.weekSeed(wk) || 0;
    const m = list[seed % list.length];
    return {
      id: m.id, name: m.name, icon: m.icon || "⚔", desc: m.desc || "",
      tapMult: m.tapMult || 1, crewMult: m.crewMult || 1, hpMult: m.hpMult || 1,
      goldMult: m.goldMult || 1, xpMult: m.xpMult || 1, dpsMult: m.dpsMult || 1,
      bossHpMult: m.bossHpMult || 1, crewSpeedMult: m.crewSpeedMult || 1,
      noAbilities: !!m.noAbilities,
    };
  };
  Sys.startChallenge = function (week) {
    const s = State.defaults();
    s.meta.challengeWeek = week;
    s.gold = CONFIG.CHALLENGE_START_GOLD;
    s.onboarding.dismissed = true;
    s.seenIntro = true;
    // keep comfort/audio/notification preferences from the main save
    if (G.state && G.state.settings) s.settings = Object.assign({}, s.settings, G.state.settings);
    return s;
  };
  Sys.challengeResult = function (state) {
    const s = state || G.state;
    return {
      week: (s.meta && s.meta.challengeWeek) || State.weekKey(),
      highestRegion: s.highestRegion || 0,
      villageIndex: s.villageIndex || 0,
      level: s.level || 1,
      raids: (s.totals && s.totals.raids) || 0,
      bosses: (s.totals && s.totals.bosses) || 0,
    };
  };

  // --- Weekly share reward -------------------------------------------
  // The first share of a weekly score or saga summary in each UTC week
  // pays a small reward in the main saga. Weekly Challenge runs stay a
  // closed economy, so no reward is paid while a run is active.
  Sys.shareReward = function (state, week) {
    const s = state || G.state;
    if (!s) return null;
    const wk = week || State.weekKey();
    const runes = CONFIG.CHALLENGE_SHARE_RUNES || 0;
    const gold = Math.ceil(F.villageGold(s.region || 0, 0) * (CONFIG.CHALLENGE_SHARE_GOLD_FACTOR || 0));
    return { week: wk, runes: runes, gold: gold, available: !!(s.meta && s.meta.sharedWeek !== wk) };
  };
  Sys.claimShareReward = function (week) {
    const s = G.state;
    if (!s || G.challengeActive) return null;
    const r = Sys.shareReward(s, week);
    if (!r || !r.available) return null;
    if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
    if (r.gold) { s.gold += r.gold; s.totals.goldEarned += r.gold; }
    s.meta.sharedWeek = r.week;
    G.dirty = true;
    G.emit("loot");
    return r;
  };

  // --- Invite a friend -----------------------------------------------
  // Each save gets one personal invite code. A friend can enter it once in
  // the main saga; both players get gold and runes. Invites need the
  // optional Firebase cloud setup (js/cloud.js) and stay off in the Weekly
  // Challenge (closed economy).
  Sys.inviteReward = function (state) {
    const s = state || G.state;
    if (!s) return null;
    const gold = Math.ceil(F.villageGold(s.region || 0, 0) * (CONFIG.INVITE_REWARD_GOLD_FACTOR || 0));
    const runes = CONFIG.INVITE_REWARD_RUNES || 0;
    return { gold: gold, runes: runes };
  };
  Sys.ensureInviteCode = function () {
    const s = G.state;
    if (!s) return "";
    if (!s.invite || typeof s.invite !== "object") s.invite = { code: "", invitedBy: "", claimed: [] };
    if (!s.invite.code) {
      let code = "";
      if (window.Cloud && typeof Cloud.generateCode === "function") code = Cloud.generateCode();
      if (!code) {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        for (let i = 0; i < 16; i++) code += chars[Math.floor(Math.random() * chars.length)];
        code = code.replace(/(.{4})/g, "$1-").replace(/-$/, "");
      }
      s.invite.code = code;
      G.dirty = true;
    }
    return s.invite.code;
  };
  Sys.canClaimInvite = function () {
    const s = G.state;
    if (typeof State !== "undefined" && State.inviteUsed && State.inviteUsed()) return false;
    return !!(s && !G.challengeActive && s.invite && !s.invite.invitedBy);
  };
  // Reward for entering a friend's code (once per save, main saga only).
  Sys.claimInviteReward = function (friendCode) {
    const s = G.state;
    if (!Sys.canClaimInvite()) return null;
    let code = String(friendCode || "").toUpperCase();
    if (window.Cloud && typeof Cloud.normalizeCode === "function") code = Cloud.normalizeCode(code);
    if (!code) return null;
    const r = Sys.inviteReward(s);
    if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
    if (r.gold) { s.gold += r.gold; s.totals.goldEarned += r.gold; }
    s.invite.invitedBy = code;
    G.dirty = true;
    G.emit("loot");
    return { code: code, gold: r.gold, runes: r.runes };
  };
  // Pay the inviter for N new friends (main saga only).
  Sys.claimInviteRewards = function (count) {
    const s = G.state;
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (!s || G.challengeActive || !n) return null;
    const r = Sys.inviteReward(s);
    const gold = r.gold * n, runes = r.runes * n;
    if (runes) { s.loot.runes += runes; s.loot.totalRunes += runes; }
    if (gold) { s.gold += gold; s.totals.goldEarned += gold; }
    G.dirty = true;
    G.emit("loot");
    return { count: n, gold: gold, runes: runes };
  };

  // --- Friends list (cached profiles from Firebase) -------------------
  Sys.setFriends = function (list) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("friends", s)) return null;
    const out = [];
    (Array.isArray(list) ? list : []).forEach(function (f) {
      if (!f || typeof f !== "object" || typeof f.uid !== "string" || !f.uid) return;
      if (out.some(function (x) { return x.uid === f.uid; })) return;
      if (out.length >= (CONFIG.FRIENDS_CACHE_MAX || 50)) return;
      out.push({
        uid: f.uid.slice(0, 128),
        name: (typeof f.name === "string" && f.name) ? f.name.slice(0, 32) : "Raider",
        region: Math.max(0, Math.floor(Number(f.region) || 0)),
        level: Math.max(1, Math.floor(Number(f.level) || 1)),
        at: (typeof f.at === "number" && isFinite(f.at) && f.at > 0) ? f.at : 0,
      });
    });
    s.friends = out;
    G.dirty = true;
    return out.length;
  };

  // --- Guild Longship (shared weekly goal) ----------------------------
  Sys.guildReward = function (state) {
    const s = state || G.state;
    if (!s) return null;
    return {
      gold: Math.ceil(F.villageGold(s.region || 0, 0) * (CONFIG.GUILD_REWARD_GOLD_FACTOR || 0)),
      runes: CONFIG.GUILD_REWARD_RUNES || 0,
    };
  };
  Sys.ensureGuildWeek = function (now) {
    const s = G.state;
    if (!s || !s.guild) return null;
    const wk = State.weekKey(now);
    if (s.guild.week !== wk) { s.guild.week = wk; s.guild.cleared = 0; }
    return s.guild;
  };
  Sys.joinGuild = function (code, name) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("guild", s)) return null;
    let c = String(code || "").toUpperCase();
    if (window.Cloud && typeof Cloud.normalizeCode === "function") c = Cloud.normalizeCode(c);
    if (!c || c.replace(/-/g, "").length < 8) return null;
    s.guild = {
      code: c,
      name: String(name || ("Longship " + c.slice(-4))).slice(0, 40),
      week: State.weekKey(),
      cleared: 0,
      claimedWeek: "",
    };
    G.dirty = true;
    return { code: s.guild.code, name: s.guild.name };
  };
  Sys.leaveGuild = function () {
    const s = G.state;
    if (!s || G.challengeActive) return false;
    s.guild = { code: "", name: "", week: "", cleared: 0, claimedWeek: "" };
    G.dirty = true;
    return true;
  };
  Sys.guildKill = function (now) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("guild", s) || !s.guild || !s.guild.code) return;
    Sys.ensureGuildWeek(now);
    s.guild.cleared = (s.guild.cleared || 0) + 1;
    G.dirty = true;
  };
  Sys.guildStatus = function (now) {
    const s = G.state;
    if (!s) return null;
    const goal = CONFIG.GUILD_WEEKLY_GOAL || 0;
    if (G.challengeActive) {
      return { challenge: true, active: false, code: "", name: "", week: State.weekKey(now), cleared: 0, claimed: false, goal: goal };
    }
    if (!Sys.unlocked("guild", s)) {
      return { challenge: false, locked: true, unlockLevel: Sys.unlockLevel("guild"), active: false, code: "", name: "", week: State.weekKey(now), cleared: 0, claimed: false, goal: goal };
    }
    const g = Sys.ensureGuildWeek(now);
    const wk = State.weekKey(now);
    return {
      challenge: false, active: !!(g && g.code), code: (g && g.code) || "", name: (g && g.name) || "",
      week: wk, cleared: g ? (g.cleared || 0) : 0, claimed: !!(g && g.claimedWeek === wk), goal: goal,
    };
  };
  // Pass a timestamp, or a week key string to pay the exact week claimed on
  // the server (protects a claim that lands right on the UTC week boundary).
  Sys.claimGuildReward = function (nowOrWeek) {
    const s = G.state;
    if (!s || G.challengeActive || !Sys.unlocked("guild", s) || !s.guild || !s.guild.code) return null;
    const isWeek = (typeof nowOrWeek === "string" && nowOrWeek);
    const wk = isWeek ? nowOrWeek : State.weekKey(nowOrWeek);
    if (!isWeek) Sys.ensureGuildWeek(nowOrWeek);
    if (s.guild.claimedWeek === wk) return null;
    const r = Sys.guildReward(s);
    if (r.runes) { s.loot.runes += r.runes; s.loot.totalRunes += r.runes; }
    if (r.gold) { s.gold += r.gold; s.totals.goldEarned += r.gold; }
    s.guild.claimedWeek = wk;
    G.dirty = true;
    G.emit("loot");
    return { code: s.guild.code, week: wk, gold: r.gold, runes: r.runes };
  };

  Sys.applyStatPreset = function (w) {
    const s = G.state;
    const keys = ["str", "led", "vit", "fot"].filter(function (k) { return (w[k] || 0) > 0; });
    if (!keys.length || s.unspentStatPoints <= 0) return 0;
    let n = 0, i = 0;
    while (s.unspentStatPoints > 0 && i < 100000) {
      if (Sys.allocStat(keys[i % keys.length])) n++;
      i++;
    }
    return n;
  };
})(typeof window !== "undefined" ? window : this);
