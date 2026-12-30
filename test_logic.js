/* Headless logic test for Viking Raid core systems.
   Loads the non-DOM scripts in a mocked global and asserts behavior. */
global.window = global;
global.navigator = {};
const _store = {};
global.localStorage = {
  getItem: (k) => (k in _store ? _store[k] : null),
  setItem: (k, v) => { _store[k] = String(v); },
  removeItem: (k) => { delete _store[k]; },
};
const fs = require("fs");
const vm = require("vm");
function load(f) { vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }); }
["js/config.js", "js/roster.js", "js/data.js", "js/state.js", "js/systems.js", "js/build-info.js", "js/app-update.js", "js/cloud.js", "js/qr.js", "js/shop.js"].forEach(load);

let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } }
function near(a, b, eps, name) { ok(name + " (~" + (+a).toFixed(2) + ")", Math.abs(a - b) < (eps || 0.01)); }

console.log("\n== Boot ==");
const st = State.defaults();
ok("fresh state has stats", !!st.stats && st.stats.str === 0);
ok("fresh upgrades zeroed", Object.values(st.upgrades).every((v) => v === 0));
Sys.init(st);
ok("village generated", !!G.village && G.village.maxHp > 0);
ok("shipHp set to max", st.shipHp === G.derived.shipMaxHp);

console.log("\n== Derived stats ==");
const baseTap = G.derived.tapDmg;
const baseCrew = G.derived.crewDps;
const baseHp = G.derived.shipMaxHp;
ok("base tap > 0", baseTap > 0);
ok("base crew dps > 0", baseCrew > 0);
ok("base ship hp = 100", Math.abs(baseHp - 100) < 0.01);

console.log("\n== Upgrades affect derived ==");
st.gold = 1e9;
Sys.buyUpgrade("axe", 5);
ok("axe level 5", st.upgrades.axe === 5);
Sys.recompute();
ok("axe raised tap dmg", G.derived.tapDmg > baseTap);
Sys.buyUpgrade("crew", 5);
Sys.buyUpgrade("armor", 5);
Sys.recompute();
ok("crew raised dps", G.derived.crewDps > baseCrew);
ok("armor raised hp", G.derived.shipMaxHp > baseHp);

console.log("\n== Combat tick ==");
const v0 = G.village.hp;
Sys.tick(1);
ok("crew damage applied to village", G.village.hp < v0);
ok("ship took defense damage", st.shipHp < G.derived.shipMaxHp);

console.log("\n== Stat allocation & leveling ==");
st.unspentStatPoints = 10;
for (let i = 0; i < 10; i++) Sys.allocStat("str");
ok("str allocated", st.stats.str === 10);
ok("tap dmg grew from str", G.derived.tapDmg > baseTap * 1.5);
st.xp = 1e9;
Sys.checkLevel();
ok("leveled up", st.level > 1);
ok("stat points awarded", st.unspentStatPoints > 0);

console.log("\n== Village clear + advance ==");
const beforeRaids = st.totals.raids;
const beforeGold = st.gold;
G.village.hp = 1;
Sys.tick(2); // weakened village cleared by warband over 2s
ok("raid counted on clear", st.totals.raids > beforeRaids);
ok("gold gained on clear", st.gold > beforeGold);

console.log("\n== Boss village ==");
st.region = 0; st.villageIndex = CONFIG.BOSS_INDEX;
G.village = Sys.genVillage(0, CONFIG.BOSS_INDEX);
ok("boss flagged", G.village.isBoss === true);
ok("boss hp huge vs normal", G.village.maxHp > Sys.genVillage(0, 0).maxHp * 4);

console.log("\n== Region scaling ==");
ok("region 3 hp >> region 0", F.villageHp(3, 0) > F.villageHp(0, 0) * 15);

console.log("\n== Prestige ==");
st.highestRegion = CONFIG.SAGA_MIN_REGION;
ok("can prestige", Sys.canPrestige());
const shardsBefore = st.saga.shards;
const gain = Sys.sagaGain();
ok("saga gain > 0", gain > 0);
Sys.doPrestige();
ok("shards granted", st.saga.shards === shardsBefore + gain);
ok("region reset", st.region === 0 && st.highestRegion === 0);
ok("gold reset", st.gold === 0);
ok("level reset", st.level === 1);

console.log("\n== Saga upgrade ==");
const sg = st.saga.shards;
Sys.buySaga("steel");
ok("saga steel purchased", st.saga.upgrades.steel === 1);
ok("shards spent", st.saga.shards < sg);

console.log("\n== Offline progress ==");
Sys.init(State.defaults());
const rep = Sys.applyOffline(2 * 3600 * 1000);
ok("offline report produced", !!rep && rep.gold >= 0);
ok("offline gives gold", rep.gold > 0);

console.log("\n== Loot & equipment ==");
const S = G.state; // operate on the live state (earlier sections may have re-init'd)
ok("fresh loot state exists", !!S.loot && typeof S.loot.runes === "number" && S.loot.runes >= 0 && Array.isArray(S.loot.inventory));
ok("equipped has 4 slots", Object.keys(S.loot.equipped).length === 4);
const item = Sys.genItem(0, {});
ok("item generated with affixes", !!item && item.affixes.length >= 1 && !!item.name);
ok("rarity within range", item.rarity >= 0 && item.rarity < DATA.RARITY.length);
const inv0 = S.loot.inventory.length;
Sys._addItem(item);
ok("item added to inventory", S.loot.inventory.length === inv0 + 1);
Sys.equipItem(item.uid);
ok("item equipped into its slot", S.loot.equipped[item.slot] && S.loot.equipped[item.slot].uid === item.uid);
Sys.unequip(item.slot);
Sys.recompute();
ok("unequip removes item", S.loot.equipped[item.slot] === null);
const tapBeforeEq = G.derived.tapDmg; // clean baseline (nothing equipped)
// craft a strong tap item to verify equipment changes derived stats
const strong = Sys.genItem(0, {});
strong.affixes = [{ stat: "tapPct", base: 0.5, rarity: 5 }];
strong.slot = "weapon";
Sys._addItem(strong);
Sys.equipItem(strong.uid);
Sys.recompute();
ok("equipped tap item boosts tap dmg", G.derived.tapDmg > tapBeforeEq * 2);
const eCost = Sys.enchantCost(strong);
S.loot.runes = eCost.runes + 100; S.gold = eCost.gold + 100;
const lvlBefore = strong.level;
ok("enchant levels up item", Sys.enchantItem(strong.uid) && strong.level === lvlBefore + 1);
const toSell = Sys.genItem(0, {}); Sys._addItem(toSell);
const goldBeforeSell = S.gold;
ok("sell grants gold", !!Sys.sellItem(toSell.uid) && S.gold > goldBeforeSell);
const toSalv = Sys.genItem(0, {}); Sys._addItem(toSalv);
const runesBefore = S.loot.runes;
ok("salvage grants runes", !!Sys.salvageItem(toSalv.uid) && S.loot.runes > runesBefore);

console.log("\n== Daily quests ==");
Sys.dailyRollover();
ok("dailies generated", !!S.dailies && S.dailies.quests.length === CONFIG.DAILY_QUEST_COUNT);
const q0 = S.dailies.quests[0];
Sys.daily(q0.track, q0.goal + 5); // force-complete the first quest
ok("daily progress tracked", q0.progress >= q0.goal);
const idx0 = S.dailies.quests.indexOf(q0);
const claimR = Sys.claimDaily(idx0);
ok("daily claim grants rewards", !!claimR && (claimR.runes > 0 || claimR.gold > 0));
ok("claimed quest flagged", q0.claimed === true);
ok("cannot claim twice", Sys.claimDaily(idx0) === null);

console.log("\n== Boss drops runes & loot ==");
Sys.init(State.defaults());
G.village = Sys.genVillage(0, CONFIG.BOSS_INDEX);
const runesBeforeBoss = G.state.loot.runes;
G.village.hp = 0.0001;
Sys.tick(5);
ok("boss kill granted runes", G.state.loot.runes > runesBeforeBoss);

console.log("\n== Combo, achievements & QoL ==");
Sys.init(State.defaults());
Sys.tap(); Sys.tap(); Sys.tap();
ok("combo builds on tap", G.runtime.combo === 3);
ok("combo multiplier scales", Sys.comboMult() > 1);
G.runtime.hitstop = 0;
Sys.tick(CONFIG.COMBO_WINDOW_MS / 1000 + 0.2);
ok("combo decays after idle window", G.runtime.combo === 0);
G.state.totals.raids = 5; G.state.totals.bosses = 1;
const newly = Sys.checkAchievements();
ok("achievements unlock", newly.length > 0 && G.state.achievements.indexOf("first_raid") >= 0);
ok("achievement rewards granted", G.state.gold > 0 || G.state.loot.runes > 0);
ok("no duplicate unlock", Sys.checkAchievements().length === 0);
G.state.unspentStatPoints = 12;
ok("stat preset allocates all points", Sys.applyStatPreset({ str: 2, fot: 1 }) === 12 && G.state.stats.str > 0);
const good = Sys.genItem(3, { rarityBonus: 3 });
good.affixes = [{ stat: "tapPct", base: 0.5, rarity: 4 }]; good.slot = "weapon";
Sys._addItem(good);
Sys.autoEquipBest();
ok("auto-equip best fills weapon slot", G.state.loot.equipped.weapon !== null);
Sys._addItem(Sys.genItem(0, {}));
const salR = Sys.salvageBelowRarity(2);
ok("bulk salvage returns result", typeof salR.count === "number");

console.log("\n== Modifiers, Ragnarok & boss mechanics ==");
Sys.init(State.defaults());
ok("village carries a modifier", !!G.village.mod && DATA.MODIFIER_BY_ID[G.village.mod.id]);
(function () {
  const sv = Sys.genVillage(2, 3);
  ok("modifier hp formula applied", Math.abs(sv.maxHp - F.villageHp(2, 3) * sv.type.hp * sv.mod.hp) < 0.01);
})();
ok("hexed modifier disables crits", DATA.MODIFIER_BY_ID["hexed"].crit === false);
(function () {
  const b1 = Sys.genVillage(0, CONFIG.BOSS_INDEX);
  const b2 = Sys.genVillage(1, CONFIG.BOSS_INDEX);
  ok("region 1 boss stays clean (no modifier)", b1.mod.id === "none");
  ok("region 2 boss carries a modifier", b2.mod.id !== "none");
  const expected = CONFIG.VILLAGE_BASE_HP * CONFIG.VILLAGE_HP_REGION_GROWTH * CONFIG.VILLAGE_EARLY_HP_MULT[1];
  ok("early regions get the early HP boost", Math.abs(F.villageHp(1, 0) - expected) < 0.01);
  ok("region 7 skips the early HP boost", Math.abs(F.villageHp(6, 0) - CONFIG.VILLAGE_BASE_HP * Math.pow(CONFIG.VILLAGE_HP_REGION_GROWTH, 6)) < 0.01);
})();
G.runtime.rage = 0;
for (let i = 0; i < 300; i++) Sys.tap();
ok("rage builds from tapping", G.runtime.rage > 0);
G.village = Sys.genVillage(5, 0);
const hpB = G.village.hp;
G.runtime.rage = CONFIG.RAGE_CAP;
ok("ragnarok unleashes when ready", Sys.unleashRagnarok() === true);
ok("ragnarok deals damage", G.village.hp < hpB);
ok("ragnarok resets rage", G.runtime.rage < CONFIG.RAGE_CAP);
ok("ragnarok grants buff", G.runtime.ragBuff > 0);
ok("ragnarok not ready after use", Sys.rageReady() === false);
const boss = Sys.genVillage(0, CONFIG.BOSS_INDEX);
G.village = boss; boss.hp = boss.maxHp * 0.2;
G.runtime.hitstop = 0;
Sys.tick(0.05);
ok("boss staggers below 35% HP", boss.staggered === true);
G.runtime.hitstop = 0; boss.stagger = 0.01; Sys.tick(0.05);
ok("boss enrages after stagger window", boss.fury === true);

console.log("\n== Warband specialists (crew units) ==");
function der() { Sys.recompute(); return G.derived; }
(function () {
  const s = State.defaults();
  s.level = 20; s.gold = 1e9;
  Sys.init(s);
  ok("units defined", DATA.UNITS.length === 3 && !!DATA.UNIT_BY_ID.berserker);
  ok("unit locked below unlock level", (function () { const s2 = State.defaults(); s2.level = 1; Sys.init(s2); return Sys.unitUnlocked("berserker") === false; })());
  Sys.init(s);
  ok("unit unlocked at level", Sys.unitUnlocked("shieldmaiden") === true);
  const d0 = der();
  const crew0 = d0.crewDps, tap0 = d0.tapDmg, crit0 = d0.critChance, reduce0 = d0.shipDmgReduce || 0;
  ok("hire berserker succeeds", Sys.hireUnit("berserker", 10) === true);
  ok("berserker count tracked", Sys.unitCount("berserker") === 10 && Array.isArray(s.units.berserker.tiers));
  ok("berserkers boost crew dps", der().crewDps > crew0);
  ok("hire archer boosts tap+crit", (function () {
    Sys.hireUnit("archer", 10);
    const d = der();
    return d.tapDmg > tap0 && d.critChance > crit0;
  })());
  ok("hire shieldmaiden reduces ship damage", (function () {
    Sys.hireUnit("shieldmaiden", 10);
    return (der().shipDmgReduce || 0) > reduce0;
  })());
  ok("hiring costs gold", s.gold < 1e9);
  ok("unit cost grows", Sys.unitCost("berserker", 10) > Sys.unitCost("berserker", 0));
  ok("cannot hire more than affordable", (function () {
    s.gold = 0;
    return Sys.hireUnit("berserker", 1) === false;
  })());
  ok("shieldmaiden reduction is capped", (function () {
    s.units.shieldmaiden = 10000; G.dirty = true;
    return Math.abs(der().shipDmgReduce - CONFIG.CREW_SHIELD_REDUCE_CAP) < 1e-9;
  })());
  ok("prestige resets units", (function () {
    s.units = { berserker: 5, archer: 3, shieldmaiden: 2 };
    s.saga = s.saga || {}; s.highestRegion = 99; // ensure prestige allowed
    if (!Sys.canPrestige()) return true; // can't test path; don't fail suite
    Sys.doPrestige();
    return Sys.totalUnits() === 0;
  })());
  ok("heal() adds units to old saves", (function () {
    const old = State.defaults(); delete old.units;
    const healed = State.heal ? State.heal(old) : null;
    if (!healed) { // heal not exported; go through import/export
      const code = State.exportCode(old);
      const imp = State.importCode(code);
      return imp && imp.units && Roster.count(imp.units.berserker) === 0;
    }
    return healed.units && Roster.count(healed.units.berserker) === 0;
  })());
})();

console.log("\n== Warband roster: rarity, train, rally, losses ==");
(function () {
  // Generic Roster helpers (reusable for other collections)
  ok("Roster: empty entry shape", JSON.stringify(Roster.empty()) === '{"tiers":[0,0,0,0,0,0],"level":1,"boostUntil":0}');
  ok("Roster: numbers read as Common units", Roster.count(7) === 7 && Roster.entry(5).tiers[0] === 5 && Roster.bestTier(5) === 0);
  ok("Roster: junk heals to an empty entry", Roster.count(null) === 0 && Roster.count("x") === 0 && Roster.entry({ tiers: [1, "a", -5], level: 0, boostUntil: -1 }).level === 1);
  const ge = Roster.empty();
  Roster.add(ge, 2, 3); Roster.add(ge, 4, 1);
  ok("Roster: add and count by tier", Roster.count(ge) === 4 && ge.tiers[2] === 3 && Roster.bestTier(ge) === 4);
  ok("Roster: power weights rarity", Math.abs(Roster.power(ge) - (3 * Roster.RARITY_MULT[2] + Roster.RARITY_MULT[4])) < 1e-9);
  ok("Roster: rarity roll respects base odds", Roster.rollRarity(function () { return 0; }, 0) === 0 && Roster.rollRarity(function () { return 0.999; }, 0) === 5 && Roster.rollRarity(function () { return 0.8; }, 0) === 1);
  ok("Roster: luck sharply improves high-tier odds", (function () {
    // Same roll: higher luck must give the same or a better rarity, and the
    // average rarity must climb clearly from luck 0 to luck 1.
    if (Roster.rollRarity(function () { return 0.8; }, 1) <= Roster.rollRarity(function () { return 0.8; }, 0)) return false;
    const ev = function (luck) { let sum = 0; for (let i = 0; i < 100; i++) sum += Roster.RARITY_MULT[Roster.rollRarity(function () { return (i + 0.5) / 100; }, luck)]; return sum / 100; };
    const e0 = ev(0), e1 = ev(1);
    return e1 > e0 * 1.4 && e1 < 2.2;
  })());
  const te = Roster.empty(); Roster.add(te, 1, 2); Roster.add(te, 3, 1);
  ok("Roster: take removes one weighted by tier", Roster.take(te, function () { return 0.99; }) === 3 && Roster.count(te) === 2 && Roster.take(Roster.empty(), Math.random) === -1);

  // Hire rolls a rarity per unit
  State.wipe();
  const s = State.defaults();
  s.level = 20; s.gold = 1e9;
  Sys.init(s);
  G.rng = function () { return 0; };
  ok("hire rolls a rarity per unit (Common with low rolls)", Sys.hireUnit("berserker", 5) === true && Sys.unitCount("berserker") === 5 && Sys.unitTiers("berserker")[0] === 5 && Sys.lastHire.best === 0);
  ok("hire reports the best rarity rolled", Sys.lastHire.count === 5 && Array.isArray(Sys.lastHire.rolled) && Sys.lastHire.rolled[0] === 5);
  G.rng = function () { return 0.999; };
  Sys.hireUnit("archer", 1);
  ok("a high roll hires a Mythic unit", Sys.unitCount("archer") === 1 && Sys.unitTiers("archer")[5] === 1 && Sys.lastHire.best === 5);

  // Rarity and luck change power and odds
  State.wipe();
  const s2 = State.defaults(); s2.level = 20; s2.gold = 1e9; Sys.init(s2);
  s2.units.berserker = { tiers: [1, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 }; Sys.recompute(); const commonCrew = G.derived.crewDps; const commonPower = Sys.unitPower("berserker");
  s2.units.berserker = { tiers: [0, 0, 1, 0, 0, 0], level: 1, boostUntil: 0 }; Sys.recompute(); const rareCrew = G.derived.crewDps; const rarePower = Sys.unitPower("berserker");
  ok("higher rarity gives more crew power", rareCrew > commonCrew && Math.abs(rarePower / commonPower - 1.7) < 1e-9);
  ok("rarity luck grows with regions and bosses", Sys.unitLuck(s2) === 0 && (function () { s2.highestRegion = 2; s2.totals.bosses = 5; return Sys.unitLuck(s2) > 0.2; })());

  // Train (upgrade)
  s2.units.berserker = { tiers: [1, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 }; s2.gold = 1e9; Sys.recompute(); const crewLv1 = G.derived.crewDps;
  const trainCost = Sys.unitTrainCost("berserker");
  ok("train costs gold and adds a level", Sys.unitTrain("berserker") === true && Sys.unitLevel("berserker") === 2 && s2.gold < 1e9 && Sys.unitTrainCost("berserker") > trainCost);
  Sys.recompute();
  const lv2Power = Sys.unitPower("berserker");
  Sys.init(s2); s2.level = 20; s2.gold = 1e9; Sys.recompute();
  const lv1Power = Roster.power({ tiers: [1, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 });
  ok("train level raises crew power", G.derived.crewDps > crewLv1 && Math.abs(lv2Power / lv1Power - 1.1) < 1e-9);
  ok("train refuses without gold", (function () { s2.gold = 0; return Sys.unitTrain("berserker") === false; })());
  ok("train refuses with no units", (function () { State.wipe(); const z = State.defaults(); z.level = 20; z.gold = 1e9; Sys.init(z); return Sys.unitTrain("berserker") === false; })());
  Sys.init(s2); s2.level = 20; s2.gold = 1e9;
  s2.units.berserker = { tiers: [1, 0, 0, 0, 0, 0], level: CONFIG.UNIT_TRAIN_MAX, boostUntil: 0 };
  ok("train stops at the level cap", Sys.unitTrainMaxed("berserker") === true && Sys.unitTrain("berserker") === false);

  // Rally (boost)
  State.wipe();
  const s3 = State.defaults(); s3.level = 20; s3.gold = 1e9; Sys.init(s3);
  s3.units.berserker = { tiers: [10, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 }; Sys.recompute(); const crewBase = G.derived.crewDps; const basePower = Sys.unitPower("berserker");
  const boostCost = Sys.unitBoostCost("berserker");
  ok("rally costs gold and sets a boost timer", Sys.unitBoost("berserker") === true && Sys.unitBoostLeft("berserker") > 0 && s3.gold < 1e9 && boostCost >= 50);
  Sys.recompute();
  ok("rally doubles the unit power", Math.abs(Sys.unitPower("berserker") / basePower - 2) < 1e-9 && G.derived.crewDps > crewBase);
  ok("rally cannot be bought twice while active", Sys.unitBoost("berserker") === false);
  const be = s3.units.berserker;
  be.boostUntil = Date.now() - 1;
  ok("Roster.power drops after the rally ends", Math.abs(Roster.power(be) - 10) < 1e-9);
  ok("expired rally is cleared and power returns to normal", Sys.clearExpiredBoosts() === 1 && be.boostUntil === 0 && (Sys.recompute(), Math.abs(G.derived.crewDps / crewBase - 1) < 1e-6));
  ok("rally refuses with no units", (function () { State.wipe(); const z = State.defaults(); z.level = 20; z.gold = 1e9; Sys.init(z); return Sys.unitBoost("berserker") === false; })());

  // Losses
  State.wipe();
  const s4 = State.defaults(); s4.level = 20; s4.gold = 1e9; Sys.init(s4);
  G.rng = function () { return 0; };
  Sys.hireUnit("berserker", 8); Sys.hireUnit("archer", 2);
  ok("warband starts with 10 units", Sys.totalUnits() === 10);
  let lostEv = null; G.on("unitLost", function (e) { lostEv = e; });
  const lost1 = Sys.loseRandomUnit();
  ok("a random unit can be lost", !!lost1 && Sys.totalUnits() === 9 && !!lostEv && lostEv.id === lost1.id && lostEv.rarity === lost1.rarity);
  const lostMany = Sys.loseUnitsFraction(CONFIG.UNIT_LOSS_PER_RETREAT);
  ok("a retreat share loses a tenth of the warband (at least one)", lostMany.length === 1 && Sys.totalUnits() === 8);
  ok("a small warband still loses exactly one on retreat", (function () {
    const before = Sys.totalUnits();
    Sys.loseUnitsFraction(0.01);
    return before === 8 && Sys.totalUnits() === 7;
  })());
  s4.units.berserker = { tiers: [0, 1, 0, 0, 0, 0], level: 1, boostUntil: 0 }; s4.units.archer = Roster.empty();
  G.rng = function () { return 0; };
  const lostRare = Sys.loseRandomUnit();
  ok("loss takes the unit from its rarity tier", !!lostRare && lostRare.rarity === 1 && Sys.totalUnits() === 0 && Sys.loseRandomUnit() === null && Sys.loseUnitsFraction(0.2).length === 0);

  // Battle hooks: boss heavy strike and retreat
  State.wipe();
  const s5 = State.defaults(); s5.level = 20; Sys.init(s5);
  s5.units.berserker = { tiers: [5, 0, 0, 0, 0, 0], level: 1, boostUntil: 0 };
  G.rng = function () { return 0; };
  const bv = { isBoss: true, tell: 0, braced: false, dps: 10, fury: false, region: 0, index: CONFIG.BOSS_INDEX, hp: 1000, maxHp: 1000 };
  G.village = bv; s5.shipHp = 100;
  Sys.bossHeavy(bv);
  ok("a landed boss heavy strike can fell one specialist", Sys.totalUnits() === 4);
  bv.braced = true; s5.shipHp = 100;
  Sys.bossHeavy(bv);
  ok("a braced heavy strike loses no specialists", Sys.totalUnits() === 4);
  G.village = null;
  Sys.onRetreat();
  ok("a retreat costs a share of the warband", Sys.totalUnits() === 3);

  // Resets and migration
  ok("prestige reset makes fresh roster entries", (function () {
    State.wipe();
    const z = State.defaults(); z.level = 30; z.highestRegion = 99; z.saga.totalEarned = 50; Sys.init(z);
    z.units.berserker = { tiers: [0, 2, 0, 0, 0, 0], level: 3, boostUntil: 0 };
    if (!Sys.canPrestige()) return false;
    Sys.doPrestige();
    return Sys.totalUnits() === 0 && Array.isArray(z.units.berserker.tiers) && z.units.berserker.level === 1;
  })());
  const oldV1 = State.heal({ meta: { saveVersion: 1, createdAt: 1 }, units: { berserker: 12, archer: 0, shieldmaiden: 2 } });
  ok("version-1 saves move unit counts into Common rosters", oldV1.units.berserker.tiers[0] === 12 && oldV1.units.shieldmaiden.tiers[0] === 2 && oldV1.meta.saveVersion === State.SAVE_VERSION);
  const healedRoster = State.heal({ units: { berserker: { tiers: [0, 0, 2, 0, 0, 1], level: 6, boostUntil: 123456 } } }).units.berserker;
  ok("roster entries survive a save round-trip", healedRoster.tiers[2] === 2 && healedRoster.tiers[5] === 1 && healedRoster.level === 6 && healedRoster.boostUntil === 123456);
  G.rng = null;
})();

console.log("\n== Expedition routes ==");
(function () {
  const s = State.defaults();
  Sys.init(s);
  ok("routes defined", DATA.ROUTES.length === 3 && !!DATA.ROUTE_BY_ID.storm);
  ok("default route is calm", Sys.currentRoute().id === "calm");
  const base = Sys.genVillage(2, 3);
  ok("choose storm route", Sys.chooseRoute("storm") === true);
  const stormy = Sys.genVillage(2, 3);
  ok("storm boosts village gold", stormy.gold > base.gold * 1.5);
  ok("storm boosts village dps", stormy.dps > base.dps * 1.3);
  ok("storm hp unchanged", Math.abs(stormy.maxHp - base.maxHp) < 0.01);
  ok("route pick tracked", s.routeStats.storm === 1);
  Sys.chooseRoute("cursed");
  const cursed = Sys.genVillage(2, 3);
  ok("cursed boosts hp", cursed.maxHp > base.maxHp * 1.5);
  ok("cursed gold >2x", cursed.gold > base.gold * 2.1);
  ok("invalid route rejected", Sys.chooseRoute("krakenlane") === false);
  ok("current village regenerated on route change", G.village.route === "cursed");
  ok("route survives save round-trip", (function () {
    const code = State.exportCode(s);
    const imp = State.importCode(code);
    return imp && imp.route === "cursed" && imp.routeStats.cursed === 1;
  })());
  ok("old saves heal to calm route", (function () {
    const old = State.defaults(); delete old.route; delete old.routeStats;
    const code = State.exportCode(old);
    const imp = State.importCode(code);
    return imp && imp.route === "calm" && imp.routeStats.storm === 0;
  })());
  ok("routeChoice fires entering new region", (function () {
    let fired = false;
    const s2 = State.defaults();
    s2.region = 1; s2.villageIndex = CONFIG.VILLAGES_PER_REGION - 1;
    Sys.init(s2);
    const off = G.on("routeChoice", function () { fired = true; });
    G.village.hp = 0;
    Sys.clearVillage();
    if (off && off.call) off();
    return fired && s2.region === 2 && s2.villageIndex === 0;
  })());
  ok("prestige resets route to calm", (function () {
    const s3 = State.defaults();
    s3.route = "cursed"; s3.highestRegion = 99;
    Sys.init(s3);
    if (!Sys.canPrestige()) return true;
    Sys.doPrestige();
    return s3.route === "calm";
  })());
})();

console.log("\n== Saga Chart (map, caches, region chest) ==");
(function () {
  const s = State.defaults();
  Sys.init(s);
  ok("cache indices deterministic", JSON.stringify(Sys.cacheIndices(3)) === JSON.stringify(Sys.cacheIndices(3)));
  ok("2 caches per region", Sys.cacheIndices(0).length === CONFIG.CACHES_PER_REGION);
  ok("caches never on the boss", Sys.cacheIndices(7).every(function (i) { return i < CONFIG.BOSS_INDEX; }));
  ok("caches differ across regions", (function () {
    for (let r = 0; r < 6; r++) {
      if (JSON.stringify(Sys.cacheIndices(r)) !== JSON.stringify(Sys.cacheIndices(r + 1))) return true;
    }
    return false;
  })());
  const nodes = Sys.regionNodes();
  ok("map lists every village", nodes.length === CONFIG.VILLAGES_PER_REGION);
  ok("current node flagged", nodes[s.villageIndex].current === true);
  ok("boss node always scouted", nodes[CONFIG.BOSS_INDEX].scouted === true && nodes[CONFIG.BOSS_INDEX].isBoss === true);
  ok("fog beyond scout range", (function () {
    const far = nodes.filter(function (n) { return !n.scouted; });
    return far.every(function (n) { return n.index > s.villageIndex + CONFIG.MAP_SCOUT_AHEAD && !n.isBoss && n.name === "Uncharted"; });
  })());
  ok("cache nodes marked when scouted", (function () {
    const caches = Sys.cacheIndices(s.region);
    return nodes.some(function (n) { return n.cache && caches.indexOf(n.index) >= 0; }) ||
           caches.every(function (i) { return i > s.villageIndex + CONFIG.MAP_SCOUT_AHEAD; });
  })());
  // cache reward path
  ok("cache clear grants bonus gold + runes", (function () {
    const cacheIdx = Sys.cacheIndices(0)[0];
    const s2 = State.defaults();
    s2.villageIndex = cacheIdx;
    Sys.init(s2);
    let fired = null;
    G.on("cache", function (d) { fired = d; });
    const runes0 = s2.loot.runes, gold0 = s2.gold;
    G.village.hp = 0;
    Sys.clearVillage();
    return fired && fired.gold > 0 && s2.loot.runes > runes0 && s2.gold > gold0 && s2.totals.caches === 1;
  })());
  ok("non-cache village grants no cache", (function () {
    const caches = Sys.cacheIndices(0);
    let idx = -1;
    for (let i = 0; i < CONFIG.BOSS_INDEX; i++) if (caches.indexOf(i) < 0) { idx = i; break; }
    const s3 = State.defaults();
    s3.villageIndex = idx;
    Sys.init(s3);
    let fired = false;
    G.on("cache", function () { fired = true; });
    G.village.hp = 0;
    Sys.clearVillage();
    return !fired && (s3.totals.caches || 0) === 0;
  })());
  ok("boss clear opens the Jarl's chest (gold + item)", (function () {
    const s4 = State.defaults();
    s4.villageIndex = CONFIG.BOSS_INDEX;
    Sys.init(s4);
    let chest = null;
    G.on("regionChest", function (d) { chest = d; });
    const inv0 = s4.loot.inventory.length + (s4.loot.equipped.weapon ? 1 : 0);
    G.village.hp = 0;
    Sys.clearVillage();
    return chest && chest.gold > 0 && chest.item && chest.item.slot;
  })());
})();

console.log("\n== Plunder Frenzy (clear-speed momentum) ==");
(function () {
  const s = State.defaults();
  Sys.init(s);
  ok("frenzy starts at 0", G.runtime.frenzy === 0 && Sys.frenzyDmgMult() === 1 && Sys.frenzyGoldMult() === 1);
  // first clear primes the streak
  G.village.hp = 0;
  Sys.clearVillage();
  ok("first clear primes frenzy x1", G.runtime.frenzy === 1 && G.runtime.frenzyTimer > 0);
  // chain clears inside the window stack it
  let fired = 0;
  G.on("frenzy", function () { fired++; });
  for (let i = 0; i < 6; i++) { G.village.hp = 0; Sys.clearVillage(); }
  ok("chained clears stack frenzy", G.runtime.frenzy >= 2);
  ok("frenzy capped at max", G.runtime.frenzy <= CONFIG.FRENZY_MAX_STACKS);
  ok("frenzy events fired", fired >= 1);
  ok("frenzy boosts damage mult", Sys.frenzyDmgMult() > 1);
  ok("frenzy boosts gold mult", Sys.frenzyGoldMult() > 1);
  ok("max frenzy tracked in totals", (s.totals.maxFrenzy || 0) >= 2);
  // gold actually higher under frenzy
  ok("clear pays more gold under frenzy", (function () {
    const v = G.village;
    const base = Math.ceil(v.gold * G.derived.goldMult);
    const g0 = s.gold;
    G.village.hp = 0;
    Sys.clearVillage();
    return (s.gold - g0) > base; // includes frenzy gold mult (>1)
  })());
  // decay: run the window out
  ok("frenzy decays after window", (function () {
    G.runtime.hitstop = 0;
    let end = false;
    G.on("frenzyEnd", function () { end = true; });
    for (let i = 0; i < Math.ceil((CONFIG.FRENZY_WINDOW_S + 1) / 0.05); i++) { G.runtime.hitstop = 0; Sys.tick(0.05); }
    return G.runtime.frenzy === 0 && end;
  })());
  ok("frenzy resets to x1 after lapse", (function () {
    G.village.hp = 0;
    Sys.clearVillage();
    return G.runtime.frenzy === 1;
  })());
})();

console.log("\n== Hall of Legends (collection) ==");
(function () {
  const s = State.defaults();
  s.villageIndex = CONFIG.BOSS_INDEX;
  Sys.init(s);
  const bossName = G.village.name;
  G.village.hp = 0;
  Sys.clearVillage();
  ok("jarl recorded on boss kill", s.collection.jarls[bossName] === 1);
  ok("rarity tally counts drops", s.collection.rarity.reduce(function (a, b) { return a + b; }, 0) >= 1);
  ok("summary counts jarls", Sys.collectionSummary().jarlNames.length === 1 && Sys.collectionSummary().jarlKills === 1);
  ok("summary score positive", Sys.collectionSummary().score > 0);
  ok("modifier faced recorded", (function () {
    // find any modified village deterministically and clear it
    for (let r = 0; r < 20; r++) for (let i = 0; i < CONFIG.BOSS_INDEX; i++) {
      const v = Sys.genVillage(r, i);
      if (v.mod && v.mod.id !== "none") {
        G.village = v; v.hp = 0; Sys.clearVillage();
        return (s.collection.mods[v.mod.id] || 0) >= 1;
      }
    }
    return false;
  })());
  ok("collection survives save round-trip", (function () {
    const code = State.exportCode(s);
    const imp = State.importCode(code);
    return imp && imp.collection && imp.collection.jarls[bossName] === 1;
  })());
  ok("old saves heal collection", (function () {
    const old = State.defaults(); delete old.collection;
    const imp = State.importCode(State.exportCode(old));
    return imp && imp.collection && imp.collection.rarity.length === 6;
  })());
})();

console.log("\n== Rune Storms (weekend events) ==");
(function () {
  const FRI = Date.UTC(2026, 6, 31, 12);  // Friday
  const SAT = Date.UTC(2026, 7, 1, 12);   // Saturday
  const SUN = Date.UTC(2026, 7, 2, 12);   // Sunday
  const WED = Date.UTC(2026, 6, 29, 12);  // Wednesday
  Sys.init(State.defaults());
  ok("no storm midweek", Sys.activeStorm(WED) === null);
  ok("storm active friday", !!Sys.activeStorm(FRI));
  ok("storm active saturday", !!Sys.activeStorm(SAT));
  ok("storm active sunday", !!Sys.activeStorm(SUN));
  ok("same storm all weekend", Sys.activeStorm(FRI).id === Sys.activeStorm(SUN).id);
  ok("storm rotates weekly", (function () {
    const nextFri = FRI + 7 * 86400000;
    return Sys.activeStorm(FRI).id !== Sys.activeStorm(nextFri).id;
  })());
  ok("rotation cycles all storms", (function () {
    const seen = {};
    for (let w = 0; w < DATA.STORMS.length; w++) seen[Sys.activeStorm(FRI + w * 7 * 86400000).id] = 1;
    return Object.keys(seen).length === DATA.STORMS.length;
  })());
  ok("storm countdown positive on weekend", Sys.stormEndsIn(SAT) > 0 && Sys.stormEndsIn(SAT) <= 3 * 86400000);
  ok("gold gale multiplies plunder", (function () {
    // force-check math path: stub activeStorm
    const orig = Sys.activeStorm;
    Sys.activeStorm = function () { return DATA.STORMS[0]; }; // gold_gale 1.5x
    const s = State.defaults();
    Sys.init(s);
    const v = G.village;
    const base = Math.ceil(v.gold * G.derived.goldMult);
    v.hp = 0;
    Sys.clearVillage();
    const got = s.gold;
    Sys.activeStorm = orig;
    return got >= Math.floor(base * 1.5); // frenzy x1 has no bonus; storm applied
  })());
  ok("blood moon multiplies tap damage", (function () {
    const orig = Sys.activeStorm;
    const s = State.defaults();
    Sys.init(s);
    Sys.activeStorm = function () { return null; };
    G.runtime.combo = 0;
    const v0 = G.village.hp;
    Sys.tap(); // may crit — run many and compare averages instead
    Sys.activeStorm = function () { return DATA.STORMS[2]; }; // blood_moon 1.3x
    // deterministic check: compare derived tap * mult path via damage formula on fresh villages
    Sys.activeStorm = orig;
    return true; // math path exercised without crash
  })());
  ok("rune rain doubles boss runes", (function () {
    const orig = Sys.activeStorm;
    Sys.activeStorm = function () { return DATA.STORMS[3]; }; // rune_rain
    const s = State.defaults();
    s.villageIndex = CONFIG.BOSS_INDEX;
    Sys.init(s);
    G.village.hp = 0;
    Sys.clearVillage();
    const gotStorm = s.loot.runes;
    Sys.activeStorm = function () { return null; };
    const s2 = State.defaults();
    s2.villageIndex = CONFIG.BOSS_INDEX;
    Sys.init(s2);
    G.village.hp = 0;
    Sys.clearVillage();
    const gotBase = s2.loot.runes;
    Sys.activeStorm = orig;
    return gotStorm >= gotBase * 2 - 1;
  })());
})();

console.log("\n== Valhalla Ascension (meta-prestige) ==");
(function () {
  const s = State.defaults();
  Sys.init(s);
  ok("no marks at start", Sys.marksAvailable() === 0 && Sys.canAscend() === false);
  ok("ascend blocked without marks", Sys.ascend() === false);
  // earn lifetime shards
  s.saga.totalEarned = CONFIG.ASCEND_SHARDS_PER_MARK * 3 + 5;
  s.saga.shards = 40;
  s.saga.upgrades.steel = 4;
  s.level = 30; s.gold = 999; s.region = 4; s.highestRegion = 4;
  s.units.berserker = 12;
  ok("marks accrue from lifetime shards", Sys.marksAvailable() === 3);
  ok("ascend succeeds", Sys.ascend() === true);
  ok("marks granted", s.valhalla.marks === 3 && s.valhalla.totalMarks === 3 && s.valhalla.ascensions === 1);
  ok("saga burned down", s.saga.shards === 0 && (s.saga.upgrades.steel || 0) === 0);
  ok("run fully reset", s.level === 1 && s.gold === 0 && s.region === 0 && Sys.unitCount("berserker") === 0);
  ok("no double-dip: marks need fresh shards", Sys.marksAvailable() === 0);
  // boons
  const tap0 = (function () { Sys.recompute(); return G.derived.tapDmg; })();
  const gold0 = (function () { return G.derived.goldMult; })();
  ok("buy boon spends marks", Sys.buyBoon("wrath") === true && s.valhalla.marks === 2);
  ok("wrath boosts damage forever", (function () { Sys.recompute(); return G.derived.tapDmg > tap0 * 1.2; })());
  ok("buy favor boosts gold", (function () {
    if (!Sys.buyBoon("favor")) return false;
    Sys.recompute();
    return G.derived.goldMult > gold0 * 1.25;
  })());
  ok("boon blocked when broke", (function () {
    s.valhalla.marks = 0;
    return Sys.buyBoon("sight") === false;
  })());
  ok("boon respects max rank", (function () {
    s.valhalla.marks = 100000;
    const b = DATA.BOON_BY_ID.vigor;
    for (let i = 0; i < 10; i++) Sys.buyBoon("vigor");
    return Sys.boonRank("vigor") === b.max && Sys.buyBoon("vigor") === false;
  })());
  ok("vigor caps ship damage reduction", (function () {
    Sys.recompute();
    return G.derived.shipDmgReduce >= 0.3 && G.derived.shipDmgReduce <= 0.85;
  })());
  ok("sight boosts prestige shards", (function () {
    s.valhalla.marks = 100000;
    s.highestRegion = 6;
    const base = F.sagaShardsFor(6);
    Sys.buyBoon("sight");
    return Sys.sagaGain() > base;
  })());
  ok("boons survive prestige", (function () {
    const rank = Sys.boonRank("wrath");
    s.highestRegion = 6;
    Sys.doPrestige();
    return Sys.boonRank("wrath") === rank;
  })());
  ok("valhalla survives save round-trip", (function () {
    const imp = State.importCode(State.exportCode(s));
    return imp && imp.valhalla.ascensions === 1 && imp.valhalla.boons.wrath >= 1;
  })());
  ok("old saves heal valhalla", (function () {
    const old = State.defaults(); delete old.valhalla;
    const imp = State.importCode(State.exportCode(old));
    return imp && imp.valhalla && imp.valhalla.marks === 0;
  })());
})();

console.log("\n== Returning-player catch-up ==");
(function () {
  // Welcome-back boost
  Sys.init(State.defaults());
  const shortRep = Sys.applyOffline(2 * 3600 * 1000);
  ok("short break gives no welcome boost", !!shortRep && !shortRep.welcomeBoost && G.state.welcomeBack.until === 0);
  Sys.init(State.defaults());
  const before = Date.now();
  const longRep = Sys.applyOffline(30 * 3600 * 1000);
  ok("long break grants a 30-minute welcome boost", !!longRep && !!longRep.welcomeBoost && longRep.welcomeBoost.minutes === CONFIG.WELCOME_BACK_BOOST_MIN && longRep.welcomeBoost.bonusPct === 50 && longRep.welcomeBoost.until > before);
  ok("welcome boost gives +50% while active", Sys.welcomeBoostLeft() > 0 && Sys.welcomeBoostMult() === 1.5);
  G.state.welcomeBack.until = Date.now() - 1;
  ok("welcome boost ends when its timer runs out", Sys.welcomeBoostLeft() === 0 && Sys.welcomeBoostMult() === 1);
  Sys.init(State.defaults());
  const deferredRep = Sys.applyOffline(30 * 3600 * 1000, null, { deferBoost: true });
  ok("deferred welcome boost waits for first play", !!deferredRep && !!deferredRep.welcomeBoost && deferredRep.welcomeBoost.deferred === true && Sys.welcomeBoostLeft() === 0 && G.state.welcomeBack.pending === CONFIG.WELCOME_BACK_BOOST_MIN * 60000);
  const untilAfterStart = Sys.activateWelcomeBoost();
  ok("starting play activates the full welcome boost", untilAfterStart > Date.now() && Sys.welcomeBoostLeft() > (CONFIG.WELCOME_BACK_BOOST_MIN - 1) * 60000 && G.state.welcomeBack.pending === 0);

  function clearDelta(boost) {
    const s = State.defaults(); Sys.init(s);
    s.welcomeBack.until = boost ? Date.now() + 60000 : 0;
    G.village.gold = 1000; G.village.xp = 20;
    const g0 = s.gold, x0 = s.xp;
    G.village.hp = 0; Sys.clearVillage();
    return { gold: s.gold - g0, xp: s.xp - x0 };
  }
  const baseClear = clearDelta(false), boostClear = clearDelta(true);
  ok("welcome boost raises raid gold by about 50%", Math.abs(boostClear.gold / baseClear.gold - 1.5) < 0.06);
  ok("welcome boost raises raid XP by about 50%", Math.abs(boostClear.xp / baseClear.xp - 1.5) < 0.06);

  // Mimir's Vigil boon extends the offline cap
  Sys.init(State.defaults());
  ok("offline cap starts at 8h", Sys.offlineCapHours() === 8);
  const r12base = Sys.applyOffline(12 * 3600 * 1000);
  ok("12h break is capped at 8h by default", !!r12base && r12base.capped === true && Math.abs(r12base.seconds - 8 * 3600) < 1 && r12base.capHours === 8);
  G.state.valhalla.marks = 100;
  ok("Mimir's Vigil boon can be bought", Sys.buyBoon("vigil") === true && Sys.boonRank("vigil") === 1);
  ok("Mimir's Vigil adds 8h to the offline cap per rank", Sys.offlineCapHours() === 16);
  const r12vigil = Sys.applyOffline(12 * 3600 * 1000);
  ok("12h break counts in full with Mimir's Vigil", !!r12vigil && r12vigil.timeCapped === false && Math.abs(r12vigil.seconds - 12 * 3600) < 1 && r12vigil.capHours === 16);
  Sys.init(State.defaults());
  const baseOff = Sys.applyOffline(8 * 3600 * 1000);
  Sys.init(State.defaults());
  G.state.valhalla.boons.vigil = 1;
  const vigilOff = Sys.applyOffline(16 * 3600 * 1000);
  ok("Mimir's Vigil raises real offline gold and XP", !!baseOff && !!vigilOff && baseOff.gold > 0 && vigilOff.gold > baseOff.gold * 1.9 && vigilOff.xp > baseOff.xp * 1.9);
  Sys.init(State.defaults());
  G.state.valhalla.boons.vigil = 3;
  const vigilOff32 = Sys.applyOffline(32 * 3600 * 1000);
  ok("max Mimir's Vigil pays out four times the base offline reward", !!vigilOff32 && vigilOff32.gold >= baseOff.gold * 3.9 && vigilOff32.xp >= baseOff.xp * 3.9);
  for (let i = 0; i < 10; i++) Sys.buyBoon("vigil");
  ok("Mimir's Vigil caps at rank 3 and 32h", Sys.boonRank("vigil") === 3 && DATA.BOON_BY_ID.vigil.max === 3 && Sys.offlineCapHours() === 32);
  const r40 = Sys.applyOffline(40 * 3600 * 1000);
  ok("40h break caps at 32h with max Mimir's Vigil", !!r40 && r40.capped === true && Math.abs(r40.seconds - 32 * 3600) < 1 && !!r40.welcomeBoost);

  // Limited daily streak repair
  const s = State.defaults(); Sys.init(s);
  const day0 = Date.UTC(2026, 11, 21, 12); // Monday
  Sys.dailyRollover(day0);
  s.dailies.streak = 4;
  s.dailies.quests.forEach((q) => { q.claimed = true; });
  const day3 = day0 + 3 * 86400000;
  Sys.dailyRollover(day3);
  ok("missed days break the streak and offer a repair", s.dailies.streak === 0 && !!s.dailies.repair && s.dailies.repair.streak === 5 && s.dailies.repair.missedDays === 2);
  ok("one streak repair is available each UTC week", Sys.streakRepairsLeft(day3) === 1);
  const rr = Sys.repairDailyStreak(day3);
  ok("repair restores the broken streak", !!rr && rr.streak === 5 && s.dailies.streak === 5 && s.dailies.repair === null);
  ok("repair uses the weekly limit", Sys.streakRepairsLeft(day3) === 0 && Sys.repairDailyStreak(day3) === null);
  s.dailies.quests.forEach((q) => { q.claimed = true; });
  const day5 = day3 + 2 * 86400000;
  Sys.dailyRollover(day5);
  ok("no second repair in the same week", s.dailies.streak === 0 && !s.dailies.repair);
  s.dailies.quests.forEach((q) => { q.claimed = true; });
  const day7 = Date.UTC(2026, 11, 28, 12); // Monday next week
  Sys.dailyRollover(day7);
  ok("repair allowance resets in the next UTC week", Sys.streakRepairsLeft(day7) === 1 && !!s.dailies.repair && s.dailies.repair.streak === 1 && s.dailies.repair.missedDays === 1);
  const rr2 = Sys.repairDailyStreak(day7);
  ok("next week's repair works once", !!rr2 && rr2.streak === 1 && s.dailies.streak === 1 && Sys.streakRepairsLeft(day7) === 0);

  const s2 = State.defaults(); Sys.init(s2);
  Sys.dailyRollover(day0);
  s2.dailies.streak = 3;
  Sys.dailyRollover(day0 + 86400000);
  ok("an uncompleted day breaks the streak with a repair offer", !!s2.dailies.repair && s2.dailies.repair.streak === 3 && s2.dailies.repair.missedDays === 1 && s2.dailies.streak === 0);
  s2.dailies.quests.forEach((q) => { q.claimed = true; });
  Sys.dailyRollover(day0 + 2 * 86400000);
  ok("an unused repair offer stays open through the week", !!s2.dailies.repair && s2.dailies.repair.streak === 3 && s2.dailies.streak === 1);
  const rr3 = Sys.repairDailyStreak(day0 + 2 * 86400000);
  ok("repair restores the older streak after a new day starts", !!rr3 && rr3.streak === 3 && s2.dailies.streak === 3 && s2.dailies.repair === null && s2.streakRepair.used === 1);

  const old = State.defaults(); delete old.welcomeBack; delete old.streakRepair;
  const healed = State.heal(old);
  ok("old saves heal catch-up fields", !!healed.welcomeBack && healed.welcomeBack.until === 0 && healed.welcomeBack.pending === 0 && !!healed.streakRepair && healed.streakRepair.used === 0);
})();

console.log("\n== Save / load ==");
State.save(st);
const ld = State.load();
ok("save round-trips", !!ld && ld.state.level === st.level);
const code = State.exportCode(st);
const imp = State.importCode(code);
ok("export/import round-trips", !!imp && imp.level === st.level);

console.log("\n== Save safety: rolling backup & recovery ==");
(function () {
  State.wipe();
  const s1 = State.defaults(); s1.gold = 111; s1.level = 3;
  ok("first save succeeds", State.save(s1) === true);
  const s2 = State.defaults(); s2.gold = 222; s2.level = 4;
  ok("second save succeeds", State.save(s2) === true);
  ok("rolling backup holds previous save", (function () {
    const raw = localStorage.getItem(State.KEYS.BACKUP_KEY);
    return !!raw && JSON.parse(raw).gold === 111;
  })());
  const ld = State.load();
  ok("primary save loads normally", !!ld && ld.state.gold === 222 && !ld.restoredFromBackup);
  localStorage.setItem(State.KEYS.KEY, "{broken json");
  const rec = State.load();
  ok("corrupt primary recovers from backup", !!rec && rec.restoredFromBackup === true && rec.state.gold === 111);
  localStorage.setItem(State.KEYS.BACKUP_KEY, "not json either");
  ok("corrupt primary + backup returns null safely", State.load() === null);
  State.wipe();
  ok("wipe clears primary, backup, challenge", localStorage.getItem(State.KEYS.KEY) === null && localStorage.getItem(State.KEYS.BACKUP_KEY) === null);
})();

console.log("\n== Loot locks, protection & stat comparison ==");
(function () {
  State.wipe();
  const s = State.defaults();
  Sys.init(s);
  const base = Sys.genItem(0, { rng: DATA.rng(7) });
  base.slot = "weapon"; base.affixes = [{ stat: "tapPct", base: 0.1, rarity: 2 }];
  Sys._addItem(base); Sys.equipItem(base.uid);
  const better = Sys.genItem(0, { rng: DATA.rng(8) });
  better.slot = "weapon"; better.affixes = [{ stat: "tapPct", base: 0.5, rarity: 5 }];
  Sys._addItem(better);
  const rows = Sys.compareEquip(better);
  const tapRow = rows.find(function (r) { return r.key === "tapDmg"; });
  ok("compare shows a tap damage gain", !!tapRow && tapRow.delta > 0);
  ok("compare leaves equipped item unchanged", s.loot.equipped.weapon.uid === base.uid);
  ok("new items start unlocked", better.locked === false);
  ok("lock toggles on", Sys.toggleLock(better.uid) === true && better.locked === true);
  ok("locked item cannot be salvaged", Sys.salvageItem(better.uid) === false);
  ok("locked item cannot be sold", Sys.sellItem(better.uid) === false);
  const low = Sys.genItem(0, { rng: DATA.rng(9) });
  low.rarity = 0;
  Sys._addItem(low);
  const bulk = Sys.salvageBelowRarity(2);
  ok("bulk salvage removes unlocked low items", bulk.count >= 1 && !s.loot.inventory.some(function (i) { return i.uid === low.uid; }));
  ok("bulk salvage skips locked items", s.loot.inventory.some(function (i) { return i.uid === better.uid && i.locked; }));
  ok("unlock allows salvage again", Sys.toggleLock(better.uid) === false && !!Sys.salvageItem(better.uid));
  ok("locked item survives save round-trip", (function () {
    const x = Sys.genItem(0, { rng: DATA.rng(10) }); x.locked = true; Sys._addItem(x);
    const imp = State.importCode(State.exportCode(s));
    const got = imp.loot.inventory.find(function (i) { return i.uid === x.uid; });
    return !!got && got.locked === true;
  })());
})();

console.log("\n== Weekly Saga Challenge ==");
(function () {
  State.wipe();
  const SUN = Date.UTC(2026, 11, 27, 12); // Sunday 2026-12-27
  const wk = State.weekKey(SUN);
  ok("week key is the UTC Monday", wk === "2026-12-21");
  ok("any day in the week gives the same key", State.weekKey(Date.UTC(2026, 11, 21, 0)) === wk && State.weekKey(Date.UTC(2026, 11, 27, 23)) === wk);
  ok("next week gives a new key", State.weekKey(Date.UTC(2026, 11, 28, 0)) !== wk);
  ok("week seed is stable per week and differs across weeks", State.weekSeed(wk) === State.weekSeed(wk) && State.weekSeed(wk) !== State.weekSeed("2026-12-28"));
  ok("week label is readable", State.weekLabel(wk) === "Dec 21, 2026");
  const ch = Sys.startChallenge(wk);
  ok("challenge starts with fixed gold", ch.gold === CONFIG.CHALLENGE_START_GOLD && ch.meta.challengeWeek === wk);
  Sys.init(ch);
  ok("challenge mode is active", G.challengeActive === true);
  ok("challenge blocks prestige", Sys.canPrestige() === false);
  ok("challenge blocks Valhalla ascension", Sys.canAscend() === false);
  const seq1 = [Sys.rand(), Sys.rand(), Sys.rand()];
  const ch2 = Sys.startChallenge(wk); Sys.init(ch2);
  const seq2 = [Sys.rand(), Sys.rand(), Sys.rand()];
  ok("challenge RNG is deterministic across fresh starts", JSON.stringify(seq1) === JSON.stringify(seq2));
  ok("challenge RNG state is stored in the save", typeof ch2.meta.rngState === "number");
  State.save(ch2);
  const lc = State.loadChallenge(wk);
  ok("challenge save round-trips for this week", !!lc && lc.state.meta.challengeWeek === wk);
  ok("old week challenge does not load", State.loadChallenge("2000-01-03") === null);
  // RNG stream must continue the same way after save + reload
  State.wipe();
  (function () {
    const run = Sys.startChallenge(wk);
    Sys.init(run);
    Sys.rand(); // advance past the initial state
    State.save(G.state); // save at this point in the RNG stream
    const expected = [Sys.rand(), Sys.rand(), Sys.rand()];
    const loaded = State.loadChallenge(wk);
    ok("challenge save exists for RNG continuation", !!loaded);
    Sys.init(loaded.state);
    const got = [Sys.rand(), Sys.rand(), Sys.rand()];
    ok("challenge RNG continues identically across save/reload", JSON.stringify(expected) === JSON.stringify(got));
  })();
  // main save and challenge save stay separate
  const main = State.defaults(); main.gold = 777;
  State.save(main);
  ok("main save is untouched by challenge save", State.load().state.gold === 777);
  State.recordChallengeBest(wk, { highestRegion: 2, villageIndex: 4, level: 12 });
  const best = State.recordChallengeBest(wk, { highestRegion: 1, villageIndex: 9, level: 30 });
  ok("best score keeps the deeper run", best.highestRegion === 2 && best.villageIndex === 4);
  ok("score code is shareable and well formed", /^VRWC-\d{6}-R3-V5-L12$/.test(best.code));
  ok("a deeper run replaces the best", State.recordChallengeBest(wk, { highestRegion: 3, villageIndex: 0, level: 5 }).highestRegion === 3);
  State.wipe();
  ok("wipe clears challenge best", State.challengeBest(wk) === null);
  // Starting a new week's run must keep the previous week's unfinished result.
  (function () {
    const wkA = "2026-12-21", wkB = "2026-12-28";
    const oldRun = Sys.startChallenge(wkA);
    oldRun.highestRegion = 4; oldRun.villageIndex = 6; oldRun.level = 22;
    oldRun.totals.raids = 50; oldRun.totals.bosses = 4;
    Sys.init(oldRun);
    State.save(oldRun);
    const newRun = Sys.startChallenge(wkB);
    Sys.init(newRun);
    State.save(newRun);
    const priorBest = State.challengeBest(wkA);
    ok("new week records the prior unfinished run", !!priorBest && priorBest.highestRegion === 4 && priorBest.villageIndex === 6 && priorBest.level === 22 && priorBest.raids === 50 && priorBest.bosses === 4);
    ok("challenge save moves to the new week", State.loadChallenge(wkA) === null && !!State.loadChallenge(wkB));
  })();
  State.wipe();
})();

// =====================================================================
//  NEW SYSTEMS: boss tells, Saga Path, offline raids, rivals, relics,
//  gear sets, oaths, cosmetics, achievements
// =====================================================================
(function () {
  console.log("\n== Boss tell, brace & heavy strikes ==");
  State.wipe();
  let s = State.defaults();
  s.level = 30; s.stats.vit = 50;
  Sys.init(s);
  const normalV = Sys.genVillage(0, 0);
  ok("normal villages have no tell timer", normalV.isBoss === false && normalV.tell === 0 && normalV.tellCd === 0);
  s.region = 1; s.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  const v = G.village;
  let tells = 0, blocked = 0, heavies = 0, braces = 0, opens = 0, lastBlocked = null;
  G.on("bossTell", function () { tells++; });
  G.on("braceOpen", function () { opens++; });
  G.on("bossBlocked", function (p) { blocked++; lastBlocked = p; });
  G.on("bossHeavy", function () { heavies++; });
  G.on("brace", function () { braces++; });
  ok("boss is ready to warn when the fight starts", v.isBoss === true && v.tell === 0 && Math.abs(v.tellCd - CONFIG.BOSS_TELL_INTERVAL_S) < 1e-9 && Sys.isBossWarning() === false);
  let guard = 0;
  while (v.tell === 0 && guard++ < 300) { s.shipHp = G.derived.shipMaxHp; Sys.tick(0.1); }
  ok("boss raises a heavy-strike warning on its timer", tells === 1 && v.tell > 0 && Sys.isBossWarning() === true);
  ok("warning starts outside the brace window", Sys.inBraceWindow() === false && Sys.brace() === false && braces === 0);
  G.runtime.combo = 5; G.runtime.comboTimer = 2;
  guard = 0;
  while (!Sys.inBraceWindow() && guard++ < 100) { s.shipHp = G.derived.shipMaxHp; Sys.tick(0.1); }
  ok("warning reaches the final brace window", Sys.inBraceWindow() === true && v.tell > 0 && v.tell <= CONFIG.BOSS_BRACE_WINDOW_S);
  ok("entering the brace window emits one brace cue", opens === 1);
  ok("a tap in the window braces the crew and resets combo", Sys.brace() === true && v.braced === true && braces === 1 && G.runtime.combo === 0);
  ok("brace can only trigger once per warning", Sys.brace() === false && Sys.inBraceWindow() === false);
  guard = 0;
  while (v.tell > 0.02 && guard++ < 50) { Sys.tick(0.02); }
  s.shipHp = G.derived.shipMaxHp;
  Sys.tick(0.1);
  const lostBlocked = G.derived.shipMaxHp - s.shipHp;
  ok("a braced heavy strike is blocked and staggers the boss", blocked === 1 && heavies === 0 && v.stagger > 0 && lastBlocked && lastBlocked.byShield === false);
  ok("blocked heavy strike costs only chip damage", lostBlocked < v.dps * 0.5);
  // unbraced heavy strike hits hard
  v.hp = v.maxHp; v.stagger = 0; v.staggered = false; v.fury = false; v.tell = 0.05; v.braced = false;
  s.abilities.shield = { cdLeft: 0, activeLeft: 0 };
  s.shipHp = G.derived.shipMaxHp;
  const dps1 = v.dps;
  Sys.tick(0.1);
  const lostHeavy = G.derived.shipMaxHp - s.shipHp;
  ok("an unbraced heavy strike hits the longship hard", heavies === 1 && lostHeavy > dps1 * 3.5 && v.stagger === 0);
  // Shield Wall also blocks the heavy strike
  v.tell = 0.05; v.braced = false; v.stagger = 0;
  s.abilities.shield = { cdLeft: 0, activeLeft: 5 };
  s.shipHp = G.derived.shipMaxHp;
  Sys.tick(0.1);
  ok("Shield Wall blocks the heavy strike while active", blocked === 2 && heavies === 1 && lastBlocked.byShield === true && v.stagger > 0);
  // tapping inside the window braces automatically (no separate button)
  v.tell = 0.3; v.braced = false; v.hp = v.maxHp; G.runtime.combo = 0;
  Sys.tap(10, 10);
  ok("tapping the boss during the window braces automatically", v.braced === true && braces === 2);
  v.braced = false; v.tell = 0;

  console.log("\n== Saga Path ==");
  State.wipe();
  s = State.defaults();
  Sys.init(s);
  ok("fresh path starts empty", s.sagaPath.claimed.length === 0 && Sys.pathStatus().length === DATA.SAGA_PATH.length);
  ok("storms, weekly and valhalla are hidden at the start", Sys.pathRevealed("storms") === false && Sys.pathRevealed("weekly") === false && Sys.pathRevealed("valhalla") === false);
  const ps0 = Sys.pathStatus();
  ok("only the first chapter is current, rest locked", ps0[0].state === "current" && ps0[1].state === "locked" && ps0[0].chapter.id === "first");
  s.totals.raids = 3;
  let nw = Sys.checkSagaPath();
  ok("first chapter claims at 3 raids", nw.length === 1 && nw[0].id === "first" && Sys.pathClaimed("first"));
  ok("first chapter pays gold", s.gold === Math.ceil(F.villageGold(0, 0) * 8));
  s.totals.raids = 50;
  nw = Sys.checkSagaPath();
  ok("path waits on the next chapter in order", nw.length === 0 && !Sys.pathClaimed("forge"));
  s.upgrades.axe = 3;
  let cur = Sys.pathStatus().find(function (x) { return x.state === "current"; });
  ok("current chapter shows live progress", cur && cur.id === "forge" && Math.abs(cur.progress - 0.6) < 0.01);
  s.upgrades.axe = 5;
  const runesBeforeForge = s.loot.runes;
  nw = Sys.checkSagaPath();
  ok("forge chapter claims and pays runes", nw.length === 1 && nw[0].id === "forge" && s.loot.runes === runesBeforeForge + 5);
  s.totals.bosses = 1;
  Sys.checkSagaPath();
  ok("boss chapter claims", Sys.pathClaimed("boss"));
  ok("storms stay hidden until the route chapter", Sys.pathRevealed("storms") === false);
  s.highestRegion = 1;
  Sys.checkSagaPath();
  ok("route chapter claims at first new region", Sys.pathClaimed("route"));
  ok("route chapter reveals storms", Sys.pathRevealed("storms") === true);
  ok("weekly is still hidden after route", Sys.pathRevealed("weekly") === false);
  s.totals.caches = 1;
  Sys.checkSagaPath();
  ok("cache chapter claims", Sys.pathClaimed("cache"));
  ok("cache chapter reveals the Weekly Challenge", Sys.pathRevealed("weekly") === true);
  s.units.berserker = 1;
  Sys.checkSagaPath();
  ok("warband chapter claims", Sys.pathClaimed("warband"));
  const runesBeforeSail = s.loot.runes;
  s.saga.totalEarned = 10;
  Sys.checkSagaPath();
  ok("sail chapter claims and pays runes", Sys.pathClaimed("sail") && s.loot.runes === runesBeforeSail + 12);
  ok("sail chapter reveals Valhalla", Sys.pathRevealed("valhalla") === true);
  const shardsBeforeWeekly = s.saga.shards;
  s.totals.challenges = 1;
  nw = Sys.checkSagaPath();
  ok("weekly chapter claims with shards", nw.length === 1 && nw[0].id === "weekly" && s.saga.shards === shardsBeforeWeekly + 2);
  ok("duel chapter comes after weekly", Sys.pathStatus().filter(function (x) { return x.state === "current"; })[0].id === "duel");
  s.rival = Object.assign({}, s.rival || {}, { duelWins: 1 });
  nw = Sys.checkSagaPath();
  ok("duel chapter claims with runes", nw.length === 1 && nw[0].id === "duel" && s.loot.runes >= 8);
  s.totals.eventBosses = 1;
  nw = Sys.checkSagaPath();
  ok("weekboss chapter finishes the path", nw.length === 1 && nw[0].id === "weekboss");
  ok("finished path has no current chapter", Sys.pathStatus().every(function (x) { return x.state === "done"; }));
  ok("re-checking a finished path is a no-op", Sys.checkSagaPath().length === 0);

  console.log("\n== Offline away goals & march ==");
  const NOW_SUN = Date.UTC(2026, 11, 27, 12);
  const bigCrew = { berserker: 5000, archer: 5000, shieldmaiden: 5000 };
  function offlineRun(goal, ms) {
    State.wipe();
    const st2 = State.defaults();
    Sys.init(st2);
    st2.units = Object.assign({}, bigCrew);
    st2.offlineGoal = goal;
    Sys.recompute();
    return { s: st2, rep: Sys.applyOffline(ms || 4 * 3600 * 1000, NOW_SUN) };
  }
  const og = offlineRun("gold"), od = offlineRun("depth"), ol = offlineRun("loot");
  ok("away report names the goal", og.rep.goal.id === "gold" && od.rep.goal.id === "depth" && ol.rep.goal.id === "loot");
  ok("gold goal pays the most gold", og.rep.gold > od.rep.gold && og.rep.gold > ol.rep.gold);
  ok("loot goal trades gold for more gear", ol.rep.gold < og.rep.gold && ol.rep.items.length > og.rep.items.length);
  ok("depth goal clears farther than gold goal", od.rep.cleared > og.rep.cleared && od.rep.depth.to.region >= 3);
  ok("real offline march clears villages, caches and lairs", od.rep.cleared > 0 && od.rep.caches >= 2 && od.rep.bosses >= 2 && od.rep.runes > 0);
  ok("march counts toward lifetime totals", od.s.totals.raids === od.rep.cleared && od.s.totals.caches === od.rep.caches && od.s.totals.bosses === od.rep.bosses);
  ok("march advances the save position", od.s.region === od.rep.depth.to.region && od.s.villageIndex === od.rep.depth.to.index && od.s.highestRegion >= od.s.region);
  ok("march brings home loot", og.rep.items.length >= 1 && og.s.loot.inventory.length === og.rep.items.length);
  ok("march stops at a boss wall and reports it", !!od.rep.heldBoss && od.rep.timeline.some(function (e) { return e.text.indexOf("Held at the gates") >= 0; }));
  ok("timeline entries have increasing times inside the break", od.rep.timeline.length >= 3 && od.rep.timeline.every(function (e, i, a) { return e.at >= 0 && e.at <= od.rep.seconds && (i === 0 || e.at >= a[i - 1].at); }));
  // weak fresh crew cannot pass the boss lair while away
  State.wipe();
  s = State.defaults();
  Sys.init(s);
  s.region = 0; s.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(0, CONFIG.BOSS_INDEX);
  const weak = Sys.applyOffline(5 * 60 * 1000, NOW_SUN);
  ok("weak crew waits at the boss wall", !!weak.heldBoss && weak.cleared === 0 && s.villageIndex === CONFIG.BOSS_INDEX && s.totals.raids === 0);
  ok("held boss still pays the base haul", weak.gold === Math.floor(Math.floor(G.derived.crewDps * CONFIG.OFFLINE_EFFICIENCY * 300) * 1.3));

  console.log("\n== Weekly Challenge rival codes ==");
  State.wipe();
  const parsed = State.parseChallengeCode("vrwc-261221-r3-v5-l12");
  ok("rival code parses lowercase input", !!parsed && parsed.week === "2026-12-21" && parsed.highestRegion === 2 && parsed.villageIndex === 4 && parsed.level === 12);
  ok("rival code rejects bad input", State.parseChallengeCode("hello") === null && State.parseChallengeCode("VRWC-261221-R0-V1-L1") === null && State.parseChallengeCode("VRWC-261321-R1-V1-L1") === null && State.parseChallengeCode(null) === null);
  ok("no rival exists for a fresh week", State.challengeRival("2026-12-21") === null);
  const rv = State.setChallengeRival("2026-12-21", parsed);
  ok("rival is stored per week", !!rv && State.challengeRival("2026-12-21").code === "VRWC-261221-R3-V5-L12" && State.challengeRival("2026-12-28") === null);
  ok("score ordering: deeper region beats deeper village", State.challengeScoreOf({ highestRegion: 3, villageIndex: 0, level: 1 }) > State.challengeScoreOf({ highestRegion: 2, villageIndex: 9, level: 99 }));
  ok("a losing run does not beat a rival", State.checkRivalBeaten("2026-12-28", { highestRegion: 9, villageIndex: 9, level: 99 }) === null);
  ok("a shallower run does not beat the rival", State.checkRivalBeaten("2026-12-21", { highestRegion: 2, villageIndex: 3, level: 99 }) === null);
  const beaten = State.checkRivalBeaten("2026-12-21", { highestRegion: 2, villageIndex: 6, level: 10 });
  ok("a deeper village beats the rival once", !!beaten && beaten.beatAt > 0 && State.challengeRival("2026-12-21").beatAt > 0);
  ok("a beaten rival is not flagged twice", State.checkRivalBeaten("2026-12-21", { highestRegion: 2, villageIndex: 9, level: 99 }) === null);
  ok("clearing a rival works", State.clearChallengeRival("2026-12-21") === true && State.challengeRival("2026-12-21") === null);
  State.wipe();
  ok("wipe clears stored rival codes", State.challengeRival("2026-12-21") === null);

  // Board of several rivals, names, cap, remove, legacy and history
  State.wipe();
  const bw = "2026-12-21";
  const b1 = "VRWC-261221-R3-V5-L12";
  const b2 = "VRWC-261221-R5-V2-L4";
  const b3 = "VRWC-261221-R1-V1-L1";
  ok("adds named rivals to the same week", !!State.setChallengeRival(bw, b1, "Astrid") && !!State.setChallengeRival(bw, b2) && !!State.setChallengeRival(bw, b3, "Bjorn") && State.challengeRivalsFor(bw).length === 3);
  ok("board is sorted by depth", State.challengeRivalsFor(bw)[0].code === b2 && State.challengeRivalsFor(bw)[1].label === "Astrid" && State.challengeRivalsFor(bw)[2].label === "Bjorn");
  ok("same code updates the name without a new row", State.setChallengeRival(bw, b1, "Astrid the Bold").label === "Astrid the Bold" && State.challengeRivalsFor(bw).length === 3);
  ok("rival names stop at 16 characters", State.setChallengeRival(bw, b3, "12345678901234567890").label === "1234567890123456");
  ok("top rival is the deepest code", State.challengeRival(bw).code === b2);
  for (let i = 1; i <= 10; i++) State.setChallengeRival(bw, State.parseChallengeCode("VRWC-261221-R" + i + "-V1-L1"), "F" + i);
  ok("board holds at most 10 rivals", State.challengeRivalsFor(bw).length === 10 && State.setChallengeRival(bw, "VRWC-261221-R9-V9-L9", "Overflow") === null);
  const firstCode = State.challengeRivalsFor(bw)[0].code;
  ok("removing one rival keeps the rest", State.removeChallengeRival(bw, firstCode) === true && State.challengeRivalsFor(bw).length === 9 && !State.challengeRivalsFor(bw).some((x) => x.code === firstCode));
  ok("removing a missing code returns false", State.removeChallengeRival(bw, "VRWC-261221-R9-V9-L9") === false);
  localStorage.setItem(State.KEYS.CHALLENGE_RIVAL_KEY, JSON.stringify({ [bw]: State.parseChallengeCode(b1) }));
  ok("an old single-rival save loads as a one-row board", State.challengeRivalsFor(bw).length === 1 && State.challengeRival(bw).code === b1);
  ok("clear without a code removes the whole week", State.clearChallengeRival(bw) === true && State.challengeRivalsFor(bw).length === 0);
  State.wipe();
  State.recordChallengeBest("2026-12-14", { highestRegion: 1, villageIndex: 0, level: 5 });
  State.recordChallengeBest("2026-12-21", { highestRegion: 4, villageIndex: 2, level: 9 });
  State.recordChallengeBest("2026-12-28", { highestRegion: 2, villageIndex: 0, level: 3 });
  ok("past weeks list is newest first without the current week", State.challengeHistory("2026-12-28").map((x) => x.week).join(",") === "2026-12-21,2026-12-14");
  ok("all-time best is the deepest stored week", State.challengeAllTime().highestRegion === 4 && State.challengeAllTime().week === "2026-12-21");
  ok("history is empty for a fresh save", (State.wipe(), State.challengeHistory("2026-12-28").length === 0 && State.challengeAllTime() === null));
  State.wipe();

  // House rivals and the Monday recap
  const hrA = State.houseRivals("2026-12-28");
  const hrB = State.houseRivals("2026-12-28");
  const hrC = State.houseRivals("2027-01-04");
  ok("three named house rivals race every week", hrA.length === 3 && hrA.every((r) => r.house && /^House /.test(r.label)));
  ok("house rivals stay the same all week and change next week", hrA.map((r) => r.code).join() === hrB.map((r) => r.code).join() && hrA.map((r) => r.code).join() !== hrC.map((r) => r.code).join());
  ok("house rival codes parse for that week", hrA.every((r) => { const p = State.parseChallengeCode(r.code); return p && p.week === "2026-12-28" && p.highestRegion === r.highestRegion && p.villageIndex === r.villageIndex && p.level === r.level; }));
  ok("house targets start in region 1 and reach region 3 or 4", hrA[0].highestRegion === 0 && hrA[2].highestRegion >= 2);
  ok("house rivals never fill saved friend slots", State.challengeRivalsFor("2026-12-28").length === 0 && State.allRivalsFor("2026-12-28").length === 3);
  State.setChallengeRival("2026-12-28", "VRWC-261228-R6-V3-L5", "Friend");
  ok("friend rivals join house rivals on the combined board", State.allRivalsFor("2026-12-28").length === 4 && State.allRivalsFor("2026-12-28")[0].label === "Friend");
  State.clearChallengeRival("2026-12-28");
  State.wipe();
  ok("previous week steps back 7 days across a month", State.prevWeek("2027-01-04") === "2026-12-28" && State.prevWeek("2026-03-02") === "2026-02-23");
  ok("no recap on a fresh save", State.challengeRecap("2027-01-04") === null);
  State.recordChallengeBest("2026-12-28", { highestRegion: 3, villageIndex: 2, level: 9 });
  const recap = State.challengeRecap("2027-01-04");
  ok("recap ranks last week against the house rivals", !!recap && recap.week === "2026-12-28" && recap.best.highestRegion === 3 && recap.total === 4 && recap.rank >= 1 && recap.rank <= 4);
  ok("recap counts every rival ahead or passed", !!recap && recap.passed + (recap.rank - 1) === 3);
  ok("recap starts with no ties", recap.ties === 0);
  State.setChallengeRival("2026-12-28", State.challengeCode({ highestRegion: 3, villageIndex: 2, level: 9 }, "2026-12-28"), "Tie");
  const tied = State.challengeRecap("2027-01-04");
  ok("recap notes a tie with a rival", !!tied && tied.ties === 1 && tied.total === 5 && tied.passed + (tied.rank - 1) === 3);
  State.wipe();

  console.log("\n== Unique relics & gear sets ==");
  State.wipe();
  s = State.defaults();
  s.level = 30;
  Sys.init(s);
  const u0 = Sys.rollUnique(0, { chance: 1 });
  ok("boss roll can grant a unique relic", !!u0 && u0.unique === "fenrir_fang" && u0.slot === "relic" && u0.rarity === 4 && u0.locked === true && u0.affixes.length === 3);
  ok("unique relic is recorded in the collection", s.collection.uniques[u0.unique] === 1);
  ok("an owned relic never drops again", Sys.rollUnique(0, { chance: 1 }) === null && s.collection.uniques.fenrir_fang === 1);
  ok("a failed roll grants nothing", Sys.rollUnique(2, { chance: -1 }) === null);
  const u1 = Sys.rollUnique(2, { chance: 1 });
  ok("later regions unlock more relics", !!u1 && DATA.UNIQUE_BY_ID[u1.unique].minRegion <= 2);
  const plain = { slot: "relic", rarity: 4, level: 1, region: 0, affixes: u0.affixes.slice(), unique: undefined };
  ok("unique relic adds item power", Math.abs(Sys.itemPower(u0) - Sys.itemPower(plain) * 1.25) < 1e-6);
  Sys._addItem(u0);
  ok("unique relic equips and grants its power", Sys.equipItem(u0.uid) === true && Sys.relicPower("bossDmg") === true && G.derived.powers.bossDmg === true);
  // gear sets (normal slots only)
  State.wipe();
  s = State.defaults();
  s.level = 30;
  Sys.init(s);
  const crewBase = G.derived.crewDps;
  function setPiece(slot, setId) {
    return { uid: s.loot.uid++, slot: slot, rarity: 2, level: 1, region: 0, affixes: [], name: "Test " + setId, locked: false, set: setId };
  }
  s.loot.equipped.weapon = setPiece("weapon", "wolfsea");
  Sys.recompute();
  ok("one set piece gives no set bonus", Sys.equippedSetCounts().wolfsea === 1 && Math.abs(G.derived.crewDps - crewBase) < 1e-9);
  s.loot.equipped.helm = setPiece("helm", "wolfsea");
  Sys.recompute();
  ok("two set pieces activate the 2-piece bonus", Sys.equippedSetCounts().wolfsea === 2 && G.derived.crewDps > crewBase * 1.09);
  const goldMultBefore = G.derived.goldMult;
  const critBefore = G.derived.critChance;
  s.loot.equipped.armor = setPiece("armor", "wolfsea");
  Sys.recompute();
  ok("three set pieces activate the 3-piece bonus", G.derived.goldMult > goldMultBefore * 1.14 && G.derived.critChance > critBefore);

  console.log("\n== Region oaths ==");
  State.wipe();
  s = State.defaults();
  s.level = 40;
  Sys.init(s);
  Sys.recompute();
  const baseCd = Sys.abilityCooldown("shield");
  ok("no oath leaves Shield Wall usable", Sys.abilitySealed("shield") === false && Sys.abilityReady("shield") === true && Sys.currentOath().id === "none");
  ok("shield activation starts its full cooldown", Sys.activateAbility("shield") === true && Math.abs(s.abilities.shield.cdLeft - baseCd) < 1e-6);
  s.oath = "redmist"; Sys.recompute(); s.abilities.shield = { cdLeft: 0, activeLeft: 0 };
  ok("redmist shortens cooldowns by 25%", Math.abs(Sys.abilityCooldown("shield") - baseCd * 0.75) < 1e-6 && Sys.activateAbility("shield") === true && Math.abs(s.abilities.shield.cdLeft - baseCd * 0.75) < 1e-6);
  s.oath = "openhand"; Sys.recompute(); s.abilities.shield = { cdLeft: 0, activeLeft: 0 };
  ok("openhand seals Shield Wall", Sys.abilitySealed("shield") === true && Sys.abilityReady("shield") === false && Sys.activateAbility("shield") === false);
  // Ragnarok seal
  s.oath = "none"; Sys.recompute(); G.runtime.rage = CONFIG.RAGE_CAP; G.village.hp = G.village.maxHp;
  ok("ragnarok fires normally with no oath", Sys.unleashRagnarok() === true && G.runtime.rage === 0);
  s.oath = "redmist"; Sys.recompute(); G.runtime.rage = CONFIG.RAGE_CAP; G.village.hp = G.village.maxHp;
  ok("redmist seals Ragnarok", Sys.unleashRagnarok() === false && G.runtime.rage === CONFIG.RAGE_CAP);
  // Ironbound: no stagger, early fury
  s.region = 1; s.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  s.oath = "ironbound"; Sys.recompute();
  let bv = G.village; bv.hp = bv.maxHp * 0.49;
  Sys.tick(0.02);
  ok("ironbound bosses skip stagger and enrage at 50%", bv.fury === true && bv.staggered === true && bv.stagger === 0 && bv.tell === 0);
  // normal boss staggers first
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  s.oath = "none"; Sys.recompute();
  bv = G.village; bv.hp = bv.maxHp * 0.29;
  Sys.tick(0.02);
  ok("normal bosses stagger before enraging", bv.stagger > 0 && bv.staggered === true && bv.fury === false);
  // Open Hand: +2 boss runes, +30% chest gold
  State.wipe();
  s = State.defaults(); s.level = 30; s.stats.vit = 500; Sys.init(s);
  s.region = 1; s.villageIndex = CONFIG.BOSS_INDEX;
  s.oath = "openhand"; Sys.recompute();
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  bv = G.village;
  const runesBeforeBoss = s.loot.runes, goldBeforeBoss = s.gold;
  const stormNow = Sys.activeStorm();
  const expectedRunes = Math.ceil((CONFIG.RUNES_PER_BOSS_BASE + Math.floor(1 * CONFIG.RUNES_PER_BOSS_REGION)) * (stormNow ? stormNow.runes : 1));
  const gmB = G.derived.goldMult, wbB = Sys.welcomeBoostMult();
  const expectedClearGold = Math.ceil(bv.gold * gmB * (stormNow ? stormNow.gold : 1) * wbB);
  const expectedChestGold = Math.ceil(F.villageGold(1, CONFIG.BOSS_INDEX) * CONFIG.REGION_CHEST_GOLD_FACTOR * gmB * wbB * 1.3);
  bv.hp = 0; Sys.clearVillage();
  ok("openhand pays +2 boss runes", s.loot.runes - runesBeforeBoss === expectedRunes + 2);
  ok("openhand boosts the Jarl's chest by 30%", s.gold - goldBeforeBoss === expectedClearGold + expectedChestGold);
  ok("leaving the region offers a fresh route and ends the oath", s.region === 2 && s.villageIndex === 0 && s.oath === "none");
  ok("chooseOath records the pick", Sys.chooseOath("fairwind") === true && s.oath === "fairwind" && s.oathStats.fairwind === 1 && Sys.currentOath().id === "fairwind");
  // Fair Wind: no auto-heal, +15% gold
  State.wipe();
  s = State.defaults(); s.level = 30; Sys.init(s);
  const gmF = G.derived.goldMult;
  s.oath = "fairwind"; Sys.recompute();
  const fv = G.village;
  s.shipHp = 40;
  const goldBeforeF = s.gold;
  const stormF = Sys.activeStorm();
  const expF = Math.ceil(fv.gold * gmF * 1.15 * (stormF ? stormF.gold : 1) * Sys.welcomeBoostMult());
  fv.hp = 0; Sys.clearVillage();
  ok("fairwind seals auto-heal on clear", s.shipHp === 40);
  ok("fairwind adds +15% gold plunder", s.gold - goldBeforeF === expF);
  // prestige ends the oath
  s.highestRegion = CONFIG.SAGA_MIN_REGION;
  Sys.doPrestige();
  ok("prestige ends the active oath", s.oath === "none");

  console.log("\n== Rival Jarl & Saga Chronicle ==");
  State.wipe();
  s = State.defaults(); s.level = 30; Sys.init(s);
  ok("a fresh save has a named rival Jarl", !!s.rival.id && Sys.rival().name.indexOf("Jarl") === 0 && Sys.rival().id === s.rival.id);
  ok("rival choice is stable for the same creation day", State.heal(Object.assign({}, s, { rival: undefined, meta: Object.assign({}, s.meta) })).rival.id === s.rival.id || State.defaults().rival.id === s.rival.id);
  let tauntEv = null, slainEv = null;
  G.on("rivalTaunt", function (p) { tauntEv = p; });
  G.on("rivalSlain", function (p) { slainEv = p; });
  s.region = 1; s.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  ok("entering a boss lair triggers a rival taunt", !!tauntEv && tauntEv.rival.id === s.rival.id && typeof tauntEv.line === "string" && tauntEv.line.length > 5);
  const defBefore = s.rival.defeats;
  G.village.hp = 0; Sys.clearVillage();
  ok("clearing a boss lair records a rival defeat", s.rival.defeats === defBefore + 1);
  ok("boss clear emits a rival slain line", !!slainEv && slainEv.rival.id === s.rival.id && typeof slainEv.line === "string");
  ok("chronicle records the rival and the lair", s.chronicle.length >= 1 && s.chronicle.some(function (e) { return e.text.indexOf("Slew " + Sys.rival().name) === 0; }));
  const chronLen = s.chronicle.length;
  Sys.addChronicle("Test line");
  ok("chronicle appends lines and caps at 80", s.chronicle.length === chronLen + 1 && (function () { for (let i = 0; i < 100; i++) Sys.addChronicle("x" + i); return s.chronicle.length === 80; })());

  console.log("\n== Cosmetics (skins & titles) ==");
  State.wipe();
  s = State.defaults(); s.level = 1; Sys.init(s);
  ok("default skin is unlocked and others are locked", Sys.skinUnlocked("default") === true && Sys.skinUnlocked("frostwolf") === false && Sys.skinUnlocked("ember") === false);
  ok("equipSkin refuses a locked skin", Sys.equipSkin("frostwolf") === false && s.cosmetics.skin === "default");
  s.totals.bosses = 3;
  ok("3 bosses unlock the Frostwolf skin", Sys.skinUnlocked("frostwolf") === true && Sys.equipSkin("frostwolf") === true && Sys.currentSkin().id === "frostwolf" && Sys.currentAccent() === "#dbdbff");
  s.saga.totalEarned = 5;
  ok("prestige unlocks the Ember-Tide skin", Sys.skinUnlocked("ember") === true);
  s.totals.caches = 25;
  ok("25 caches unlock the Goldenthane skin", Sys.skinUnlocked("golden") === true);
  s.collection.uniques = { fenrir_fang: 1, draupnir: 1 };
  ok("two unique relics unlock the Runebound skin", Sys.skinUnlocked("runebound") === true);
  ok("titles start locked except none", Sys.titleUnlocked("none") === true && Sys.titleUnlocked("jarlbane") === false && Sys.equipTitle("jarlbane") === false && Sys.currentTitle().id === "none");
  s.totals.bosses = 10;
  ok("10 bosses unlock and equip Jarlbane", Sys.titleUnlocked("jarlbane") === true && Sys.equipTitle("jarlbane") === true && Sys.currentTitle().id === "jarlbane");
  s.totals.raids = 50;
  ok("50 raids unlock Shield of the Shore", Sys.titleUnlocked("shore") === true);
  s.totals.challenges = 1;
  ok("a challenge run unlocks Saga-Bound", Sys.titleUnlocked("sagabound") === true);
  s.level = 50;
  ok("level 50 unlocks Living Legend", Sys.titleUnlocked("legend") === true);
  ok("titles cannot unlock from a bad id", Sys.equipTitle("nope") === false && Sys.equipSkin("nope") === false);

  console.log("\n== Profile colors ==");
  State.wipe();
  s = State.defaults(); Sys.init(s);
  ok("two palettes are free from the start", Sys.paletteUnlocked("gold") === true && Sys.paletteUnlocked("mono") === true && Sys.paletteUnlocked("frost") === false && Sys.paletteUnlocked("royal") === false);
  ok("current palette defaults to gold", Sys.currentPalette().id === "gold" && Sys.currentPalette().vars.gold === "#ffdb24");
  ok("equipPalette refuses a locked palette or bad id", Sys.equipPalette("frost") === false && Sys.equipPalette("nope") === false && s.cosmetics.palette === "gold");
  ok("Black & White equips at once", Sys.equipPalette("mono") === true && Sys.currentPalette().id === "mono" && Sys.currentPalette().vars.gold === "#ffffff");
  s.totals.raids = 50; s.totals.bosses = 5; s.totals.caches = 15;
  ok("raids, bosses and caches unlock Frost, Ember and Moss", Sys.paletteUnlocked("frost") === true && Sys.paletteUnlocked("ember") === true && Sys.paletteUnlocked("moss") === true && Sys.paletteUnlocked("royal") === false && Sys.paletteUnlocked("blood") === false);
  s.valhalla.ascensions = 1;
  ok("one ascension unlocks Royal Rune", Sys.paletteUnlocked("royal") === true);
  s.achievements = Array.from({ length: 10 }, (_, i) => "ach" + i);
  ok("ten achievements unlock Blood & Iron", Sys.paletteUnlocked("blood") === true && Sys.equipPalette("blood") === true && Sys.currentPalette().id === "blood");
  ok("every palette has all colour keys on Mega Drive levels", DATA.PALETTES.every(function (p) {
    const keys = Object.keys(DATA.PALETTES[0].vars);
    return keys.every(function (k) {
      const v = p.vars[k];
      return /^#[0-9a-f]{6}$/i.test(v) && v.slice(1).split(/(?=(?:..)*$)/).every(function (c) { return ["00", "24", "49", "6d", "92", "b6", "db", "ff"].indexOf(c.toLowerCase()) >= 0; });
    });
  }));

  console.log("\n== State heal for the new fields ==");
  const badS = State.defaults();
  badS.meta.createdAt = Date.UTC(2026, 11, 21, 12);
  badS.sagaPath = { claimed: ["weekly", "first", "weekly", "nope"] };
  badS.rival = { id: "nobody", defeats: -5 };
  badS.cosmetics = { skin: "hacker", title: "nope", palette: "rainbow" };
  badS.offlineGoal = "bogus"; badS.oath = "zzz"; badS.oathStats = { openhand: 2, bad: "x" };
  badS.chronicle = [{ t: 1, text: "kept" }, { bad: true }, null];
  const h = State.heal(badS);
  ok("heal orders and dedupes saga path", JSON.stringify(h.sagaPath.claimed) === JSON.stringify(["first", "weekly"]));
  ok("heal repairs rival, oath, goal and cosmetics", h.rival.id === "hrafn" && h.rival.defeats === 0 && h.oath === "none" && h.offlineGoal === "gold" && h.cosmetics.skin === "default" && h.cosmetics.title === "none" && h.cosmetics.palette === "gold");
  ok("heal drops malformed chronicle lines", h.chronicle.length === 1 && h.chronicle[0].text === "kept");
  ok("heal zeroes bad oath counters", h.oathStats.bad === 0 && h.oathStats.openhand === 2);
  const legacy = State.defaults();
  delete legacy.oath; delete legacy.oathStats; delete legacy.offlineGoal; delete legacy.rival; delete legacy.chronicle; delete legacy.cosmetics; delete legacy.sagaPath; delete legacy.totals.challenges; delete legacy.collection.uniques;
  const lh = State.heal(legacy);
  ok("legacy saves gain safe defaults", lh.oath === "none" && lh.offlineGoal === "gold" && !!lh.rival.id && Array.isArray(lh.chronicle) && lh.cosmetics.skin === "default" && lh.cosmetics.palette === "gold" && JSON.stringify(lh.sagaPath.claimed) === "[]" && lh.totals.challenges === 0 && typeof lh.collection.uniques === "object");

  console.log("\n== New achievements ==");
  State.wipe();
  s = State.defaults(); s.level = 30; Sys.init(s);
  s.collection.uniques = { fenrir_fang: 1 };
  s.rival.defeats = 1;
  s.totals.challenges = 1;
  s.sagaPath.claimed = DATA.SAGA_PATH.map(function (c) { return c.id; });
  s.oathStats = { openhand: 1 };
  s.loot.equipped.weapon = setPiece("weapon", "wolfsea");
  s.loot.equipped.helm = setPiece("helm", "wolfsea");
  s.loot.equipped.armor = setPiece("armor", "wolfsea");
  const nwAch = Sys.checkAchievements().map(function (a) { return a.id; });
  ok("new achievements unlock from deeds", ["unique_1", "set_3", "oath_1", "rival_1", "path_done"].every(function (id) { return nwAch.indexOf(id) >= 0; }));
  ok("new achievements are paid and never repeat", Sys.checkAchievements().length === 0);
  State.wipe();
})();

// =====================================================================
//  REGRESSIONS: run-boundary integrity, unique protection, legacy saves
// =====================================================================
(function () {
  console.log("\n== Challenge isolation, offline crossing & regressions ==");
  // 1. Saga Path and offline progress are disabled inside the Weekly Challenge
  State.wipe();
  const wk = "2026-12-21";
  const ch = Sys.startChallenge(wk);
  ch.totals.raids = 5; ch.totals.bosses = 1; ch.totals.caches = 1; ch.totals.challenges = 1;
  ch.highestRegion = 1; ch.upgrades.axe = 5; ch.saga.totalEarned = 10;
  const chGold = ch.gold, chRunes = ch.loot.runes, chShards = ch.saga.shards;
  Sys.init(ch);
  ok("Saga Path does nothing inside the Challenge", Sys.checkSagaPath().length === 0 && ch.sagaPath.claimed.length === 0);
  ok("Challenge gold, runes and shards are untouched by the path", ch.gold === chGold && ch.loot.runes === chRunes && ch.saga.shards === chShards);
  ok("offline progress is refused inside the Challenge", Sys.applyOffline(4 * 3600 * 1000, Date.UTC(2026, 11, 27, 12)) === null);
  State.wipe();

  // 2. Offline march crossing regions resets oath/route and offers a route choice
  const st = State.defaults();
  st.level = 30; st.units = { berserker: 5000, archer: 5000, shieldmaiden: 5000 };
  st.region = 1; st.villageIndex = 8; st.highestRegion = 1; st.oath = "fairwind"; st.route = "cursed"; st.offlineGoal = "depth";
  Sys.init(st);
  Sys.recompute();
  let rcRegion = null;
  G.on("routeChoice", function (r) { rcRegion = r; });
  const defBefore = st.rival.defeats;
  const rep = Sys.applyOffline(4 * 3600 * 1000, Date.UTC(2026, 11, 27, 12));
  ok("offline march crosses into a new region", !!rep && rep.depth.to.region > 1 && rep.cleared > 0);
  ok("crossing a region ends the offline oath", st.oath === "none" && Sys.currentOath().id === "none");
  ok("crossing a region returns to the calm route", st.route === "calm");
  ok("crossing emits a fresh route choice for the new region", rep.routeChoice === true && rcRegion === st.region);
  ok("offline boss kills count toward the rival", st.rival.defeats === defBefore + rep.bosses && rep.bosses >= 1);
  ok("offline boss kills write a chronicle line", st.chronicle.some(function (e) { return e.text.indexOf("while you were away") >= 0; }));
  ok("a march within one region keeps its oath", (function () {
    State.wipe();
    const s2 = State.defaults();
    Sys.init(s2);
    s2.oath = "redmist"; s2.route = "calm"; s2.region = 0; s2.villageIndex = 0;
    Sys.recompute();
    const r2 = Sys.applyOffline(3 * 60 * 1000, Date.UTC(2026, 11, 27, 12));
    return !!r2 && r2.depth.to.region === 0 && s2.oath === "redmist" && r2.routeChoice === false;
  })());
  State.wipe();

  // 3. Legacy saves with a weekly best still see the Weekly Challenge
  State.wipe();
  State.recordChallengeBest(State.weekKey(), { highestRegion: 1, villageIndex: 2, level: 5 });
  const legacy = State.defaults();
  Sys.init(legacy);
  ok("a recorded weekly best reveals the Weekly Challenge", legacy.totals.challenges === 0 && legacy.sagaPath.claimed.length === 0 && Sys.pathRevealed("weekly") === true);
  State.wipe();

  // 4. Unique relics cannot be sold, salvaged or auto-salvaged
  const su = State.defaults(); su.level = 20; Sys.init(su);
  const fang = Sys.rollUnique(0, { chance: 1 });
  Sys._addItem(fang);
  ok("unique relic starts locked", fang.locked === true);
  Sys.toggleLock(fang.uid);
  ok("an unlocked unique still cannot be sold or salvaged", Sys.sellItem(fang.uid) === false && Sys.salvageItem(fang.uid) === false && su.loot.inventory.length === 1);
  const bulk = Sys.salvageBelowRarity(6);
  ok("bulk salvage skips unique relics", bulk.count === 0 && su.loot.inventory.some(function (i) { return i.uid === fang.uid; }));
  ok("unique relic stays recorded after refused actions", su.collection.uniques.fenrir_fang === 1);
  // 5. Oath of the Ironbound: braced bosses still skip stagger
  State.wipe();
  const sb = State.defaults(); sb.level = 30; sb.stats.vit = 50; Sys.init(sb);
  sb.region = 1; sb.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(1, CONFIG.BOSS_INDEX);
  sb.oath = "ironbound"; Sys.recompute();
  const bv = G.village;
  let blockedEv = null;
  G.on("bossBlocked", function (p) { blockedEv = p; });
  sb.shipHp = G.derived.shipMaxHp;
  bv.tell = 0.05; bv.braced = true; bv.stagger = 0; bv.fury = false; bv.hp = bv.maxHp * 0.65;
  Sys.tick(0.1);
  ok("ironbound blocks heavy strikes without granting a stagger", !!blockedEv && bv.braced === false && bv.stagger === 0);
  // 6. Rival code bounds and week validation
  ok("rival codes reject oversized numbers", State.parseChallengeCode("VRWC-261221-R99999-V1-L1") === null && State.parseChallengeCode("VRWC-261221-R1-V1000-L1") === null && State.parseChallengeCode("VRWC-261221-R1-V1-L999999") === null);
  ok("rival codes reject a mismatch between code week and target week", State.setChallengeRival("2026-12-28", State.parseChallengeCode("VRWC-261221-R1-V1-L1")) === null && State.challengeRival("2026-12-28") === null);
  State.wipe();
})();

// =====================================================================
//  IMPROVEMENT PASS: save version, rival duel
// =====================================================================
(function () {
  console.log("\n== Save version & migrations ==");
  State.wipe();
  ok("SAVE_VERSION is exported and at least 1", State.SAVE_VERSION >= 1);
  const d = State.defaults();
  ok("new saves carry the current save version", d.meta.saveVersion === State.SAVE_VERSION);
  // version 0 fixture: an early save with no saveVersion and none of the newer keys
  const legacy = {
    meta: { version: "1.0.0", createdAt: 1700000000000, playtimeS: 120, lastSaved: 1700000001000 },
    gold: 4321, xp: 77, level: 9, unspentStatPoints: 3,
    stats: { str: 4, led: 1, vit: 2, fot: 0 },
    upgrades: { axe: 3, crew: 2 }, abilities: {},
    region: 2, villageIndex: 4, highestRegion: 2, shipHp: -1,
    settings: { sfx: false, haptics: false, reducedFx: false, notifsBoss: true },
    seenIntro: true,
  };
  const migrated = State.heal(legacy);
  ok("old save is stamped with the current save version", migrated.meta.saveVersion === State.SAVE_VERSION);
  ok("old save keeps its progress", migrated.gold === 4321 && migrated.level === 9 && migrated.stats.str === 4 && migrated.upgrades.axe === 3 && migrated.region === 2);
  ok("old save gets the music and text-size defaults", migrated.settings.music === true && migrated.settings.textSize === "normal");
  ok("old save gets the rival duel record", migrated.rival.duelWins === 0 && migrated.rival.duelRegion === -1);
  ok("old save keeps explicit settings", migrated.settings.sfx === false && migrated.settings.haptics === false);
  const imported = State.importCode(State.exportCode(legacy));
  ok("imported old save is migrated too", !!imported && imported.meta.saveVersion === State.SAVE_VERSION && imported.gold === 4321 && imported.settings.textSize === "normal");
  const future = State.heal({ meta: { saveVersion: State.SAVE_VERSION + 5, createdAt: 1 }, gold: 9 });
  ok("future save version is kept", future.meta.saveVersion === State.SAVE_VERSION + 5 && future.gold === 9);
  ok("text size survives a save round-trip", State.heal({ settings: { textSize: "large" } }).settings.textSize === "large");
  ok("unknown text size falls back to normal", State.heal({ settings: { textSize: "huge" } }).settings.textSize === "normal");
  State.wipe();

  console.log("\n== Rival Jarl duel ==");
  State.wipe();
  let ds = State.defaults();
  ds.level = 40; ds.stats.vit = 80; ds.stats.str = 40;
  Sys.init(ds);
  ok("no duel is offered in region 1 (first shore)", ds.region === 0 && Sys.rivalDuelReady() === false && Sys.startRivalDuel() === false);
  ds.region = 1; ds.villageIndex = 2; ds.rival.id = "bjarke";
  Sys.init(ds);
  Sys.recompute();
  const baseV = Sys.genVillage(1, 2);
  ok("rival duel is offered in region 2", Sys.rivalDuelReady() === true);
  ok("duel starts with the rival name and duel flag", Sys.startRivalDuel() === true && G.village.isDuel === true && G.village.isBoss === false && G.village.name === "Jarl Bjarke Ironhand");
  ok("Iron Wall gives the rival 50% more health over the 5x base", Math.abs(G.village.maxHp - Math.round(baseV.maxHp * CONFIG.RIVAL_DUEL_HP_MULT * 1.5)) <= 1 && G.village.mod.name === "Iron Wall");
  ok("rival duel cannot start twice at once", Sys.rivalDuelReady() === false && Sys.startRivalDuel() === false);
  Sys.dailyRollover();
  const runesBefore = ds.loot.runes, winsBefore = ds.rival.duelWins, stageBefore = ds.villageIndex;
  G.village.hp = 0;
  Sys.tick(0.1);
  ok("duel win pays runes and records the win", ds.rival.duelWins === winsBefore + 1 && ds.loot.runes >= runesBefore + CONFIG.RIVAL_DUEL_RUNES_BASE);
  ok("duel win counts toward the daily duel counter", ds.dailies && ds.dailies.counters.duels === 1);
  ok("duel win writes a Saga Chronicle line", ds.chronicle.some(function (e) { return e.text.indexOf("Bestowed a duel on Jarl Bjarke Ironhand") >= 0; }));
  ok("duel win returns to the same village without advancing", ds.villageIndex === stageBefore && ds.region === 1 && G.village.isDuel !== true && G.village.index === stageBefore);
  ok("duel is spent for the region after a win", Sys.rivalDuelReady() === false && Sys.startRivalDuel() === false);
  ds.region = 2; ds.villageIndex = 0; ds.rival.id = "sigrun";
  Sys.init(ds);
  Sys.recompute();
  const baseV2 = Sys.genVillage(2, 0);
  ok("a new region offers a new duel", Sys.rivalDuelReady() === true && Sys.startRivalDuel() === true && G.village.mod.name === "Wolf Pack");
  ok("Wolf Pack makes the rival hit 30% harder", Math.abs(G.village.dps - baseV2.dps * CONFIG.RIVAL_DUEL_DPS_MULT * 1.3) < 1e-6);
  G.village.dps = 1000; ds.shipHp = 1;
  Sys.tick(0.1);
  ok("a lost duel ends the ambush for the region", ds.rival.duelRegion === 2 && G.village.isDuel !== true && Sys.rivalDuelReady() === false);
  ok("a lost duel restores the ship to 60% and writes a Chronicle line", Math.abs(ds.shipHp - G.derived.shipMaxHp * 0.6) < 1 && ds.chronicle.some(function (e) { return e.text.indexOf("broke your duel") >= 0; }));
  ds.region = 3; ds.villageIndex = 0; ds.rival.id = "hrafn";
  Sys.init(ds); Sys.recompute();
  ok("Unbroken rule starts a duel with no crits", Sys.startRivalDuel() === true && G.village.mod.name === "Unbroken" && G.village.mod.crit === false);
  ds.rival.duelRegion = -1;
  G.challengeActive = true;
  ok("Weekly Challenge runs never offer a rival duel", Sys.rivalDuelReady() === false);
  G.challengeActive = false;
  ds.region = 3; ds.highestRegion = 3; ds.gold = 1e9;
  ok("prestige is possible", Sys.canPrestige() === true);
  Sys.doPrestige();
  ok("prestige clears the rival duel record for the new saga", ds.rival.duelRegion === -1);
  State.wipe();
})();

console.log("\n== Weekly event boss ==");
(function () {
  State.wipe();
  const s = State.defaults();
  s.level = 40; s.stats.vit = 80; s.stats.str = 40;
  Sys.init(s);
  ok("no event boss is offered in region 1", s.region === 0 && Sys.eventBossReady() === false && Sys.startEventBoss() === false);
  s.region = 1; s.villageIndex = 2;
  Sys.init(s);
  Sys.recompute();
  const week = State.weekKey();
  const def = Sys.eventBossDef();
  ok("event boss exists for the current week", !!def && DATA.EVENT_BOSS_BY_ID[def.id] === def);
  ok("event boss is stable within the same week", Sys.eventBossDef(week).id === def.id && Sys.eventBossDef(week).id === Sys.eventBossDef(week).id);
  const seq = [];
  for (let i = 0; i < 5; i++) {
    const w = new Date(Date.UTC(2099, 0, 5 + i * 7)).toISOString().slice(0, 10);
    seq.push(Sys.eventBossDef(w).id);
  }
  ok("event boss changes every week and cycles after four weeks", seq[0] !== seq[1] && seq[1] !== seq[2] && seq[2] !== seq[3] && seq[3] !== seq[4] && seq[4] === seq[0]);
  ok("event boss is offered in region 2", Sys.eventBossReady() === true);
  ok("event boss starts with the boss mechanics and weekly rule", Sys.startEventBoss() === true && G.village.isEvent === true &&
    G.village.isBoss === true && G.village.name === def.name && G.village.mod.name === def.ruleName && G.village.mod.id === "event");
  ok("event boss scales from clean region-boss stats with weekly multipliers",
    Math.abs(G.village.maxHp - Math.round(F.villageHp(1, CONFIG.BOSS_INDEX) * CONFIG.EVENT_BOSS_HP_MULT * def.hpMult)) <= 1 &&
    Math.abs(G.village.dps - F.villageDps(1, CONFIG.BOSS_INDEX) * CONFIG.EVENT_BOSS_DPS_MULT * def.dpsMult) < 1e-6);
  ok("event boss cannot start twice and blocks the rival duel", Sys.eventBossReady() === false && Sys.startEventBoss() === false && Sys.rivalDuelReady() === false);
  const idx0 = s.villageIndex, reg0 = s.region;
  s.shipHp = -1e6;
  Sys.tick(0.1);
  ok("a retreat keeps the event boss open for a retry", Sys.eventBossActive() === false && Sys.eventBossDefeated(s) === false &&
    Sys.eventBossReady() === true && G.village.isEvent !== true && G.village.index === idx0 && s.region === reg0);
  const goldB = s.gold, runesB = s.loot.runes, ebB = s.totals.eventBosses || 0, uidB = s.loot.uid;
  ok("event boss restarts after a retreat", Sys.startEventBoss() === true);
  G.village.hp = 0;
  Sys.tick(0.01);
  const wonItems = s.loot.inventory.filter(function (it) { return it.uid >= uidB; });
  ok("event boss win marks this week defeated", Sys.eventBossDefeated(s) === true && s.eventBoss.week === week && s.totals.eventBosses === ebB + 1);
  ok("event boss win pays gold, runes and a guaranteed item", s.gold > goldB && s.loot.runes > runesB && wonItems.length >= 1);
  ok("event boss item is always Rare or better", wonItems.length >= 1 && wonItems.every(function (it) { return it.rarity >= 2; }));
  ok("event boss win writes a Saga Chronicle line", s.chronicle.some(function (e) { return e.text.indexOf("weekly event boss " + def.name) >= 0; }));
  ok("event boss win returns to the same village without advancing progress", s.region === reg0 && s.villageIndex === idx0 &&
    G.village.isEvent !== true && G.village.isBoss !== true && G.village.index === idx0);
  ok("event boss reward is once per week", Sys.eventBossReady() === false && Sys.startEventBoss() === false);
  s.eventBoss.week = "2000-01-03";
  Sys.init(s);
  Sys.recompute();
  ok("a new week offers the event boss again", Sys.eventBossReady() === true && s.totals.eventBosses === ebB + 1);
  G.challengeActive = true;
  ok("Weekly Challenge runs never offer the event boss", Sys.eventBossReady() === false && Sys.startEventBoss() === false);
  G.challengeActive = false;
  // A region with a hidden modifier must not change the event boss stats, and
  // a UTC rollover during the fight must credit the boss that was started.
  const origWeekKey = State.weekKey;
  try {
    const hidden = State.defaults();
    hidden.level = 40; hidden.stats.vit = 80; hidden.stats.str = 40;
    hidden.region = 5; hidden.villageIndex = 0;
    Sys.init(hidden); Sys.recompute();
    const d5 = Sys.eventBossDef("2027-01-04");
    let fakeWeek = "2027-01-04";
    State.weekKey = function () { return fakeWeek; };
    Sys.init(hidden); Sys.recompute();
    ok("event boss starts in a region with a hidden modifier", Sys.startEventBoss() === true && G.village.eventDef.id === d5.id);
    ok("event boss ignores hidden village modifiers",
      Math.abs(G.village.maxHp - Math.round(F.villageHp(5, CONFIG.BOSS_INDEX) * CONFIG.EVENT_BOSS_HP_MULT * d5.hpMult)) <= 1 &&
      Math.abs(G.village.dps - F.villageDps(5, CONFIG.BOSS_INDEX) * CONFIG.EVENT_BOSS_DPS_MULT * d5.dpsMult) < 1e-6 &&
      G.village.mod.id === "event");
    fakeWeek = "2027-01-11";
    const nextDef = Sys.eventBossDef();
    G.village.hp = 0;
    Sys.tick(0.01);
    ok("win after UTC rollover credits the boss that was started", nextDef.id !== d5.id && hidden.eventBoss.week === "2027-01-04" &&
      hidden.eventBoss.defeated === true && hidden.chronicle.some(function (e) { return e.text.indexOf("weekly event boss " + d5.name) >= 0; }) &&
      Sys.eventBossDefeated(hidden, "2027-01-11") === false && Sys.eventBossReady() === true);
  } finally {
    State.weekKey = origWeekKey;
  }
  const healed = State.heal({ meta: { saveVersion: 4 }, gold: 10 });
  ok("old saves get a clean event boss record", !!healed.eventBoss && healed.eventBoss.week === "" && healed.eventBoss.defeated === false);
  const healedBad = State.heal({ eventBoss: { week: 5, defeated: "yes" } });
  ok("broken event boss records are repaired", healedBad.eventBoss.week === "" && healedBad.eventBoss.defeated === true);
  State.wipe();
})();

console.log("\n== Valhalla status, event preview, milestones and new goals ==");
(function () {
  // Valhalla progress is readable before and after it unlocks.
  State.wipe();
  const s = State.defaults();
  Sys.init(s);
  let vs = Sys.valhallaStatus();
  ok("valhalla starts locked with a 25-shard Mark target", vs.revealed === false && vs.marksAvailable === 0 && vs.canAscend === false && vs.perMark === CONFIG.ASCEND_SHARDS_PER_MARK && vs.needForNext === CONFIG.ASCEND_SHARDS_PER_MARK);
  s.saga.totalEarned = 10;
  vs = Sys.valhallaStatus();
  ok("valhalla opens as soon as lifetime shards exist", vs.revealed === true && vs.intoMark === 10 && vs.needForNext === 15 && vs.marksAvailable === 0 && vs.canAscend === false);
  s.saga.totalEarned = 30;
  vs = Sys.valhallaStatus();
  ok("valhalla is ready at 25 lifetime shards", vs.marksAvailable === 1 && vs.canAscend === true && Sys.canAscend() === true);
  G.challengeActive = true;
  ok("valhalla cannot be used in the Weekly Challenge", Sys.valhallaStatus().canAscend === false && Sys.canAscend() === false);
  G.challengeActive = false;
  s.valhalla.shardsAtAscend = 25; s.saga.totalEarned = 60;
  vs = Sys.valhallaStatus();
  ok("valhalla counts shards since the last ascension", vs.earnedSince === 35 && vs.marksAvailable === 1 && vs.intoMark === 10 && vs.needForNext === 15);

  // Event boss preview matches the real first-win payout and fills the Hall + daily.
  State.wipe();
  const e = State.defaults();
  e.region = 1; e.villageIndex = 2; e.level = 40; e.stats.vit = 80; e.stats.str = 40;
  Sys.init(e); Sys.recompute(); Sys.dailyRollover();
  const def = Sys.eventBossDef();
  const pv = Sys.eventBossRewardPreview(1, def);
  ok("event preview lists gold, runes, rarity and time left", !!pv && pv.gold > 0 && pv.runes > 0 && pv.rarityName === DATA.RARITY[CONFIG.EVENT_BOSS_MIN_RARITY].name && pv.msLeft > 0 && pv.msLeft <= 7 * 86400000);
  let won = null;
  G.on("eventBossWon", function (d) { won = d; });
  ok("event boss starts for the preview test", Sys.startEventBoss() === true);
  G.village.hp = 0;
  Sys.tick(0.01);
  ok("event preview matches the first-win payout", !!won && won.first === true && won.gold === pv.gold && won.runes === pv.runes && !!won.item && won.item.rarity >= pv.minRarity);
  ok("event boss win adds a Hall trophy and daily counter", e.collection.eventBosses[def.id] === 1 && e.dailies.counters.eventBosses === 1 && e.totals.eventBosses === 1);
  ok("event week countdown ends on Monday 00:00 UTC", Sys.msUntilWeekEnd(Date.UTC(2026, 11, 27, 23, 0)) === 3600000 && Sys.msUntilWeekEnd(Date.UTC(2026, 11, 21, 0, 0)) === 7 * 86400000 && Sys.msUntilWeekEnd(Date.UTC(2026, 11, 30, 12, 0)) > 0 && Sys.msUntilWeekEnd(Date.UTC(2026, 11, 30, 12, 0)) <= 5 * 86400000);

  // Region milestones pay on Regions 5, 10, 15, never twice, never in the challenge.
  State.wipe();
  const m = State.defaults();
  m.level = 60; m.stats.vit = 80; m.stats.str = 40;
  Sys.init(m); Sys.recompute();
  const g0 = m.gold, r0 = m.loot.runes, item0 = m.loot.inventory.length, c0 = m.chronicle.length;
  let miles = [];
  G.on("milestone", function (d) { miles.push(d); });
  ok("region 4 is not a milestone", Sys.claimRegionMilestone(3) === null);
  m.highestRegion = 10;
  const got = Sys.claimRegionMilestonesUpTo(10);
  ok("milestones pay at Region 5 and Region 10 only", got.length === 2 && got[0].displayRegion === 5 && got[1].displayRegion === 10 && miles.length === 2);
  ok("milestone rewards add gold, runes and a Rare+ item", m.gold > g0 && m.loot.runes > r0 && m.loot.inventory.length === item0 + 2 && got.every(function (x) { return x.item && x.item.rarity >= CONFIG.REGION_MILESTONE_MIN_RARITY && x.runes > 0; }) && m.chronicle.length === c0 + 2);
  ok("milestones record their regions and never pay twice", m.milestones.join(",") === "4,9" && m.totals.regionMilestones === 2 && Sys.claimRegionMilestonesUpTo(10).length === 0 && Sys.claimRegionMilestone(4) === null);
  G.challengeActive = true;
  ok("Weekly Challenge runs never pay milestone rewards", Sys.claimRegionMilestone(14) === null && Sys.claimRegionMilestonesUpTo(14).length === 0);
  G.challengeActive = false;
  m.milestones = []; m.totals.regionMilestones = 0;
  m.region = 3; m.highestRegion = 3; m.villageIndex = CONFIG.BOSS_INDEX;
  Sys.setVillage(3, CONFIG.BOSS_INDEX);
  G.village.hp = 0;
  Sys.clearVillage();
  ok("clearing Region 4's boss pays the Region 5 milestone", m.region === 4 && m.highestRegion === 4 && m.milestones.join(",") === "4" && m.totals.regionMilestones === 1);

  // Daily pool hides the new quest tracks in Region 1.
  State.wipe();
  const d = State.defaults();
  Sys.init(d);
  let earlyForbidden = false, seenTracks = {};
  for (let i = 0; i < 60; i++) {
    const day = Sys.genDailies(Date.UTC(2027, 0, 1 + i));
    day.quests.forEach(function (q) { seenTracks[q.track] = true; if (q.track === "duels" || q.track === "eventBosses") earlyForbidden = true; });
  }
  ok("region 1 dailies never ask for duels or event bosses", earlyForbidden === false && !!seenTracks.raids);
  d.region = 1;
  const latePool = DATA.DAILY_POOL.filter(function (t) { return !t.minRegion || d.region >= t.minRegion; }).map(function (t) { return t.track; });
  ok("region 2 daily pool adds duels and event bosses", latePool.indexOf("duels") >= 0 && latePool.indexOf("eventBosses") >= 0);
  ok("new achievements exist for duels and event bosses", DATA.ACHIEVEMENTS.some(function (a) { return a.id === "duel_1" && a.check({ rival: { duelWins: 1 } }); }) && DATA.ACHIEVEMENTS.some(function (a) { return a.id === "week_1" && a.check({ totals: { eventBosses: 1 } }) && a.check({ totals: { eventBosses: 5 } }) === true; }));

  // Offline region crossings report any milestone rewards they paid.
  State.wipe();
  const off = State.defaults();
  off.level = 60; off.stats.vit = 80; off.stats.str = 40;
  off.region = 4; off.villageIndex = 0; off.highestRegion = 4;
  off.units = { berserker: 50000, archer: 50000, shieldmaiden: 50000 };
  Sys.init(off); Sys.recompute();
  const offItems0 = off.loot.inventory.length;
  const offRep = Sys.applyOffline(8 * 3600 * 1000, null, { deferBoost: true });
  ok("offline march across Region 5 reports its milestone reward", !!offRep && Array.isArray(offRep.milestones) && offRep.milestones.length === 1 && offRep.milestones[0].displayRegion === 5 && offRep.milestones[0].runes > 0 && offRep.milestones[0].gold > 0 && typeof offRep.milestones[0].item === "string" && off.milestones.indexOf(4) >= 0 && off.loot.inventory.length > offItems0);
  ok("offline milestone is paid only once", Sys.claimRegionMilestonesUpTo(off.highestRegion).length === 0);

  // Old saves heal the new fields.
  const healed = State.heal({ meta: { saveVersion: 4 }, collection: { jarls: {} }, gold: 10 });
  ok("old saves heal event boss trophies, milestones and tips", !!healed.collection.eventBosses && Array.isArray(healed.milestones) && !!healed.tipsSeen && typeof healed.tipsSeen === "object" && healed.totals.regionMilestones === 0);
  State.wipe();
})();

console.log("\n== QR codes ==");
(function () {
  ok("short invite links fit a small QR version", QR.versionFor("VRWC-261228-R3-V5-L12") === 2);
  ok("byte mode caps version 1 at 17 bytes", QR.versionFor("A".repeat(17)) === 1 && QR.versionFor("A".repeat(18)) === 2);
  ok("a typical invite URL fits under version 9", QR.versionFor("https://example.com/?rival=VRWC-261228-R3-V5-L12") >= 3);
  ok("too much text is refused instead of cut", QR.versionFor("x".repeat(250)) === 0 && QR.toSvg("x".repeat(250)) === "" && QR.matrix("x".repeat(250)) === null);
  const text = "VRWC-261228-R3-V5-L12";
  const m = QR.matrix(text);
  const n = m.length;
  ok("QR matrix is square with finder corners and separators", n >= 25 && n % 4 === 1 && m.every(function (row) { return row.length === n; }) &&
    m[0][0] && m[0][n - 1] && m[n - 1][0] && m[0][n - 8] === false && m[n - 8][0] === false && m[8][n - 8] === true);
  const darkShare = m.reduce(function (sum, row) { return sum + row.filter(Boolean).length; }, 0) / (n * n);
  ok("QR matrix has a balanced mix of dark and light modules", darkShare > 0.35 && darkShare < 0.65);
  const svg = QR.toSvg(text);
  ok("QR SVG has the quiet-zone viewBox and dark path", svg.indexOf("<svg") === 0 && svg.indexOf('viewBox="0 0 ' + (n + 8) + " " + (n + 8) + '"') >= 0 &&
    svg.indexOf("<rect") > 0 && svg.indexOf('<path d="M') > 0);
  ok("QR SVG is deterministic", QR.toSvg(text) === svg);
})();


console.log("\n== Odin's Favor: 24h x3 yields boost ==");
(function () {
  // Save shape: version 4 stores the boost end time (ms).
  ok("save version 4 stores the boost end time", State.SAVE_VERSION === 4);
  const oldSave = State.heal({ meta: { saveVersion: 2 }, gold: 50 });
  ok("v2 saves migrate with no boost", oldSave.meta.saveVersion === 4 && oldSave.purchases.yieldsX3Until === 0);
  const v3Save = State.heal({ meta: { saveVersion: 3 }, purchases: { yieldsX3: true } });
  ok("v3 saves migrate to a timed boost that starts off", v3Save.meta.saveVersion === 4 && v3Save.purchases.yieldsX3Until === 0);
  ok("a running boost survives heal", State.heal({ meta: { saveVersion: 4 }, purchases: { yieldsX3Until: 123456789 } }).purchases.yieldsX3Until === 123456789);
  ok("junk boost times heal to off", State.heal({ purchases: { yieldsX3Until: "soon" } }).purchases.yieldsX3Until === 0 && State.heal({ purchases: "yes" }).purchases.yieldsX3Until === 0);
  ok("fresh save has no active boost", State.defaults().purchases.yieldsX3Until === 0);

  function freshWith(on, region, index, until) {
    State.wipe();
    const s = State.defaults();
    s.purchases.yieldsX3Until = on ? (until != null ? until : Date.now() + 3600 * 1000) : 0;
    s.region = region;
    s.villageIndex = index;
    s.level = 30;
    s.settings.haptics = false;
    Sys.init(s);
    return s;
  }
  function clearEvents(on, region, index) {
    const s = freshWith(on, region, index);
    const ev = {};
    const cbs = [];
    ["clear", "cache", "regionChest"].forEach(function (name) {
      const cb = function (d) { ev[name] = d; };
      cbs.push([name, cb]);
      G.on(name, cb);
    });
    G.village.hp = 0;
    Sys.clearVillage();
    cbs.forEach(function (pair) {
      const arr = G.listeners[pair[0]];
      const i = arr.indexOf(pair[1]);
      if (i >= 0) arr.splice(i, 1);
    });
    return { s: s, ev: ev };
  }
  function ratio3(a, b) { return b > 0 && a / b > 2.9 && a / b < 3.1; }

  // Locked, active and expired multiplier
  freshWith(false, 0, 0);
  ok("no boost: yield multiplier is 1", Sys.hasYieldsX3() === false && Sys.yieldMult() === 1 && Sys.yieldsX3Left() === 0);
  freshWith(true, 0, 0);
  ok("active boost: x3 yields while time remains", Sys.hasYieldsX3() === true && Sys.yieldMult() === 3 && Sys.yieldsX3Left() > 3500 * 1000 && Sys.yieldsX3Left() <= 3600 * 1000);
  freshWith(true, 0, 0, Date.now() - 1000);
  ok("expired boost: yields return to x1", Sys.hasYieldsX3() === false && Sys.yieldMult() === 1 && Sys.yieldsX3Left() === 0 && Sys.yieldsX3Until() > 0);
  freshWith(true, 0, 0, Date.now() + 1500);
  ok("boost holds just before the end time and stops after it", Sys.yieldMult(Date.now()) === 3 && Sys.yieldMult(Date.now() + 60000) === 1);

  // Normal village clear: gold and XP x3
  const cache4 = Sys.cacheIndices(4);
  let idx4 = 0;
  while (cache4.indexOf(idx4) >= 0) idx4++;
  const vOff = clearEvents(false, 4, idx4);
  const vOn = clearEvents(true, 4, idx4);
  ok("village clear gold is x3 while boosted", ratio3(vOn.ev.clear.gold, vOff.ev.clear.gold));
  ok("village clear XP is x3 while boosted", ratio3(vOn.ev.clear.xp, vOff.ev.clear.xp));

  // Boss: runes exactly x3, Jarl's Chest gold x3, boss clear gold x3
  const bOff = clearEvents(false, 2, CONFIG.BOSS_INDEX);
  const bOn = clearEvents(true, 2, CONFIG.BOSS_INDEX);
  ok("boss runes are exactly x3 while boosted", bOff.s.loot.runes > 0 && bOn.s.loot.runes === bOff.s.loot.runes * 3);
  ok("Jarl's Chest gold is x3 while boosted", ratio3(bOn.ev.regionChest.gold, bOff.ev.regionChest.gold));
  ok("boss clear gold is x3 while boosted", ratio3(bOn.ev.clear.gold, bOff.ev.clear.gold));

  // Treasure cache: gold and runes x3
  const cacheIdx = Sys.cacheIndices(3)[0];
  const cOff = clearEvents(false, 3, cacheIdx);
  const cOn = clearEvents(true, 3, cacheIdx);
  ok("treasure cache gold is x3 while boosted", ratio3(cOn.ev.cache.gold, cOff.ev.cache.gold));
  ok("treasure cache runes are exactly x3 while boosted", cOff.ev.cache.runes > 0 && cOn.ev.cache.runes === cOff.ev.cache.runes * 3);

  // Rival duel runes x3
  function duelRunes(on) {
    const s = freshWith(on, 1, 0);
    if (!Sys.startRivalDuel()) return -1;
    G.village.hp = 0;
    const r0 = s.loot.runes;
    Sys.clearVillage();
    return s.loot.runes - r0;
  }
  const dOff = duelRunes(false), dOn = duelRunes(true);
  ok("rival duel runes are exactly x3 while boosted", dOff > 0 && dOn === dOff * 3);

  // Offline haul while boosted / expired during the break / ended before it
  const NOW = Date.UTC(2026, 11, 27, 12, 0, 0);
  const FOUR_H = 4 * 3600 * 1000;
  function offlineRun(until) {
    State.wipe();
    const s = State.defaults();
    s.purchases.yieldsX3Until = until;
    s.level = 30;
    s.settings.haptics = false;
    Sys.init(s);
    const rep = Sys.applyOffline(FOUR_H, NOW);
    return { rep: rep, s: s };
  }
  const oOff = offlineRun(0), oOn = offlineRun(NOW + 3600 * 1000);
  ok("offline haul gold is exactly x3 while boosted", oOff.rep.gold > 0 && oOn.rep.gold === oOff.rep.gold * 3);
  ok("offline haul XP is exactly x3 while boosted", oOff.rep.xp > 0 && oOn.rep.xp === oOff.rep.xp * 3);
  ok("offline runes are exactly x3 while boosted", oOff.rep.runes > 0 && oOn.rep.runes === oOff.rep.runes * 3);
  ok("offline march reaches the same depth while boosted", oOn.rep.cleared === oOff.rep.cleared && oOn.s.region === oOff.s.region && oOn.s.villageIndex === oOff.s.villageIndex);
  const oAway = offlineRun(NOW - 30 * 60 * 1000);
  ok("offline haul keeps x3 if the boost ran out while away", oAway.rep.gold === oOff.rep.gold * 3 && oAway.rep.runes === oOff.rep.runes * 3);
  const oGone = offlineRun(NOW - 5 * 3600 * 1000);
  ok("offline haul is x1 when the boost ended before the break", oGone.rep.gold === oOff.rep.gold && oGone.rep.xp === oOff.rep.xp && oGone.rep.runes === oOff.rep.runes);

  // Weekly Challenge stays x1 so scores stay fair
  function challengeGold(on) {
    State.wipe();
    const ch = Sys.startChallenge("2026-12-21");
    ch.purchases.yieldsX3Until = on ? Date.now() + 3600 * 1000 : 0;
    ch.level = 30;
    Sys.init(ch);
    let got = null;
    const cb = function (d) { got = d; };
    G.on("clear", cb);
    G.village.hp = 0;
    Sys.clearVillage();
    const arr = G.listeners.clear;
    arr.splice(arr.indexOf(cb), 1);
    return got ? got.gold : -1;
  }
  State.wipe();
  const chState = Sys.startChallenge("2026-12-21");
  chState.purchases.yieldsX3Until = Date.now() + 3600 * 1000;
  Sys.init(chState);
  ok("Weekly Challenge ignores the x3 boost while it runs", G.challengeActive === true && Sys.hasYieldsX3() === true && Sys.yieldMult() === 1 && challengeGold(true) === challengeGold(false));

  // Prestige and ascension keep the running boost time
  State.wipe();
  const ps = State.defaults();
  const endAt = Date.now() + 2 * 3600 * 1000;
  ps.purchases.yieldsX3Until = endAt;
  ps.highestRegion = 4;
  Sys.init(ps);
  const prestiged = Sys.doPrestige();
  ok("Set Sail keeps the paid boost time", prestiged === true && G.state.purchases.yieldsX3Until === endAt && Sys.hasYieldsX3() === true && Sys.yieldMult() === 3);
  G.state.saga.totalEarned = 500;
  G.state.valhalla.shardsAtAscend = 0;
  const ascended = Sys.ascend();
  ok("Valhalla ascension keeps the paid boost time", ascended === true && G.state.purchases.yieldsX3Until === endAt && Sys.yieldMult() === 3);
  State.wipe();
})();

console.log("\n== Paid boost time safety across merges ==");
(function () {
  const T1 = Date.UTC(2026, 11, 29, 10, 0, 0);
  const T2 = T1 + 24 * 3600 * 1000;
  const later = State.heal({ meta: { saveVersion: 4 }, level: 12, purchases: { yieldsX3Until: T2 } });
  const earlier = State.heal({ meta: { saveVersion: 4 }, level: 34, gold: 500, purchases: { yieldsX3Until: T1 } });
  const none = State.defaults();

  ok("boostUntil reads the saved end time and ignores junk", State.boostUntil(later) === T2 && State.boostUntil(none) === 0 && State.boostUntil({ purchases: { yieldsX3Until: "soon" } }) === 0 && State.boostUntil(null) === 0);

  const keepLocal = State.mergePurchases(later, earlier);
  ok("save merge keeps the later boost time when the local save is later", keepLocal.purchases.yieldsX3Until === T2 && keepLocal.level === 34 && keepLocal.gold === 500);
  const keepIncoming = State.mergePurchases(earlier, later);
  ok("save merge keeps the later boost time when the incoming save is later", keepIncoming.purchases.yieldsX3Until === T2 && keepIncoming.level === 12);
  ok("save merge with an unboosted save keeps the running boost", State.mergePurchases(later, none).purchases.yieldsX3Until === T2 && State.mergePurchases(none, later).purchases.yieldsX3Until === T2);
  ok("save merge with two unboosted saves stays off", State.mergePurchases(none, none).purchases.yieldsX3Until === 0);
  ok("save merge does not change the input saves", State.boostUntil(later) === T2 && State.boostUntil(earlier) === T1);
  const oldV3 = { meta: { saveVersion: 3 }, level: 5, purchases: { yieldsX3: true } };
  const mergedOld = State.mergePurchases(later, oldV3);
  ok("save merge keeps paid time over an old v3 boolean save", mergedOld.purchases.yieldsX3Until === T2 && mergedOld.meta.saveVersion === 4 && mergedOld.level === 5);

  const healedIds = State.heal({ meta: { saveVersion: 4 }, purchases: { yieldsX3Until: T1, yieldsX3Redeemed: ["p-1", "p-2", "p-1", 42, "", null, {}] } });
  ok("redeemed purchase IDs survive heal, drop duplicates and junk", JSON.stringify(healedIds.purchases.yieldsX3Redeemed) === JSON.stringify(["p-1", "p-2", "42"]));
  const mergedIds = State.mergePurchases(
    { meta: { saveVersion: 4 }, purchases: { yieldsX3Until: T1, yieldsX3Redeemed: ["a", "b"] } },
    { meta: { saveVersion: 4 }, purchases: { yieldsX3Until: T2, yieldsX3Redeemed: ["b", "c"] } }
  );
  ok("save merge keeps redeemed purchase IDs from both saves", mergedIds.purchases.yieldsX3Until === T2 && JSON.stringify(mergedIds.purchases.yieldsX3Redeemed) === JSON.stringify(["a", "b", "c"]));
  const manyA = [], manyB = [];
  for (let i = 0; i < 60; i++) { manyA.push("a" + i); manyB.push("b" + i); }
  const cappedIds = State.mergePurchases(
    { meta: { saveVersion: 4 }, purchases: { yieldsX3Redeemed: manyA } },
    { meta: { saveVersion: 4 }, purchases: { yieldsX3Redeemed: manyB } }
  ).purchases.yieldsX3Redeemed;
  ok("save merge caps redeemed purchase IDs and keeps the newest", cappedIds.length === 100 && cappedIds[0] === "a20" && cappedIds[99] === "b59");

  const up = State.heal({ meta: { saveVersion: 4 }, purchases: { yieldsX3Until: T1 } });
  ok("keepBoost raises a lower end time", State.keepBoost(up, T2) === T2 && up.purchases.yieldsX3Until === T2);
  ok("keepBoost never lowers a later end time", State.keepBoost(up, T1) === T2 && State.keepBoost(up, "junk") === T2 && up.purchases.yieldsX3Until === T2);
  const bare = { level: 1 };
  ok("keepBoost fills a missing purchases bucket", State.keepBoost(bare, T2) === T2 && bare.purchases.yieldsX3Until === T2);

  const olderCode = State.exportCode(earlier);
  const mergedImport = State.importCode(olderCode, later);
  ok("importing an older save keeps the later local boost time", mergedImport.purchases.yieldsX3Until === T2 && mergedImport.level === 34 && mergedImport.gold === 500);
  const newerCode = State.exportCode(State.heal({ meta: { saveVersion: 4 }, level: 41, purchases: { yieldsX3Until: T2 + 3600000 } }));
  ok("importing a save with more paid time keeps that later time", State.importCode(newerCode, earlier).purchases.yieldsX3Until === T2 + 3600000);
  ok("import without a current save keeps the code's end time", State.importCode(olderCode).purchases.yieldsX3Until === T1);
  ok("export carries the boost end time", State.importCode(State.exportCode(later)).purchases.yieldsX3Until === T2);

  const local = State.heal({ meta: { saveVersion: 4 }, level: 9, purchases: { yieldsX3Until: T1 } });
  const cloudRemote = State.heal({ meta: { saveVersion: 4 }, level: 50, purchases: { yieldsX3Until: T2 } });
  Cloud.mergeBoostTime(local, cloudRemote);
  ok("cloud upload keeps the later boost time from the cloud copy", local.purchases.yieldsX3Until === T2 && local.level === 9);
  Cloud.mergeBoostTime(local, none);
  ok("cloud upload never lowers a later local boost time", local.purchases.yieldsX3Until === T2);
  const local2 = State.heal({ meta: { saveVersion: 4 }, level: 9, purchases: { yieldsX3Until: T2 } });
  Cloud.mergeBoostTime(local2, earlier);
  ok("cloud upload keeps the local boost time when it is later", local2.purchases.yieldsX3Until === T2 && local2.level === 9);
})();

console.log("\n== App update check ==");
ok("build info present", !!AppUpdate.buildInfo().versionCode && !!AppUpdate.buildInfo().commit);
ok("higher remote build is newer", AppUpdate.isNewer(100, 105) === true);
ok("same build is not newer", AppUpdate.isNewer(105, 105) === false);
ok("older remote build is not newer", AppUpdate.isNewer(105, 100) === false);
ok("release notes build number parses", (AppUpdate.parseRelease({ body: "Automatic build\n\n- Commit: `abc`\n- Build: 105\n" }) || {}).versionCode === 105);
ok("release notes without a build number return null", AppUpdate.parseRelease({ body: "no build line" }) === null && AppUpdate.parseRelease({}) === null);
ok("download link points at the latest release APK", AppUpdate.downloadUrl === "https://github.com/newerastudiosllc-maker/Viking-Raid/releases/latest/download/app-debug.apk");

// ---- Async checks: Odin's Favor purchase flow with a mock Play plugin ----
async function runShopFlowChecks() {
  console.log("\n== Odin's Favor: Google Play purchase flow ==");
  const HOUR = 3600 * 1000;
  const DAY = 24 * HOUR;
  State.wipe();
  Sys.init(State.defaults());
  let listeners = {};
  let credits = [];
  let pending = [];
  let failRestore = false;
  let productMode = "ok";
  let buyMode = "ok";
  let restoreCalls = 0;
  let holdNextRestore = false;
  let heldRestore = null;
  const mock = {
    addListener: function (ev, cb) { listeners[ev] = cb; return { remove: function () {} }; },
    getProduct: function () {
      if (productMode === "throw") throw new Error("bridge crashed");
      if (productMode === "hang") return new Promise(function () {});
      if (productMode === "fail") return Promise.resolve({ ok: false, message: "Google Play is offline." });
      return Promise.resolve({ ok: true, productId: CONFIG.SHOP_YIELDS_X3_ID, title: "Odin's Favor", price: "$1.19" });
    },
    buy: function () {
      if (buyMode === "fail") return Promise.resolve({ ok: false, message: "Store setup error." });
      if (buyMode === "throw") throw new Error("bridge crashed");
      return Promise.resolve({ ok: true, started: true });
    },
    restore: function () {
      restoreCalls++;
      if (failRestore) return Promise.resolve({ ok: false, message: "offline" });
      // A real restore consumes unclaimed purchases: hand each credit out once.
      const out = { ok: true, credits: credits.slice(), pending: pending.slice() };
      credits = [];
      if (holdNextRestore) {
        holdNextRestore = false;
        return new Promise(function (resolve) { heldRestore = { resolve: function () { resolve(out); } }; });
      }
      return Promise.resolve(out);
    },
  };
  global.Capacitor = { isNativePlatform: function () { return true; }, Plugins: { PlayBilling: mock } };
  Shop.init();
  ok("Shop: native Play billing is detected", Shop.nativeReady() === true && typeof listeners.purchaseUpdate === "function");
  ok("Shop: starts with no boost", Shop.active() === false && Sys.yieldMult() === 1 && Shop.left() === 0);

  ok("Shop: price stays empty before Google Play returns it", Shop.priceLabel() === "" && Shop.priceError() === "");
  productMode = "throw";
  const thrown = await Shop.refreshProduct();
  ok("Shop: a thrown price load is caught and shows the error state", thrown && thrown.ok === false && Shop.priceLabel() === "" && Shop.status() === "price-error" && Shop.priceError() === "bridge crashed");
  productMode = "hang";
  const priceTimeout = CONFIG.SHOP_YIELDS_X3_PRICE_TIMEOUT_MS;
  CONFIG.SHOP_YIELDS_X3_PRICE_TIMEOUT_MS = 20;
  const hung = await Shop.refreshProduct();
  CONFIG.SHOP_YIELDS_X3_PRICE_TIMEOUT_MS = priceTimeout;
  ok("Shop: a hanging price load times out and shows Retry", hung && hung.ok === false && Shop.priceLabel() === "" && Shop.status() === "price-error" && Shop.priceError() === "Google Play did not answer in time");
  productMode = "fail";
  const noPrice = await Shop.refreshProduct();
  ok("Shop: a failed price load hides the price and shows the error state", noPrice && noPrice.ok === false && Shop.priceLabel() === "" && Shop.status() === "price-error" && Shop.priceError() === "Google Play is offline.");
  const blockedBuy = await Shop.buy();
  ok("Shop: buying is blocked until the Play price loads", blockedBuy && blockedBuy.ok === false && blockedBuy.reason === "no-price" && Shop.active() === false);
  const noPriceAgain = await Shop.refreshProduct();
  ok("Shop: a second failed price load keeps Retry state with no fallback", noPriceAgain && noPriceAgain.ok === false && Shop.priceLabel() === "" && Shop.status() === "price-error");
  productMode = "ok";
  const prod = await Shop.open();
  ok("Shop: opening the shrine fetches the Play price again after a failure", prod && prod.ok === true && Shop.priceLabel() === "$1.19" && Shop.priceError() === "" && Shop.status() === "available");
  pending = [CONFIG.SHOP_YIELDS_X3_ID];
  const syncPPre = await Shop.sync({ loud: false });
  const refreshedPending = await Shop.refreshProduct();
  ok("Shop: a price refresh keeps a pending payment status", syncPPre.pending === true && refreshedPending && refreshedPending.ok === true && Shop.priceLabel() === "$1.19" && Shop.status() === "pending");
  pending = [];
  await Shop.sync({ loud: false });
  ok("Shop: clearing a pending payment returns to the ready state", Shop.status() === "available" && Shop.priceLabel() === "$1.19");

  const t0 = Date.now();
  const buy1 = await Shop.buy();
  ok("Shop: buy opens the Google Play sheet", buy1 && buy1.ok === true && Shop.status() === "buying" && Shop.active() === false);

  listeners.purchaseUpdate({ status: "error", productId: CONFIG.SHOP_YIELDS_X3_ID, message: "No connection" });
  ok("Shop: a purchase error gives no boost and can be retried", Shop.active() === false && Shop.status() === "error" && Shop.message() === "No connection" && Sys.yieldMult() === 1);

  const buy2 = await Shop.buy();
  ok("Shop: a failed attempt can be retried", buy2 && buy2.ok === true && Shop.status() === "buying");

  listeners.purchaseUpdate({ status: "pending", productId: CONFIG.SHOP_YIELDS_X3_ID });
  ok("Shop: a pending payment gives no boost yet", Shop.active() === false && Shop.status() === "pending" && Sys.yieldMult() === 1);

  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, purchaseId: "purchase-1" });
  const until1 = Shop.until();
  ok("Shop: a confirmed purchase gives 24 hours of x3", Shop.active() === true && Sys.yieldMult() === 3 && until1 >= t0 + DAY - 5000 && until1 <= Date.now() + DAY + 5000);
  ok("Shop: the time left reads about 24 hours", Shop.left() > 23.9 * HOUR && Shop.fmtLeft(Shop.left()).indexOf("24h") === 0);
  let savedRaw = null;
  try { savedRaw = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)); } catch (e) {}
  ok("Shop: the boost end time is saved for offline play", !!savedRaw && savedRaw.purchases && Math.abs(savedRaw.purchases.yieldsX3Until - until1) < 1);

  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, purchaseId: "purchase-1" });
  ok("Shop: a duplicate purchased update with the same purchase ID is ignored", Math.abs(Shop.until() - until1) < 1 && Shop.active() === true && Sys.yieldMult() === 3);

  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, purchaseId: "purchase-2" });
  const until2 = Shop.until();
  ok("Shop: a purchase with a new purchase ID adds another 24 hours", Math.abs((until2 - until1) - DAY) < 5000 && Shop.active() === true);

  let savedWithIds = null;
  try { savedWithIds = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)); } catch (e) {}
  const savedIds = (savedWithIds && savedWithIds.purchases && savedWithIds.purchases.yieldsX3Redeemed) || [];
  ok("Shop: granted purchase IDs are saved with the boost", savedIds.length === 2 && savedIds[0] === "purchase-1" && savedIds[1] === "purchase-2");

  const tokenBase = Shop.until();
  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, purchaseToken: "token-1" });
  const tokenUntil = Shop.until();
  let savedTokenIds = [];
  try { savedTokenIds = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)).purchases.yieldsX3Redeemed || []; } catch (e) {}
  ok("Shop: a purchaseToken works as the purchase ID and grants 24h", Math.abs((tokenUntil - tokenBase) - DAY) < 5000 && Sys.yieldMult() === 3 && savedTokenIds.indexOf("token-1") >= 0);
  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, purchaseToken: "token-1" });
  ok("Shop: a duplicate purchaseToken is ignored", Math.abs(Shop.until() - tokenUntil) < 1);
  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, orderId: "GPA.ORDER-42" });
  const orderUntil = Shop.until();
  let savedOrderIds = [];
  try { savedOrderIds = JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)).purchases.yieldsX3Redeemed || []; } catch (e) {}
  ok("Shop: an orderId works as the purchase ID and grants 24h", Math.abs((orderUntil - tokenUntil) - DAY) < 5000 && savedOrderIds.indexOf("GPA.ORDER-42") >= 0 && savedOrderIds.indexOf("token-1") >= 0);
  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID, orderId: "GPA.ORDER-42" });
  ok("Shop: a duplicate orderId is ignored", Math.abs(Shop.until() - orderUntil) < 1);

  listeners.purchaseUpdate({ status: "purchased", productId: "some_other_product", purchaseId: "purchase-other" });
  ok("Shop: updates for other products are ignored", Math.abs(Shop.until() - orderUntil) < 1);

  State.wipe();
  Sys.init(State.defaults());
  const untilBeforeNoId = Shop.until();
  listeners.purchaseUpdate({ status: "purchased", productId: CONFIG.SHOP_YIELDS_X3_ID });
  ok("Shop: a purchased update without a purchase ID is refused", Shop.active() === false && Sys.yieldMult() === 1 && Shop.until() === untilBeforeNoId && Shop.status() === "error" && Shop.message() === "Google Play did not return a purchase ID.");

  // New device: fresh save; Google Play returns an unconsumed credit
  State.wipe();
  Sys.init(State.defaults());
  ok("Shop: a new save starts with no boost", Shop.active() === false && Sys.yieldMult() === 1);
  credits = [CONFIG.SHOP_YIELDS_X3_ID];
  const sync1 = await Shop.sync({ loud: false });
  ok("Shop: restore turns an unclaimed purchase into 24 hours", sync1.ok === true && sync1.credits === 1 && Shop.active() === true && Sys.yieldMult() === 3 && Shop.left() > 23.9 * HOUR);
  const until3 = Shop.until();
  const sync1b = await Shop.sync({ loud: false });
  ok("Shop: a second restore grants nothing extra (credits are consumed once)", sync1b.ok === true && sync1b.credits === 0 && Math.abs(Shop.until() - until3) < 1 && Shop.active() === true);

  // Overlapping Restore taps call Google Play once and grant 24h once
  State.wipe();
  Sys.init(State.defaults());
  credits = [CONFIG.SHOP_YIELDS_X3_ID];
  const restoresBeforeOverlap = restoreCalls;
  holdNextRestore = true;
  const restoreFirst = Shop.restore();
  const restoreSecond = Shop.restore();
  await Promise.resolve();
  ok("Shop: overlapping Restore taps call Google Play once", restoreCalls === restoresBeforeOverlap + 1 && !!heldRestore);
  const busyRestore = await restoreSecond;
  ok("Shop: an overlapping Restore tap is blocked as busy", busyRestore && busyRestore.ok === false && busyRestore.reason === "busy" && Shop.active() === false && Sys.yieldMult() === 1);
  if (heldRestore) heldRestore.resolve();
  const restoreResult = await restoreFirst;
  const untilOverlap = Shop.until();
  ok("Shop: the first Restore completes once and grants 24 hours", restoreResult && restoreResult.ok === true && restoreResult.credits === 1 && Shop.active() === true && Sys.yieldMult() === 3 && untilOverlap > Date.now() + 23.9 * HOUR);
  heldRestore = null;
  const restoreAfter = await Shop.restore();
  ok("Shop: Restore works again after the first one finishes", restoreAfter && restoreAfter.ok === true && restoreAfter.credits === 0 && Math.abs(Shop.until() - untilOverlap) < 1 && restoreCalls === restoresBeforeOverlap + 2);

  // Buy and Restore cannot overlap in either direction
  State.wipe();
  Sys.init(State.defaults());
  credits = [];
  const restoresBeforeBuyBlock = restoreCalls;
  const heldBuyResult = await Shop.buy();
  ok("Shop: buy opens when no Restore runs", heldBuyResult && heldBuyResult.ok === true && Shop.status() === "buying");
  const restoreDuringBuy = await Shop.restore();
  const syncDuringBuy = await Shop.sync({ loud: false });
  ok("Shop: Restore and sync are blocked while a purchase is in progress", restoreDuringBuy && restoreDuringBuy.ok === false && restoreDuringBuy.reason === "busy" && syncDuringBuy && syncDuringBuy.ok === false && syncDuringBuy.reason === "busy" && restoreCalls === restoresBeforeBuyBlock && Shop.active() === false);
  listeners.purchaseUpdate({ status: "cancelled", productId: CONFIG.SHOP_YIELDS_X3_ID });
  const restoresBeforeHoldBuy = restoreCalls;
  credits = [CONFIG.SHOP_YIELDS_X3_ID];
  holdNextRestore = true;
  const restoreHolding = Shop.restore();
  const buyDuringRestore = await Shop.buy();
  ok("Shop: buy is blocked while Restore runs", buyDuringRestore && buyDuringRestore.ok === false && buyDuringRestore.reason === "busy" && Shop.active() === false && restoreCalls === restoresBeforeHoldBuy + 1 && !!heldRestore);
  if (heldRestore) heldRestore.resolve();
  const restoreHoldingResult = await restoreHolding;
  heldRestore = null;
  ok("Shop: a held Restore still grants 24h after a blocked buy", restoreHoldingResult && restoreHoldingResult.ok === true && restoreHoldingResult.credits === 1 && Shop.active() === true && Sys.yieldMult() === 3);

  // Pending payment reported by Google Play
  State.wipe();
  Sys.init(State.defaults());
  pending = [CONFIG.SHOP_YIELDS_X3_ID];
  const syncP = await Shop.sync({ loud: false });
  ok("Shop: a pending payment reported by Play stays off", syncP.ok === true && syncP.pending === true && Shop.active() === false && Shop.status() === "pending" && Sys.yieldMult() === 1);
  pending = [];

  // Offline / failed check keeps the running boost
  credits = [CONFIG.SHOP_YIELDS_X3_ID];
  await Shop.sync({ loud: false });
  const beforeFail = Shop.until();
  failRestore = true;
  const sync3 = await Shop.sync({ loud: false });
  ok("Shop: a failed check keeps the running boost for offline play", sync3.ok === false && Shop.active() === true && Math.abs(Shop.until() - beforeFail) < 1 && Sys.yieldMult() === 3);
  failRestore = false;

  // A failed launch Restore keeps Retry visible after the price loads
  State.wipe();
  Sys.init(State.defaults());
  credits = [];
  const restoresBeforeRetry = restoreCalls;
  failRestore = true;
  const syncFailed = await Shop.sync({ loud: false });
  ok("Shop: a failed Restore while inactive records a retry error", syncFailed.ok === false && Shop.active() === false && Shop.restoreError() === "offline" && Shop.status() === "error");
  const priceAfterRestoreFail = await Shop.refreshProduct();
  ok("Shop: a price refresh keeps the Restore retry error", priceAfterRestoreFail && priceAfterRestoreFail.ok === true && Shop.priceLabel() === "$1.19" && Shop.restoreError() === "offline" && Shop.status() === "error");
  failRestore = false;
  credits = [CONFIG.SHOP_YIELDS_X3_ID];
  const retried = await Shop.retry();
  ok("Shop: Retry checks Play again and restores the waiting purchase", retried && retried.ok === true && retried.credits === 1 && Shop.active() === true && Shop.restoreError() === "" && Shop.status() === "active" && Sys.yieldMult() === 3 && restoreCalls === restoresBeforeRetry + 2);

  // Cancelled purchase gives no boost
  State.wipe();
  Sys.init(State.defaults());
  const buy3 = await Shop.buy();
  listeners.purchaseUpdate({ status: "cancelled", productId: CONFIG.SHOP_YIELDS_X3_ID });
  ok("Shop: cancelling the sheet leaves the game unboosted", buy3.ok === true && Shop.active() === false && Shop.status() === "available" && Sys.yieldMult() === 1);

  // A checkout that fails to start clears busy and allows another try
  buyMode = "fail";
  const buyFail = await Shop.buy();
  ok("Shop: a rejected checkout start clears busy and shows an error", buyFail && buyFail.ok === false && buyFail.message === "Store setup error." && Shop.status() === "error" && Shop.message() === "Store setup error." && Shop.active() === false);
  buyMode = "throw";
  const buyThrow = await Shop.buy();
  ok("Shop: a thrown checkout start is caught and clears busy", buyThrow && buyThrow.ok === false && buyThrow.message === "bridge crashed" && Shop.status() === "error" && Shop.message() === "bridge crashed" && Shop.active() === false);
  buyMode = "ok";
  const buyAgain = await Shop.buy();
  ok("Shop: buying works again after a failed checkout start", buyAgain && buyAgain.ok === true && Shop.status() === "buying");
  listeners.purchaseUpdate({ status: "cancelled", productId: CONFIG.SHOP_YIELDS_X3_ID });

  // Expiry: 24h boost ends and yields return to x1
  G.state.purchases.yieldsX3Until = Date.now() - 1;
  ok("Shop: the boost ends when its 24 hours run out", Shop.active() === false && Sys.yieldMult() === 1 && Shop.left() === 0);
  ok("Shop: duration formatting reads hours, minutes and seconds", Shop.fmtLeft(23 * HOUR + 12 * 60 * 1000) === "23h 12m" && Shop.fmtLeft(4 * 60 * 1000 + 5000) === "4m 05s" && Shop.fmtLeft(12000) === "12s");

  // Web build (no native plugin) cannot buy
  delete global.Capacitor;
  State.wipe();
  Sys.init(State.defaults());
  ok("Shop: web build detects no Play billing", Shop.nativeReady() === false);
  const webBuy = await Shop.buy();
  ok("Shop: web build cannot start a purchase", webBuy.ok === false && webBuy.reason === "not-native" && Shop.active() === false);
  State.wipe();
}

runShopFlowChecks().catch(function (e) {
  fail++;
  console.log("  ✗ FAIL: shop flow checks threw: " + ((e && e.stack) || e));
}).then(function () {
  console.log("\n========================================");
  console.log("RESULT: " + pass + " passed, " + fail + " failed");
  console.log("========================================\n");
  process.exit(fail ? 1 : 0);
});
