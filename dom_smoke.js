/* Full runtime smoke test: real DOM (jsdom) + mocked canvas/audio.
   Injects each script as a real <script> (runScripts:"dangerously") so
   globals attach to the window, then boots and exercises the UI. */
const { JSDOM } = require("jsdom");
const fs = require("fs");

function noop() {}
function makeCtx() {
  const store = {};
  return new Proxy(store, {
    get(t, p) {
      if (p === "createLinearGradient" || p === "createRadialGradient" || p === "createPattern")
        return () => ({ addColorStop: noop });
      if (p === "measureText") return () => ({ width: 12 });
      if (p in t) return t[p];
      if (p === "canvas") return { width: 0, height: 0, getBoundingClientRect: () => ({ width: 320, height: 560, left: 0, top: 0 }) };
      return noop;
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}

const rawHtml = fs.readFileSync("index.html", "utf8").replace(/<script[\s\S]*?<\/script>/g, "");
const dom = new JSDOM(rawHtml, { url: "http://localhost/", runScripts: "dangerously", pretendToBeVisual: true });
const { window } = dom;

// ---- install mocks BEFORE scripts run ----
window.HTMLCanvasElement.prototype.getContext = function () { return makeCtx(); };
let rafCb = null;
window.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
window.cancelAnimationFrame = noop;
window.AudioContext = window.webkitAudioContext = function () {
  const param = () => ({ value: 0, setValueAtTime: noop, exponentialRampToValueAtTime: noop, linearRampToValueAtTime: noop });
  return { state: "running", currentTime: 0, destination: {}, createGain: () => ({ gain: param(), connect: noop }), createOscillator: () => ({ frequency: param(), type: "", connect: noop, start: noop, stop: noop }), createBuffer: () => ({ getChannelData: () => new Float32Array(8) }), createBufferSource: () => ({ connect: noop, start: noop }), createBiquadFilter: () => ({ frequency: param(), connect: noop }), resume: noop };
};
try { Object.defineProperty(window.navigator, "vibrate", { value: () => true, configurable: true }); } catch (e) {}

let errors = [];
window.addEventListener("error", (e) => errors.push("window.error: " + (e.error ? e.error.stack : e.message)));

// ---- inject scripts in order ----
const files = ["js/config.js", "js/roster.js", "js/data.js", "js/state.js", "js/systems.js", "js/render.js", "js/audio.js", "js/notify.js", "js/cloud.js", "js/ui.js", "js/back.js", "js/update.js", "js/build-info.js", "js/app-update.js", "js/shop.js", "js/ads.js", "js/leaderboard.js", "js/main.js"];
for (const f of files) {
  const s = window.document.createElement("script");
  s.textContent = fs.readFileSync(f, "utf8");
  window.document.body.appendChild(s);
}
// Mirror real-browser timing: scripts are parsed in-document before
// DOMContentLoaded fires, so dispatch it now to trigger main.js boot.
window.document.dispatchEvent(new window.Event("DOMContentLoaded", { bubbles: true }));

const doc = window.document;
const G = () => window.G;
let frameT = 1000;
function driveFrames(n) {
  for (let i = 0; i < n; i++) {
    frameT += 16;
    try { if (rafCb) rafCb(frameT); } catch (e) { errors.push("frame " + i + ": " + e.stack); }
  }
}
function click(sel) {
  const elx = doc.querySelector(sel);
  if (!elx) { errors.push("click: not found " + sel); return null; }
  try { elx.dispatchEvent(new window.Event("click", { bubbles: true })); } catch (e) { errors.push("click " + sel + ": " + e.stack); }
  return elx;
}
let checks = [];
function check(name, fn) { try { fn(); checks.push("✓ " + name); } catch (e) { checks.push("✗ " + name + " — " + e.message); errors.push(name + ": " + e.stack); } }

driveFrames(5);

check("game booted (G.state)", () => { if (!G() || !G().state) throw new Error("no state"); });
check("village present", () => { if (!G().village) throw new Error("no village"); });
check("derived computed", () => { if (!G().derived || !G().derived.tapDmg) throw new Error("no derived"); });

G().state.gold = 1e12; G().state.unspentStatPoints = 20; G().state.level = 30;
window.Sys.recompute();

check("switch to Forge", () => { click('#tabs .tab[data-tab="forge"]'); if (doc.querySelector("#panelForge").style.display !== "block") throw new Error("forge not shown"); });
check("forge list populated", () => { if (!doc.querySelector("#forgeList .upg")) throw new Error("no cards"); });
check("buy axe upgrade", () => {
  const card = doc.querySelector('#forgeList .upg[data-id="axe"]');
  card.querySelector("[data-buy]").dispatchEvent(new window.Event("click", { bubbles: true }));
  if ((G().state.upgrades.axe || 0) < 1) throw new Error("not bought");
});
check("switch to Hero", () => { click('#tabs .tab[data-tab="hero"]'); });
check("allocate stat point", () => {
  const row = doc.querySelector('#statList .stat[data-id="str"]');
  row.querySelector("[data-add]").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.stats.str < 1) throw new Error("not allocated");
});
check("derived stats render", () => { if (!doc.querySelector("#derivedStats .ds")) throw new Error("no rows"); });
check("switch to Saga", () => { click('#tabs .tab[data-tab="saga"]'); });
check("prestige locked below req", () => { G().state.highestRegion = 1; window.UI.refreshSaga(); if (!doc.querySelector("#sagaPrestige").classList.contains("disabled")) throw new Error("should be locked"); });

check("activate berserk ability", () => {
  G().state.abilities.berserk.cdLeft = 0; G().state.abilities.berserk.activeLeft = 0;
  window.Sys.recompute();
  doc.querySelector('.ab-btn[data-ab="berserk"]').dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.abilities.berserk.activeLeft <= 0) throw new Error("not activated");
});

check("raid tab + canvas tap damages", () => {
  click('#tabs .tab[data-tab="raid"]');
  const stage = doc.getElementById("stage");
  const before = G().village.hp;
  const ev = new window.Event("pointerdown", { bubbles: true });
  stage.dispatchEvent(ev);
  if (G().village.hp >= before && G().village.hp > 0) throw new Error("no damage");
});

check("ticks advance raids", () => {
  const r0 = G().state.totals.raids;
  G().village.hp = 0.0001;
  for (let i = 0; i < 3; i++) window.Sys.tick(2);
  if (G().state.totals.raids <= r0) throw new Error("no advance");
});

check("prestige grants shards + reset", () => {
  G().state.highestRegion = 5;
  const before = G().state.saga.shards;
  window.Sys.doPrestige();
  if (G().state.saga.shards <= before || G().state.region !== 0) throw new Error("prestige failed");
});

check("buy saga upgrade", () => {
  G().state.saga.shards = 1000;
  window.Sys.buySaga("plunder");
  if ((G().state.saga.upgrades.plunder || 0) < 1) throw new Error("not bought");
});

check("settings toggle", () => {
  const s = G().state.settings.sfx;
  doc.getElementById("setSfx").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.sfx === s) throw new Error("did not toggle");
});

check("save round-trips", () => { window.State.save(G().state); const ld = window.State.load(); if (!ld || !ld.state) throw new Error("no load"); });

check("loot tab renders equip slots", () => {
  click('#tabs .tab[data-tab="loot"]');
  if (doc.querySelectorAll("#equipSlots .eqslot").length !== 4) throw new Error("expected 4 slots");
  if (!doc.querySelector("#invList")) throw new Error("no inventory");
});
check("equip an item updates derived", () => {
  const it = window.Sys.genItem(0, {});
  it.affixes = [{ stat: "tapPct", base: 0.5, rarity: 5 }];
  it.slot = "weapon";
  window.Sys._addItem(it);
  const before = window.Sys.ensureDerived().tapDmg;
  window.Sys.equipItem(it.uid);
  window.Sys.recompute();
  if (window.Sys.ensureDerived().tapDmg <= before) throw new Error("equip did not boost");
});
check("enchant via UI detail button", () => {
  const it = window.Sys.genItem(0, {});
  window.Sys._addItem(it);
  G().state.loot.runes = 1e6; G().state.gold = 1e9;
  window.UI.refreshLoot(); // sync DOM after Sys mutation
  const node = doc.querySelector('.inv-item[data-uid="' + it.uid + '"]');
  if (!node) throw new Error("item not rendered");
  node.dispatchEvent(new window.Event("click", { bubbles: true })); // select
  const before = it.level;
  const btn = doc.querySelector('[data-act="enchant"]');
  if (!btn) throw new Error("no enchant button");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (it.level !== before + 1) throw new Error("enchant did not apply");
});
check("daily modal open + claim", () => {
  window.Sys.dailyRollover();
  const q0 = G().state.dailies.quests[0];
  window.Sys.daily(q0.track, q0.goal + 5);
  doc.getElementById("dailyBtn").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalDaily").classList.contains("show")) throw new Error("modal not shown");
  const claimBtn = doc.querySelector("#dailyList .dq-claim");
  if (!claimBtn || claimBtn.classList.contains("disabled")) throw new Error("claim not ready");
  claimBtn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!q0.claimed) throw new Error("not claimed");
  window.UI.closeModal("modalDaily");
});

check("achievements modal renders list", () => {
  doc.getElementById("achBtn").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalAchievements").classList.contains("show")) throw new Error("not shown");
  if (!doc.querySelector("#achList .ach")) throw new Error("no items");
  window.UI.closeModal("modalAchievements");
});

check("onboarding coach shows + advances", () => {
  G().state.onboarding.dismissed = false;
  window.OB.show();
  if (!doc.getElementById("onboarding").classList.contains("show")) throw new Error("not shown");
  doc.getElementById("obNext").dispatchEvent(new window.Event("click", { bubbles: true }));
  window.OB.skip();
  if (doc.getElementById("onboarding").classList.contains("show")) throw new Error("did not dismiss");
});

check("loot auto-equip toggle flips", () => {
  const before = G().state.settings.autoEquip;
  doc.getElementById("ltAutoToggle").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.autoEquip === before) throw new Error("did not toggle");
});

check("stat preset allocates points", () => {
  click('#tabs .tab[data-tab="hero"]');
  G().state.unspentStatPoints = 9;
  const strBefore = G().state.stats.str;
  doc.querySelector('.preset-btn[data-preset="tap"]').dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.unspentStatPoints !== 0 || G().state.stats.str <= strBefore) throw new Error("preset failed");
});

check("combo builds on repeated taps", () => {
  click('#tabs .tab[data-tab="raid"]');
  const stage = doc.getElementById("stage");
  for (let i = 0; i < 5; i++) stage.dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
  if (G().runtime.combo < 5) throw new Error("combo not built (got " + G().runtime.combo + ")");
});

check("ragnarok button unleashes when rage full", () => {
  G().runtime.rage = window.CONFIG.RAGE_CAP;
  const btn = doc.getElementById("ragBtn");
  if (!btn) throw new Error("no rag button");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().runtime.ragBuff <= 0) throw new Error("ragnarok did not unleash");
});

check("modifier renders in region badge", () => {
  G().village.mod = window.DATA.MODIFIER_BY_ID["wealthy"];
  window.UI.update();
  if (doc.getElementById("regionBadge").textContent.indexOf("Wealthy") < 0) throw new Error("modifier not shown");
});

check("warband unit cards render in forge", () => {
  const cards = doc.querySelectorAll("#unitList .unit");
  if (cards.length !== 3) throw new Error("expected 3 unit cards, got " + cards.length);
});

check("hire button hires a unit", () => {
  G().state.level = 20;
  G().state.gold = 1e9;
  G().dirty = true;
  window.UI.refreshForge();
  const btn = doc.querySelector('#unitList .unit[data-unit="berserker"] [data-hire]');
  if (!btn) throw new Error("no hire button");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (window.Sys.unitCount("berserker") < 1) throw new Error("berserker not hired");
});

check("unit count shown after hire", () => {
  window.UI.refreshForge();
  const cnt = doc.querySelector('#unitList .unit[data-unit="berserker"] [data-count]');
  if (!cnt || cnt.textContent.indexOf("×") < 0 || cnt.textContent === "×0") throw new Error("count not updated: " + (cnt && cnt.textContent));
});

check("warband roster: rarity badges, train and rally buttons work", () => {
  const st = G().state;
  const origGold = st.gold, origLevel = st.level;
  st.level = 20; st.gold = 1e9; window.G.dirty = true;
  st.units.berserker = { tiers: [0, 0, 2, 0, 0, 1], level: 1, boostUntil: 0 };
  window.UI.refreshForge();
  const card = doc.querySelector('#unitList .unit[data-unit="berserker"]');
  try {
    const tiers = card.querySelector("[data-tiers]").textContent;
    if (tiers.indexOf("Rare") < 0 || tiers.indexOf("Mythic") < 0) throw new Error("rarity badges missing: " + tiers);
    if (card.querySelector("[data-train-lv]").textContent.indexOf("Lv 1") < 0) throw new Error("train level missing: " + card.querySelector("[data-train-lv]").textContent);
    const trainBtn = card.querySelector("[data-train]");
    trainBtn.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (window.Sys.unitLevel("berserker") !== 2) throw new Error("train click did not level up: " + window.Sys.unitLevel("berserker"));
    window.UI.refreshForge();
    const boostBtn = card.querySelector("[data-boost]");
    boostBtn.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (!(st.units.berserker.boostUntil > Date.now())) throw new Error("boost click did not start rally");
    window.UI.refreshForge();
    if (!card.classList.contains("boosted")) throw new Error("boosted card style missing");
    if (boostBtn.querySelector(".ub").textContent.indexOf("×2") < 0) throw new Error("rally timer missing: " + boostBtn.querySelector(".ub").textContent);
    if (!boostBtn.disabled) throw new Error("rally button should be disabled while active");
    const before = window.Sys.unitCount("berserker");
    window.Sys.loseRandomUnit();
    window.UI.refreshForge();
    if (window.Sys.unitCount("berserker") !== before - 1) throw new Error("loss did not remove a unit");
    if (card.querySelector("[data-count]").textContent !== "×" + (before - 1)) throw new Error("count not updated after loss: " + card.querySelector("[data-count]").textContent);
  } finally {
    st.units.berserker = window.Roster.empty();
    st.gold = origGold; st.level = origLevel;
    window.G.dirty = true;
    window.UI.refreshForge();
  }
});

check("locked unit shows unlock level", () => {
  G().state.level = 1;
  G().dirty = true;
  window.UI.refreshForge();
  const card = doc.querySelector('#unitList .unit[data-unit="shieldmaiden"]');
  if (!card.classList.contains("locked")) throw new Error("shieldmaiden should be locked at level 1");
  const bc = card.querySelector(".bc");
  if (bc.textContent.indexOf("Lv") < 0) throw new Error("no unlock label");
});

check("route choice modal renders 3 cards", () => {
  window.UI.showRouteChoice();
  const cards = doc.querySelectorAll("#routeList .route-card");
  if (cards.length !== 3) throw new Error("expected 3 route cards, got " + cards.length);
  if (!doc.getElementById("modalRoute").classList.contains("show")) throw new Error("modal not shown");
});

check("clicking a route card selects it and closes modal", () => {
  const card = doc.querySelector('#routeList .route-card[data-route="storm"]');
  card.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.route !== "storm") throw new Error("route not set: " + G().state.route);
  if (doc.getElementById("modalRoute").classList.contains("show")) throw new Error("modal still open");
});

check("route badge shows in HUD", () => {
  window.UI.update();
  if (doc.getElementById("regionBadge").textContent.indexOf("Storm Strait") < 0) throw new Error("route not in badge");
});

check("map opens with a full trail", () => {
  doc.getElementById("mapBtn").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalMap").classList.contains("show")) throw new Error("map modal not shown");
  const nodes = doc.querySelectorAll("#mapTrail .map-node:not(.teaser)");
  if (nodes.length !== window.CONFIG.VILLAGES_PER_REGION) throw new Error("expected " + window.CONFIG.VILLAGES_PER_REGION + " nodes, got " + nodes.length);
});

check("map marks current village and next-region teaser", () => {
  if (!doc.querySelector("#mapTrail .map-node.current")) throw new Error("no current node");
  if (!doc.querySelector("#mapTrail .map-node.teaser")) throw new Error("no teaser node");
  doc.getElementById("mapClose").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (doc.getElementById("modalMap").classList.contains("show")) throw new Error("map did not close");
});

check("cache clear fires toast reward", () => {
  const caches = window.Sys.cacheIndices(G().state.region);
  G().state.villageIndex = caches[0];
  window.Sys.setVillage(G().state.region, caches[0]);
  const runes0 = G().state.loot.runes;
  G().village.hp = 0;
  window.Sys.clearVillage();
  if (G().state.loot.runes <= runes0) throw new Error("cache runes not granted");
  if ((G().state.totals.caches || 0) < 1) throw new Error("cache not counted");
});

check("frenzy builds on chained clears", () => {
  for (let i = 0; i < 3; i++) { G().village.hp = 0; window.Sys.clearVillage(); }
  if (G().runtime.frenzy < 2) throw new Error("frenzy did not stack: " + G().runtime.frenzy);
});

check("epic drop banner animates", () => {
  const it = window.Sys.genItem(3, { rarityBonus: 3 });
  window.UI.dropBanner(it);
  const bn = doc.getElementById("dropBanner");
  if (!bn.classList.contains("show")) throw new Error("banner not shown");
  if (!doc.getElementById("dbName").textContent) throw new Error("banner name empty");
});

check("gold counter pops on gain", () => {
  window.UI.update();
  G().state.gold += 100000;
  window.UI.update();
  if (!doc.getElementById("gold").classList.contains("pop")) throw new Error("no pop class");
});

check("storm banner shows during a rune storm", () => {
  const orig = window.Sys.activeStorm;
  window.Sys.activeStorm = function () { return window.DATA.STORMS[0]; };
  window.UI.update();
  const bn = doc.getElementById("stormBanner");
  if (bn.style.display === "none") throw new Error("banner hidden during storm");
  if (doc.getElementById("stormName").textContent.indexOf("GOLD GALE") < 0) throw new Error("wrong storm name");
  window.Sys.activeStorm = function () { return null; };
  window.UI.update();
  if (bn.style.display !== "none") throw new Error("banner not hidden after storm");
  window.Sys.activeStorm = orig;
});

check("hall of legends opens with sections", () => {
  doc.getElementById("hallBtn").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalHall").classList.contains("show")) throw new Error("hall not shown");
  if (doc.querySelectorAll("#hallRarities .hall-chip").length !== 6) throw new Error("rarity chips missing");
  if (doc.querySelectorAll("#hallMods .hall-chip").length < 5) throw new Error("mod chips missing");
  doc.getElementById("hallClose").dispatchEvent(new window.Event("click", { bubbles: true }));
});

check("valhalla section renders 5 boons", () => {
  click('#tabs .tab[data-tab="saga"]');
  const boons = doc.querySelectorAll("#boonList .boon");
  if (boons.length !== 5) throw new Error("expected 5 boons, got " + boons.length);
  const vigil = doc.querySelector('#boonList .boon[data-id="vigil"]');
  if (!vigil || vigil.textContent.indexOf("Mimir's Vigil") < 0 || vigil.textContent.indexOf("offline") < 0) throw new Error("Mimir's Vigil boon missing");
});

check("boon purchase flows through UI", () => {
  G().state.valhalla.marks = 10;
  window.UI.refreshSaga();
  const btn = doc.querySelector('#boonList .boon[data-id="wrath"] [data-buy]');
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if ((G().state.valhalla.boons.wrath || 0) < 1) throw new Error("boon not bought");
});

check("ascend button reflects availability", () => {
  G().state.saga.totalEarned = 60;
  G().state.valhalla.shardsAtAscend = 0;
  window.UI.refreshSaga();
  const btn = doc.getElementById("valAscend");
  if (btn.classList.contains("disabled")) throw new Error("ascend should be enabled with 60 lifetime shards");
  if (btn.textContent.indexOf("+⚡2") < 0) throw new Error("gain not shown: " + btn.textContent);
});

check("loot detail shows comparison + lock button", () => {
  click('#tabs .tab[data-tab="loot"]');
  const it = window.Sys.genItem(0, {});
  it.affixes = [{ stat: "tapPct", base: 0.4, rarity: 4 }]; it.slot = "weapon";
  const prevAuto = G().state.settings.autoEquip;
  G().state.settings.autoEquip = false; // keep the test item in the inventory
  window.Sys._addItem(it);
  G().state.settings.autoEquip = prevAuto;
  window.UI.refreshLoot();
  const node = doc.querySelector('.inv-item[data-uid="' + it.uid + '"]');
  if (!node) throw new Error("item not rendered");
  node.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.querySelector(".detail-compare")) throw new Error("no comparison rows");
  const lock = doc.querySelector('[data-act="lock"]');
  if (!lock) throw new Error("no lock button");
  lock.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!it.locked) throw new Error("item did not lock");
});

check("rarity glyph shows on drop banner", () => {
  const it = window.Sys.genItem(0, {});
  window.UI.dropBanner(it);
  const want = window.DATA.RARITY[it.rarity].glyph;
  if (doc.getElementById("dbRarity").textContent.indexOf(want) < 0) throw new Error("rarity glyph missing");
});

check("reduce motion + battery saver toggle body classes", () => {
  const before = G().state.settings.reducedFx;
  doc.getElementById("setFx").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.reducedFx === before) throw new Error("reduce motion did not toggle");
  if (doc.body.classList.contains("reduce-motion") !== G().state.settings.reducedFx) throw new Error("reduce-motion class mismatch");
  G().state.settings.reducedFx = false; window.UI.applyComfort();
  const bat = G().state.settings.batterySaver;
  doc.getElementById("setBattery").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.batterySaver === bat) throw new Error("battery saver did not toggle");
  if (doc.body.classList.contains("battery-saver") !== G().state.settings.batterySaver) throw new Error("battery-saver class mismatch");
  G().state.settings.batterySaver = false; window.UI.applyComfort();
});

check("weekly challenge modal opens", () => {
  click('#tabs .tab[data-tab="saga"]');
  doc.getElementById("challengeOpen").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalChallenge").classList.contains("show")) throw new Error("challenge modal not shown");
  if (doc.getElementById("challengeSummary").textContent.indexOf("Week of") < 0) throw new Error("missing week summary");
  doc.getElementById("challengeClose").dispatchEvent(new window.Event("click", { bubbles: true }));
});

check("weekly challenge start + exit restores main save", () => {
  const mainGold = G().state.gold;
  click('#tabs .tab[data-tab="saga"]');
  doc.getElementById("challengeOpen").dispatchEvent(new window.Event("click", { bubbles: true }));
  doc.getElementById("challengeGo").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!G().challengeActive) throw new Error("challenge not active");
  if (G().state.meta.challengeWeek !== window.State.weekKey()) throw new Error("wrong week key");
  if (G().state.gold !== window.CONFIG.CHALLENGE_START_GOLD) throw new Error("challenge gold not fixed");
  G().state.gold = 99999;
  window.confirm = () => true;
  doc.getElementById("challengeExit").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().challengeActive) throw new Error("still in challenge");
  if (G().state.gold === 99999 || G().state.gold !== mainGold) throw new Error("main save not restored (" + G().state.gold + " vs " + mainGold + ")");
  const best = window.State.challengeBest(window.State.weekKey());
  if (!best || !best.code) throw new Error("challenge best not recorded");
  window.confirm = () => false;
});

check("new feature UI hooks exist", () => {
  if (!doc.getElementById("hallRewards") || !doc.getElementById("hallRewardCount")) throw new Error("hall rewards UI missing");
  if (!doc.getElementById("challengeMutator")) throw new Error("challenge mutator UI missing");
  if (!doc.getElementById("loadoutRow") || !doc.getElementById("runeShopList") || !doc.getElementById("seasonBox")) throw new Error("rune shop / loadout / season UI missing");
});
check("invite a friend UI exists", () => {
  ["inviteSection", "inviteStatus", "inviteCode", "inviteCopy", "inviteShare", "inviteNote", "inviteFriendCode", "inviteClaim", "inviteClaimNote"].forEach(function (id) {
    if (!doc.getElementById(id)) throw new Error("invite UI missing: " + id);
  });
});
check("friends and guild UI exists", () => {
  ["friendsBox", "friendsStatus", "friendsList", "friendsRefresh", "friendsNote", "guildSection", "guildStatus", "guildCode", "guildCreate", "guildJoin", "guildSync", "guildClaim", "guildLeave", "guildProgress", "guildNote"].forEach(function (id) {
    if (!doc.getElementById(id)) throw new Error("friends/guild UI missing: " + id);
  });
});
check("cloud save + backup UI exists", () => {
  if (!doc.getElementById("cloudStatus") || !doc.getElementById("cloudCode")) throw new Error("cloud UI missing");
  if (!doc.getElementById("backupInfo")) throw new Error("backup info missing");
  if (!window.Cloud || typeof window.Cloud.normalizeCode !== "function") throw new Error("Cloud module missing");
  if (window.Cloud.normalizeCode("abcd efgh ijkl mnop") !== "ABCD-EFGH-IJKL-MNOP") throw new Error("code normalize failed");
});

check("cloud doc ids are stable and sync codes use the full alphabet", () => {
  const id1 = window.Cloud._docId("ABCD-EFGH-IJKL-MNOP");
  const id2 = window.Cloud._docId("abcd efgh ijkl mnop");
  const id3 = window.Cloud._docId("WXYZ-2345-ABCD-6789");
  if (!/^[0-9a-f]{32}$/.test(id1)) throw new Error("unexpected doc id: " + id1);
  if (id1 !== id2 || id1 === id3) throw new Error("doc id not stable or not unique");
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const c = window.Cloud.generateCode();
    if (!/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(c)) throw new Error("bad code: " + c);
    seen.add(c);
  }
  if (seen.size < 19) throw new Error("codes repeat too often");
});

check("reminder plan lays out recurring daily + storm + weekly slots", () => {
  const t = Date.UTC(2026, 11, 27, 12, 0, 0); // Sunday
  const plan = window.Notify._plan(t);
  if (plan.length !== 26) throw new Error("plan size " + plan.length);
  const daily = plan.filter((p) => p.kind === "daily");
  const storm = plan.filter((p) => p.kind === "storm");
  const weekly = plan.filter((p) => p.kind === "weekly");
  if (daily.length !== 14 || storm.length !== 8 || weekly.length !== 4) throw new Error("daily=" + daily.length + " storm=" + storm.length + " weekly=" + weekly.length);
  if (daily[0].at.getTime() !== Date.UTC(2026, 11, 28, 0, 1, 0)) throw new Error("first daily time wrong: " + daily[0].at.toISOString());
  if (daily[13].at.getTime() !== daily[0].at.getTime() + 13 * 86400000) throw new Error("daily spacing wrong");
  if (storm[0].at.getTime() !== Date.UTC(2027, 0, 1, 0, 5, 0)) throw new Error("first storm time wrong: " + storm[0].at.toISOString());
  if (storm[7].at.getTime() !== storm[0].at.getTime() + 49 * 86400000) throw new Error("storm spacing wrong");
  if (weekly[0].at.getTime() !== Date.UTC(2026, 11, 28, 0, 5, 0)) throw new Error("first weekly time wrong: " + weekly[0].at.toISOString());
  if (weekly[3].at.getTime() !== weekly[0].at.getTime() + 21 * 86400000) throw new Error("weekly spacing wrong");
  if (weekly[0].title.indexOf("Weekly Saga") < 0) throw new Error("weekly title wrong: " + weekly[0].title);
  if (new Set(plan.map((p) => p.id)).size !== 26) throw new Error("reminder ids are not unique");
  const off = window.Notify._offlineAt(t);
  if (off.getTime() - t !== window.CONFIG.NOTIFY_OFFLINE_READY_MIN * 60000) throw new Error("offline reminder delay wrong");
});

check("loot tab does not rebuild every frame", () => {
  click('#tabs .tab[data-tab="loot"]');
  const orig = window.UI.refreshLoot; let calls = 0;
  window.UI.refreshLoot = function () { calls++; return orig.apply(this, arguments); };
  window.UI.update();
  window.UI.refreshLoot = orig;
  if (calls !== 0) throw new Error("UI.update refreshed loot " + calls + " times");
});

check("backup reminder fires once and records its time", () => {
  const s = G().state;
  s.meta.lastExportAt = 0; s.meta.lastBackupReminderAt = 0;
  s.totals.raids = Math.max(10, s.totals.raids || 0);
  window.UI.maybeBackupReminder();
  const first = s.meta.lastBackupReminderAt;
  if (!(first > 0)) throw new Error("reminder time not set");
  window.UI.maybeBackupReminder();
  if (s.meta.lastBackupReminderAt !== first) throw new Error("reminder repeated immediately");
});

check("battery saver caps visual frames near 30fps", () => {
  const orig = window.Render.frame; let n = 0;
  window.Render.frame = function (dt) { n++; return orig.call(this, dt); };
  const prev = G().state.settings.batterySaver;
  G().state.settings.batterySaver = true;
  driveFrames(60);
  G().state.settings.batterySaver = prev;
  window.Render.frame = orig;
  if (n < 28 || n > 32) throw new Error("rendered " + n + " frames in 60x16ms");
});

check("next goal picks nearest unlock, upgrade, boss, unit, prestige", () => {
  const st = window.State.defaults();
  st.level = 1; st.gold = 0; st.region = 0; st.villageIndex = 0; st.highestRegion = 0;
  let g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "unlock" || g.title !== "Berserker Rage" || g.action !== "hero" || g.selector !== '.ab-info[data-ab="berserk"]') throw new Error("expected ability unlock, got " + JSON.stringify(g));
  st.gold = 1000;
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "upgrade" || g.title !== "Sharpened Axes" || g.action !== "forge" || g.selector !== '.upg[data-id="axe"]') throw new Error("expected ready upgrade, got " + JSON.stringify(g));
  // Ready-upgrade tie: lowest level first, then lowest cost.
  st.upgrades = { axe: 5 };
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "upgrade" || g.title !== "Longship Armor") throw new Error("expected balanced ready upgrade, got " + JSON.stringify(g));
  st.upgrades = {}; st.gold = 0; st.villageIndex = 8;
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "boss" || g.action !== "map" || g.button !== "Map" || g.detail.indexOf("Village 9/10") < 0 || g.detail.indexOf("1 to go") < 0) throw new Error("expected boss goal, got " + JSON.stringify(g));
  st.villageIndex = 0; st.level = 5;
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "unlock" || g.title !== "Berserkers" || g.action !== "forge") throw new Error("expected unit unlock, got " + JSON.stringify(g));
  st.level = 28; st.region = 1; st.highestRegion = 1;
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "unlock" || g.title !== "Set Sail" || g.action !== "saga") throw new Error("expected Set Sail unlock, got " + JSON.stringify(g));
  // Weekly Challenge cannot prestige, so Set Sail is suppressed.
  g = window.UI.getNextGoal(st, true);
  if (!g || g.title === "Set Sail" || g.kind === "unlock") throw new Error("Set Sail offered during challenge: " + JSON.stringify(g));
  // Boss at the current target stays the goal, even with a ready upgrade.
  st.gold = 1000; st.villageIndex = 9;
  g = window.UI.getNextGoal(st, false);
  if (!g || g.kind !== "boss" || g.action !== "map" || g.detail.indexOf("Boss lair") < 0 || g.title.indexOf("Lair") < 0 || g.aria.indexOf("Open Saga chart") !== 0) throw new Error("expected current boss goal, got " + JSON.stringify(g));
});

check("next goal card jumps to Forge, Hero, and Saga targets", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 1; st.gold = 100;
  G().state = st;
  try {
    window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
    const card = doc.getElementById("nextGoal");
    const go = doc.getElementById("ngGo");
    if (!card.classList.contains("show")) throw new Error("card not shown on raid");
    if (doc.getElementById("ngTitle").textContent !== "Sharpened Axes" || go.textContent !== "Forge") throw new Error("wrong upgrade goal: " + doc.getElementById("ngTitle").textContent);
    if (go.getAttribute("aria-label") !== "Open Forge for Sharpened Axes") throw new Error("missing upgrade aria-label: " + go.getAttribute("aria-label"));
    go.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("panelForge").style.display !== "block") throw new Error("Forge panel not opened");
    if (card.classList.contains("show")) throw new Error("card still shown off raid");
    const axeCard = doc.querySelector('#forgeList .upg[data-id="axe"]');
    if (!axeCard || !axeCard.classList.contains("goal-focus")) throw new Error("upgrade card not highlighted");
    // Ability unlock shortcut
    st.gold = 0; st.upgrades = {}; window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
    if (go.textContent !== "Hero") throw new Error("expected Hero shortcut, got " + go.textContent);
    go.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("panelHero").style.display !== "block") throw new Error("Hero panel not opened");
    const abRow = doc.querySelector('.ab-info[data-ab="berserk"]');
    if (!abRow || !abRow.classList.contains("goal-focus")) throw new Error("ability row not highlighted");
    // Unit unlock shortcut
    st.level = 5; st.region = 0; st.highestRegion = 0; window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
    if (go.textContent !== "Forge" || doc.getElementById("ngTitle").textContent !== "Berserkers") throw new Error("expected unit unlock, got " + doc.getElementById("ngTitle").textContent);
    go.dispatchEvent(new window.Event("click", { bubbles: true }));
    const unitCard = doc.querySelector('#unitList .unit[data-unit="berserker"]');
    if (!unitCard || !unitCard.classList.contains("goal-focus")) throw new Error("unit card not highlighted");
    // Set Sail shortcut
    st.level = 28; st.region = 1; st.highestRegion = 1; st.gold = 0; st.villageIndex = 0; window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
    if (go.textContent !== "Saga" || doc.getElementById("ngTitle").textContent !== "Set Sail") throw new Error("expected Set Sail goal, got " + doc.getElementById("ngTitle").textContent);
    go.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("panelSaga").style.display !== "block") throw new Error("Saga panel not opened");
    const sagaBanner = doc.querySelector(".saga-banner");
    if (!sagaBanner || !sagaBanner.classList.contains("goal-focus")) throw new Error("Set Sail banner not highlighted");
  } finally {
    G().state = real; window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
  }
});

check("next goal boss shortcut opens Saga chart", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 1; st.gold = 0; st.villageIndex = 8;
  G().state = st;
  try {
    window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
    if (doc.getElementById("ngGo").textContent !== "Map") throw new Error("expected Map shortcut, got " + doc.getElementById("ngGo").textContent);
    if (doc.getElementById("ngGo").getAttribute("aria-label").indexOf("Open Saga chart for ") !== 0) throw new Error("missing boss aria-label");
    doc.getElementById("ngGo").dispatchEvent(new window.Event("click", { bubbles: true }));
    if (!doc.getElementById("modalMap").classList.contains("show")) throw new Error("map modal not opened");
    window.UI.closeModal("modalMap");
  } finally {
    G().state = real; window.UI.setTab("raid"); window.UI.refreshNextGoal(true);
  }
});

check("away report shows welcome-back boost, cap, and streak repair hint", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  st.valhalla.boons.vigil = 1;
  const rep = window.Sys.applyOffline(30 * 3600 * 1000, null, { deferBoost: true });
  if (!rep || !rep.welcomeBoost || rep.welcomeBoost.deferred !== true || rep.capHours !== 16 || !rep.capped || !rep.timeCapped) throw new Error("bad offline report: " + JSON.stringify(rep));
  if (!(st.welcomeBack.pending > 0) || st.welcomeBack.until !== 0) throw new Error("welcome boost should wait for play");
  if (!(rep.gold > 0) || rep.gold < 840) throw new Error("Mimir's Vigil offline reward too small: " + rep.gold);
  const day0 = Date.UTC(2026, 11, 21, 12);
  window.Sys.dailyRollover(day0);
  st.dailies.streak = 3;
  st.dailies.quests.forEach((q) => { q.claimed = true; });
  window.Sys.dailyRollover(day0 + 2 * 86400000);
  if (!st.dailies.repair) throw new Error("no repair offer for away report");
  try {
    window.UI.showOffline(rep);
    const txt = doc.getElementById("offReport").textContent;
    if (txt.indexOf("Welcome-back boost") < 0 || txt.indexOf("+50%") < 0) throw new Error("boost missing: " + txt);
    if (txt.indexOf("capped at 16h") < 0) throw new Error("cap missing: " + txt);
    if (txt.indexOf("repair") < 0) throw new Error("repair hint missing: " + txt);
    window.UI.update();
    const banner = doc.getElementById("boostBanner");
    if (banner.style.display !== "none") throw new Error("deferred boost banner showed early");
    window.UI.closeModal("modalOffline");
    window.UI.update();
    if (banner.style.display !== "flex" || banner.textContent.indexOf("WELCOME BACK") < 0 || banner.textContent.indexOf("+50%") < 0) throw new Error("boost banner missing: " + banner.textContent);
  } finally {
    window.UI.closeModal("modalOffline");
    window.UI.closeModal("modalRoute");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("daily modal repairs a broken streak once per week", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  // Use the Monday of the real current UTC week so repairDailyStreak() (which
  // reads Date.now()) and the offered repair week always agree.
  const nowD = new Date();
  const nowDay = nowD.getUTCDay() || 7;
  const day0 = Date.UTC(nowD.getUTCFullYear(), nowD.getUTCMonth(), nowD.getUTCDate() - (nowDay - 1), 12);
  window.Sys.dailyRollover(day0);
  st.dailies.streak = 3;
  st.dailies.quests.forEach((q) => { q.claimed = true; });
  window.Sys.dailyRollover(day0 + 2 * 86400000);
  try {
    window.UI.refreshDailies();
    window.UI.openModal("modalDaily");
    window.UI.update();
    const box = doc.getElementById("dailyRepair");
    if (box.style.display === "none") throw new Error("repair box hidden");
    const txt = box.textContent;
    if (txt.indexOf("4-day") < 0 || txt.indexOf("1 repair left") < 0) throw new Error("repair copy: " + txt);
    if (!doc.getElementById("dailyBtn").classList.contains("badge")) throw new Error("daily badge not shown for repair");
    const btn = box.querySelector("#dailyRepairBtn");
    if (!btn || btn.disabled) throw new Error("repair button missing or disabled");
    btn.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (G().state.dailies.streak !== 4 || G().state.dailies.repair !== null) throw new Error("streak not repaired");
    if (doc.getElementById("dailyStreak").textContent !== "4") throw new Error("streak not refreshed in UI");
    if (box.style.display !== "none") throw new Error("repair box still shown");
    if (window.Sys.streakRepairsLeft() !== 0) throw new Error("weekly repair not used");
  } finally {
    window.UI.closeModal("modalDaily");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

// =====================================================================
//  NEW UI: Saga Path, oaths, away goals/report, rival race, hall, relics
// =====================================================================
check("saga path modal lists chapters and gates weekly & storms", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 5;
  window.Sys.init(st);
  const origStorm = window.Sys.activeStorm;
  // A recorded weekly best from earlier tests must not reveal the banner for this fresh save.
  const origBest = window.State.challengeBest, origLoadCh = window.State.loadChallenge;
  window.State.challengeBest = function () { return null; };
  window.State.loadChallenge = function () { return null; };
  try {
    window.UI.setTab("saga");
    window.UI.refreshSaga();
    if (doc.getElementById("weeklyBanner").style.display !== "none") throw new Error("weekly banner shown before it is revealed");
    if (!doc.getElementById("valhallaBox").classList.contains("path-locked")) throw new Error("Valhalla shown before it is revealed");
    // storm banner stays hidden until the route chapter is claimed
    window.Sys.activeStorm = function () { return window.DATA.STORMS[0]; };
    window.UI.update();
    if (doc.getElementById("stormBanner").style.display !== "none") throw new Error("storm banner shown before route chapter");
    st.sagaPath.claimed = ["first", "forge", "boss", "route"];
    window.UI.update();
    if (doc.getElementById("stormBanner").style.display === "none") throw new Error("storm banner hidden after route chapter");
    window.Sys.activeStorm = origStorm;
    window.UI.update();
    // cache chapter reveals the Weekly Challenge
    window.UI.refreshSaga();
    if (doc.getElementById("weeklyBanner").style.display !== "none") throw new Error("weekly banner shown before cache chapter");
    st.sagaPath.claimed = ["first", "forge", "boss", "route", "cache"];
    window.UI.refreshSaga();
    if (doc.getElementById("weeklyBanner").style.display === "none") throw new Error("weekly banner hidden after cache chapter");
    if (!doc.getElementById("valhallaBox").classList.contains("path-locked")) throw new Error("Valhalla shown before sail chapter");
    // modal
    st.sagaPath.claimed = [];
    click("#pathBtn");
    if (!doc.getElementById("modalPath").classList.contains("show")) throw new Error("path modal not shown");
    const chs = doc.querySelectorAll("#pathList .path-ch");
    if (chs.length !== window.DATA.SAGA_PATH.length) throw new Error("expected " + window.DATA.SAGA_PATH.length + " chapters, got " + chs.length);
    if (doc.querySelectorAll("#pathList .path-ch.current").length !== 1 || doc.querySelector("#pathList .path-ch.current").textContent.indexOf("First Blood") < 0) throw new Error("first chapter not current");
    if (doc.getElementById("pathCount").textContent !== "0/" + window.DATA.SAGA_PATH.length) throw new Error("bad path count: " + doc.getElementById("pathCount").textContent);
    st.totals.raids = 3;
    window.UI.showPath();
    if (doc.querySelectorAll("#pathList .path-ch.done").length !== 1) throw new Error("claimed chapter not marked done");
    if (doc.getElementById("pathCount").textContent !== "1/" + window.DATA.SAGA_PATH.length) throw new Error("path count not updated: " + doc.getElementById("pathCount").textContent);
    click("#pathClose");
    if (doc.getElementById("modalPath").classList.contains("show")) throw new Error("path modal did not close");
  } finally {
    window.Sys.activeStorm = origStorm;
    window.State.challengeBest = origBest;
    window.State.loadChallenge = origLoadCh;
    window.UI.closeModal("modalPath");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("route modal oath cards apply a region oath and seal abilities in the HUD", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 20;
  window.Sys.init(st);
  try {
    window.UI.showRouteChoice();
    const oaths = doc.querySelectorAll("#oathList .oath-card");
    if (oaths.length !== window.DATA.OATHS.length) throw new Error("expected " + window.DATA.OATHS.length + " oath cards, got " + oaths.length);
    if (doc.querySelectorAll("#routeList .route-card").length !== 3) throw new Error("route cards changed");
    click('#oathList .oath-card[data-oath="openhand"]');
    if (window.UI._pendingOath !== "openhand") throw new Error("oath not selected: " + window.UI._pendingOath);
    if (!doc.querySelector('#oathList .oath-card[data-oath="openhand"]').classList.contains("selected")) throw new Error("selected oath not highlighted");
    if (doc.getElementById("oathHint").textContent.indexOf("Open Hand") < 0) throw new Error("oath hint not updated: " + doc.getElementById("oathHint").textContent);
    click('#routeList .route-card[data-route="calm"]');
    if (st.route !== "calm" || st.oath !== "openhand") throw new Error("route/oath not applied: " + st.route + "/" + st.oath);
    if (window.Sys.currentOath().id !== "openhand") throw new Error("current oath wrong: " + window.Sys.currentOath().id);
    if (doc.getElementById("modalRoute").classList.contains("show")) throw new Error("route modal did not close");
    window.UI.update();
    if (doc.getElementById("regionBadge").textContent.indexOf("Open Hand") < 0) throw new Error("oath missing from HUD badge: " + doc.getElementById("regionBadge").textContent);
    const shieldBtn = doc.querySelector('#abilities .ab-btn[data-ab="shield"]');
    if (!shieldBtn || !shieldBtn.classList.contains("sealed")) throw new Error("sealed shield button not marked");
    if (shieldBtn.querySelector(".ab-lock").textContent !== "OATH") throw new Error("sealed label wrong: " + shieldBtn.querySelector(".ab-lock").textContent);
    if (st.abilities.shield.activeLeft > 0) throw new Error("sealed ability activated");
    // switching back to no oath clears the seal
    st.oath = "none";
    window.Sys.recompute();
    window.UI.update();
    if (shieldBtn.classList.contains("sealed")) throw new Error("seal not cleared");
  } finally {
    window.UI.closeModal("modalRoute");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("away goal buttons in settings switch the crew focus", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  try {
    window.UI.refreshAwayGoals();
    const btns = doc.querySelectorAll("#awayGoalRow .goal-btn");
    if (btns.length !== 3) throw new Error("expected 3 goal buttons, got " + btns.length);
    if (!doc.querySelector('#awayGoalRow .goal-btn[data-agoal="gold"]').classList.contains("on")) throw new Error("gold goal not active by default");
    click('#awayGoalRow .goal-btn[data-agoal="loot"]');
    if (st.offlineGoal !== "loot") throw new Error("goal not saved: " + st.offlineGoal);
    if (!doc.querySelector('#awayGoalRow .goal-btn[data-agoal="loot"]').classList.contains("on")) throw new Error("goal not highlighted");
    if (doc.querySelector('#awayGoalRow .goal-btn[data-agoal="gold"]').classList.contains("on")) throw new Error("old goal still highlighted");
    if (doc.getElementById("awayGoalNote").textContent.indexOf("treasure") < 0) throw new Error("goal note not updated: " + doc.getElementById("awayGoalNote").textContent);
  } finally {
    G().state = real;
    window.Sys.init(real);
    window.UI.refreshAwayGoals();
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("away report shows goal, march summary, loot and timeline", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 20;
  window.Sys.init(st);
  try {
    st.units = { berserker: 5000, archer: 5000, shieldmaiden: 5000 };
    st.offlineGoal = "loot";
    window.Sys.recompute();
    const rep = window.Sys.applyOffline(4 * 3600 * 1000, Date.UTC(2026, 11, 27, 12));
    if (!rep || !rep.heldBoss || rep.items.length < 1) throw new Error("unexpected offline report: " + JSON.stringify(rep && { cleared: rep.cleared, items: rep.items.length, held: rep.heldBoss }));
    window.UI.showOffline(rep);
    if (!doc.getElementById("modalOffline").classList.contains("show")) throw new Error("offline modal not shown");
    const txt = doc.getElementById("offReport").textContent;
    if (txt.indexOf("Loot") < 0) throw new Error("goal missing from report: " + txt);
    if (txt.indexOf("Gold plundered") < 0 || txt.indexOf("Experience") < 0) throw new Error("core rows missing");
    if (txt.indexOf("Villages cleared") < 0 || txt.indexOf("Caches opened") < 0 || txt.indexOf("Boss lairs sacked") < 0 || txt.indexOf("Runes found") < 0) throw new Error("march rows missing: " + txt);
    if (txt.indexOf("Loot brought home") < 0 || !doc.querySelector("#offReport .off-items .off-item")) throw new Error("loot list missing");
    if (txt.indexOf("Now at") < 0) throw new Error("depth row missing: " + txt);
    if (txt.indexOf("Held at the gates") < 0) throw new Error("boss wall note missing: " + txt);
    const tls = doc.querySelectorAll("#offReport .off-timeline .off-tl");
    if (tls.length < 2) throw new Error("timeline missing: " + tls.length);
    if (!tls[0].querySelector("span") || !tls[0].querySelector("span").textContent) throw new Error("timeline timestamp missing");
  } finally {
    window.UI.closeModal("modalOffline");
    window.UI.closeModal("modalRoute");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("weekly challenge rival code adds race markers, note and map flag", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  try {
    const week = window.State.weekKey();
    window.State.recordChallengeBest(week, { highestRegion: 1, villageIndex: 4, level: 12 });
    const bestCode = window.State.challengeBest(week).code;
    window.UI.openModal("modalChallenge");
    window.UI.refreshChallenge();
    const input = doc.getElementById("rivalCode");
    const note = () => doc.getElementById("rivalNote").textContent;
    if (!doc.querySelector("#challengeRace .race-mark.best")) throw new Error("personal best marker missing");
    if (doc.querySelector("#challengeRace .race-mark.rival")) throw new Error("rival marker shown before a code is set");
    if (note().indexOf("Paste a friend") < 0) throw new Error("empty rival note wrong: " + note());
    // set a valid rival code (same score as the best => dead even)
    input.value = bestCode;
    click("#rivalSet");
    const rv = window.State.challengeRival(week);
    if (!rv || rv.code !== bestCode) throw new Error("rival not stored: " + JSON.stringify(rv));
    if (input.value !== "") throw new Error("input not cleared after setting rival");
    if (!doc.querySelector("#challengeRace .race-mark.rival")) throw new Error("rival marker missing after set");
    if (note().indexOf("Racing " + bestCode) < 0 || note().indexOf("Dead even") < 0) throw new Error("rival note wrong: " + note());
    if (doc.getElementById("rivalClear").style.display === "none") throw new Error("clear button hidden with a rival");
    // invalid and past-week codes are rejected without replacing the rival
    input.value = "NOT-A-CODE";
    click("#rivalSet");
    if (window.State.challengeRival(week).code !== bestCode) throw new Error("invalid code replaced rival");
    input.value = "VRWC-200101-R1-V1-L1";
    click("#rivalSet");
    if (window.State.challengeRival(week).code !== bestCode) throw new Error("old week code replaced rival");
    input.value = "";
    // Saga chart shows the race too
    click("#mapBtn");
    if (!doc.querySelector("#mapRace .race-mark.rival") || !doc.querySelector("#mapRace .race-mark.best")) throw new Error("map race flags missing");
    if (doc.querySelector("#mapRace .rl-rival").textContent.indexOf("Region 2") < 0) throw new Error("map rival label wrong: " + doc.querySelector("#mapRace .rl-rival").textContent);
    click("#mapClose");
    // clearing removes the rival and its marker
    click("#rivalClear");
    if (window.State.challengeRival(week) !== null) throw new Error("rival not cleared");
    if (doc.getElementById("rivalClear").style.display !== "none") throw new Error("clear button still shown");
    if (doc.querySelector("#challengeRace .race-mark.rival")) throw new Error("rival marker still shown after clear");
    if (!doc.querySelector("#challengeRace .race-mark.best")) throw new Error("best marker lost after clear");
  } finally {
    window.UI.closeModal("modalChallenge");
    window.UI.closeModal("modalMap");
    const wk = window.State.weekKey();
    if (window.State.challengeRival(wk)) window.State.clearChallengeRival(wk);
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("weekly share reward: hint, claim once per week, champions hall and web leaderboard note", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  const origExec = doc.execCommand;
  const keys = Object.values(window.State.KEYS);
  const savedKeys = {};
  keys.forEach((k) => { savedKeys[k] = window.localStorage.getItem(k); });
  const hadShare = Object.getOwnPropertyDescriptor(window.navigator, "share");
  try {
    Object.defineProperty(window.navigator, "share", { value: undefined, configurable: true });
    const week = window.State.weekKey();
    window.State.recordChallengeBest(week, { highestRegion: 2, villageIndex: 4, level: 12 });
    window.State.recordChallengeBest("2025-06-09", { highestRegion: 1, villageIndex: 1, level: 5 });
    window.State.recordChallengeBest("2025-06-02", { highestRegion: 0, villageIndex: 7, level: 3 });
    doc.execCommand = () => true;
    window.UI.openModal("modalChallenge");
    window.UI.refreshChallenge();
    const shareBtn = doc.getElementById("challengeShare");
    if (shareBtn.style.display === "none") throw new Error("share button hidden with a best score");
    if (shareBtn.textContent.indexOf("weekly reward") < 0) throw new Error("share reward hint missing from button: " + shareBtn.textContent);
    const note = doc.getElementById("challengeShareNote");
    if (note.style.display === "none" || note.textContent.indexOf("Share your score once this week") < 0) throw new Error("share note missing: " + note.textContent);
    // Hall of Champions lists the recorded weeks, newest first.
    const rows = doc.querySelectorAll("#challengeChampions .champ-row");
    if (rows.length < 3) throw new Error("champions rows missing: " + rows.length);
    if (rows[0].textContent.indexOf("this week") < 0 || !rows[0].classList.contains("current")) throw new Error("current week row wrong: " + rows[0].textContent);
    if (rows[1].textContent.indexOf("Jun 9, 2025") < 0) throw new Error("older week row wrong: " + rows[1].textContent);
    if (doc.getElementById("challengeChampions").textContent.indexOf("Region 3") < 0) throw new Error("champion score missing");
    // Web build: global boards are hidden and the note explains where they live.
    if (doc.getElementById("lbWeekly").style.display !== "none") throw new Error("weekly board button shown on web");
    if (doc.getElementById("lbNote").textContent.indexOf("Google Play app") < 0) throw new Error("web leaderboard note wrong: " + doc.getElementById("lbNote").textContent);
    // Share claims the reward once.
    const gold0 = st.gold, runes0 = st.loot.runes;
    const rw = window.Sys.shareReward(st, week);
    const shareText = shareBtn.textContent;
    click("#challengeShare");
    if (st.meta.sharedWeek !== week) throw new Error("share reward not recorded: " + st.meta.sharedWeek);
    if (st.loot.runes !== runes0 + window.CONFIG.CHALLENGE_SHARE_RUNES) throw new Error("runes not paid: " + st.loot.runes);
    if (st.gold !== gold0 + rw.gold) throw new Error("gold not paid: got " + st.gold + " expected " + (gold0 + rw.gold));
    if (shareBtn.textContent !== "📤 Share Score Code") throw new Error("reward hint still shown after claim: " + shareBtn.textContent);
    if (doc.getElementById("challengeShareNote").style.display !== "none") throw new Error("share note still visible after claim");
    if (shareText.indexOf("weekly reward") < 0) throw new Error("reward text was not shown before claim");
    // Second share in the same week pays nothing more.
    const gold1 = st.gold, runes1 = st.loot.runes;
    click("#challengeShare");
    if (st.gold !== gold1 || st.loot.runes !== runes1) throw new Error("second share paid again");
    if (window.Sys.shareReward(st, week).available) throw new Error("reward should be marked claimed");
    // Share sheet text carries the score code and the store link; saga summary too.
    let sharedText = "";
    Object.defineProperty(window.navigator, "share", { value: (o) => { sharedText = o.text || ""; return Promise.resolve(); }, configurable: true });
    click("#challengeShare");
    if (sharedText.indexOf("VRWC-") < 0 || sharedText.indexOf(window.CONFIG.SHARE_URL) < 0) throw new Error("shared challenge text missing code or link: " + sharedText);
    const sagaText = window.UI.summaryShareText(st, false);
    if (sagaText.indexOf("Can you raid deeper?") < 0 || sagaText.indexOf(window.CONFIG.SHARE_URL) < 0) throw new Error("summary share text missing link: " + sagaText);
    const savedUrl = window.CONFIG.SHARE_URL;
    window.CONFIG.SHARE_URL = "";
    if (window.UI.summaryShareText(st, false).indexOf("http") >= 0) throw new Error("blank SHARE_URL should share text only");
    window.CONFIG.SHARE_URL = savedUrl;
  } finally {
    doc.execCommand = origExec;
    if (hadShare) Object.defineProperty(window.navigator, "share", hadShare); else { try { delete window.navigator.share; } catch (e) {} }
    keys.forEach((k) => { if (savedKeys[k] == null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, savedKeys[k]); });
    window.UI.closeModal("modalChallenge");
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("leaderboards: native buttons appear and open Play Games", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  const origCap = window.Capacitor;
  const origWk = window.CONFIG.PGS_LEADERBOARD_WEEKLY_ID;
  const origAt = window.CONFIG.PGS_LEADERBOARD_ALLTIME_ID;
  const shown = [];
  const embedded = [];
  try {
    window.CONFIG.PGS_LEADERBOARD_WEEKLY_ID = "CgkIweekly";
    window.CONFIG.PGS_LEADERBOARD_ALLTIME_ID = "CgkIalltime";
    window.Capacitor = { isNativePlatform: () => true, Plugins: { PlayGames: {
      status: () => Promise.resolve({ ok: true, authenticated: true }),
      signIn: () => Promise.resolve({ ok: true, authenticated: true }),
      submitScore: (o) => { embedded.push(o); return Promise.resolve({ ok: true }); },
      showLeaderboard: (o) => { shown.push(o); return Promise.resolve({ ok: true }); },
    } } };
    if (!window.Leaderboard.available()) throw new Error("native plugin not detected");
    window.UI.refreshChallenge();
    if (doc.getElementById("lbWeekly").style.display === "none") throw new Error("weekly board button hidden on native");
    if (doc.getElementById("lbAllTime").style.display === "none") throw new Error("all-time board button hidden on native");
    click("#lbWeekly");
    click("#lbAllTime");
    if (shown.length !== 2 || shown[0].leaderboardId !== "CgkIweekly" || shown[0].board !== "weekly" || shown[1].leaderboardId !== "CgkIalltime" || shown[1].board !== "allTime") throw new Error("leaderboard show calls wrong: " + JSON.stringify(shown));
    window.Leaderboard.submitWeekly({ highestRegion: 1, villageIndex: 2, level: 3 });
    if (embedded.length !== 1 || embedded[0].leaderboardId !== "CgkIweekly" || embedded[0].score !== window.State.challengeScoreOf({ highestRegion: 1, villageIndex: 2, level: 3 })) throw new Error("weekly submit wrong: " + JSON.stringify(embedded));
  } finally {
    window.UI.closeModal("modalChallenge");
    window.CONFIG.PGS_LEADERBOARD_WEEKLY_ID = origWk;
    window.CONFIG.PGS_LEADERBOARD_ALLTIME_ID = origAt;
    if (origCap === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = origCap;
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("hall shows rival, unique relics, skins, titles and chronicle", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 20;
  window.Sys.init(st);
  try {
    st.collection.uniques = { fenrir_fang: 1 };
    st.totals.bosses = 3;
    st.rival.defeats = 1;
    st.chronicle = [{ t: Date.UTC(2026, 11, 21, 12), text: "Slew Jarl Test" }];
    click("#hallBtn");
    if (!doc.getElementById("modalHall").classList.contains("show")) throw new Error("hall not shown");
    const rtxt = doc.getElementById("hallRival").textContent;
    if (rtxt.indexOf("Jarl") < 0 || rtxt.indexOf("defeated 1 time") < 0) throw new Error("rival card wrong: " + rtxt);
    if (doc.getElementById("hallUniqueCount").textContent !== "1/" + window.DATA.UNIQUE_RELICS.length) throw new Error("unique count wrong: " + doc.getElementById("hallUniqueCount").textContent);
    if (doc.querySelectorAll("#hallUniques .hall-chip").length !== window.DATA.UNIQUE_RELICS.length) throw new Error("unique chips missing");
    if (doc.querySelectorAll("#hallUniques .hall-chip:not(.locked)").length !== 1) throw new Error("unlocked unique count wrong");
    const frost = doc.querySelector('#hallSkins .skin-btn[data-skin="frostwolf"]');
    if (!frost || frost.disabled) throw new Error("Frostwolf skin should be unlocked at 3 bosses");
    const locked = doc.querySelector('#hallSkins .skin-btn[data-skin="golden"]');
    if (!locked || !locked.disabled) throw new Error("Goldenthane skin should be locked at 3 bosses");
    frost.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.skin !== "frostwolf") throw new Error("skin not equipped: " + st.cosmetics.skin);
    if (window.Sys.currentAccent() !== "#dbdbff") throw new Error("accent not switched: " + window.Sys.currentAccent());
    if (doc.body.style.getPropertyValue("--accent") !== "#dbdbff") throw new Error("accent CSS var not set: " + doc.body.style.getPropertyValue("--accent"));
    // Jarlbane title unlocks at 10 bosses
    const lockTitle = doc.querySelector('#hallTitles .title-btn[data-title="jarlbane"]');
    if (!lockTitle || !lockTitle.disabled) throw new Error("Jarlbane title should be locked at 3 bosses");
    st.totals.bosses = 10;
    window.UI.showHall();
    const tb = doc.querySelector('#hallTitles .title-btn[data-title="jarlbane"]');
    if (!tb || tb.disabled) throw new Error("Jarlbane title not unlocked at 10 bosses");
    tb.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.title !== "jarlbane") throw new Error("title not equipped: " + st.cosmetics.title);
    if (doc.getElementById("hallChronicle").textContent.indexOf("Slew Jarl Test") < 0) throw new Error("chronicle line missing");
    if (doc.getElementById("hallTitleCount").textContent.indexOf("/") < 0) throw new Error("title count missing");
    click("#hallClose");
    if (doc.getElementById("modalHall").classList.contains("show")) throw new Error("hall did not close");
  } finally {
    window.UI.closeModal("modalHall");
    G().state = real;
    window.Sys.init(real);
    window.UI.applyComfort();
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("unique relic and gear set details show in item detail", () => {
  const real = G().state;
  const st = window.State.defaults(); st.level = 20;
  window.Sys.init(st);
  try {
    const uniq = window.Sys.grantUnique("fenrir_fang", 0);
    window.Sys._addItem(uniq);
    const setWeapon = { uid: st.loot.uid++, slot: "weapon", rarity: 2, level: 1, region: 0, affixes: [{ stat: "tapPct", base: 0.05, rarity: 2 }], name: "Wolfsea Axe", locked: false, set: "wolfsea" };
    window.Sys._addItem(setWeapon);
    st.loot.equipped.helm = { uid: st.loot.uid++, slot: "helm", rarity: 2, level: 1, region: 0, affixes: [], name: "Wolfsea Helm", locked: false, set: "wolfsea" };
    st.loot.equipped.armor = { uid: st.loot.uid++, slot: "armor", rarity: 2, level: 1, region: 0, affixes: [], name: "Wolfsea Armor", locked: false, set: "wolfsea" };
    window.Sys.recompute();
    window.UI.setTab("loot");
    window.UI.refreshLoot();
    click('#invList .inv-item[data-uid="' + uniq.uid + '"]');
    const dtxt1 = doc.getElementById("itemDetail").textContent;
    if (dtxt1.indexOf("Unique power") < 0 || dtxt1.indexOf(window.DATA.UNIQUE_BY_ID.fenrir_fang.powerText) < 0) throw new Error("unique power missing: " + dtxt1);
    if (dtxt1.indexOf("Unique") < 0 || !doc.querySelector("#itemDetail .detail-power")) throw new Error("unique tag missing");
    const sub1 = doc.querySelector("#invList .inv-item[data-uid=\"" + uniq.uid + "\"] .inv-sub");
    if (!sub1 || sub1.textContent.indexOf("💠") < 0) throw new Error("inventory sub missing unique mark");
    click('#invList .inv-item[data-uid="' + setWeapon.uid + '"]');
    const dtxt2 = doc.getElementById("itemDetail").textContent;
    if (dtxt2.indexOf("Wolfsea Raider") < 0 || !doc.querySelector("#itemDetail .detail-set")) throw new Error("set block missing: " + dtxt2);
    if (dtxt2.indexOf("2/3 equipped") < 0) throw new Error("set count wrong: " + dtxt2);
    if (!doc.querySelector("#itemDetail .set-bonus.on")) throw new Error("active 2-piece bonus not highlighted");
    if (dtxt2.indexOf("+10% Tap & Crew damage") < 0) throw new Error("set bonus text missing: " + dtxt2);
  } finally {
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("weekly challenge runs count only after real progress", () => {
  const before = G().state.totals.challenges || 0;
  window.confirm = () => true;
  try {
    window.UI.setTab("saga");
    if (doc.getElementById("weeklyBanner").style.display === "none") throw new Error("weekly banner hidden even with a recorded best");
    click("#challengeOpen");
    click("#challengeGo");
    if (!G().challengeActive) throw new Error("challenge not started");
    if (doc.getElementById("pathBtn").style.display !== "none") throw new Error("Saga Path button visible during a challenge");
    // leaving with zero clears does not count as playing the Weekly Saga
    click("#challengeExit");
    if (G().challengeActive) throw new Error("still in challenge after instant exit");
    if ((G().state.totals.challenges || 0) !== before) throw new Error("instant exit counted as a run: " + G().state.totals.challenges + " vs " + before);
    if (G().state.chronicle.some((e) => e.text.indexOf("Weekly Saga") >= 0)) throw new Error("instant exit wrote a chronicle line");
    // a run with at least one cleared village counts
    click('#tabs .tab[data-tab="saga"]');
    click("#challengeOpen");
    click("#challengeGo");
    G().village.hp = 0;
    window.Sys.clearVillage();
    click("#challengeExit");
    if (G().challengeActive) throw new Error("still in challenge after played exit");
    if ((G().state.totals.challenges || 0) !== before + 1) throw new Error("played run not counted: " + G().state.totals.challenges + " before " + before);
    if (!G().state.chronicle.some((e) => e.text.indexOf("Weekly Saga") >= 0)) throw new Error("played run chronicle line missing");
    if (doc.getElementById("pathBtn").style.display === "none") throw new Error("Saga Path button still hidden after leaving the challenge");
  } finally {
    window.confirm = () => false;
    window.UI.closeModal("modalChallenge");
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("text size toggle flips body class and button label", () => {
  const orig = G().state.settings.textSize;
  G().state.settings.textSize = "normal";
  window.UI.applyComfort();
  window.UI.refreshSettings();
  if (doc.body.classList.contains("text-large")) throw new Error("text-large present initially");
  const btn = doc.getElementById("setTextSize");
  if (!btn) throw new Error("no text size button");
  if (btn.textContent.indexOf("Normal") < 0) throw new Error("button not Normal: " + btn.textContent);
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.textSize !== "large") throw new Error("did not toggle to large");
  if (!doc.body.classList.contains("text-large")) throw new Error("text-large class missing after toggle");
  if (btn.textContent.indexOf("Large") < 0) throw new Error("button label not Large: " + btn.textContent);
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.textSize !== "normal") throw new Error("did not toggle back to normal");
  if (doc.body.classList.contains("text-large")) throw new Error("text-large still present after toggle back");
  G().state.settings.textSize = orig || "normal";
  window.UI.applyComfort();
  window.UI.refreshSettings();
});

check("profile colors: free palette equips, locked palettes stay locked", () => {
  const real = G().state;
  const st = window.State.defaults();
  st.cosmetics.palette = "gold";
  window.Sys.init(st);
  window.UI.refreshSettings();
  try {
    const grid = doc.getElementById("colorGrid");
    if (!grid) throw new Error("no color grid");
    const btns = grid.querySelectorAll(".color-btn");
    if (btns.length !== window.DATA.PALETTES.length) throw new Error("palette button count: " + btns.length);
    const mono = grid.querySelector('.color-btn[data-palette="mono"]');
    const frost = grid.querySelector('.color-btn[data-palette="frost"]');
    if (!mono || mono.disabled) throw new Error("Black & White should be unlocked");
    if (!frost || !frost.disabled) throw new Error("Frost & Ice should be locked at start");
    if (mono.textContent.indexOf("Black & White") < 0) throw new Error("palette name missing: " + mono.textContent);
    if (frost.textContent.indexOf("50 raids") < 0) throw new Error("unlock hint missing: " + frost.textContent);
    mono.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.palette !== "mono") throw new Error("palette not equipped: " + st.cosmetics.palette);
    if (doc.body.style.getPropertyValue("--pal-gold") !== "#ffffff") throw new Error("palette CSS var not set: " + doc.body.style.getPropertyValue("--pal-gold"));
    if (doc.body.style.getPropertyValue("--gold-bright") !== "#ffffff") throw new Error("gold var not switched: " + doc.body.style.getPropertyValue("--gold-bright"));
    if (doc.body.dataset.palette !== "mono") throw new Error("palette data attr wrong: " + doc.body.dataset.palette);
    frost.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.palette !== "mono") throw new Error("locked palette equipped");
    st.totals.raids = 50;
    window.UI.refreshSettings();
    const frost2 = grid.querySelector('.color-btn[data-palette="frost"]');
    if (!frost2 || frost2.disabled) throw new Error("Frost & Ice should unlock at 50 raids");
    frost2.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.palette !== "frost" || doc.body.style.getPropertyValue("--pal-gold") !== "#92dbff") throw new Error("Frost palette not applied");
    const goldBtn = grid.querySelector('.color-btn[data-palette="gold"]');
    goldBtn.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (st.cosmetics.palette !== "gold") throw new Error("gold palette not re-equipped");
  } finally {
    window.Sys.init(real);
    window.UI.applyComfort();
    window.UI.refreshSettings();
  }
});

check("saga chart duel button shows when a duel is offered", () => {
  const real = G().state;
  const st = window.State.defaults();
  st.level = 40; st.stats.vit = 80; st.stats.str = 40;
  st.region = 1; st.villageIndex = 2; st.rival.id = "bjarke"; st.rival.duelRegion = -1;
  window.Sys.init(st);
  window.Sys.recompute();
  try {
    doc.getElementById("mapBtn").dispatchEvent(new window.Event("click", { bubbles: true }));
    if (!doc.getElementById("modalMap").classList.contains("show")) throw new Error("map modal not shown");
    const btn = doc.getElementById("mapDuel");
    if (!btn) throw new Error("no mapDuel button");
    if (btn.style.display !== "block") throw new Error("duel button not shown: " + btn.style.display);
    if (btn.textContent.indexOf("Duel") < 0 || btn.textContent.indexOf("Bjarke") < 0) throw new Error("duel button text wrong: " + btn.textContent);
    doc.getElementById("mapClose").dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("modalMap").classList.contains("show")) throw new Error("map did not close");
  } finally {
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("share score code falls back to copy when no share sheet", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  try {
    const week = window.State.weekKey();
    window.State.recordChallengeBest(week, { highestRegion: 1, villageIndex: 4, level: 12 });
    const best = window.State.challengeBest(week);
    if (!best || !best.code) throw new Error("no best recorded");
    const origShare = window.navigator.share;
    try { delete window.navigator.share; } catch (e) {}
    window.navigator.share = undefined;
    window.UI.shareChallengeScore();
    const toast = doc.getElementById("toast");
    if (!toast || (toast.textContent || "").indexOf(best.code) < 0) throw new Error("code not in toast: " + (toast && toast.textContent));
    try { window.navigator.share = origShare; } catch (e) {}
  } finally {
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("auto-tap toggle flips setting and button label", () => {
  const orig = G().state.settings.autoTap;
  G().state.settings.autoTap = false;
  window.UI.refreshSettings();
  const btn = doc.getElementById("setAutoTap");
  if (!btn) throw new Error("no auto-tap button");
  if (btn.textContent.indexOf("Off") < 0) throw new Error("button not Off: " + btn.textContent);
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.autoTap !== true) throw new Error("did not toggle on");
  if (btn.textContent.indexOf("On") < 0) throw new Error("button label not On: " + btn.textContent);
  if (!btn.classList.contains("on")) throw new Error("on class missing");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (G().state.settings.autoTap !== false) throw new Error("did not toggle off");
  G().state.settings.autoTap = orig;
  window.UI.refreshSettings();
});

check("statistics modal opens and lists rows", () => {
  const btn = doc.getElementById("statsBtn");
  if (!btn) throw new Error("no stats button");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (!doc.getElementById("modalStats").classList.contains("show")) throw new Error("stats modal not shown");
  if (doc.querySelectorAll("#statsList .stat-row").length < 5) throw new Error("too few stat rows");
  doc.getElementById("statsClose").dispatchEvent(new window.Event("click", { bubbles: true }));
  if (doc.getElementById("modalStats").classList.contains("show")) throw new Error("stats modal did not close");
});

check("summary tab shows what the game is about and how you are faring", () => {
  const s = G().state;
  const keep = { raids: s.totals.raids, bosses: s.totals.bosses, villageIndex: s.villageIndex };
  s.totals.raids = 77; s.totals.bosses = 3; s.villageIndex = 4;
  try {
    const btn = doc.querySelector('#tabs .tab[data-tab="summary"]');
    if (!btn) throw new Error("no summary tab button");
    btn.dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("panelSummary").style.display !== "block") throw new Error("summary pane not shown");
    if (!btn.classList.contains("active")) throw new Error("summary tab not active");
    const txt = doc.getElementById("summaryBody").textContent;
    if (txt.indexOf("What Viking Raid is about") < 0) throw new Error("no about section");
    if (txt.indexOf("How you are faring") < 0) throw new Error("no faring section");
    if (txt.indexOf("77") < 0) throw new Error("raids total missing");
    if (txt.indexOf(window.DATA.regionName(s.region)) < 0) throw new Error("region name missing");
    if (txt.indexOf("Village 5 / ") < 0) throw new Error("village position missing");
    if (!doc.querySelector('#summaryBody .sum-chip')) throw new Error("no stat chips");
    if (!doc.querySelector('#summaryBody [data-sum-act="goal"]')) throw new Error("no next goal button");
  } finally {
    s.totals.raids = keep.raids; s.totals.bosses = keep.bosses; s.villageIndex = keep.villageIndex;
  }
});

check("summary next goal button opens the right place", () => {
  const btn = doc.querySelector('#summaryBody [data-sum-act="goal"]');
  if (!btn) throw new Error("no next goal button");
  const goal = window.UI._sumGoal;
  if (!goal) throw new Error("no goal computed");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  if (goal.action === "map") {
    if (!doc.getElementById("modalMap").classList.contains("show")) throw new Error("map did not open");
    window.UI.closeModal("modalMap");
  } else if (doc.querySelector('#tabs .tab[data-tab="summary"]').classList.contains("active")) {
    throw new Error("did not leave summary tab for " + goal.action);
  }
  click('#tabs .tab[data-tab="raid"]');
  if (!doc.querySelector('#tabs .tab[data-tab="raid"]').classList.contains("active")) throw new Error("raid tab not restored");
});

check("summary share button makes a short saga text", () => {
  click('#tabs .tab[data-tab="summary"]');
  const txt = window.UI.summaryShareText(G().state, false);
  if (txt.indexOf("Viking Raid") < 0) throw new Error("no game name in share text");
  if (txt.indexOf("Region ") < 0) throw new Error("no region in share text");
  if (txt.indexOf("Level ") < 0) throw new Error("no level in share text");
  const btn = doc.querySelector('#summaryBody [data-sum-act="share"]');
  if (!btn) throw new Error("no share button");
  btn.dispatchEvent(new window.Event("click", { bubbles: true }));
  click('#tabs .tab[data-tab="raid"]');
});

check("what's new note shows once to a returning player after an update", () => {
  const s = G().state;
  const build = Number((window.VIKING_BUILD || {}).versionCode) || 0;
  if (!(build > 1)) throw new Error("need build >= 2, got " + build);
  const keep = { seen: s.meta.seenBuild, dismissed: s.onboarding.dismissed, raids: s.totals.raids };
  s.meta.seenBuild = build - 1;
  s.onboarding.dismissed = true;
  s.totals.raids = 5;
  try {
    if (window.UI.checkWhatsNew() !== true) throw new Error("note not shown");
    if (!doc.getElementById("modalWhatsNew").classList.contains("show")) throw new Error("modal not open");
    if (doc.querySelectorAll("#wnList .wn-item").length !== window.DATA.WHATS_NEW.length) throw new Error("wrong item count");
    if (s.meta.seenBuild !== build) throw new Error("seenBuild not updated");
    doc.getElementById("wnClose").dispatchEvent(new window.Event("click", { bubbles: true }));
    if (doc.getElementById("modalWhatsNew").classList.contains("show")) throw new Error("modal did not close");
    if (window.UI.checkWhatsNew() !== false) throw new Error("note shown twice");
    if (doc.getElementById("modalWhatsNew").classList.contains("show")) throw new Error("modal reopened");
  } finally {
    s.meta.seenBuild = keep.seen; s.onboarding.dismissed = keep.dismissed; s.totals.raids = keep.raids;
  }
});

check("what's new note is skipped for a fresh save", () => {
  const s = G().state;
  const build = Number((window.VIKING_BUILD || {}).versionCode) || 0;
  const keep = { seen: s.meta.seenBuild, raids: s.totals.raids, play: s.meta.playtimeS, dismissed: s.onboarding.dismissed };
  s.meta.seenBuild = 0; s.totals.raids = 0; s.meta.playtimeS = 0; s.onboarding.dismissed = true;
  try {
    if (window.UI.checkWhatsNew() !== false) throw new Error("note shown on fresh save");
    if (s.meta.seenBuild !== build) throw new Error("seenBuild not recorded");
  } finally {
    s.meta.seenBuild = keep.seen; s.totals.raids = keep.raids; s.meta.playtimeS = keep.play; s.onboarding.dismissed = keep.dismissed;
  }
});

check("cloud save section is hidden until it is set up", () => {
  const sec = doc.getElementById("cloudSection");
  if (!sec) throw new Error("no cloud section wrapper");
  if (sec.style.display !== "none") throw new Error("cloud section should start hidden");
});

check("export and import save buttons exist and are wired", () => {
  const ex = doc.getElementById("exportSave");
  const im = doc.getElementById("importSave");
  const fi = doc.getElementById("importFile");
  if (!ex || !im || !fi) throw new Error("export/import UI missing");
  // export should not throw
  window.UI.exportSave();
  // import button triggers the hidden file input click
  let clicked = false;
  const origClick = fi.click;
  fi.click = function () { clicked = true; };
  im.dispatchEvent(new window.Event("click", { bubbles: true }));
  fi.click = origClick;
  if (!clicked) throw new Error("import button did not open file picker");
});


check("VR1 save-code import keeps the later Odin's Favor end time", () => {
  const real = G().state;
  const keepUntil = real.purchases.yieldsX3Until;
  const origPrompt = window.prompt;
  const later = Date.now() + 72 * 3600 * 1000;
  try {
    real.purchases.yieldsX3Until = later;
    const older = window.State.heal({ meta: { saveVersion: 4 }, level: 44, gold: 4321, purchases: { yieldsX3Until: Date.now() + 60000 } });
    window.prompt = () => window.State.exportCode(older);
    window.UI.doImport();
    if (G().state.gold !== 4321 || G().state.level !== 44) throw new Error("imported progress missing");
    if (G().state.purchases.yieldsX3Until !== later) throw new Error("later paid time lost on code import: " + G().state.purchases.yieldsX3Until);
  } finally {
    window.prompt = origPrompt;
    real.purchases.yieldsX3Until = keepUntil;
    G().state = real;
    window.Sys.init(real);
    window.State.save(real);
    window.Shop.render();
    window.UI.setTab("raid");
    window.UI.update();
  }
});

check("daily login reward grants gold on a new day", () => {
  const real = G().state;
  const st = window.State.defaults();
  window.Sys.init(st);
  try {
    st.meta.loginClaimedDay = "";
    st.meta.loginStreak = 0;
    st.gold = 0;
    const res = window.Sys.dailyLogin();
    if (!res || typeof res.gold !== "number" || res.gold <= 0) throw new Error("no reward: " + JSON.stringify(res));
    if (st.meta.loginClaimedDay === "") throw new Error("claimed day not set");
    if (st.gold !== res.gold) throw new Error("gold not granted: " + st.gold + " vs " + res.gold);
    // second call same day returns null
    if (window.Sys.dailyLogin() !== null) throw new Error("duplicate reward granted");
  } finally {
    G().state = real;
    window.Sys.init(real);
    window.UI.setTab("raid");
    window.UI.update();
  }
});

driveFrames(10);

function acheck(name, fn) {
  return Promise.resolve().then(fn).then(
    () => checks.push("✓ " + name),
    (e) => { checks.push("✗ " + name + " — " + e.message); errors.push(name + ": " + e.stack); }
  );
}

function makeFakeWorker() {
  const listeners = {};
  const w = {
    state: "installing",
    addEventListener: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    setState: function (s) { w.state = s; (listeners.statechange || []).forEach(function (fn) { fn(); }); },
  };
  return w;
}
function makeFakeRegistration() {
  const listeners = {};
  const r = {
    installing: null, waiting: null, updates: 0,
    addEventListener: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: function (ev) { (listeners[ev] || []).forEach(function (fn) { fn(); }); },
    update: function () { r.updates++; return Promise.resolve(); },
  };
  return r;
}
function makeFakeSw(controller) {
  const listeners = {};
  const s = {
    controller: controller || null,
    registerPath: null,
    addEventListener: function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    fire: function (ev) { (listeners[ev] || []).forEach(function (fn) { fn(); }); },
    register: function (path) { s.registerPath = path; return Promise.resolve(s._reg); },
  };
  return s;
}


check("Odin's Favor shop opens from the HUD and is Play-only on the web", () => {
  click("#shopBtn");
  const m = doc.getElementById("modalShop");
  if (!m.classList.contains("show")) throw new Error("shop modal not shown");
  const txt = m.textContent;
  if (txt.indexOf("Odin's Favor") < 0 || txt.indexOf("×3") < 0 || txt.indexOf("24 hours") < 0 || txt.indexOf("24-hour") < 0) throw new Error("shop copy missing");
  if (window.Shop.priceLabel() !== "$0.99") throw new Error("fallback price missing: " + window.Shop.priceLabel());
  const buy = doc.getElementById("shopBuy");
  if (!buy.disabled || buy.textContent.indexOf("Only on Google Play") < 0) throw new Error("web buy button should be disabled: " + buy.textContent);
  if (doc.getElementById("shopRestore").style.display !== "none") throw new Error("restore button should be hidden on web");
  if (doc.getElementById("shopStatus").textContent.indexOf("Google Play app") < 0) throw new Error("missing web note: " + doc.getElementById("shopStatus").textContent);
  if (!doc.getElementById("yieldBoostBadge").hidden) throw new Error("x3 badge visible before the boost starts");
  if (window.Shop.active()) throw new Error("should start unboosted");
  if (window.Shop.left() !== 0) throw new Error("time left should be 0");
});
check("running Odin's Favor shows the x3 badge, countdown and then expires", () => {
  const st = G().state;
  st.purchases.yieldsX3Until = Date.now() + 3600 * 1000;
  window.Shop.render();
  try {
    if (doc.getElementById("yieldBoostBadge").hidden) throw new Error("x3 badge hidden while boosted");
    const status = doc.getElementById("shopStatus").textContent;
    if (status.indexOf("Active") < 0 || status.indexOf("more") < 0) throw new Error("status not active: " + status);
    if (!doc.getElementById("shopStatus").classList.contains("ok")) throw new Error("status not marked ok");
    if (window.Sys.yieldMult() !== 3) throw new Error("yield multiplier should be 3, got " + window.Sys.yieldMult());
    if (!doc.getElementById("shopBtn").classList.contains("owned")) throw new Error("shop button not marked active");
    if (!doc.getElementById("shopBuy").disabled) throw new Error("web buy button should stay disabled while boosted");
    window.Shop.tick();
    if (doc.getElementById("shopStatus").textContent.indexOf("Active") < 0) throw new Error("countdown lost after tick");
  } finally {
    st.purchases.yieldsX3Until = 0;
    window.Shop.render();
  }
  if (!doc.getElementById("yieldBoostBadge").hidden) throw new Error("badge should hide after the boost ends");
  if (window.Sys.yieldMult() !== 1) throw new Error("yield multiplier should drop to 1 after expiry");
  click("#shopClose");
  if (doc.getElementById("modalShop").classList.contains("show")) throw new Error("shop modal stayed open");
});
check("native Play build shows the 24h price, restore button and add-time label", () => {
  const had = window.Capacitor;
  window.Capacitor = { isNativePlatform: () => true, Plugins: { PlayBilling: {
    addListener: () => Promise.resolve({ remove: () => {} }),
    getProduct: () => Promise.resolve({ ok: true, price: "$0.99" }),
    buy: () => Promise.resolve({ ok: true, started: true }),
    restore: () => Promise.resolve({ ok: true, credits: [], pending: [] }),
  } } };
  try {
    window.Shop.render();
    const buy = doc.getElementById("shopBuy");
    if (buy.disabled) throw new Error("native buy button should be enabled");
    if (buy.textContent.indexOf("24h") < 0 || buy.textContent.indexOf("$0.99") < 0) throw new Error("unexpected buy label: " + buy.textContent);
    if (doc.getElementById("shopRestore").style.display === "none") throw new Error("restore hidden on native");
    G().state.purchases.yieldsX3Until = Date.now() + 30 * 60 * 1000 + 500;
    window.Shop.render();
    if (buy.disabled || buy.textContent.indexOf("Add another 24h") < 0) throw new Error("active buy label wrong: " + buy.textContent);
    if (doc.getElementById("shopStatus").textContent.indexOf("30m") < 0) throw new Error("countdown missing: " + doc.getElementById("shopStatus").textContent);
  } finally {
    G().state.purchases.yieldsX3Until = 0;
    if (had === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = had;
    window.Shop.render();
  }
  if (!doc.getElementById("shopBuy").disabled) throw new Error("should be web-disabled again");
  if (!doc.getElementById("yieldBoostBadge").hidden) throw new Error("badge should be hidden again");
});

async function runAsyncChecks() {
  const C = window.Cloud, U = window.UI;
  const orig = {
    ensureConfig: C.ensureConfig, connect: C.connect, save: C.save, load: C.load,
    configured: C.configured, reload: U.reload,
  };
  const hadCap = "Capacitor" in window;
  const origCap = window.Capacitor;
  const code = "ABCD-EFGH-IJKL-MNOP";
  let reloads = 0;
  U.reload = function () { reloads++; };
  const input = doc.getElementById("cloudCode");

  try {
    await acheck("rewarded ad: web hides it, native pays gems with a daily limit and gems buy stat points", async () => {
      const A = window.Ads;
      const st = G().state;
      const origUnit = window.CONFIG.AD_REWARDED_UNIT_ID;
      const had = window.Capacitor;
      let privacyCalls = 0;
      const origGems = st.gems, origAdDaily = st.adDaily, origPaid = st.purchases.yieldsX3Until;
      const origPts = st.unspentStatPoints, origStr = st.stats.str;
      const origLimit = window.CONFIG.AD_DAILY_LIMIT, origGemsReward = window.CONFIG.AD_GEMS_REWARD, origCost = window.CONFIG.GEM_STAT_COST;
      try {
        st.gems = 0; st.adDaily = { day: "", count: 0 }; st.purchases.yieldsX3Until = 0;
        window.CONFIG.AD_DAILY_LIMIT = 3; window.CONFIG.AD_GEMS_REWARD = 2; window.CONFIG.GEM_STAT_COST = 2;
        delete window.Capacitor;
        window.Shop.render();
        A.render();
        const btn = doc.getElementById("adWatch");
        const status = doc.getElementById("adStatus");
        if (!btn.disabled || btn.textContent.indexOf("Only on Google Play") < 0) throw new Error("web ad button wrong: " + btn.textContent + " disabled=" + btn.disabled);
        if (status.textContent.indexOf("Google Play app") < 0) throw new Error("web ad note missing: " + status.textContent);
        const pbtn = doc.getElementById("adPrivacy");
        if (!pbtn || !pbtn.hidden) throw new Error("web privacy options button should be hidden");
        const adBox = doc.getElementById("adBox");
        if (!adBox || !adBox.hidden) throw new Error("ad box should be hidden by default");
        window.CONFIG.AD_REWARDED_UNIT_ID = "test-rewarded-unit";
        window.Capacitor = { isNativePlatform: () => true, Plugins: { RewardedAds: {
          showRewarded: () => Promise.resolve({ ok: true, shown: true, rewarded: true }),
          showPrivacyOptions: () => { privacyCalls++; return Promise.resolve({ ok: true, shown: true }); },
        } } };
        A.render();
        if (adBox.hidden) throw new Error("ad box should show only when ads are configured");
        if (pbtn.hidden) throw new Error("native privacy options button should show when ads are set up");
        pbtn.click();
        await new Promise((r) => setTimeout(r, 0));
        if (privacyCalls !== 1) throw new Error("privacy options button did not call the native plugin: " + privacyCalls);
        const pres = await A.openPrivacyOptions();
        if (!pres.ok || !pres.shown || privacyCalls !== 2) throw new Error("privacy options call failed: " + JSON.stringify(pres) + " calls=" + privacyCalls);
        if (btn.disabled) throw new Error("native ad button should be enabled");
        if (btn.textContent.indexOf("Watch video") < 0 || btn.textContent.indexOf("2 💎 gems") < 0 || btn.textContent.indexOf("3/3") < 0) throw new Error("native ad label wrong: " + btn.textContent);
        if (status.textContent.indexOf("2 💎 gems") < 0 || status.textContent.indexOf("3 of 3 videos left") < 0) throw new Error("ad status wrong: " + status.textContent);
        const badge = doc.getElementById("yieldBoostBadge");
        if (!badge.hidden) throw new Error("ad videos must not show the ×3 badge");
        const res = await A.watch();
        if (!res.ok || !res.granted || res.granted.gems !== 2 || st.gems !== 2) throw new Error("gem reward not granted: " + JSON.stringify(res) + " gems=" + st.gems);
        if (window.Sys.yieldMult() !== 1) throw new Error("ad gems must not change yields: " + window.Sys.yieldMult());
        if (!badge.hidden) throw new Error("×3 badge should stay hidden after an ad");
        // Chieftain tab: gems shown; buy a stat point, then assign it.
        window.UI.setTab("hero");
        const gemBtn = doc.getElementById("gemBuyBtn");
        if (gemBtn.disabled) throw new Error("gem buy button should be enabled with 2 gems");
        if (gemBtn.textContent.indexOf("2 gems") < 0 || gemBtn.textContent.indexOf("Buy +1 stat point") < 0) throw new Error("gem button label wrong: " + gemBtn.textContent);
        gemBtn.click();
        if (st.gems !== 0 || st.unspentStatPoints !== origPts + 1) throw new Error("gem stat point not bought: gems=" + st.gems + " pts=" + st.unspentStatPoints + " origPts=" + origPts);
        if (!gemBtn.disabled) throw new Error("gem button should disable at 0 gems");
        const addBtn = doc.querySelector('#statList .stat[data-id="str"] [data-add]');
        addBtn.click();
        if (st.stats.str !== origStr + 1 || st.unspentStatPoints !== origPts) throw new Error("bought point not assigned: str=" + st.stats.str);
        // Watch the rest of today's videos, then the daily limit closes the button.
        await A.watch();
        await A.watch();
        if (st.gems !== 4 || A.leftToday() !== 0) throw new Error("daily gem rewards wrong: gems=" + st.gems + " left=" + A.leftToday());
        if (!btn.disabled || btn.textContent.indexOf("Daily limit reached") < 0) throw new Error("daily limit should disable the ad button: " + btn.textContent);
        if (doc.getElementById("adStatus").textContent.indexOf("Daily limit reached") < 0) throw new Error("daily limit note missing: " + doc.getElementById("adStatus").textContent);
        if (gemBtn.textContent.indexOf("4 gems") < 0) throw new Error("hero gem count not refreshed: " + gemBtn.textContent);
      } finally {
        st.gems = origGems; st.adDaily = origAdDaily; st.purchases.yieldsX3Until = origPaid;
        st.unspentStatPoints = origPts; st.stats.str = origStr;
        window.CONFIG.AD_REWARDED_UNIT_ID = origUnit;
        window.CONFIG.AD_DAILY_LIMIT = origLimit; window.CONFIG.AD_GEMS_REWARD = origGemsReward; window.CONFIG.GEM_STAT_COST = origCost;
        if (had === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = had;
        window.UI.setTab("raid");
        window.Shop.render(); A.render(); window.UI.refreshHero();
      }
    });

    await acheck("app update: build number parse and version compare", async () => {
      const AU = window.AppUpdate;
      if (!AU) throw new Error("AppUpdate missing");
      if (!AU.buildInfo().versionCode) throw new Error("no local build info");
      if (typeof AU.downloadUrl !== "string" || AU.downloadUrl.indexOf("releases/latest/download/app-debug.apk") < 0) throw new Error("download url wrong: " + AU.downloadUrl);
      if (AU.isNewer(100, 105) !== true) throw new Error("higher build not newer");
      if (AU.isNewer(105, 105) !== false) throw new Error("same build counted as newer");
      if (AU.isNewer(105, 100) !== false) throw new Error("older build counted as newer");
      const parsed = AU.parseRelease({ body: "Notes\n\n- Commit: `abc1234`\n- Build: 105\n- Branch: `main`\n" });
      if (!parsed || parsed.versionCode !== 105) throw new Error("build line not parsed: " + JSON.stringify(parsed));
      if (AU.parseRelease({ body: "no build line" }) !== null) throw new Error("missing build line should return null");
    });

    await acheck("app update: newer build shows the update button and opens the download link", async () => {
      const AU = window.AppUpdate;
      const banner = doc.getElementById("apkUpdate");
      const installBtn = doc.getElementById("updateInstall");
      const browserBtn = doc.getElementById("updateBrowser");
      const status = doc.getElementById("updateStatus");
      const local = AU.buildInfo().versionCode;
      const origFetch = window.fetch;
      const origOpen = AU._open;
      const opened = [];
      let fetchUrl = "";
      AU._open = function (url) { opened.push(url); return true; };
      try {
        window.fetch = async function (url) { fetchUrl = String(url); return { ok: true, json: async function () { return { body: "- Commit: `abc1234`\n- Build: " + (local + 7) + "\n" }; } }; };
        const res = await AU.check();
        if (res.status !== "update") throw new Error("check status: " + JSON.stringify(res));
        if (fetchUrl.indexOf("api.github.com") < 0) throw new Error("wrong fetch url: " + fetchUrl);
        if (banner.hidden) throw new Error("update banner not shown for a newer build");
        if (banner.textContent.indexOf(String(local + 7)) < 0) throw new Error("banner text: " + banner.textContent);
        if (installBtn.style.display === "none") throw new Error("install button hidden");
        if (browserBtn.style.display === "none") throw new Error("browser fallback button hidden while an update is ready");
        if (status.textContent.indexOf(String(local + 7)) < 0) throw new Error("status text: " + status.textContent);
        click("#apkUpdate");
        click("#updateInstall");
        if (opened.length !== 2 || opened[0] !== AU.downloadUrl) throw new Error("download link not opened: " + JSON.stringify(opened));
        click("#updateBrowser");
        if (opened.length !== 3 || opened[2] !== AU.downloadUrl) throw new Error("browser button did not open the download link: " + JSON.stringify(opened));
        window.fetch = async function () { return { ok: true, json: async function () { return { body: "- Build: " + local + "\n" }; } }; };
        click("#updateCheck");
        await new Promise(function (r) { setTimeout(r, 50); });
        if (!banner.hidden) throw new Error("banner still shown when up to date");
        if (installBtn.style.display !== "none") throw new Error("install button still shown");
        if (browserBtn.style.display !== "none") throw new Error("browser fallback button still shown when up to date");
        if (status.textContent.indexOf("latest") < 0) throw new Error("status text: " + status.textContent);
        window.fetch = async function () { throw new Error("offline"); };
        const bad = await AU.check();
        if (bad.status !== "error") throw new Error("failed check status: " + JSON.stringify(bad));
        if (!banner.hidden) throw new Error("banner shown on failed check");
        if (browserBtn.style.display !== "none") throw new Error("browser fallback button shown on failed check");
        if (status.textContent.indexOf("Could not check") < 0) throw new Error("status text: " + status.textContent);
      } finally {
        AU._open = origOpen;
        if (origFetch === undefined) { try { delete window.fetch; } catch (e) {} } else window.fetch = origFetch;
        banner.hidden = true;
        installBtn.style.display = "none";
        browserBtn.style.display = "none";
      }
    });

    await acheck("app update: native plugin downloads and installs in one tap", async () => {
      const AU = window.AppUpdate;
      const banner = doc.getElementById("apkUpdate");
      const installBtn = doc.getElementById("updateInstall");
      const status = doc.getElementById("updateStatus");
      const local = AU.buildInfo().versionCode;
      const origFetch = window.fetch, origOpen = AU._open, origCap = window.Capacitor;
      const calls = [];
      const browserBtn = doc.getElementById("updateBrowser");
      const lbl = banner.querySelector(".update-reload");
      const opened = [];
      let statusCb = null;
      AU._open = function (url) { opened.push(url); return true; };
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: { ApkUpdater: {
          addListener: function (ev, cb) { if (ev === "status") statusCb = cb; },
          downloadAndInstall: function (o) { calls.push(o); return Promise.resolve(); },
        } },
      };
      try {
        window.fetch = async function () { return { ok: true, json: async function () { return { body: "- Build: " + (local + 3) + "\n" }; } }; };
        await AU.check();
        click("#updateInstall");
        if (calls.length !== 1 || calls[0].url !== AU.downloadUrl) throw new Error("native download not called: " + JSON.stringify(calls));
        if (opened.length !== 0) throw new Error("browser link used while the native plugin exists");
        if (!statusCb) throw new Error("no status listener registered");
        statusCb({ phase: "downloading", percent: 42 });
        if (installBtn.textContent.indexOf("42") < 0) throw new Error("progress not shown: " + installBtn.textContent);
        if (!installBtn.disabled) throw new Error("button not disabled while downloading");
        if (status.textContent.indexOf("42") < 0) throw new Error("status progress missing: " + status.textContent);
        statusCb({ phase: "installing" });
        if (installBtn.textContent.indexOf("installer") < 0) throw new Error("installer text missing: " + installBtn.textContent);
        statusCb({ phase: "error", message: "not enough storage space" });
        if (banner.hidden) throw new Error("banner hidden after failed download");
        if (installBtn.disabled) throw new Error("button left disabled after failed download");
        if (status.textContent.indexOf("not enough storage space") < 0) throw new Error("clear error missing: " + status.textContent);
        if (browserBtn.style.display === "none") throw new Error("browser fallback button hidden after failure");
        if (browserBtn.textContent.indexOf("Browser") < 0) throw new Error("browser button text: " + browserBtn.textContent);
        if (lbl && lbl.textContent !== "Use Browser") throw new Error("banner fallback label: " + lbl.textContent);
        click("#apkUpdate");
        if (opened.length !== 1 || opened[0] !== AU.downloadUrl) throw new Error("banner fallback did not open the APK link: " + JSON.stringify(opened));
        click("#updateBrowser");
        if (opened.length !== 2 || opened[1] !== AU.downloadUrl) throw new Error("browser button did not open the APK link: " + JSON.stringify(opened));
        if (AU.nativeReady() !== true) throw new Error("nativeReady should be true");
        delete window.Capacitor;
        if (AU.nativeReady() !== false) throw new Error("nativeReady should be false without Capacitor");
        click("#updateInstall");
        if (opened.length !== 3) throw new Error("browser fallback not used without the plugin: " + opened.length);
      } finally {
        AU._open = origOpen;
        if (origCap === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = origCap;
        if (origFetch === undefined) { try { delete window.fetch; } catch (e) {} } else window.fetch = origFetch;
        banner.hidden = true; banner.disabled = false;
        installBtn.style.display = "none"; installBtn.disabled = false;
        browserBtn.style.display = "none";
        if (lbl) lbl.textContent = "Update";
      }
    });

    await acheck("app update: an offline check does not lock out later checks", async () => {
      const AU = window.AppUpdate;
      const banner = doc.getElementById("apkUpdate");
      const local = AU.buildInfo().versionCode;
      const origFetch = window.fetch;
      const origOpen = AU._open;
      const desc = Object.getOwnPropertyDescriptor(window.navigator, "onLine");
      let fetches = 0;
      try {
        AU._open = function () { return true; };
        Object.defineProperty(window.navigator, "onLine", { value: false, configurable: true });
        const off = await AU.check();
        if (off.status !== "error") throw new Error("offline check status: " + JSON.stringify(off));
        Object.defineProperty(window.navigator, "onLine", { value: true, configurable: true });
        window.fetch = async function () { fetches++; return { ok: true, json: async function () { return { body: "- Build: " + (local + 5) + "\n" }; } }; };
        const on = await AU.check();
        if (on.status !== "update") throw new Error("retry after offline failed: " + JSON.stringify(on));
        if (fetches !== 1) throw new Error("fetch calls after retry: " + fetches);
        if (banner.hidden) throw new Error("update banner not shown after retry");
        const again = await AU.check();
        if (again.status !== "update" || fetches !== 2) throw new Error("second check after retry failed: " + JSON.stringify(again) + " fetches=" + fetches);
      } finally {
        AU._open = origOpen;
        if (desc) Object.defineProperty(window.navigator, "onLine", desc);
        else { try { delete window.navigator.onLine; } catch (e) {} }
        if (origFetch === undefined) { try { delete window.fetch; } catch (e) {} } else window.fetch = origFetch;
        banner.hidden = true;
        doc.getElementById("updateInstall").style.display = "none";
      }
    });

    await acheck("app update: Play Store build shows Play update and store buttons", async () => {
      const AU = window.AppUpdate;
      const banner = doc.getElementById("apkUpdate");
      const installBtn = doc.getElementById("updateInstall");
      const browserBtn = doc.getElementById("updateBrowser");
      const status = doc.getElementById("updateStatus");
      const hadCap = window.Capacitor;
      const calls = [];
      let available = false, downloaded = false;
      const mock = {
        getMode: () => Promise.resolve({ play: true }),
        addListener: () => {},
        check: () => Promise.resolve({ available: available || downloaded, downloaded: downloaded, availableVersionCode: 1014000 }),
        startUpdate: () => { calls.push("start"); return Promise.resolve({ started: true, mode: "immediate" }); },
        completeUpdate: () => { calls.push("complete"); return Promise.resolve({ ok: true }); },
        openStore: () => { calls.push("store"); return Promise.resolve({ ok: true }); },
      };
      window.Capacitor = { isNativePlatform: () => true, Plugins: { PlayUpdate: mock } };
      try {
        await AU.detect();
        if (!AU.isPlayMode()) throw new Error("play mode not detected");
        if (browserBtn.style.display === "none" || browserBtn.textContent.indexOf("Open Google Play") < 0) throw new Error("Play store button wrong: " + browserBtn.textContent);
        const cur = await AU.check();
        if (cur.status !== "current" || status.textContent.indexOf("Updates install through Google Play") < 0) throw new Error("current status wrong: " + status.textContent);
        available = true;
        const up = await AU.check();
        if (up.status !== "update" || banner.hidden || installBtn.style.display === "none") throw new Error("update UI not shown");
        if (installBtn.textContent.indexOf("Update via Google Play") < 0) throw new Error("install label wrong: " + installBtn.textContent);
        click("#updateInstall");
        await new Promise((r) => setTimeout(r, 0));
        if (calls.join(",") !== "start") throw new Error("Play update not started: " + calls.join(","));
        downloaded = true; available = false;
        const ready = await AU.check();
        if (ready.status !== "ready") throw new Error("downloaded check wrong: " + JSON.stringify(ready));
        if (installBtn.textContent.indexOf("Restart") < 0) throw new Error("restart label missing: " + installBtn.textContent);
        click("#updateInstall");
        await new Promise((r) => setTimeout(r, 0));
        if (calls.join(",") !== "start,complete") throw new Error("complete not called: " + calls.join(","));
        click("#updateBrowser");
        await new Promise((r) => setTimeout(r, 0));
        if (calls.indexOf("store") < 0) throw new Error("store button did not open Google Play");
      } finally {
        available = false; downloaded = false;
        if (hadCap === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = hadCap;
        await AU.detect();
        banner.hidden = true;
        installBtn.style.display = "none";
        browserBtn.style.display = "none";
        browserBtn.textContent = "🌐 Download in Browser";
      }
    });

    await acheck("native reminders schedule 14 daily + 8 storm + 4 weekly slots and offline", async () => {
      // Weekly reset reminder: Monday 00:05 UTC (next Monday when this week's passed).
      const wed = Date.UTC(2027, 0, 6, 12, 0, 0); // Wed Jan 6 2027
      const wkAt = window.Notify._nextWeeklyReset(wed);
      if (wkAt.getTime() !== Date.UTC(2027, 0, 11, 0, 5, 0)) throw new Error("weekly reset target wrong: " + wkAt.toISOString());
      const monEarly = Date.UTC(2027, 0, 11, 0, 2, 0); // Monday 00:02 UTC
      if (window.Notify._nextWeeklyReset(monEarly).getTime() !== Date.UTC(2027, 0, 11, 0, 5, 0)) throw new Error("weekly reset same-day target wrong");
      if (window.Notify._nextWeeklyReset(Date.UTC(2027, 0, 11, 0, 6, 0)).getTime() !== Date.UTC(2027, 0, 18, 0, 5, 0)) throw new Error("weekly reset after-passed target wrong");
      const scheduled = [], cancelled = [];
      window.Capacitor = {
        isNativePlatform: () => true,
        Plugins: { LocalNotifications: {
          checkPermissions: async () => ({ display: "granted" }),
          createChannel: async () => {},
          cancel: async (o) => { o.notifications.forEach((n) => cancelled.push(n.id)); },
          schedule: async (o) => { o.notifications.forEach((n) => scheduled.push(n)); },
        } },
      };
      const st = { settings: { notifications: true }, meta: {} };
      await window.Notify.sync(st);
      const daily = scheduled.filter((n) => n.id >= 1100 && n.id < 1200);
      const storm = scheduled.filter((n) => n.id >= 1200 && n.id < 1300);
      const weekly = scheduled.filter((n) => n.id >= 1300 && n.id < 1400);
      if (daily.length !== 14 || storm.length !== 8 || weekly.length !== 4) throw new Error("scheduled daily=" + daily.length + " storm=" + storm.length + " weekly=" + weekly.length);
      if (weekly[0].title.indexOf("Weekly Saga") < 0 || weekly[0].body.indexOf("Weekly Challenge") < 0) throw new Error("weekly reminder text wrong: " + weekly[0].title + " / " + weekly[0].body);
      if (weekly[0].schedule.at.getTime() !== window.Notify._nextWeeklyReset(Date.now()).getTime()) throw new Error("weekly reminder time wrong");
      if (!scheduled.every((n) => n.schedule && n.schedule.at.getTime() > Date.now() && n.channelId === "vikingraid_reminders")) throw new Error("bad reminder payload");
      scheduled.length = 0;
      await window.Notify.scheduleOffline(st);
      if (scheduled.length !== 1 || scheduled[0].id !== 1003) throw new Error("offline reminder not scheduled");
      if (Math.abs(scheduled[0].schedule.at.getTime() - Date.now() - window.CONFIG.NOTIFY_OFFLINE_READY_MIN * 60000) > 2000) throw new Error("offline delay wrong");
      scheduled.length = 0;
      await window.Notify.scheduleOffline({ settings: { notifications: true }, meta: { challengeWeek: "2026-12-21" } });
      if (scheduled.length !== 0) throw new Error("offline reminder scheduled during challenge");
      scheduled.length = 0;
      await window.Notify.sync({ settings: { notifications: false }, meta: {} });
      if (scheduled.length !== 0 || !cancelled.includes(1100) || !cancelled.includes(1200) || !cancelled.includes(1300) || !cancelled.includes(1003)) throw new Error("disable did not cancel all ids");
      delete window.Capacitor;
    });

    await acheck("invite a friend: code, friend claim pays both, device limit and atomic inviter cap", async () => {
      const st = G().state;
      const origInvite = st.invite;
      const origGold = st.gold, origRunes = st.loot.runes, origTotal = st.loot.totalRunes, origEarned = st.totals.goldEarned;
      const origSend = C.sendInvite, origClaim = C.claimInvites;
      const origMax = window.CONFIG.INVITE_MAX_REWARDS;
      const origAt = U._inviteCheckAt;
      const codeInput = doc.getElementById("inviteCode");
      const friendInput = doc.getElementById("inviteFriendCode");
      const claimBtn = doc.getElementById("inviteClaim");
      const status = doc.getElementById("inviteStatus");
      const sent = [], claimCalls = [];
      let docState = { entries: {}, claimed: {} };
      try {
        window.State.clearInviteUsed();
        st.invite = { code: "", invitedBy: "", claimed: [] };
        st.gold = 0; st.loot.runes = 0;
        window.CONFIG.INVITE_MAX_REWARDS = 2;
        // Not set up: claim/share stay off with a clear note.
        C.configured = () => false;
        U.refreshInvite(false);
        if (!claimBtn.disabled || !doc.getElementById("inviteShare").disabled) throw new Error("invite buttons should be off without Firebase setup");
        if (status.textContent.indexOf("Firebase") < 0) throw new Error("missing setup note: " + status.textContent);
        // Configured: own code shows, claim and share turn on.
        C.configured = () => true;
        C.ensureConfig = async () => true;
        U.refreshInvite(true);
        const own = codeInput.value;
        if (!/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(own)) throw new Error("own invite code wrong: " + own);
        if (own !== st.invite.code) throw new Error("invite code not saved in state");
        if (claimBtn.disabled) throw new Error("claim button should be on");
        if (U.inviteText().indexOf(own) < 0) throw new Error("share text missing the code: " + U.inviteText());
        // Own code is rejected.
        C.sendInvite = async (c) => { sent.push(c); docState.entries["uid-new"] = 1; return "uid-new"; };
        friendInput.value = own;
        const ownRes = await U.inviteClaim();
        if (ownRes !== null || sent.length !== 0 || st.invite.invitedBy !== "") throw new Error("own invite code should be rejected");
        // A friend's code pays the invitee once, records the claim and marks the device.
        friendInput.value = "frnd-2345-abcd-6789";
        const inviteeGold = window.Sys.inviteReward(st).gold;
        const res = await U.inviteClaim();
        if (!res || sent.length !== 1 || sent[0] !== "FRND-2345-ABCD-6789" || st.invite.invitedBy !== "FRND-2345-ABCD-6789") throw new Error("friend code claim failed: " + JSON.stringify(res) + " sent=" + JSON.stringify(sent));
        if (st.gold !== inviteeGold || st.loot.runes !== window.CONFIG.INVITE_REWARD_RUNES) throw new Error("invitee reward wrong: gold=" + st.gold + " runes=" + st.loot.runes);
        if (!claimBtn.disabled || status.textContent.indexOf("FRND-2345-ABCD-6789") < 0) throw new Error("friend code should disable the claim button and show in status");
        if (window.State.inviteUsed() !== true) throw new Error("device invite flag not set after a claim");
        const again = await U.inviteClaim();
        if (again !== null || sent.length !== 1) throw new Error("a save must not enter a second invite code");
        // Wipe test: a fresh save on the same device must not enter a new code.
        st.invite = { code: own, invitedBy: "", claimed: [] };
        st.gold = 0; st.loot.runes = 0;
        U.refreshInvite(true);
        if (!claimBtn.disabled) throw new Error("wiped save on a used device must not claim again");
        if (status.textContent.indexOf("already entered") < 0) throw new Error("used-device status missing: " + status.textContent);
        friendInput.value = "WXYZ-2345-ABCD-6789";
        const wipeRes = await U.inviteClaim();
        if (wipeRes !== null || st.gold !== 0 || st.invite.invitedBy !== "" || sent.length !== 1) throw new Error("wiped save must not claim another invite");
        // Server check: a used anonymous ID reports invite-used and marks the device.
        window.State.clearInviteUsed();
        C.sendInvite = async () => { const err = new Error("invite-used"); throw err; };
        friendInput.value = "ZZZZ-2345-ABCD-6789";
        const usedRes = await U.inviteClaim();
        if (usedRes !== null || st.invite.invitedBy !== "" || st.gold !== 0 || window.State.inviteUsed() !== true) throw new Error("server invite-used should block with no reward and mark the device: " + JSON.stringify(usedRes));
        // Inviter: one atomic claim call picks, marks and caps new friends.
        window.State.clearInviteUsed();
        st.invite = { code: "OWN1-2345-ABCD-6789", invitedBy: "", claimed: [] };
        st.gold = 0; st.loot.runes = 0;
        docState = { entries: { uidA: 1, uidB: 2, uidC: 3 }, claimed: {} };
        C.claimInvites = async (code, skip, max) => {
          claimCalls.push({ code: code, skip: (skip || []).slice(), max: max });
          const claimed = docState.claimed;
          const already = Object.keys(claimed).filter(function (k) { return claimed[k]; }).length;
          const room = Math.max(0, max - already);
          const skipList = skip || [];
          const pick = Object.keys(docState.entries).filter(function (id) { return !claimed[id] && skipList.indexOf(id) < 0; }).slice(0, room);
          pick.forEach(function (id) { claimed[id] = true; });
          return pick;
        };
        const paidGold = window.Sys.inviteReward(st).gold;
        const out = await U.checkInvites({ force: true });
        if (!out || out.count !== 2 || claimCalls.length !== 1 || docState.claimed.uidA !== true || docState.claimed.uidB !== true || docState.claimed.uidC) throw new Error("inviter claim wrong: " + JSON.stringify(out) + " docState=" + JSON.stringify(docState));
        if (st.gold !== paidGold * 2 || st.loot.runes !== window.CONFIG.INVITE_REWARD_RUNES * 2) throw new Error("inviter reward wrong: gold=" + st.gold + " runes=" + st.loot.runes);
        if (st.invite.claimed.join(",") !== "uidA,uidB") throw new Error("paid invite list wrong: " + JSON.stringify(st.invite.claimed));
        // Cap reached (max 2): the third friend is not paid, and a second claim returns nothing.
        const afterGold = st.gold;
        const capOut = await U.checkInvites({ force: true });
        if (!capOut || capOut.count !== 0 || claimCalls.length !== 2 || st.gold !== afterGold) throw new Error("invite cap or paid list failed: " + JSON.stringify(capOut));
        if (claimCalls[1].skip.join(",") !== "uidA,uidB") throw new Error("paid list not sent to the claim: " + JSON.stringify(claimCalls[1]));
        U.refreshInvite(true);
        if (status.textContent.indexOf("2 friends paid") < 0) throw new Error("status should show the paid count: " + status.textContent);
        if (U.inviteText().indexOf(st.invite.code) < 0) throw new Error("share text lost the own code");
      } finally {
        C.configured = orig.configured; C.ensureConfig = orig.ensureConfig;
        C.sendInvite = origSend; C.claimInvites = origClaim;
        window.CONFIG.INVITE_MAX_REWARDS = origMax;
        U._inviteCheckAt = origAt;
        window.State.clearInviteUsed();
        st.invite = origInvite; st.gold = origGold; st.loot.runes = origRunes; st.loot.totalRunes = origTotal; st.totals.goldEarned = origEarned;
        friendInput.value = "";
        U.refreshInvite();
      }
    });

    await acheck("friends list and guild longship UI", async () => {
      const st = G().state;
      const origBestLv = st.meta.bestLevel;
      st.meta.bestLevel = 60;
      const origFriends = st.friends, origGuild = st.guild;
      const origGold = st.gold, origRunes = st.loot.runes, origTotalRunes = st.loot.totalRunes, origEarned = st.totals.goldEarned;
      const orig = {
        configured: C.configured, ensureConfig: C.ensureConfig, syncFriends: C.syncFriends,
        createGuild: C.createGuild, findGuild: C.findGuild, syncGuild: C.syncGuild, claimGuildChest: C.claimGuildChest,
        guildInfo: U._guildInfo, confirm: window.confirm,
      };
      try {
        st.friends = []; st.guild = { code: "", name: "", week: "", cleared: 0, claimedWeek: "" };
        st.gold = 0; st.loot.runes = 0;
        U._guildInfo = null;
        C.configured = () => true;
        C.ensureConfig = async () => true;
        C.syncFriends = async () => [
          { uid: "u1", name: "Raider AAA1", region: 2, level: 7, at: 1000 },
          { uid: "u2", name: "<b>Pal</b>", region: 0, level: 3, at: 900 },
        ];
        U.refreshInvite(true);
        const refreshBtn = doc.getElementById("friendsRefresh");
        if (!refreshBtn || refreshBtn.disabled) throw new Error("friends refresh should be on");
        const fl = await U.refreshFriendsCloud();
        if (!fl || fl.length !== 2 || st.friends.length !== 2) throw new Error("friends sync failed: " + JSON.stringify(st.friends));
        const row = doc.querySelector("#friendsList .friend-row");
        if (!row || row.textContent.indexOf("Raider AAA1") < 0 || row.textContent.indexOf("Region 3") < 0) throw new Error("friend row wrong: " + (row && row.textContent));
        if (doc.getElementById("friendsList").innerHTML.indexOf("<b>Pal</b>") >= 0) throw new Error("friend name not cleaned");
        // Guild: create, sync, claim once, leave, join, full guild undo.
        let created = null, claimedCalls = 0;
        C.createGuild = async () => { created = { code: "GULD-2345-ABCD-6789", name: "Longship 6789" }; return created; };
        C.syncGuild = async (state) => ({
          code: state.guild.code, name: state.guild.name, week: window.State.weekKey(), total: 50, goal: window.CONFIG.GUILD_WEEKLY_GOAL,
          members: [{ uid: "me", name: "Raider ME", raids: 20 }, { uid: "u1", name: "Raider AAA1", raids: 30 }], claimed: false,
        });
        C.claimGuildChest = async () => { claimedCalls++; return claimedCalls === 1; };
        const g = await U.guildCreate();
        if (!g || !created || st.guild.code !== "GULD-2345-ABCD-6789" || st.guild.name !== "Longship 6789") throw new Error("guild create failed: " + JSON.stringify(st.guild));
        await U.guildSync();
        const prog = doc.getElementById("guildProgress").textContent;
        if (prog.indexOf("50/") < 0 || prog.indexOf("Raider AAA1") < 0) throw new Error("guild progress wrong: " + prog);
        const claimBtn = doc.getElementById("guildClaim");
        if (!claimBtn || claimBtn.disabled) throw new Error("guild chest claim should be ready");
        const grw = window.Sys.guildReward(st);
        const c1 = await U.guildClaim();
        if (!c1 || st.guild.claimedWeek !== window.State.weekKey() || st.gold !== grw.gold || st.loot.runes !== grw.runes) throw new Error("guild chest payout wrong: " + JSON.stringify(c1));
        if (!doc.getElementById("guildClaim").disabled) throw new Error("guild claim should turn off after claiming");
        const c2 = await U.guildClaim();
        if (c2 !== null || claimedCalls !== 1) throw new Error("guild chest paid twice: claims=" + claimedCalls);
        window.confirm = () => true;
        if (!U.guildLeave() || st.guild.code !== "") throw new Error("guild leave failed");
        const codeEl = doc.getElementById("guildCode");
        codeEl.value = "guld-2345-abcd-6789";
        const realFind = C.findGuild;
        C.findGuild = async () => ({ found: false });
        if ((await U.guildJoin()) !== null || st.guild.code !== "") throw new Error("missing guild should not join");
        C.findGuild = async (code) => ({ found: true, code: code, name: "Longship 6789" });
        const j = await U.guildJoin();
        if (!j || st.guild.code !== "GULD-2345-ABCD-6789") throw new Error("guild join failed: " + JSON.stringify(st.guild));
        U.guildLeave();
        C.syncGuild = async () => { throw new Error("guild-full"); };
        if ((await U.guildJoin()) !== null || st.guild.code !== "") throw new Error("full guild should undo join");
        C.findGuild = realFind;
      } finally {
        C.configured = orig.configured; C.ensureConfig = orig.ensureConfig; C.syncFriends = orig.syncFriends;
        C.createGuild = orig.createGuild; C.findGuild = orig.findGuild; C.syncGuild = orig.syncGuild; C.claimGuildChest = orig.claimGuildChest;
        window.confirm = orig.confirm;
        U._guildInfo = orig.guildInfo;
        st.meta.bestLevel = origBestLv;
        st.friends = origFriends; st.guild = origGuild;
        st.gold = origGold; st.loot.runes = origRunes; st.loot.totalRunes = origTotalRunes; st.totals.goldEarned = origEarned;
        const gi = doc.getElementById("guildCode"); if (gi) gi.value = "";
        U.refreshInvite();
      }
    });

    await acheck("new local features: daily chest, boss bounty, hall rewards, weekly twist, boss card", async () => {
      const st = G().state;
      const orig = {
        gold: st.gold, runes: st.loot.runes, gems: st.gems, xp: st.xp,
        dailyChest: st.dailyChest, bounty: st.bounty, collectionRewards: st.collectionRewards.slice(),
        lastBoss: st.lastBoss, collection: JSON.parse(JSON.stringify(st.collection)),
        bestLevel: st.meta.bestLevel,
      };
      st.meta.bestLevel = 60;
      try {
        // Daily chest card + claim.
        st.gold = 0; st.loot.runes = 0;
        st.dailyChest = { day: window.Sys.todayKey(), cleared: window.CONFIG.DAILY_CHEST_GOAL, claimed: false, streak: 0, streakDay: "" };
        U.refreshDailies();
        U.openModal("modalDaily");
        const chest = doc.querySelector(".daily-chest");
        if (!chest) throw new Error("daily chest card missing");
        const cbtn = doc.getElementById("raidChestBtn");
        if (!cbtn || cbtn.disabled || cbtn.textContent.indexOf("Claim chest") < 0) throw new Error("daily chest claim not ready: " + (cbtn && cbtn.textContent));
        const chestGold = window.Sys.raidChestReward(st).gold;
        cbtn.click();
        if (st.gold !== chestGold || st.loot.runes !== window.CONFIG.DAILY_CHEST_RUNES || !st.dailyChest.claimed) throw new Error("daily chest claim failed: gold=" + st.gold + " runes=" + st.loot.runes);
        if (!doc.querySelector(".daily-chest").classList.contains("claimed")) throw new Error("daily chest should show claimed");
        // Bounty card shows the state.
        st.bounty = { day: "", claimed: false };
        U.refreshDailies();
        const bountyEl = doc.querySelector(".daily-bounty");
        if (!bountyEl || bountyEl.textContent.indexOf("First boss lair") < 0) throw new Error("bounty card missing: " + (bountyEl && bountyEl.textContent));
        st.bounty = { day: window.Sys.todayKey(), claimed: true };
        U.refreshDailies();
        if (doc.querySelector(".daily-bounty").textContent.indexOf("Claimed today") < 0) throw new Error("bounty done text missing: " + doc.querySelector(".daily-bounty").textContent);
        U.closeModal("modalDaily");
        // Hall collection reward claim.
        st.collection.uniques = { fenrir_fang: true, gjallarhorn: true, aegishjalmur: true };
        st.collectionRewards = [];
        const runesBefore = st.loot.runes, gemsBefore = st.gems || 0;
        U.showHall();
        const rbtn = doc.querySelector('#hallRewards [data-colreward="relics_3"]');
        if (!rbtn) throw new Error("hall reward claim button missing");
        rbtn.click();
        if (st.collectionRewards.indexOf("relics_3") < 0 || !window.Sys.titleUnlocked("relics")) throw new Error("hall reward not claimed");
        if (st.loot.runes !== runesBefore + window.DATA.COLLECTION_REWARD_BY_ID.relics_3.reward.runes || (st.gems || 0) !== gemsBefore + window.DATA.COLLECTION_REWARD_BY_ID.relics_3.reward.gems) throw new Error("hall reward payout wrong");
        if (doc.querySelector('#hallRewards [data-colreward="relics_3"]')) throw new Error("claimed hall reward should no longer show Claim");
        U.closeModal("modalHall");
        // Challenge twist shows in the modal.
        U.openChallenge();
        const mutEl = doc.getElementById("challengeMutator");
        if (!mutEl || mutEl.textContent.indexOf("twist") < 0) throw new Error("challenge twist missing: " + (mutEl && mutEl.textContent));
        U.closeModal("modalChallenge");
        // Boss battle card share button + text.
        st.lastBoss = { name: "Ragnar's Lair", region: 2, timeS: 125, level: 12, at: Date.now() };
        U.setTab("summary");
        U.refreshSummary();
        const bbtn = doc.querySelector('#summaryBody [data-sum-act="boss"]');
        if (!bbtn) throw new Error("boss share button missing");
        const text = U.bossShareText(st);
        if (text.indexOf("Ragnar's Lair") < 0 || text.indexOf("Region 3") < 0 || text.indexOf("2m 5s") < 0 || text.indexOf("level 12") < 0) throw new Error("boss card text wrong: " + text);
      } finally {
        st.gold = orig.gold; st.loot.runes = orig.runes; st.gems = orig.gems; st.xp = orig.xp;
        st.dailyChest = orig.dailyChest; st.bounty = orig.bounty; st.collectionRewards = orig.collectionRewards;
        st.lastBoss = orig.lastBoss; st.collection = orig.collection; st.meta.bestLevel = orig.bestLevel;
        U.closeModal("modalDaily"); U.closeModal("modalHall"); U.closeModal("modalChallenge");
        U.setTab("raid");
        U.refreshDailies(); U.refreshSummary();
      }
    });

    await acheck("rune shop, gear loadouts and season pass UI", async () => {
      const st = G().state;
      const orig = {
        gold: st.gold, gems: st.gems || 0,
        loot: JSON.parse(JSON.stringify(st.loot)),
        runeShop: JSON.parse(JSON.stringify(st.runeShop)),
        loadouts: JSON.parse(JSON.stringify(st.loadouts)),
        seasonPass: JSON.parse(JSON.stringify(st.seasonPass)),
        bestLevel: st.meta.bestLevel,
      };
      st.meta.bestLevel = 60;
      try {
        // Rune shop: buy Rune Edge with runes.
        st.loot.runes = 50; st.runeShop = {};
        window.Sys.recompute();
        U.setTab("loot");
        const perkBtn = doc.querySelector('#runeShopList [data-runeperk="tap"]');
        if (!perkBtn || perkBtn.disabled) throw new Error("rune shop buy button missing");
        const cost = window.Sys.runeShopCost("tap");
        perkBtn.click();
        if (st.runeShop.tap !== 1 || st.loot.runes !== 50 - cost) throw new Error("rune perk not bought: lvl=" + st.runeShop.tap + " runes=" + st.loot.runes);
        const lvEl = doc.querySelector(".rune-perk .rp-lv");
        if (!lvEl || lvEl.textContent.indexOf("Lv 1") < 0) throw new Error("rune perk level not shown: " + (lvEl && lvEl.textContent));
        // Gear loadouts: equip A, save Raid Set, equip B, use Raid Set.
        const wA = window.Sys.genItem(0, {}); wA.slot = "weapon"; wA.uid = 8801;
        const wB = window.Sys.genItem(0, {}); wB.slot = "weapon"; wB.uid = 8802;
        st.loot.inventory.push(wA, wB);
        window.Sys.equipItem(wA.uid);
        U.refreshLoot();
        const saveBtn = doc.querySelector('#loadoutRow [data-loadout-save="raid"]');
        if (!saveBtn) throw new Error("loadout save button missing");
        saveBtn.click();
        if (st.loadouts[0].items.weapon !== 8801) throw new Error("loadout not saved: " + st.loadouts[0].items.weapon);
        window.Sys.equipItem(wB.uid);
        U.refreshLoot();
        const useBtn = doc.querySelector('#loadoutRow [data-loadout-use="raid"]');
        if (!useBtn || useBtn.disabled) throw new Error("loadout equip button missing");
        useBtn.click();
        if (!st.loot.equipped.weapon || st.loot.equipped.weapon.uid !== 8801) throw new Error("loadout not equipped");
        // Season pass: unlock tier 1 and claim it in the Saga tab.
        st.seasonPass = { key: "", xp: 0, claimed: [], titleEarned: false, weeklyWeek: "" };
        window.Sys.ensureSeason();
        st.seasonPass.xp = window.DATA.SEASON_TIERS[0].points;
        U.setTab("saga");
        const sbtn = doc.querySelector('#seasonBox [data-season="1"]');
        if (!sbtn) throw new Error("season claim button missing");
        const rw1 = window.Sys.seasonTierReward(1, st);
        const gold0 = st.gold;
        sbtn.click();
        if (st.seasonPass.claimed.indexOf(1) < 0 || st.gold !== gold0 + rw1.gold) throw new Error("season tier not claimed: gold=" + st.gold + " expected=" + (gold0 + rw1.gold));
        if (doc.querySelector('#seasonBox [data-season="1"]')) throw new Error("claimed season tier still shows Claim");
      } finally {
        st.gold = orig.gold; st.gems = orig.gems; st.loot = orig.loot;
        st.runeShop = orig.runeShop; st.loadouts = orig.loadouts; st.seasonPass = orig.seasonPass; st.meta.bestLevel = orig.bestLevel;
        window.Sys.recompute();
        U.setTab("raid");
      }
    });

    await acheck("level unlock UI shows locked steps and the Summary list", async () => {
      const st = G().state;
      const origBest = st.meta.bestLevel;
      const origLevel = st.level;
      try {
        st.level = 1; st.meta.bestLevel = 1; window.G.dirty = true;
        U.refreshDailies();
        const dhtml = doc.getElementById("dailyList").innerHTML;
        if (dhtml.indexOf("Daily Raid Chest") < 0 || dhtml.indexOf("Unlocks at level 2") < 0) throw new Error("locked chest note missing: " + dhtml.slice(0, 200));
        if (dhtml.indexOf("Boss Bounty") < 0 || dhtml.indexOf("Unlocks at level 3") < 0) throw new Error("locked bounty note missing");
        const list = window.Sys.unlockList(st);
        if (list.length !== 7 || list.some(function (u) { return u.unlocked; })) throw new Error("level 1 unlock list should be all locked");
        U.setTab("loot");
        if (doc.getElementById("runeShopList").innerHTML.indexOf("Unlocks at level 4") < 0) throw new Error("locked rune shop note missing");
        if (doc.getElementById("loadoutRow").innerHTML.indexOf("Unlocks at level 6") < 0) throw new Error("locked loadout note missing");
        U.setTab("saga");
        if (doc.getElementById("seasonBox").innerHTML.indexOf("Unlocks at level 8") < 0) throw new Error("locked season note missing");
        U.setTab("summary");
        const sum = doc.getElementById("summaryBody").innerHTML;
        if (sum.indexOf("Unlocks by level") < 0 || doc.querySelectorAll("#summaryBody .unlock-row").length !== 7) throw new Error("summary unlock list missing");
        if (sum.indexOf("Off in the Weekly Challenge") >= 0) throw new Error("unexpected challenge note in main saga summary");
        // Friends and guild show their level lock at level 1.
        U.refreshFriends(false);
        if (doc.getElementById("friendsStatus").textContent.indexOf("unlock at level 5") < 0) throw new Error("locked friends status wrong: " + doc.getElementById("friendsStatus").textContent);
        if (!doc.getElementById("friendsRefresh").disabled) throw new Error("friends refresh should be off while locked");
        U.refreshGuild(false);
        if (doc.getElementById("guildStatus").textContent.indexOf("unlocks at level 10") < 0) throw new Error("locked guild status wrong: " + doc.getElementById("guildStatus").textContent);
        if (!doc.getElementById("guildCreate").disabled) throw new Error("guild create should be off while locked");
      } finally {
        st.meta.bestLevel = origBest; st.level = origLevel; window.G.dirty = true;
        U.setTab("raid"); U.refreshDailies(); U.refreshFriends(); U.refreshGuild();
      }
    });

    await acheck("declined cloud connect keeps device unlinked", async () => {
      C.clearCode(); C.ensureConfig = async () => true;
      let confirms = 0; window.confirm = () => { confirms++; return false; };
      C.connect = async (c) => ({ found: true, code: c, state: window.State.defaults(), updatedAt: Date.now() });
      input.value = code;
      await U.cloudConnect();
      if (confirms !== 1) throw new Error("no confirmation asked");
      if (C.isLinked() || C.getCode()) throw new Error("code linked after decline");
    });

    await acheck("cloud connect not found does not upload or link on decline", async () => {
      C.clearCode(); C.ensureConfig = async () => true;
      let saves = 0, confirms = 0;
      window.confirm = () => { confirms++; return false; };
      C.connect = async (c) => ({ found: false, code: c });
      C.save = async (s, c) => { saves++; return c; };
      input.value = code;
      await U.cloudConnect();
      if (saves !== 0 || confirms !== 1) throw new Error("uploaded or skipped confirm: saves=" + saves + " confirms=" + confirms);
      if (C.isLinked()) throw new Error("linked after declining create");
    });

    await acheck("cloud connect fetch failure leaves device unlinked", async () => {
      C.clearCode(); C.ensureConfig = async () => true;
      C.connect = async () => { throw new Error("network"); };
      input.value = code;
      await U.cloudConnect();
      if (C.isLinked()) throw new Error("linked after failed fetch");
    });

    await acheck("declined cloud download keeps local progress and link", async () => {
      C.clearCode(); C.setCode("AAAA-BBBB-CCCC-DDDD");
      const beforeGold = G().state.gold, beforeReloads = reloads;
      window.confirm = () => false;
      const remote = window.State.defaults(); remote.gold = 424242;
      C.load = async (c) => ({ state: remote, code: c, updatedAt: Date.now() });
      input.value = code;
      await U.cloudDownload();
      if (G().state.gold !== beforeGold || reloads !== beforeReloads) throw new Error("local state replaced after decline");
      if (C.getCode() !== "AAAA-BBBB-CCCC-DDDD") throw new Error("link changed after decline: " + C.getCode());
    });

    await acheck("New Code fills the input without linking", async () => {
      C.clearCode(); input.value = "";
      doc.getElementById("cloudNewCode").dispatchEvent(new window.Event("click", { bubbles: true }));
      const gen = input.value;
      if (!/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(gen)) throw new Error("bad generated code: " + gen);
      if (C.isLinked()) throw new Error("New Code linked before Upload");
    });

    await acheck("newer cloud save blocks auto-upload until resolved", async () => {
      const st = G().state;
      C.setCode(code); C.configured = () => true;
      st.meta.lastSaved = Date.now();
      C.load = async (c) => ({ state: window.State.defaults(), code: c, updatedAt: Date.now() + 60000 });
      const remote = await C.checkNewer(st);
      if (!remote || C.remoteNewer !== true) throw new Error("remoteNewer not set");
      let saves = 0; C.save = async (s, c) => { saves++; return c; };
      C.autosave(st);
      if (saves !== 0) throw new Error("autosave overwrote newer cloud save");
      C.load = async (c) => ({ state: window.State.defaults(), code: c, updatedAt: 0 });
      await C.checkNewer(st);
      if (C.remoteNewer !== false) throw new Error("remoteNewer stayed set for older remote");
    });

    await acheck("failed upload keeps the old link; successful upload links new code", async () => {
      C.clearCode(); C.setCode("AAAA-BBBB-CCCC-DDDD"); C.ensureConfig = async () => true;
      C.save = async () => { throw new Error("network"); };
      input.value = "WXYZ-2345-ABCD-6789";
      await U.cloudUpload();
      if (C.getCode() !== "AAAA-BBBB-CCCC-DDDD") throw new Error("link changed after failed upload: " + C.getCode());
      C.save = async (s, c) => { C.remoteNewer = false; return C.normalizeCode(c); };
      await U.cloudUpload();
      if (C.getCode() !== "WXYZ-2345-ABCD-6789") throw new Error("new code not linked after upload: " + C.getCode());
    });

    await acheck("cloud download keeps the later Odin's Favor end time", async () => {
      const real = G().state;
      const keepUntil = real.purchases.yieldsX3Until;
      const later = Date.now() + 48 * 3600 * 1000;
      const sooner = Date.now() + 3600 * 1000;
      try {
        real.purchases.yieldsX3Until = later;
        real.gold = 10;
        C.clearCode(); C.ensureConfig = async () => true;
        window.confirm = () => true;
        const remote = window.State.defaults();
        remote.gold = 777; remote.level = 33; remote.purchases.yieldsX3Until = sooner;
        C.load = async (c) => ({ state: remote, code: c, updatedAt: Date.now() });
        input.value = code;
        const beforeReloads = reloads;
        await U.cloudDownload();
        if (G().state.gold !== 777 || G().state.level !== 33) throw new Error("cloud progress not applied");
        if (G().state.purchases.yieldsX3Until !== later) throw new Error("later local paid time lost: " + G().state.purchases.yieldsX3Until);
        if (reloads !== beforeReloads + 1) throw new Error("download did not reload");
        // The cloud save has the later boost time: it must win over the shorter local time.
        G().state.purchases.yieldsX3Until = sooner;
        const remote2 = window.State.defaults();
        remote2.gold = 888; remote2.purchases.yieldsX3Until = later + 1000;
        C.load = async (c) => ({ state: remote2, code: c, updatedAt: Date.now() });
        await U.cloudDownload();
        if (G().state.gold !== 888) throw new Error("cloud progress not applied (cloud later)");
        if (G().state.purchases.yieldsX3Until !== later + 1000) throw new Error("later cloud paid time lost: " + G().state.purchases.yieldsX3Until);
      } finally {
        real.purchases.yieldsX3Until = keepUntil;
        G().state = real;
        window.Sys.init(real);
        window.Shop.render();
        window.State.save(real);
        window.confirm = () => false;
        U.setTab("raid");
      }
    });

    await acheck("cloud upload keeps a later cloud boost time and saves it", async () => {
      const st = G().state;
      const keepUntil = st.purchases.yieldsX3Until;
      const prevSave = C.save;
      const sooner = Date.now() + 3600 * 1000;
      const later = Date.now() + 72 * 3600 * 1000;
      C.clearCode(); C.ensureConfig = async () => true;
      input.value = code;
      try {
        st.purchases.yieldsX3Until = sooner;
        C.save = async (s, c) => {
          // Real Cloud.save reads the cloud copy first and keeps the later end time.
          C.mergeBoostTime(s, { purchases: { yieldsX3Until: later } });
          return C.normalizeCode(c);
        };
        await U.cloudUpload();
        if (C.getCode() !== code) throw new Error("upload did not link code: " + C.getCode());
        if (G().state.purchases.yieldsX3Until !== later) throw new Error("later cloud time not kept on upload: " + G().state.purchases.yieldsX3Until);
        let stored = null;
        try { stored = JSON.parse(window.localStorage.getItem(window.CONFIG.SAVE_KEY)); } catch (e) {}
        if (!stored || stored.purchases.yieldsX3Until !== later) throw new Error("later time not saved after upload");
      } finally {
        C.save = prevSave;
        st.purchases.yieldsX3Until = keepUntil;
        window.Sys.init(st);
        window.State.save(st);
      }
    });

    await acheck("importing a save file keeps the later Odin's Favor end time", async () => {
      const real = G().state;
      const keepUntil = real.purchases.yieldsX3Until;
      const later = Date.now() + 96 * 3600 * 1000;
      const sooner = Date.now() + 30 * 60 * 1000;
      try {
        real.purchases.yieldsX3Until = later;
        real.gold = 11;
        const incoming = window.State.defaults();
        incoming.gold = 2025; incoming.level = 51; incoming.purchases.yieldsX3Until = sooner;
        const file = new window.File([JSON.stringify(incoming)], "viking-raid-save.json", { type: "application/json" });
        window.confirm = () => true;
        U.importSave({ target: { files: [file], value: "" } });
        await new Promise((r) => setTimeout(r, 100));
        if (G().state.gold !== 2025 || G().state.level !== 51) throw new Error("imported file progress missing");
        if (G().state.purchases.yieldsX3Until !== later) throw new Error("later paid time lost on file import: " + G().state.purchases.yieldsX3Until);
      } finally {
        window.confirm = () => false;
        real.purchases.yieldsX3Until = keepUntil;
        G().state = real;
        window.Sys.init(real);
        window.Shop.render();
        window.State.save(real);
        U.setTab("raid");
      }
    });

    await acheck("erase all progress clears the cloud link", async () => {
      C.setCode(code);
      let confirms = 0; window.confirm = () => { confirms++; return true; };
      const beforeReloads = reloads;
      U.confirmWipe();
      if (confirms !== 1) throw new Error("wipe confirmation missing");
      if (C.isLinked()) throw new Error("cloud link survived wipe");
      if (reloads !== beforeReloads + 1) throw new Error("reload not requested");
      window.confirm = () => false;
    });

    await acheck("Back closes onboarding and top modal, returns to raid, then asks before exit", async () => {
      try { delete window.Capacitor; } catch (e) {}
      if (window.Back.init()) throw new Error("web Back should be a no-op without the App plugin");
      let exitCalls = 0;
      const app = {
        listeners: [],
        addListener: function (ev, cb) { this.listeners.push(ev); this.back = cb; return { remove: function () {} }; },
        exitApp: function () { exitCalls++; return Promise.resolve(); },
      };
      window.Capacitor = { isNativePlatform: () => true, Plugins: { App: app } };
      if (!window.Back.init()) throw new Error("back listener not attached");
      if (app.listeners.length !== 1 || app.listeners[0] !== "backButton") throw new Error("wrong listener: " + app.listeners);
      const press = () => app.back();
      let confirms = 0, saves = 0;
      const origConfirm = window.confirm, origSave = window.State.save;
      window.confirm = () => { confirms++; return false; };
      window.State.save = function (s) { saves++; return origSave(s); };
      try {
        U.setTab("raid");
        G().state.onboarding.dismissed = false; G().state.onboarding.step = 0;
        window.OB.show();
        const ob = doc.getElementById("onboarding");
        if (!ob.classList.contains("show")) throw new Error("onboarding not shown");
        press();
        if (ob.classList.contains("show")) throw new Error("back did not close onboarding");
        if (!G().state.onboarding.dismissed) throw new Error("onboarding not dismissed");
        if (confirms || exitCalls) throw new Error("left app while closing onboarding");

        U.openModal("modalDaily");
        U.openModal("modalSettings");
        press();
        if (doc.getElementById("modalSettings").classList.contains("show")) throw new Error("top modal stayed open");
        if (!doc.getElementById("modalDaily").classList.contains("show")) throw new Error("lower modal closed too early");
        press();
        if (doc.getElementById("modalDaily").classList.contains("show")) throw new Error("lower modal stayed open");
        if (confirms || exitCalls) throw new Error("left app while closing modals");

        U.setTab("forge");
        press();
        if (!doc.querySelector('#tabs .tab[data-tab="raid"]').classList.contains("active")) throw new Error("back did not return to raid tab");
        if (doc.getElementById("panel").style.display !== "none") throw new Error("panel still shown");
        if (confirms || exitCalls) throw new Error("left app while on a tab");

        const savesBeforeCancel = saves;
        press();
        if (confirms !== 1 || exitCalls || saves !== savesBeforeCancel) throw new Error("cancel exit: confirms=" + confirms + " exit=" + exitCalls + " saves=" + saves);

        window.confirm = () => { confirms++; return true; };
        press();
        if (confirms !== 2 || exitCalls !== 1) throw new Error("confirm exit: confirms=" + confirms + " exit=" + exitCalls);
        if (saves !== savesBeforeCancel + 1) throw new Error("state not saved before exit: saves=" + saves);
      } finally {
        window.confirm = origConfirm;
        window.State.save = origSave;
        U.closeModal("modalDaily"); U.closeModal("modalSettings");
        U.setTab("raid");
        doc.getElementById("onboarding").classList.remove("show");
        try { delete window.Capacitor; } catch (e) {}
      }
    });

    await acheck("first service-worker install shows no update notice", async () => {
      const sw = makeFakeSw(null);
      const reg = makeFakeRegistration();
      sw._reg = reg;
      const worker = makeFakeWorker();
      const desc = Object.getOwnPropertyDescriptor(window.navigator, "serviceWorker");
      Object.defineProperty(window.navigator, "serviceWorker", { value: sw, configurable: true });
      try {
        window.Update.init();
        if (sw.registerPath !== "sw.js") throw new Error("service worker not registered: " + sw.registerPath);
        await Promise.resolve();
        reg.installing = worker;
        reg.fire("updatefound");
        worker.setState("installed");
        const notice = doc.getElementById("updateNotice");
        if (!notice.hidden) throw new Error("notice shown on first install");
        sw.controller = worker;
        worker.setState("activated");
        sw.fire("controllerchange");
        if (!notice.hidden) throw new Error("notice shown after first install claimed the page");
      } finally {
        if (desc) Object.defineProperty(window.navigator, "serviceWorker", desc);
        else { try { delete window.navigator.serviceWorker; } catch (e) {} }
      }
    });

    await acheck("new service worker shows notice and reload waits for control", async () => {
      const sw = makeFakeSw({});
      const reg = makeFakeRegistration();
      const worker = makeFakeWorker();
      const notice = doc.getElementById("updateNotice");
      const btn = doc.getElementById("updateReload");
      const desc = Object.getOwnPropertyDescriptor(window.navigator, "serviceWorker");
      Object.defineProperty(window.navigator, "serviceWorker", { value: sw, configurable: true });
      let reloads = 0, saves = 0;
      const origReload = window.Update._reload, origSave = window.State.save;
      window.Update._reload = function () { reloads++; };
      window.State.save = function (s) { saves++; return origSave(s); };
      try {
        window.Update.init(reg);
        reg.installing = worker;
        reg.fire("updatefound");
        window.Update.check();
        if (reg.updates !== 1) throw new Error("Update.check did not refresh the registration");
        doc.dispatchEvent(new window.Event("visibilitychange"));
        if (reg.updates !== 2) throw new Error("returning to the app did not check for updates: " + reg.updates);
        if (!notice.hidden) throw new Error("notice shown before the new worker finished installing");
        worker.setState("installed");
        if (notice.hidden) throw new Error("notice not shown for the new worker");
        if (notice.textContent.indexOf("New version ready") < 0) throw new Error("notice text: " + notice.textContent);
        if (btn.textContent !== "Reload") throw new Error("reload button text: " + btn.textContent);
        click("#updateReload");
        if (saves !== 1) throw new Error("state not saved on reload click: " + saves);
        if (!btn.disabled) throw new Error("reload button not disabled");
        if (reloads !== 0) throw new Error("reloaded before the new worker took control");
        sw.controller = worker;
        worker.setState("activated");
        sw.fire("controllerchange");
        if (reloads !== 1) throw new Error("reload count after activation: " + reloads);
        click("#updateReload");
        if (reloads !== 1) throw new Error("reloaded more than once");
      } finally {
        window.Update._reload = origReload;
        window.State.save = origSave;
        if (desc) Object.defineProperty(window.navigator, "serviceWorker", desc);
        else { try { delete window.navigator.serviceWorker; } catch (e) {} }
        notice.hidden = true;
        btn.disabled = false; btn.textContent = "Reload";
      }
    });

    await acheck("waiting worker with controller shows notice and reloads on control", async () => {
      const oldController = {};
      const waiting = { state: "installed" };
      const sw = makeFakeSw(oldController);
      const reg = makeFakeRegistration();
      reg.waiting = waiting;
      const notice = doc.getElementById("updateNotice");
      const btn = doc.getElementById("updateReload");
      const desc = Object.getOwnPropertyDescriptor(window.navigator, "serviceWorker");
      Object.defineProperty(window.navigator, "serviceWorker", { value: sw, configurable: true });
      let reloads = 0;
      const origReload = window.Update._reload;
      window.Update._reload = function () { reloads++; };
      try {
        window.Update.init(reg);
        if (notice.hidden) throw new Error("notice not shown for waiting worker");
        click("#updateReload");
        if (reloads !== 0) throw new Error("reloaded before waiting worker took control");
        sw.controller = waiting;
        sw.fire("controllerchange");
        if (reloads !== 1) throw new Error("reload count after control: " + reloads);
      } finally {
        window.Update._reload = origReload;
        if (desc) Object.defineProperty(window.navigator, "serviceWorker", desc);
        else { try { delete window.navigator.serviceWorker; } catch (e) {} }
        notice.hidden = true;
        btn.disabled = false; btn.textContent = "Reload";
      }
    });

    await acheck("a fresh boot reloads once when a new worker takes over", async () => {
      const oldController = {};
      const sw = makeFakeSw(oldController);
      const reg = makeFakeRegistration();
      const desc = Object.getOwnPropertyDescriptor(window.navigator, "serviceWorker");
      Object.defineProperty(window.navigator, "serviceWorker", { value: sw, configurable: true });
      let reloads = 0, saves = 0;
      const origReload = window.Update._reload, origSave = window.State.save;
      window.Update._reload = function () { reloads++; };
      window.State.save = function (s) { saves++; return origSave(s); };
      try {
        window.Update.init(reg);
        sw.controller = {};
        sw.fire("controllerchange");
        if (reloads !== 1) throw new Error("auto reload count: " + reloads);
        if (saves !== 1) throw new Error("state not saved before auto reload: " + saves);
        sw.fire("controllerchange");
        if (reloads !== 1) throw new Error("auto reload repeated: " + reloads);
      } finally {
        window.Update._reload = origReload;
        window.State.save = origSave;
        if (desc) Object.defineProperty(window.navigator, "serviceWorker", desc);
        else { try { delete window.navigator.serviceWorker; } catch (e) {} }
        const notice = doc.getElementById("updateNotice");
        notice.hidden = true;
        doc.getElementById("updateReload").disabled = false;
        doc.getElementById("updateReload").textContent = "Reload";
      }
    });
  } finally {
    C.ensureConfig = orig.ensureConfig; C.connect = orig.connect; C.save = orig.save; C.load = orig.load;
    C.configured = orig.configured; C.remoteNewer = false;
    U.reload = orig.reload; window.confirm = () => false;
    if (hadCap) window.Capacitor = origCap; else { try { delete window.Capacitor; } catch (e) {} }
  }
  driveFrames(5);
}

runAsyncChecks().then(function () {
  console.log("\n== CHECKS ==");
  checks.forEach((c) => console.log("  " + c));
  console.log("\n== ERRORS (" + errors.length + ") ==");
  errors.forEach((e) => console.log("  " + e.split("\n")[0]));
  const cp = checks.filter((c) => c.startsWith("✓")).length;
  console.log("\nSMOKE: " + cp + "/" + checks.length + " checks passed, " + errors.length + " errors\n");
  process.exit(errors.length || cp < checks.length ? 1 : 0);
});