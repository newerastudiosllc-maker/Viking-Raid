/* ============================================================
   VIKING RAID — balance-sim.js
   Automated playtest bot. Simulates a simple but sensible player
   through the early/mid regions and reports where progress stalls,
   where a region is trivial, and how often the longship retreats.

   Purpose: catch bad difficulty walls after balance changes without
   waiting for real players to find them.

   Run:   npm run balance
          node scripts/balance-sim.js --regions=8
          node scripts/balance-sim.js --strict   (exit 1 on STALL)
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
["js/config.js", "js/data.js", "js/state.js", "js/systems.js"].forEach(load);

// ---- CLI ------------------------------------------------------------
const args = process.argv.slice(2);
function argNum(name, def) {
  const a = args.find((x) => x.startsWith("--" + name + "="));
  return a ? Number(a.split("=")[1]) : def;
}
const TARGET_REGIONS = Math.max(1, argNum("regions", 8));
const MAX_HOURS = argNum("hours", 12);
const STRICT = args.includes("--strict");
const DT = 1;              // simulation step in seconds
const TAPS_PER_SEC = 2;    // active but casual tapping
const SEED = argNum("seed", 12345);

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

// ---- bot policy -----------------------------------------------------
function spendGold() {
  const s = G.state;
  // allocate every stat point (balanced, slight offense bias)
  if (s.unspentStatPoints > 0) Sys.applyStatPreset({ str: 2, led: 2, vit: 1, fot: 1 });
  // buy the best affordable value among upgrades and unlocked specialists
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
      const n = (s.units && s.units[u.id]) || 0;
      const cost = Sys.unitCost(u.id, n);
      let rel = 0;
      if (u.id === "berserker") rel = 0.60 * (0.02 / (1 + 0.02 * n));
      else if (u.id === "archer") rel = 0.35 * (0.02 / (1 + 0.02 * n));
      else if (u.id === "shieldmaiden") rel = 0.30 * (0.008 / Math.max(0.4, 1 - Math.min(0.6, 0.008 * n)));
      consider("unit", u.id, cost, rel);
    });
    if (!best) break;
    if (best.kind === "upg") Sys.buyUpgrade(best.id, 1);
    else Sys.hireUnit(best.id, 1);
    Sys.autoEquipBest();
  }
  Sys.salvageBelowRarity(2);
}

// ---- simulation -----------------------------------------------------
const state = State.defaults();
Sys.init(state);

let retired = 0;
let clearsInRegion = 0;
let regionStartT = 0;
let regionMinShip = 1;
let currentRegion = 0;
let totalClears = 0;
const regionRows = [];
let lastRegionTime = 0;

let simTime = 0;
let lastClearTime = 0;
G.on("retreat", function () { retired++; });
G.on("clear", function () { totalClears++; clearsInRegion++; lastClearTime = simTime; });
G.on("newRegion", function (reg) {
  // close out the region we just completed
  const t = simTime;
  const seconds = t - regionStartT;
  const rows = regionRows;
  rows.push({
    region: currentRegion + 1,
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
  if (process.env.DEBUG_BALANCE) console.log("  [debug] finished R" + currentRegion + " at " + fmtTime(t) + " L" + state.level + " tap=" + Math.round(G.derived.tapDmg) + " crew=" + Math.round(G.derived.crewDps) + " gold=" + Math.round(state.gold));
  // reset per-region counters
  currentRegion = reg;
  clearsInRegion = 0;
  regionStartT = t;
  regionMinShip = 1;
  retired = 0;
  lastRegionTime = seconds;
});

const maxSeconds = MAX_HOURS * 3600;
let stuckAt = null;

while (simTime < maxSeconds && state.region < TARGET_REGIONS) {
  // tap (casual active play) then let the simulation tick
  const vBefore = G.village;
  for (let k = 0; k < TAPS_PER_SEC; k++) {
    if (G.village && G.village.hp > 0) Sys.tap();
    if (G.paused) break;
  }
  Sys.tick(DT);
  simTime += DT;
  spendGold();
  if (Sys.checkAchievements) Sys.checkAchievements();
  const shipFrac = state.shipHp / G.derived.shipMaxHp;
  if (shipFrac < regionMinShip) regionMinShip = shipFrac;
  // detect a hard stall: no clear for 45 simulated minutes
  if (simTime - lastClearTime > 45 * 60) { stuckAt = { region: state.region + 1, village: state.villageIndex + 1, simTime }; break; }
}

// final partial region (only if some progress happened in it)
if (!stuckAt && clearsInRegion > 0) {
  regionRows.push({
    region: currentRegion + 1,
    name: DATA.regionName(currentRegion),
    seconds: simTime - regionStartT,
    clears: clearsInRegion,
    avg: clearsInRegion ? (simTime - regionStartT) / clearsInRegion : 0,
    retreats: retired,
    minShip: regionMinShip,
    level: state.level,
    gold: state.gold,
    partial: true,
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
console.log("Bot: " + TAPS_PER_SEC + " taps/s, greedy upgrade buyer, auto-equip, bulk salvage < Rare.");
console.log("Not simulated: abilities, enchanting, prestige/Valhalla. Target: " + TARGET_REGIONS + " regions, cap " + MAX_HOURS + "h.\n");
console.log("Region  Name                      Time    Clears  Avg/village  Retreats  Min ship  Verdict");
console.log("------  ------------------------  ------  ------  -----------  --------  --------  -------");
let stalls = 0, easies = 0;
regionRows.forEach(function (r) {
  let verdict = "OK";
  if (stuckAt && !r.partial && r.region === stuckAt.region) verdict = "STALL";
  else if (r.retreats >= 5 || r.avg > 180) { verdict = "STALL"; }
  else if (r.avg < 3 && r.minShip > 0.7 && r.retreats === 0 && !r.partial) { verdict = "EASY"; }
  if (r.partial) verdict = "partial";
  if (verdict === "STALL") stalls++;
  if (verdict === "EASY") easies++;
  console.log(
    String(r.region).padEnd(8) +
    r.name.slice(0, 24).padEnd(26) +
    fmtTime(r.seconds).padEnd(8) +
    String(r.clears).padEnd(8) +
    (r.avg ? r.avg.toFixed(1) + "s" : "—").padEnd(13) +
    String(r.retreats).padEnd(10) +
    pct(r.minShip).padEnd(10) +
    verdict
  );
});
console.log("\nTotal simulated time: " + fmtTime(simTime) + " · final Level " + state.level + " · Region " + (state.region + 1));
if (stuckAt) {
  console.log("STALL: no village cleared for 45 simulated minutes at Region " + stuckAt.region + ", Village " + stuckAt.village + ".");
}
const walls = regionRows.filter(function (r) { return r.retreats >= 5 || r.avg > 180; });
if (walls.length) {
  console.log("Walls flagged: " + walls.map(function (r) { return "R" + r.region + " (" + (r.retreats >= 5 ? r.retreats + " retreats" : "") + (r.avg > 180 ? " " + r.avg.toFixed(0) + "s/village" : "") + ")"; }).join(", "));
}
console.log("Summary: " + stalls + " stall(s), " + easies + " easy region(s).");

if (STRICT && stalls > 0) {
  console.error("STRICT: balance check failed (stalls found).");
  process.exit(1);
}
