/* ============================================================
   VIKING RAID — balance-sim.js
   Automated playtest bot. Simulates a simple but sensible active
   player through the early, mid, and late regions. It uses active
   abilities and Ragnarök, enchants equipped gear, prestiges into
   Saga, and ascends into Valhalla to buy boons.

   Purpose: catch bad difficulty walls after balance changes without
   waiting for real players to find them.

   Run:   npm run balance
          node scripts/balance-sim.js --regions=12
          node scripts/balance-sim.js --strict   (exit 1 on stalls, walls, or easy early regions)
   ============================================================ */
"use strict";
const fs = require("fs");
const vm = require("vm");

// ---- minimal browser mocks ----------------------------------------
global.window = global;
try { global.navigator = {}; } catch (e) { Object.defineProperty(global, "navigator", { value: {}, configurable: true, writable: true }); }
try { global.performance = { now: () => 0 }; } catch (e) { Object.defineProperty(global, "performance", { value: { now: () => 0 }, configurable: true, writable: true }); }
const _store = {};
global.localStorage = {
  getItem: (k) => (k in _store ? _store[k] : null),
  setItem: (k, v) => { _store[k] = String(v); },
  removeItem: (k) => { delete _store[k]; },
};
function load(f) { vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }); }
["js/config.js", "js/roster.js", "js/data.js", "js/state.js", "js/systems.js"].forEach(load);

// ---- CLI ------------------------------------------------------------
const args = process.argv.slice(2);
function argNum(name, def) {
  const a = args.find((x) => x.startsWith("--" + name + "="));
  return a ? Number(a.split("=")[1]) : def;
}
const TARGET_REGIONS = Math.max(1, argNum("regions", 12));
const MAX_HOURS = argNum("hours", 12);
const STRICT = args.includes("--strict");
const STEP_S = 0.5;        // bot acts (tap, spend, meta) twice per second
const DT = 1 / CONFIG.TICK_HZ; // match the game's fixed simulation tick
const TAPS_PER_SEC = 2;    // active but casual tapping
const TICKS_PER_STEP = Math.round(STEP_S / DT);
const TAPS_PER_STEP = Math.max(1, Math.round(TAPS_PER_SEC * STEP_S));
const SEED = argNum("seed", 12345);
const PRESTIGE_AT = 8;     // early prestige checkpoints (regions completed)
const SOFT_STALL_SEC = 12 * 60;  // prestige instead of waiting for a hard stall
const HARD_STALL_SEC = 45 * 60;  // no clear for this long ends the run

// deterministic RNG for the bot's optional loot/crit rolls are the game's own;
// seed Math.random so runs are repeatable.
(function seedMath() {
  let a = SEED >>> 0;
  Math.random = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();

// Freeze the clock on a weekday so results do not depend on Rune Storm weekends.
const FIXED_NOW = Date.UTC(2026, 0, 7, 12);
Date.now = () => FIXED_NOW;

// ---- bot policy -----------------------------------------------------
const counters = { abilityCasts: 0, ragnaroks: 0, enchants: 0, prestiges: 0, ascensions: 0, boons: 0, sagaBought: 0, unitHires: 0, unitTrains: 0, unitLosses: 0 };

function spendGold() {
  const s = G.state;
  // allocate every stat point (balanced, slight offense bias)
  if (s.unspentStatPoints > 0) Sys.applyStatPreset({ str: 2, led: 2, vit: 1, fot: 1 });
  Sys.autoEquipBest();
  // buy the best affordable value among upgrades, specialists, and enchants
  for (let iter = 0; iter < 240; iter++) {
    let best = null;
    const consider = (kind, id, cost, rel) => {
      if (cost > s.gold || !(rel > 0)) return;
      const value = (rel * 1000) / Math.max(1, cost);
      if (!best || value > best.value) best = { kind, id, cost, value };
    };
    DATA.UPGRADES.forEach((u) => {
      const lvl = s.upgrades[u.id] || 0;
      let rel = 0;
      if (u.id === "axe") rel = 0.35 * (0.5 / (1 + 0.5 * lvl));
      else if (u.id === "crew") rel = 0.65 * (0.95 / (CONFIG.CREW_BASE_DPS + 0.95 * lvl));
      else if (u.id === "drum") rel = 0.55 * (0.04 / Math.max(0.4, 1 - 0.04 * lvl));
      else if (u.id === "mead") rel = 0.20 * (0.18 * Math.max(0.1, G.derived.critChance) / Math.max(1, G.derived.critMult));
      else if (u.id === "banner") rel = 1.0 * (0.12 / (1 + 0.12 * lvl));
      else if (u.id === "armor") rel = 0.42 * (0.30 / (1 + 0.30 * lvl));
      else if (u.id === "rations") rel = 0.08 * (0.004 / (CONFIG.REGEN_BASE_FRAC + 0.004 * lvl));
      consider("upg", u.id, Sys.upgradeCost(u.id, lvl), rel);
    });
    DATA.UNITS.forEach((u) => {
      if (!Sys.unitUnlocked(u.id)) return;
      const n = Sys.unitCount(u.id);
      const p = Sys.unitPower(u.id);
      const cost = Sys.unitCost(u.id, n);
      let rel = 0, trainRel = 0;
      if (u.id === "berserker") {
        rel = 0.60 * (0.02 / (1 + 0.02 * p));
        trainRel = 0.60 * ((0.02 * p * Roster.LEVEL_STEP) / (1 + 0.02 * p));
      } else if (u.id === "archer") {
        rel = 0.35 * (0.02 / (1 + 0.02 * p));
        trainRel = 0.35 * ((0.02 * p * Roster.LEVEL_STEP) / (1 + 0.02 * p));
      } else if (u.id === "shieldmaiden") {
        const s0 = Math.min(0.6, 0.008 * p);
        rel = 0.30 * (0.008 / Math.max(0.4, 1 - s0));
        trainRel = n > 0 ? 0.30 * ((0.008 * p * Roster.LEVEL_STEP) / Math.max(0.4, 1 - s0)) : 0;
      }
      consider("unit", u.id, cost, rel);
      if (n > 0 && !Sys.unitTrainMaxed(u.id)) consider("train", u.id, Sys.unitTrainCost(u.id), trainRel);
    });
    // Enchant the best gear in each slot. Item power grows with affix scale
    // (1 + 0.22*(level-1)) and the level multiplier (1 + 0.1*level).
    DATA.SLOTS.forEach((sl) => {
      const it = s.loot.equipped[sl.id];
      if (!it || it.level >= CONFIG.LOOT_ENCHANT_MAX_LEVEL) return;
      const cost = Sys.enchantCost(it);
      if (s.loot.runes < cost.runes) return;
      const L = it.level;
      const gain = ((1 + 0.22 * L) / (1 + 0.22 * (L - 1))) * ((1 + 0.1 * (L + 1)) / (1 + 0.1 * L)) - 1;
      consider("enchant", it.uid, cost.gold, 0.85 * gain);
    });
    if (!best) break;
    if (best.kind === "upg") Sys.buyUpgrade(best.id, 1);
    else if (best.kind === "unit") Sys.hireUnit(best.id, 1);
    else if (best.kind === "train") { if (!Sys.unitTrain(best.id)) break; }
    else {
      if (!Sys.enchantItem(best.id)) break;
      counters.enchants++;
    }
    Sys.autoEquipBest();
  }
  Sys.salvageBelowRarity(2);
}

function spendSaga() {
  const s = G.state;
  for (let iter = 0; iter < 200; iter++) {
    let best = null;
    DATA.SAGA.forEach((u) => {
      const lvl = s.saga.upgrades[u.id] || 0;
      const cost = Sys.sagaCost(u.id, lvl);
      if (cost > s.saga.shards) return;
      let rel;
      if (u.kind === "tap" || u.kind === "crew") rel = 0.6 * (0.12 / (1 + 0.12 * lvl));
      else if (u.kind === "gold") rel = 0.7 * (0.12 / (1 + 0.12 * lvl));
      else if (u.kind === "hp") rel = 0.25 * (0.12 / (1 + 0.12 * lvl));
      else rel = 0.5 * (0.05 / (1 + 0.05 * lvl));
      const value = (rel * 1000) / Math.max(1, cost);
      if (!best || value > best.value) best = { id: u.id, value };
    });
    if (!best) break;
    if (Sys.buySaga(best.id)) counters.sagaBought++; else break;
  }
}

function spendBoons() {
  const s = G.state;
  for (let iter = 0; iter < 100; iter++) {
    let best = null;
    DATA.BOONS.forEach((b) => {
      const rank = Sys.boonRank(b.id);
      if (rank >= b.max) return;
      const cost = Sys.boonCost(b.id);
      if (cost > s.valhalla.marks) return;
      let rel;
      if (b.kind === "dmg") rel = 1.0 * (0.25 / (1 + 0.25 * rank));
      else if (b.kind === "gold") rel = 0.8 * (0.30 / (1 + 0.30 * rank));
      else if (b.kind === "shards") rel = 0.55 * (0.15 / (1 + 0.15 * rank));
      else if (b.kind === "guard") rel = 0.25 * (0.10 / (1 + 0.10 * rank));
      else rel = 0.01; // offline cap is not used by the active bot
      const value = (rel * 1000) / Math.max(1, cost);
      if (!best || value > best.value) best = { id: b.id, value };
    });
    if (!best) break;
    if (Sys.buyBoon(best.id)) counters.boons++; else break;
  }
}

function useAbilities() {
  const s = G.state;
  const d = G.derived;
  if (!G.village || G.village.hp <= 0 || G.paused) return;
  let v = G.village;
  const shipFrac = s.shipHp / d.shipMaxHp;
  const longFight = v.hp > d.crewDps * 8;

  // Timed defense: tap in the final window to brace a boss heavy strike.
  if (v.isBoss && Sys.inBraceWindow && Sys.inBraceWindow()) Sys.brace();

  // Ragnarök: save the rage burst for bosses or long fights.
  if (Sys.rageReady && Sys.rageReady() && (v.isBoss || v.hp > d.crewDps * 25)) {
    if (Sys.unleashRagnarok()) counters.ragnaroks++;
    if (!G.village || G.village.hp <= 0) return;
    v = G.village;
  }
  // Raid Horn: instant crew burst and +60% gold on the next raid clear.
  if (Sys.abilityReady("horn") && (v.isBoss || v.hp > d.crewDps * 20)) {
    if (Sys.activateAbility("horn")) counters.abilityCasts++;
    if (!G.village || G.village.hp <= 0) return;
    v = G.village;
  }
  // Berserker Rage: big damage window for bosses and long fights.
  if (Sys.abilityReady("berserk") && (v.isBoss || longFight)) {
    if (Sys.activateAbility("berserk")) counters.abilityCasts++;
  }
  // Valkyrie's Wrath: late-game burst for bosses and long fights.
  if (Sys.abilityReady("valkyrie") && (v.isBoss || v.hp > d.crewDps * 10)) {
    if (Sys.activateAbility("valkyrie")) counters.abilityCasts++;
  }
  // Shield Wall: open it when the longship is hurting or a boss enrages.
  if (Sys.abilityReady("shield") && (shipFrac < 0.65 || (v.isBoss && v.fury))) {
    if (Sys.activateAbility("shield")) counters.abilityCasts++;
  }
}

// ---- simulation state ------------------------------------------------
const state = State.defaults();
Sys.init(state);

let retired = 0;
let clearsInRegion = 0;
let regionStartT = 0;
let regionMinShip = 1;
let currentRegion = 0;
let totalClears = 0;
const regionRows = [];
let runNumber = 1;
let runHasRows = false;
let runCompleted = 0;
let bestRegionCleared = 0;

let simTime = 0;
let lastClearTime = 0;
G.on("retreat", function () { retired++; });
G.on("hire", function (e) { counters.unitHires += e.count || 0; });
G.on("unitTrain", function () { counters.unitTrains++; });
G.on("unitLost", function () { counters.unitLosses++; });
G.on("clear", function () { totalClears++; clearsInRegion++; lastClearTime = simTime; });
G.on("newRegion", function (reg) {
  const completed = currentRegion + 1;
  const seconds = simTime - regionStartT;
  regionRows.push({
    run: runNumber,
    region: completed,
    name: DATA.regionName(currentRegion),
    seconds: seconds,
    clears: clearsInRegion,
    avg: clearsInRegion ? seconds / clearsInRegion : 0,
    retreats: retired,
    minShip: regionMinShip,
    level: state.level,
    gold: state.gold,
    tap: G.derived.tapDmg,
    crew: G.derived.crewDps,
  });
  if (process.env.DEBUG_BALANCE) console.log("  [debug] run " + runNumber + " finished R" + completed + " at " + fmtTime(simTime) + " L" + state.level + " tap=" + Math.round(G.derived.tapDmg) + " crew=" + Math.round(G.derived.crewDps) + " gold=" + Math.round(state.gold));
  runCompleted = completed;
  bestRegionCleared = Math.max(bestRegionCleared, completed);
  runHasRows = true;
  currentRegion = reg;
  clearsInRegion = 0;
  regionStartT = simTime;
  regionMinShip = 1;
  retired = 0;
  lastClearTime = simTime;
});
function resetRunForNewCycle() {
  // Consecutive prestige + ascension count as one fresh run, not an empty one.
  if (runHasRows) { runNumber++; runHasRows = false; }
  currentRegion = 0;
  clearsInRegion = 0;
  regionStartT = simTime;
  runCompleted = 0;
  regionMinShip = 1;
  retired = 0;
  lastClearTime = simTime;
}
G.on("prestige", resetRunForNewCycle);
G.on("ascend", resetRunForNewCycle);

function spendMeta() {
  const s = G.state;
  // Early plan: two Saga runs to R8, then ascend for permanent Valhalla boons.
  if (counters.ascensions === 0) {
    if (counters.prestiges === 0 && runCompleted >= PRESTIGE_AT && runCompleted < TARGET_REGIONS && s.villageIndex === 0) {
      if (Sys.doPrestige()) { counters.prestiges++; spendSaga(); return true; }
    }
    if (counters.prestiges === 1 && runCompleted >= PRESTIGE_AT && runCompleted < TARGET_REGIONS && s.villageIndex === 0) {
      if (Sys.doPrestige()) {
        counters.prestiges++;
        if (Sys.canAscend() && Sys.ascend()) { counters.ascensions++; spendBoons(); }
        else spendSaga();
        return true;
      }
    }
  }
  // If a run grinds to a halt, cash out Shards instead of hitting a hard stall.
  // Record the stalled region first so the report and strict gate stay honest.
  if (simTime - lastClearTime > SOFT_STALL_SEC && Sys.canPrestige() && Math.max(runCompleted, currentRegion) >= 5) {
    const seconds = simTime - regionStartT;
    const stalledRow = {
      run: runNumber,
      region: state.region + 1,
      name: DATA.regionName(state.region),
      seconds: seconds,
      clears: clearsInRegion,
      avg: clearsInRegion ? seconds / clearsInRegion : 0,
      retreats: retired,
      minShip: regionMinShip,
      level: state.level,
      gold: state.gold,
      partial: true,
      stalled: true,
      soft: true,
    };
    if (Sys.doPrestige()) {
      regionRows.push(stalledRow);
      counters.prestiges++;
      if (counters.ascensions < 2 && Sys.marksAvailable() >= 3 && Sys.ascend()) {
        counters.ascensions++;
        spendBoons();
      }
      spendSaga();
      spendBoons();
      return true;
    }
  }
  return false;
}

const maxSeconds = MAX_HOURS * 3600;
let stuckAt = null;

while (simTime < maxSeconds && bestRegionCleared < TARGET_REGIONS) {
  useAbilities();
  // casual active tapping: one tap every half second
  for (let k = 0; k < TAPS_PER_STEP; k++) {
    if (G.village && G.village.hp > 0) Sys.tap();
    if (G.paused) break;
  }
  // run real 0.05s ticks so short hit-stops and timers behave like the game
  for (let s = 0; s < TICKS_PER_STEP && simTime < maxSeconds; s++) {
    Sys.tick(DT);
    simTime += DT;
  }
  spendGold();
  if (Sys.checkAchievements) Sys.checkAchievements();
  if (bestRegionCleared < TARGET_REGIONS) spendMeta();
  const shipFrac = state.shipHp / G.derived.shipMaxHp;
  if (shipFrac < regionMinShip) regionMinShip = shipFrac;
  // detect a hard stall: no clear for 45 simulated minutes
  if (simTime - lastClearTime > HARD_STALL_SEC) { stuckAt = { region: state.region + 1, village: state.villageIndex + 1, simTime }; break; }
}

if (!stuckAt && simTime >= maxSeconds && bestRegionCleared < TARGET_REGIONS) {
  stuckAt = { region: state.region + 1, village: state.villageIndex + 1, simTime, timeout: true };
}
if (stuckAt) {
  regionRows.push({
    run: runNumber,
    region: state.region + 1,
    name: DATA.regionName(state.region),
    seconds: simTime - regionStartT,
    clears: clearsInRegion,
    avg: clearsInRegion ? (simTime - regionStartT) / clearsInRegion : 0,
    retreats: retired,
    minShip: regionMinShip,
    level: state.level,
    gold: state.gold,
    partial: true,
    stalled: true,
    timeout: !!stuckAt.timeout,
  });
}

// ---- report ---------------------------------------------------------
function fmtTime(sec) {
  if (sec < 90) return Math.round(sec) + "s";
  if (sec < 3600) return (sec / 60).toFixed(1) + "m";
  return (sec / 3600).toFixed(1) + "h";
}
function pct(x) { return Math.round(Math.max(0, x) * 100) + "%"; }

console.log("\n=== VIKING RAID — BALANCE SIM ===");
console.log("Bot: " + TAPS_PER_SEC + " taps/s, greedy upgrades/units, auto-equip, bulk salvage < Rare, uses abilities, enchants gear, prestiges, ascends.");
console.log("Not simulated: route picks, dailies, offline progress. Target: " + TARGET_REGIONS + " regions, cap " + MAX_HOURS + "h.\n");
console.log("Run  Region  Name                      Time    Clears  Avg/village  Retreats  Min ship  Verdict");
console.log("---  ------  ------------------------  ------  ------  -----------  --------  --------  -------");
let stalls = 0, easies = 0;
regionRows.forEach(function (r) {
  let verdict = "OK";
  if (r.stalled) verdict = "STALL";
  else if (r.partial) verdict = "partial";
  else if (r.retreats >= 5 || r.avg > 180) { verdict = "STALL"; }
  else if (r.run === 1 && r.avg < 3 && r.minShip > 0.7 && r.retreats === 0) { verdict = "EASY"; }
  r.verdict = verdict;
  if (verdict === "STALL") stalls++;
  if (verdict === "EASY") easies++;
  console.log(
    String(r.run).padEnd(5) +
    String(r.region).padEnd(8) +
    r.name.slice(0, 24).padEnd(26) +
    fmtTime(r.seconds).padEnd(8) +
    String(r.clears).padEnd(8) +
    (r.avg ? r.avg.toFixed(1) + "s" : "—").padEnd(13) +
    (r.stalled ? "—" : String(r.retreats)).padEnd(10) +
    pct(r.minShip).padEnd(10) +
    verdict
  );
});
const boonText = DATA.BOONS.filter(function (b) { return Sys.boonRank(b.id) > 0; })
  .map(function (b) { return b.name + " " + Sys.boonRank(b.id); }).join(", ") || "none";
console.log("\nTotal simulated time: " + fmtTime(simTime) + " · best Region " + bestRegionCleared + "/" + TARGET_REGIONS +
  " · runs " + runNumber + " · Level " + state.level);
console.log("Abilities: " + counters.abilityCasts + " casts + " + counters.ragnaroks + " Ragnarök · Enchants bought: " + counters.enchants +
  " (best +" + state.loot.bestEnchant + ") · Prestiges: " + counters.prestiges + " · Ascensions: " + counters.ascensions +
  " · Saga upgrades bought: " + counters.sagaBought + " · Boons bought: " + counters.boons + " (" + boonText + ")");
console.log("Warband: " + counters.unitHires + " hired, " + counters.unitTrains + " train levels, " + counters.unitLosses + " lost · units now: " + Sys.totalUnits() + " · rarity luck: " + Sys.unitLuck().toFixed(2));
if (stuckAt) {
  if (stuckAt.timeout) console.log("STALL: did not reach Region " + TARGET_REGIONS + " within " + MAX_HOURS + "h (stuck at Region " + stuckAt.region + ", Village " + stuckAt.village + ").");
  else console.log("STALL: no village cleared for 45 simulated minutes at Region " + stuckAt.region + ", Village " + stuckAt.village + ".");
}
const walls = regionRows.filter(function (r) { return r.verdict === "STALL" && !r.stalled; });
if (walls.length) {
  console.log("Walls flagged: " + walls.map(function (r) { return "run " + r.run + " R" + r.region + " (" + (r.retreats >= 5 ? r.retreats + " retreats" : "") + (r.avg > 180 ? " " + r.avg.toFixed(0) + "s/village" : "") + ")"; }).join(", "));
}
const softStalls = regionRows.filter(function (r) { return r.soft; });
if (softStalls.length) {
  console.log("Soft-stall prestiges: " + softStalls.map(function (r) { return "run " + r.run + " R" + r.region + " (no clear for 12m)"; }).join(", "));
}
console.log("Summary: " + stalls + " stall(s)/wall(s), " + easies + " easy early region(s).");

if (STRICT && (stalls > 0 || easies > 0)) {
  console.error("STRICT: balance check failed (stalls, walls, or easy early regions found).");
  process.exit(1);
}
