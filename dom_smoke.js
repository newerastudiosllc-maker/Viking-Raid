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
const files = ["js/config.js", "js/data.js", "js/state.js", "js/systems.js", "js/render.js", "js/audio.js", "js/notify.js", "js/cloud.js", "js/ui.js", "js/back.js", "js/update.js", "js/main.js"];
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
  if ((G().state.units.berserker || 0) < 1) throw new Error("berserker not hired");
});

check("unit count shown after hire", () => {
  window.UI.refreshForge();
  const cnt = doc.querySelector('#unitList .unit[data-unit="berserker"] [data-count]');
  if (!cnt || cnt.textContent.indexOf("×") < 0 || cnt.textContent === "×0") throw new Error("count not updated: " + (cnt && cnt.textContent));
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

check("reminder plan lays out recurring daily + storm slots", () => {
  const t = Date.UTC(2026, 11, 27, 12, 0, 0); // Sunday
  const plan = window.Notify._plan(t);
  if (plan.length !== 22) throw new Error("plan size " + plan.length);
  const daily = plan.filter((p) => p.kind === "daily");
  const storm = plan.filter((p) => p.kind === "storm");
  if (daily.length !== 14 || storm.length !== 8) throw new Error("daily=" + daily.length + " storm=" + storm.length);
  if (daily[0].at.getTime() !== Date.UTC(2026, 11, 28, 0, 1, 0)) throw new Error("first daily time wrong: " + daily[0].at.toISOString());
  if (daily[13].at.getTime() !== daily[0].at.getTime() + 13 * 86400000) throw new Error("daily spacing wrong");
  if (storm[0].at.getTime() !== Date.UTC(2027, 0, 1, 0, 5, 0)) throw new Error("first storm time wrong: " + storm[0].at.toISOString());
  if (storm[7].at.getTime() !== storm[0].at.getTime() + 49 * 86400000) throw new Error("storm spacing wrong");
  if (new Set(plan.map((p) => p.id)).size !== 22) throw new Error("reminder ids are not unique");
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
  const day0 = Date.UTC(2026, 11, 21, 12);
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
    await acheck("native reminders schedule 14 daily + 8 storm slots and offline", async () => {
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
      if (daily.length !== 14 || storm.length !== 8) throw new Error("scheduled daily=" + daily.length + " storm=" + storm.length);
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
      if (scheduled.length !== 0 || !cancelled.includes(1100) || !cancelled.includes(1200) || !cancelled.includes(1003)) throw new Error("disable did not cancel all ids");
      delete window.Capacitor;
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