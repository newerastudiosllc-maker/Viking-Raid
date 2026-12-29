/* ============================================================
   VIKING RAID — roster.js
   Reusable "roster" system for things the player collects.
   One entry tracks counts per rarity tier, an upgrade level and
   a temporary boost timer. Warband units use it today; other
   collections (companions, relics, crews…) can reuse the same
   functions by storing entries with this shape in their own key.

   Entry shape:
     { tiers: [c0, c1, c2, c3, c4, c5], // living count per rarity tier
       level: 1,                       // upgrade level (+10% power each)
       boostUntil: 0 }                 // timestamp ms; ×2 power while future
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Roster = (global.Roster = {});

  Roster.TIER_NAMES = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"];
  Roster.TIER_COUNT = 6;
  // Effect multiplier for each rarity tier.
  Roster.RARITY_MULT = [1, 1.3, 1.7, 2.3, 3.1, 4.3];
  // Base roll weights (same odds family as item rarity).
  Roster.BASE_WEIGHTS = [1000, 520, 230, 85, 24, 5];
  Roster.LEVEL_STEP = 0.10;     // +10% power per upgrade level
  Roster.MAX_LEVEL = 25;        // highest level a saved entry keeps (game cap: CONFIG.UNIT_TRAIN_MAX)
  Roster.BOOST_MULT = 2;        // rally boost doubles power

  Roster.empty = function () {
    return { tiers: [0, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 };
  };

  // Accepts a proper entry, a plain number (old saves/legacy calls) or junk.
  Roster.entry = function (v) {
    const e = Roster.empty();
    if (typeof v === "number") {
      e.tiers[0] = Math.max(0, Math.floor(v) || 0);
      return e;
    }
    if (!v || typeof v !== "object") return e;
    if (Array.isArray(v.tiers)) {
      for (let r = 0; r < Roster.TIER_COUNT; r++) {
        e.tiers[r] = Math.max(0, Math.floor(Number(v.tiers[r]) || 0));
      }
    }
    e.level = Math.min(Roster.MAX_LEVEL, Math.max(1, Math.floor(Number(v.level) || 1)));
    e.boostUntil = Math.max(0, Number(v.boostUntil) || 0);
    return e;
  };

  // Deep copy for saves (plain object, safe for JSON).
  Roster.copy = function (v) {
    const e = Roster.entry(v);
    return { tiers: e.tiers.slice(), level: e.level, boostUntil: e.boostUntil };
  };

  Roster.count = function (v) {
    return Roster.entry(v).tiers.reduce(function (a, b) { return a + b; }, 0);
  };

  Roster.add = function (entry, rarity, n) {
    const r = Math.max(0, Math.min(Roster.TIER_COUNT - 1, Math.floor(Number(rarity) || 0)));
    entry.tiers[r] += n == null ? 1 : n;
    return entry;
  };

  // Take one living member out, weighted by how many live in each tier.
  // Returns the rarity tier removed, or -1 when the roster is empty.
  Roster.take = function (entry, rng) {
    let total = 0;
    for (let r = 0; r < Roster.TIER_COUNT; r++) total += entry.tiers[r];
    if (total <= 0) return -1;
    const roll = rng || Math.random;
    let pick = Math.floor(roll() * total);
    for (let r = 0; r < Roster.TIER_COUNT; r++) {
      pick -= entry.tiers[r];
      if (pick < 0) { entry.tiers[r] -= 1; return r; }
    }
    // floating-point safety: remove from the highest living tier
    for (let r = Roster.TIER_COUNT - 1; r >= 0; r--) {
      if (entry.tiers[r] > 0) { entry.tiers[r] -= 1; return r; }
    }
    return -1;
  };

  // Roll a rarity tier. luck 0..1 shifts the odds toward higher tiers.
  // Each tier's weight grows with (1 + luck × tier × 0.7)^3, so early hires
  // stay mostly Common while late hires see Rare, Epic and Legendary often.
  Roster.rollRarity = function (rng, luck) {
    const roll = rng || Math.random;
    const l = Math.max(0, Math.min(1, Number(luck) || 0));
    let total = 0;
    const w = [];
    for (let r = 0; r < Roster.TIER_COUNT; r++) {
      const x = Roster.BASE_WEIGHTS[r] * Math.pow(1 + l * r * 0.7, 3);
      w.push(x);
      total += x;
    }
    let pick = roll() * total;
    for (let r = 0; r < Roster.TIER_COUNT; r++) {
      pick -= w[r];
      if (pick < 0) return r;
    }
    return 0;
  };

  Roster.levelMult = function (level) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    return 1 + (lv - 1) * Roster.LEVEL_STEP;
  };

  Roster.boostLeft = function (v, now) {
    const t = now == null ? Date.now() : now;
    return Math.max(0, Roster.entry(v).boostUntil - t);
  };
  Roster.isBoosted = function (v, now) { return Roster.boostLeft(v, now) > 0; };
  Roster.boostMult = function (v, now) { return Roster.isBoosted(v, now) ? Roster.BOOST_MULT : 1; };
  Roster.boost = function (entry, ms, now) {
    const t = now == null ? Date.now() : now;
    entry.boostUntil = Math.max(0, Math.floor(t + Math.max(0, Number(ms) || 0)));
    return entry;
  };

  // Effective power: rarity weights × upgrade level × rally boost.
  Roster.power = function (v, now) {
    const e = Roster.entry(v);
    let sum = 0;
    for (let r = 0; r < Roster.TIER_COUNT; r++) sum += e.tiers[r] * Roster.RARITY_MULT[r];
    return sum * Roster.levelMult(e.level) * Roster.boostMult(e, now);
  };

  // Highest rarity tier present, or -1 when empty.
  Roster.bestTier = function (v) {
    const t = Roster.entry(v).tiers;
    for (let r = Roster.TIER_COUNT - 1; r >= 0; r--) if (t[r] > 0) return r;
    return -1;
  };
})(typeof window !== "undefined" ? window : this);
