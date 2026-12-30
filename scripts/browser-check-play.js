/* scripts/browser-check-play.js
   Fake Google Play scenarios for scripts/browser-check.js.

   Loads the real game in a browser context with a fake Capacitor PlayBilling
   plugin, then checks the Odin's Shrine purchase flow and writes the 19 fake
   Play screenshots. Each scenario opens its own browser context so state from
   one scenario cannot affect another.

   Scenarios:
     - Play-ready Shrine, Restore Purchase, active Shrine, buy again, duplicate
       purchase before and after reload
     - purchase token and order ID fallbacks with repeats ignored
     - overlapping Restore taps, Buy while buying, and Buy/Restore overlap
     - purchase outcomes: missing ID, checkout start failure, purchase error,
       cancel, pending, and pending confirmation
     - pending purchase returned by Restore at launch
     - Restore Retry after a failed launch Restore
     - automatic Restore at launch, after background, and while active
     - Play price failure and Retry

   Helpers live in scripts/browser-check-helpers.js.
   New Era Studios LLC
*/
"use strict";

const {
  SHOTS,
  VIEWPORT,
  SHRINE_ACTIVE_MS,
  SHRINE_INFO_EXPR,
  saveExpression,
  createPageWatch,
  timerMinutes,
  checkShrineRules,
  nextPaint,
  enterGame,
  openShrine,
  scrollShrineOfferIntoView,
  scrollShrineToTop,
  takeScreenshot,
} = require("./browser-check-helpers");

const PLAY_PRICE = "$1.19"; // differs from the $0.99 Play Console price, so the check proves the Play price is shown
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PLAY_WATCHES = [];

// Fake Capacitor PlayBilling plugin for the Google Play browser check.
// It is installed with addInitScript so it exists before Shop.init().
// `price` must differ from the $0.99 Play Console price so the screen proves
// the price was loaded. `failPriceLoads` makes the first N getProduct calls
// fail with an error. `failRestores` makes the first N restore calls fail.
// `credits` lists unclaimed purchases and `pending` pending purchases waiting
// before boot. `buyFailures` makes the first N buy calls fail to start.
// `holdBuy` pauses purchase replies until releaseBuys(); `holdRestore` pauses restore replies
// until releaseRestores(). `emitPurchaseUpdate` sends a repeat update;
// `emitStatusUpdate` sends any purchase update. `calls` records every bridge
// call for assertions.
function fakePlayInit(config) {
  var cfg = config || {};
  var listeners = [];
  var state = {
    calls: [],
    price: cfg.price,
    credits: Array.isArray(cfg.credits) ? cfg.credits.slice() : [],
    pending: Array.isArray(cfg.pending) ? cfg.pending.slice() : [],
    failPriceLoads: cfg.failPriceLoads || 0,
    failRestores: cfg.failRestores || 0,
    buyFailures: cfg.buyFailures || 0,
    buySeq: 0,
    holdBuy: !!cfg.holdBuy,
    heldBuys: [],
    holdRestore: !!cfg.holdRestore,
    heldRestores: [],
  };
  function copyUpdate(ev) {
    var copy = { status: ev.status };
    if (ev.productId != null) copy.productId = ev.productId;
    if (ev.purchaseId != null) copy.purchaseId = ev.purchaseId;
    if (ev.purchaseToken != null) copy.purchaseToken = ev.purchaseToken;
    if (ev.orderId != null) copy.orderId = ev.orderId;
    if (ev.message != null) copy.message = ev.message;
    return copy;
  }
  function emitUpdate(ev, duplicate) {
    var copy = copyUpdate(ev);
    var call = { method: "purchaseUpdate", status: copy.status };
    if (copy.productId != null) call.productId = copy.productId;
    if (copy.purchaseId != null) call.purchaseId = copy.purchaseId;
    if (copy.purchaseToken != null) call.purchaseToken = copy.purchaseToken;
    if (copy.orderId != null) call.orderId = copy.orderId;
    if (copy.message != null) call.message = copy.message;
    if (duplicate) call.duplicate = true;
    state.calls.push(call);
    listeners.slice().forEach(function (cb) {
      try { cb(copyUpdate(copy)); } catch (e) {}
    });
  }
  function finishBuy(productId, purchaseId) {
    emitUpdate({ status: "purchased", productId: productId, purchaseId: purchaseId }, false);
  }
  state.releaseBuys = function () {
    var held = state.heldBuys.splice(0);
    held.forEach(function (release) { release(); });
  };
  state.discardBuys = function () { state.heldBuys.splice(0); };
  state.releaseRestores = function () {
    var held = state.heldRestores.splice(0);
    held.forEach(function (release) { release(); });
  };
  state.emitPurchaseUpdate = function (ev) { emitUpdate(ev, true); };
  state.emitStatusUpdate = function (ev) { emitUpdate(ev, false); };
  window.__fakePlay = state;
  window.Capacitor = {
    isNativePlatform: function () { return true; },
    Plugins: {
      PlayBilling: {
        addListener: function (event, cb) {
          if (event === "purchaseUpdate" && typeof cb === "function") listeners.push(cb);
          return Promise.resolve({ remove: function () {} });
        },
        getProduct: function (opts) {
          var productId = opts && opts.productId;
          var willFail = state.failPriceLoads > 0;
          if (willFail) state.failPriceLoads--;
          state.calls.push({ method: "getProduct", productId: productId, ok: !willFail });
          if (willFail) {
            return Promise.resolve({ ok: false, message: "Google Play is offline." });
          }
          if (productId !== "yields_x3") {
            return Promise.resolve({ ok: false, message: "This item is not for sale yet." });
          }
          return Promise.resolve({
            ok: true,
            productId: productId,
            title: "Odin's Favor — 24h ×3 Yields",
            description: "24 hours of ×3 gold, XP and runes",
            price: state.price,
            currency: "USD",
          });
        },
        buy: function (opts) {
          var productId = opts && opts.productId;
          state.buySeq = (state.buySeq || 0) + 1;
          var purchaseId = "play-purchase-" + state.buySeq;
          state.calls.push({ method: "buy", productId: productId, purchaseId: purchaseId });
          if (state.buyFailures > 0) {
            state.buyFailures--;
            return Promise.resolve({ ok: false, message: "Google Play rejected the request (store setup error)." });
          }
          if (state.holdBuy) {
            state.heldBuys.push(function () { finishBuy(productId, purchaseId); });
          } else {
            // Google Play finishes and consumes the purchase, then sends purchaseUpdate.
            setTimeout(function () { finishBuy(productId, purchaseId); }, 80);
          }
          return Promise.resolve({ ok: true, started: true });
        },
        restore: function (opts) {
          state.calls.push({ method: "restore", productId: opts && opts.productId });
          if (state.failRestores > 0) {
            state.failRestores--;
            return Promise.resolve({ ok: false, message: "Google Play is offline." });
          }
          var credits = state.credits.slice();
          var pending = state.pending.slice();
          state.credits = [];
          state.pending = [];
          var result = { ok: true, credits: credits, pending: pending };
          if (state.holdRestore) {
            return new Promise(function (resolve) { state.heldRestores.push(function () { resolve(result); }); });
          }
          return Promise.resolve(result);
        },
      },
    },
  };
}

// ---- Page helpers for the fake Play contexts -------------------------

async function newFakePlayPage(browser, targetUrl, playConfig, saveCfg) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    isMobile: true,
  });
  const page = await context.newPage();
  PLAY_WATCHES.push(createPageWatch(page, "play"));
  await page.addInitScript(fakePlayInit, playConfig);
  await page.goto(targetUrl);
  await page.evaluate(saveExpression(saveCfg));
  await page.reload();
  await enterGame(page);
  return { context, page };
}

// Simulate the app moving to the background and returning. The game listens
// for visibilitychange and reads document.hidden.
async function setPageHidden(page, hidden) {
  await page.evaluate((value) => {
    if (!window.__fakeVisibilityPatched) {
      window.__fakeHidden = false;
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: function () { return !!window.__fakeHidden; },
      });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: function () { return window.__fakeHidden ? "hidden" : "visible"; },
      });
      window.__fakeVisibilityPatched = true;
    }
    window.__fakeHidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
}

async function waitForPlayPrice(page, price) {
  await page.waitForFunction(
    (expected) => {
      const buy = document.getElementById("shopBuy");
      return !!(window.Shop && Shop.priceLabel() === expected && buy && !buy.disabled &&
        (buy.textContent || "").indexOf(expected) >= 0);
    },
    price,
    { timeout: 5000 }
  );
}

async function waitForPlayPriceLabel(page, price) {
  await page.waitForFunction(
    (expected) => !!(window.Shop && Shop.priceLabel() === expected),
    price,
    { timeout: 5000 }
  );
  await nextPaint(page);
}

async function fakePlayCalls(page) {
  return page.evaluate(() => (window.__fakePlay && Array.isArray(window.__fakePlay.calls))
    ? window.__fakePlay.calls.slice()
    : []);
}

async function openShrineOffer(page, price) {
  await openShrine(page);
  await waitForPlayPrice(page, price);
  await scrollShrineOfferIntoView(page);
  await nextPaint(page);
}

async function waitForShrineIdle(page, expectActive) {
  await page.waitForFunction(
    (shouldBeActive) => {
      if (!window.Shop) return false;
      const active = Shop.active();
      if (shouldBeActive != null && active !== shouldBeActive) return false;
      const restore = document.getElementById("shopRestore");
      const buy = document.getElementById("shopBuy");
      if (!restore || !buy || restore.disabled || restore.textContent.trim() !== "Restore Purchase") return false;
      const buyText = buy.textContent.trim();
      if (active) return !buy.disabled && buyText.indexOf("Add another 24h — ") === 0;
      return !buy.disabled && buyText.indexOf("Start 24h ×3 Blessing — ") === 0;
    },
    expectActive == null ? null : !!expectActive,
    { timeout: 5000 }
  );
  await nextPaint(page);
}

async function playSnapshot(page) {
  return page.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    active: Shop.active(),
    savedIds: ((G.state.purchases && G.state.purchases.yieldsX3Redeemed) || []).slice(),
    credits: window.__fakePlay.credits.slice(),
    calls: window.__fakePlay.calls.slice(),
    now: Date.now(),
  }));
}

function fakeCallCount(snapshot, method) {
  return snapshot.calls.filter((call) => call.method === method).length;
}

async function emitStatus(page, update, duplicate) {
  await page.evaluate(({ ev, isDuplicate }) => {
    if (isDuplicate) window.__fakePlay.emitPurchaseUpdate(ev);
    else window.__fakePlay.emitStatusUpdate(ev);
  }, { ev: update, isDuplicate: !!duplicate });
  await nextPaint(page);
  return playSnapshot(page);
}

function assertDuplicateIgnored(before, after, where) {
  if (after.until !== before.until) {
    throw new Error(where + " duplicate added time: " + before.until + " -> " + after.until + " calls " + JSON.stringify(after.calls));
  }
  if (after.active !== true) throw new Error(where + " duplicate dropped the active blessing");
  if (fakeCallCount(after, "buy") !== fakeCallCount(before, "buy")) {
    throw new Error(where + " duplicate started another buy: " + JSON.stringify(after.calls));
  }
  if (fakeCallCount(after, "purchaseUpdate") !== fakeCallCount(before, "purchaseUpdate") + 1) {
    throw new Error(where + " fake Play duplicate update was not sent once: " + JSON.stringify(after.calls));
  }
  if (after.calls.filter((call) => call.duplicate).length !== before.calls.filter((call) => call.duplicate).length + 1) {
    throw new Error(where + " duplicate update was not marked as a repeat: " + JSON.stringify(after.calls));
  }
  if (after.calls.some((call) => call.productId && call.productId !== "yields_x3")) {
    throw new Error(where + " duplicate used an unexpected product id: " + JSON.stringify(after.calls));
  }
}

// Read the automatic Restore result from memory, the HUD, the saved slot, and
// the fake Play bridge calls.
async function autoRestoreState(page) {
  return page.evaluate(() => {
    let savedUntil = -1;
    try {
      const saved = JSON.parse(localStorage.getItem(State.KEYS.KEY) || "null");
      savedUntil = saved && saved.purchases ? Number(saved.purchases.yieldsX3Until) || 0 : 0;
    } catch (e) { savedUntil = -1; }
    return {
      active: Shop.active(),
      until: G.state.purchases.yieldsX3Until,
      savedUntil: savedUntil,
      now: Date.now(),
      status: Shop.status(),
      hidden: document.hidden,
      visibilityState: document.visibilityState,
      badgeHidden: document.getElementById("yieldBoostBadge").hidden,
      badgeText: document.getElementById("yieldBoostBadge").textContent.trim(),
      modalOpen: document.getElementById("modalShop").classList.contains("show"),
      credits: window.__fakePlay.credits.slice(),
      calls: window.__fakePlay.calls.slice(),
    };
  });
}

function assertAutoRestoreState(state, opts) {
  const errors = [];
  if (state.hidden !== false || state.visibilityState !== "visible") {
    errors.push("page is not visible (hidden " + state.hidden + ", state " + JSON.stringify(state.visibilityState) + ")");
  }
  if (state.active !== true || state.status !== "active") {
    errors.push("blessing is not active (status " + JSON.stringify(state.status) + ")");
  }
  if (state.badgeHidden || state.badgeText !== "×3") {
    errors.push("HUD ×3 badge is missing (hidden " + state.badgeHidden + ", text " + JSON.stringify(state.badgeText) + ")");
  }
  if (state.modalOpen !== !!opts.modalOpen) {
    errors.push("Shrine open is " + state.modalOpen + ", expected " + !!opts.modalOpen);
  }
  if (state.credits.length !== 0) {
    errors.push("credit was not consumed: " + JSON.stringify(state.credits));
  }
  if (state.until !== state.savedUntil) {
    errors.push("saved boost end time " + state.savedUntil + " does not match memory " + state.until);
  }
  const restores = state.calls.filter((call) => call.method === "restore");
  if (restores.length !== opts.restoreCount || restores.some((call) => call.productId !== "yields_x3")) {
    errors.push("restore calls are " + JSON.stringify(restores) + ", expected " + opts.restoreCount + " for yields_x3");
  }
  if (state.calls.some((call) => call.method === "buy")) {
    errors.push("a purchase started: " + JSON.stringify(state.calls.filter((call) => call.method === "buy")));
  }
  if (state.calls.some((call) => call.productId && call.productId !== "yields_x3")) {
    errors.push("unexpected product id in " + JSON.stringify(state.calls));
  }
  if (opts.check) {
    const problem = opts.check(state);
    if (problem) errors.push(problem);
  }
  if (errors.length) {
    throw new Error("automatic Restore " + opts.where + " check failed: " + errors.join("; ") +
      ". Got: " + JSON.stringify(state).slice(0, 800));
  }
  return restores;
}

// ---- Odin's Shrine Play page assertions ------------------------------

function assertShrinePlay(info, opts) {
  const errors = [];
  const price = opts.price;
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.title !== "⚡ Odin's Shrine") errors.push("title is " + JSON.stringify(info.title));
  if (info.restoreHidden || !info.restoreVisible) errors.push("Restore Purchase is hidden on the Play build");
  if (info.restoreText !== "Restore Purchase") errors.push("restore button says " + JSON.stringify(info.restoreText));
  if (info.restoreDisabled) errors.push("Restore Purchase is disabled on the Play build");
  if (!info.retryHidden || info.retryVisible) errors.push("Retry is visible while the Play price is loaded");
  if (opts.active) {
    if (info.badge !== "Blessing active") errors.push("badge is " + JSON.stringify(info.badge) + ", expected \"Blessing active\"");
    if (!info.badgeOn) errors.push("active badge lacks the active style");
    if (!/^\d+h \d{2}m left$/.test(info.timer)) errors.push("active timer format is " + JSON.stringify(info.timer));
    if (!(info.remainingMs > 0)) errors.push("active blessing has no time left: " + info.remainingMs);
    const expectedStatus = "Active — gold, XP and runes are ×3 for " + info.timer.replace(/ left$/, "") + " more.";
    if (info.status !== expectedStatus) errors.push("active status is " + JSON.stringify(info.status) + ", expected " + JSON.stringify(expectedStatus));
    if (!info.statusOk) errors.push("active status lacks the active style");
    if (info.buyText !== "Add another 24h — " + price) {
      errors.push("active buy button says " + JSON.stringify(info.buyText) + ", expected " + JSON.stringify("Add another 24h — " + price));
    }
    if (info.buyDisabled) errors.push("Play buy button is disabled while active");
    if (!info.heroActive) errors.push("active hero lacks the active style");
    if (!info.statusActive) errors.push("active status card lacks the active style");
    if (!info.shopOwned) errors.push("HUD shrine button lacks the active style");
    if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 active") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
    if (info.hudHidden || info.hudText !== "×3") errors.push("HUD ×3 badge is missing while active");
  } else {
    if (info.badge !== "Shrine ready") errors.push("badge is " + JSON.stringify(info.badge) + ", expected \"Shrine ready\"");
    if (info.badgeOn) errors.push("ready badge has the active style");
    if (info.timer !== "24 hours per offering") errors.push("timer is " + JSON.stringify(info.timer) + ", expected \"24 hours per offering\"");
    const expectedStatus = "24 hours of ×3 gold, XP and runes for " + price + ". One-time purchase; buy again while active to add 24 more hours.";
    if (info.status !== expectedStatus) errors.push("ready status is " + JSON.stringify(info.status) + ", expected " + JSON.stringify(expectedStatus));
    if (info.statusOk) errors.push("ready status has the active style");
    if (info.buyText !== "Start 24h ×3 Blessing — " + price) {
      errors.push("ready buy button says " + JSON.stringify(info.buyText) + ", expected " + JSON.stringify("Start 24h ×3 Blessing — " + price));
    }
    if (info.buyDisabled) errors.push("Play buy button is disabled in the ready state");
    if (info.heroActive || info.statusActive) errors.push("ready page uses active styling");
    if (info.shopOwned) errors.push("HUD shrine button has the active style before purchase");
    if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 yields") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
    if (!info.hudHidden) errors.push("HUD ×3 badge is visible before purchase");
  }
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine Play " + (opts.active ? "active" : "ready") + " check failed: " +
      errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 700));
  }
}

function assertShrinePlayRestoreScreen(info, price) {
  const errors = [];
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.restoreHidden || !info.restoreVisible) errors.push("Restore Purchase is hidden on the Play build");
  if (!info.restoreFullyVisible) errors.push("Restore Purchase is not fully visible after scrolling to the offer");
  if (info.restoreText !== "Restore Purchase") errors.push("restore button says " + JSON.stringify(info.restoreText));
  if (info.restoreDisabled) errors.push("Restore Purchase is disabled on the Play build");
  if (info.buyDisabled || info.buyText !== "Start 24h ×3 Blessing — " + price) {
    errors.push("buy button is " + JSON.stringify(info.buyText) + " (disabled " + info.buyDisabled + "), expected an enabled button at " + price);
  }
  if (errors.length) {
    throw new Error("Odin's Shrine Play Restore check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 500));
  }
}

function assertShrinePlayPriceError(info) {
  const errors = [];
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.title !== "⚡ Odin's Shrine") errors.push("title is " + JSON.stringify(info.title));
  if (info.badge !== "Shrine ready") errors.push("badge is " + JSON.stringify(info.badge) + ", expected \"Shrine ready\"");
  if (info.badgeOn) errors.push("price error badge has the active style");
  if (info.timer !== "24 hours per offering") errors.push("timer is " + JSON.stringify(info.timer) + ", expected \"24 hours per offering\"");
  if (info.priceLabel !== "") errors.push("loaded price is " + JSON.stringify(info.priceLabel) + ", expected no price");
  const expectedStatus = "Could not load the Google Play price: Google Play is offline. Tap Retry to try again.";
  if (info.status !== expectedStatus) errors.push("price error status is " + JSON.stringify(info.status) + ", expected " + JSON.stringify(expectedStatus));
  if (info.statusOk) errors.push("price error status has the active style");
  if (info.buyText !== "Price unavailable") errors.push("buy button says " + JSON.stringify(info.buyText) + ", expected \"Price unavailable\"");
  if (!info.buyDisabled) errors.push("buy button is not disabled when the Play price failed to load");
  if (info.retryHidden || !info.retryVisible) errors.push("Retry is not visible after a failed Play price load");
  if (!info.retryFullyVisible) errors.push("Retry is not fully visible without scrolling after a failed Play price load");
  if (info.retryText !== "Retry") errors.push("Retry button says " + JSON.stringify(info.retryText));
  if (info.retryDisabled) errors.push("Retry button is disabled");
  if (info.restoreHidden || !info.restoreVisible) errors.push("Restore Purchase is hidden after a failed Play price load");
  if (info.restoreDisabled) errors.push("Restore Purchase is disabled after a failed Play price load");
  if (/0\.99/.test([info.buyText, info.status, info.priceLabel, info.timer, info.badge].join(" "))) {
    errors.push("fallback $0.99 price is visible after a failed Play price load");
  }
  if (info.heroActive || info.statusActive) errors.push("price error page uses active styling");
  if (info.shopOwned) errors.push("HUD shrine button has the active style before purchase");
  if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 yields") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
  if (!info.hudHidden) errors.push("HUD ×3 badge is visible before purchase");
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine Play price error check failed: " + errors.join("; ") +
      ". Got: " + JSON.stringify(info).slice(0, 800));
  }
}

// ---- Scenarios ---------------------------------------------------------

async function runPlayReadyAndRestoreChecks(browser, targetUrl) {
  // Odin's Shrine on a fake Google Play build, in its own browser context so
  // the fake native bridge cannot affect any web check.
  const playSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE }, {
    fresh: true,
    region: 0,
    villageIndex: 0,
    offlineGoal: "gold",
    awayMs: 0,
  });
  const playPage = playSetup.page;
  await openShrine(playPage);
  await waitForPlayPrice(playPage, PLAY_PRICE);
  assertShrinePlay(await playPage.evaluate(SHRINE_INFO_EXPR), { active: false, price: PLAY_PRICE });
  const readyCalls = await fakePlayCalls(playPage);
  if (!readyCalls.some((call) => call.method === "getProduct" && call.productId === "yields_x3")) {
    throw new Error("fake Play getProduct was not called for yields_x3: " + JSON.stringify(readyCalls));
  }
  if (readyCalls.some((call) => call.productId && call.productId !== "yields_x3")) {
    throw new Error("fake Play was called with an unexpected product id: " + JSON.stringify(readyCalls));
  }
  await playPage.waitForTimeout(300);
  await takeScreenshot(playPage, SHOTS.shrine.playReady);
  console.log("PASS Odin's Shrine Play ready (buy enabled at Play price " + PLAY_PRICE + ", Restore visible, rules) -> " + SHOTS.shrine.playReady);

  await scrollShrineOfferIntoView(playPage);
  await playPage.waitForTimeout(150);
  assertShrinePlayRestoreScreen(await playPage.evaluate(SHRINE_INFO_EXPR), PLAY_PRICE);
  await takeScreenshot(playPage, SHOTS.shrine.playRestore);
  console.log("PASS Odin's Shrine Play Restore option (fully visible with the buy button) -> " + SHOTS.shrine.playRestore);

  const restoreBefore = await playPage.evaluate(() => ({
    count: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
    at: Date.now(),
  }));
  await playPage.evaluate(() => { window.__fakePlay.credits = ["yields_x3"]; });
  await playPage.click("#shopRestore");
  await playPage.waitForFunction(
    (count) => window.__fakePlay && window.__fakePlay.calls.filter((call) => call.method === "restore").length > count,
    restoreBefore.count,
    { timeout: 4000 }
  );
  await playPage.waitForFunction(
    () => {
      const badge = document.getElementById("shrineBadge");
      const buy = document.getElementById("shopBuy");
      const status = document.getElementById("shopStatus");
      return !!(window.Shop && Shop.active() && badge && badge.textContent === "Blessing active" &&
        buy && !buy.disabled && (buy.textContent || "").indexOf("Add another 24h") >= 0 &&
        status && (status.textContent || "").indexOf("Active") === 0);
    },
    null,
    { timeout: 4000 }
  );
  const restored = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(restored, { active: true, price: PLAY_PRICE });
  const restoredMin = timerMinutes(restored.timer);
  if (!(restored.remainingMs >= 23 * 3600 * 1000 && restored.remainingMs <= 24 * 3600 * 1000)) {
    throw new Error("restored blessing time is " + restored.remainingMs + "ms, expected about 24h");
  }
  if (!(restoredMin >= 23 * 60 + 30 && restoredMin <= 24 * 60)) {
    throw new Error("restored timer text is " + JSON.stringify(restored.timer) + ", expected about 24h left");
  }
  const restoreAfter = await playPage.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    now: Date.now(),
    credits: window.__fakePlay.credits.slice(),
    calls: window.__fakePlay.calls.slice(),
  }));
  const restoreCalls = restoreAfter.calls.filter((call) => call.method === "restore");
  if (!restoreCalls.length || restoreCalls.some((call) => call.productId !== "yields_x3")) {
    throw new Error("fake Play restore was not called for yields_x3: " + JSON.stringify(restoreAfter.calls));
  }
  if (restoreAfter.credits.length !== 0) {
    throw new Error("fake Play restore credit was not consumed: " + JSON.stringify(restoreAfter.credits));
  }
  const restoredMs = restoreAfter.until - restoreBefore.at;
  if (restoredMs < 24 * 3600 * 1000 || restoredMs > 24 * 3600 * 1000 + (restoreAfter.now - restoreBefore.at)) {
    throw new Error("restore added " + restoredMs + "ms from the click, expected 24h");
  }
  await scrollShrineToTop(playPage);
  await playPage.waitForTimeout(250);
  await takeScreenshot(playPage, SHOTS.shrine.playRestored);
  console.log("PASS Odin's Shrine Play Restore restores 24h and activates the blessing (" + restored.timer + ") -> " + SHOTS.shrine.playRestored);

  await playPage.evaluate(saveExpression({
    fresh: true,
    region: 0,
    villageIndex: 0,
    offlineGoal: "gold",
    awayMs: 0,
    activeMs: SHRINE_ACTIVE_MS,
  }));
  await playPage.reload();
  await enterGame(playPage);
  await openShrine(playPage);
  await waitForPlayPrice(playPage, PLAY_PRICE);
  const playActiveInfo = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(playActiveInfo, { active: true, price: PLAY_PRICE });
  await playPage.waitForTimeout(300);
  await takeScreenshot(playPage, SHOTS.shrine.playActive);
  console.log("PASS Odin's Shrine Play active (Add another 24h at " + PLAY_PRICE + ", " + playActiveInfo.timer + ") -> " + SHOTS.shrine.playActive);

  const beforeBuy = await playPage.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    timer: document.getElementById("shrineLeft").textContent.trim(),
    calls: window.__fakePlay.calls.slice(),
  }));
  if (beforeBuy.calls.some((call) => call.method === "buy")) {
    throw new Error("fake Play buy was called before clicking the button: " + JSON.stringify(beforeBuy.calls));
  }
  await playPage.click("#shopBuy");
  await playPage.waitForFunction(
    (oldUntil) => !!(window.G && G.state.purchases && G.state.purchases.yieldsX3Until === oldUntil + 24 * 3600 * 1000),
    beforeBuy.until,
    { timeout: 5000 }
  );
  await nextPaint(playPage);
  const playExtendedInfo = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(playExtendedInfo, { active: true, price: PLAY_PRICE });
  const afterBuy = await playPage.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    calls: window.__fakePlay.calls.slice(),
  }));
  const addedMs = afterBuy.until - beforeBuy.until;
  if (addedMs !== 24 * 3600 * 1000) {
    throw new Error("buying again added " + addedMs + "ms, expected 24h");
  }
  const beforeMin = timerMinutes(beforeBuy.timer);
  const afterMin = timerMinutes(playExtendedInfo.timer);
  if (!Number.isFinite(beforeMin) || !Number.isFinite(afterMin)) {
    throw new Error("active timer text has an unexpected format: " + JSON.stringify(beforeBuy.timer) + " -> " + JSON.stringify(playExtendedInfo.timer));
  }
  const displayDelta = afterMin - beforeMin;
  if (displayDelta < 24 * 60 - 5 || displayDelta > 24 * 60 + 1) {
    throw new Error("timer display did not extend by about 24h: " + JSON.stringify(beforeBuy.timer) + " -> " +
      JSON.stringify(playExtendedInfo.timer) + " (" + displayDelta + "m)");
  }
  const buyCalls = afterBuy.calls.filter((call) => call.method === "buy");
  if (buyCalls.length !== 1 || buyCalls[0].productId !== "yields_x3") {
    throw new Error("fake Play buy was not called once for yields_x3: " + JSON.stringify(buyCalls));
  }
  if (!afterBuy.calls.some((call) => call.method === "purchaseUpdate" && call.status === "purchased" && call.productId === "yields_x3")) {
    throw new Error("fake Play purchaseUpdate was not sent for yields_x3: " + JSON.stringify(afterBuy.calls));
  }
  await playPage.waitForTimeout(150);
  await takeScreenshot(playPage, SHOTS.shrine.playExtended);
  console.log("PASS Odin's Shrine Play active purchase extends the blessing by 24h (" + playActiveInfo.timer + " -> " + playExtendedInfo.timer + ") -> " + SHOTS.shrine.playExtended);

  const originalPurchased = afterBuy.calls.filter((call) => call.method === "purchaseUpdate" && call.status === "purchased");
  if (originalPurchased.length !== 1 || !originalPurchased[0].purchaseId) {
    throw new Error("fake Play purchaseUpdate did not include one purchase ID: " + JSON.stringify(afterBuy.calls));
  }
  const duplicateId = originalPurchased[0].purchaseId;
  const duplicateBefore = await playSnapshot(playPage);
  const duplicateAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", purchaseId: duplicateId }, true);
  assertDuplicateIgnored(duplicateBefore, duplicateAfter, "before reload");
  const duplicateInfo = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(duplicateInfo, { active: true, price: PLAY_PRICE });
  await takeScreenshot(playPage, SHOTS.shrine.playDuplicate);
  console.log("PASS Odin's Shrine Play duplicate purchase ignored (purchase ID " + duplicateId + " added no time: " + duplicateInfo.timer + ") -> " + SHOTS.shrine.playDuplicate);

  // Reload with the saved purchase IDs, then send the same purchased update again.
  await playPage.reload();
  await enterGame(playPage);
  await waitForPlayPrice(playPage, PLAY_PRICE);
  const reloadBefore = await playSnapshot(playPage);
  if (reloadBefore.savedIds.indexOf(duplicateId) < 0) {
    throw new Error("saved save lacks the granted purchase ID " + duplicateId + ": " + JSON.stringify(reloadBefore.savedIds));
  }
  const reloadAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", purchaseId: duplicateId }, true);
  assertDuplicateIgnored(reloadBefore, reloadAfter, "after reload");
  await openShrine(playPage);
  await waitForPlayPrice(playPage, PLAY_PRICE);
  const reloadDuplicateInfo = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(reloadDuplicateInfo, { active: true, price: PLAY_PRICE });
  console.log("PASS Odin's Shrine Play duplicate purchase ignored after reload (saved purchase ID " + duplicateId + " added no time: " + reloadDuplicateInfo.timer + ")");
  await playSetup.context.close();
}

async function runPurchaseIdFallbackChecks(browser, targetUrl) {
  // A purchase token or order ID works as the purchase ID, and repeats are ignored.
  const fallbackSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE }, {
    fresh: true,
    region: 0,
    villageIndex: 0,
    offlineGoal: "gold",
    awayMs: 0,
    activeMs: SHRINE_ACTIVE_MS,
  });
  const playPage = fallbackSetup.page;
  await openShrineOffer(playPage, PLAY_PRICE);
  const tokenBefore = await playSnapshot(playPage);
  const tokenAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", purchaseToken: "play-token-1" }, false);
  if (tokenAfter.until !== tokenBefore.until + DAY_MS || tokenAfter.savedIds.indexOf("play-token-1") < 0) {
    throw new Error("purchaseToken purchase added " + (tokenAfter.until - tokenBefore.until) + "ms or was not saved: " + JSON.stringify(tokenAfter));
  }
  const tokenDupAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", purchaseToken: "play-token-1" }, true);
  assertDuplicateIgnored(tokenAfter, tokenDupAfter, "purchaseToken");
  const orderBefore = await playSnapshot(playPage);
  const orderAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", orderId: "GPA.ORDER-42" }, false);
  if (orderAfter.until !== orderBefore.until + DAY_MS || orderAfter.savedIds.indexOf("GPA.ORDER-42") < 0) {
    throw new Error("orderId purchase added " + (orderAfter.until - orderBefore.until) + "ms or was not saved: " + JSON.stringify(orderAfter));
  }
  const orderDupAfter = await emitStatus(playPage, { status: "purchased", productId: "yields_x3", orderId: "GPA.ORDER-42" }, true);
  assertDuplicateIgnored(orderAfter, orderDupAfter, "orderId");
  const fallbackInfo = await playPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(fallbackInfo, { active: true, price: PLAY_PRICE });
  console.log("PASS Odin's Shrine Play purchase ID fallbacks (purchaseToken and orderId each grant 24h once; repeats ignored)");
  await fallbackSetup.context.close();
}

async function runRestoreTapOverlapChecks(browser, targetUrl) {
  // Overlapping Restore taps: while a fake Play restore is held open, a
  // second tap and a second call cannot start another restore or add time.
  const restoreTapSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE }, {
    fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0,
  });
  const restoreTapPage = restoreTapSetup.page;
  await openShrineOffer(restoreTapPage, PLAY_PRICE);
  const restoreTapBefore = await restoreTapPage.evaluate(() => ({
    restoreCount: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
    now: Date.now(),
  }));
  await restoreTapPage.evaluate(() => {
    window.__fakePlay.holdRestore = true;
    window.__fakePlay.credits = ["yields_x3"];
  });
  await restoreTapPage.click("#shopRestore");
  await restoreTapPage.waitForFunction(
    (count) => {
      const btn = document.getElementById("shopRestore");
      return !!(window.__fakePlay && window.__fakePlay.calls.filter((call) => call.method === "restore").length === count + 1 &&
        window.__fakePlay.heldRestores.length === 1 && btn && btn.disabled && btn.textContent.trim() === "Checking Google Play…");
    },
    restoreTapBefore.restoreCount,
    { timeout: 3000 }
  );
  const restoreBusyInfo = await restoreTapPage.evaluate(SHRINE_INFO_EXPR);
  if (!restoreBusyInfo.visible || restoreBusyInfo.status !== "Checking Google Play…") {
    throw new Error("Restore busy status is " + JSON.stringify(restoreBusyInfo.status));
  }
  if (restoreBusyInfo.buyText !== "Checking Google Play…" || !restoreBusyInfo.buyDisabled) {
    throw new Error("buy button while Restore is busy is " + JSON.stringify(restoreBusyInfo.buyText) + " (disabled " + restoreBusyInfo.buyDisabled + ")");
  }
  if (restoreBusyInfo.restoreText !== "Checking Google Play…" || !restoreBusyInfo.restoreDisabled) {
    throw new Error("Restore button while busy is " + JSON.stringify(restoreBusyInfo.restoreText) + " (disabled " + restoreBusyInfo.restoreDisabled + ")");
  }
  await takeScreenshot(restoreTapPage, SHOTS.shrine.playRestoreBusy);
  console.log("PASS Odin's Shrine Play Restore busy (Restore disabled with Checking Google Play… while one restore runs) -> " + SHOTS.shrine.playRestoreBusy);

  const overlap = await restoreTapPage.evaluate(async () => {
    const before = window.__fakePlay.calls.filter((call) => call.method === "restore").length;
    const btn = document.getElementById("shopRestore");
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    btn.click();
    const firstBlocked = await window.Shop.restore();
    const secondBlocked = await window.Shop.restore();
    return {
      before: before,
      after: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
      held: window.__fakePlay.heldRestores.length,
      firstBlocked: firstBlocked,
      secondBlocked: secondBlocked,
      disabled: btn.disabled,
      text: btn.textContent.trim(),
    };
  });
  if (overlap.after !== overlap.before || overlap.held !== 1) {
    throw new Error("overlapping Restore taps started another restore: " + JSON.stringify(overlap));
  }
  if (!overlap.firstBlocked || overlap.firstBlocked.ok !== false || overlap.firstBlocked.reason !== "busy" ||
    !overlap.secondBlocked || overlap.secondBlocked.ok !== false || overlap.secondBlocked.reason !== "busy") {
    throw new Error("overlapping Restore taps were not blocked as busy: " + JSON.stringify(overlap));
  }
  if (!overlap.disabled || overlap.text !== "Checking Google Play…") {
    throw new Error("Restore button changed during overlapping taps: disabled " + overlap.disabled + ", text " + JSON.stringify(overlap.text));
  }
  if (await restoreTapPage.evaluate(() => Shop.active() && G.state.purchases.yieldsX3Until !== 0)) {
    throw new Error("overlapping Restore taps granted time before Google Play answered");
  }
  await restoreTapPage.evaluate(() => window.__fakePlay.releaseRestores());
  await waitForShrineIdle(restoreTapPage, true);
  const restoreOnceInfo = await restoreTapPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(restoreOnceInfo, { active: true, price: PLAY_PRICE });
  if (restoreOnceInfo.restoreDisabled) throw new Error("Restore button stayed disabled after restore completed");
  const restoreOnceAfter = await restoreTapPage.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    now: Date.now(),
    credits: window.__fakePlay.credits.slice(),
    calls: window.__fakePlay.calls.slice(),
  }));
  const restoreOnceMs = restoreOnceAfter.until - restoreTapBefore.now;
  if (restoreOnceMs < HOUR_MS * 24 || restoreOnceMs > HOUR_MS * 24 + (restoreOnceAfter.now - restoreTapBefore.now)) {
    throw new Error("Restore after blocked taps added " + restoreOnceMs + "ms from before tap, expected 24h plus elapsed");
  }
  const restoreOnceCalls = restoreOnceAfter.calls.filter((call) => call.method === "restore");
  if (restoreOnceCalls.length !== restoreTapBefore.restoreCount + 1 || restoreOnceCalls.some((call) => call.productId !== "yields_x3")) {
    throw new Error("overlapping Restore taps made the wrong number of restore calls: " + JSON.stringify(restoreOnceAfter.calls));
  }
  if (restoreOnceAfter.calls.some((call) => call.method === "buy")) {
    throw new Error("blocked Restore taps started a purchase: " + JSON.stringify(restoreOnceAfter.calls));
  }
  if (restoreOnceAfter.credits.length !== 0) {
    throw new Error("Restore after blocked taps did not consume the credit: " + JSON.stringify(restoreOnceAfter.credits));
  }
  await nextPaint(restoreTapPage);
  await takeScreenshot(restoreTapPage, SHOTS.shrine.playRestoreBlocked);
  console.log("PASS Odin's Shrine Play Restore taps blocked (one restore call and one 24h grant: " + restoreOnceInfo.timer + ") -> " + SHOTS.shrine.playRestoreBlocked);
  await restoreTapSetup.context.close();
}

async function runPurchaseOutcomeChecks(browser, targetUrl) {
  // Fake Play purchase outcomes: a purchased update without an ID is refused;
  // a failed purchase keeps the blessing off and can be retried; cancel
  // returns to ready; a pending purchase confirms later with one grant.
  const outcomeSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE, buyFailures: 1 }, {
    fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0,
  });
  const outcomePage = outcomeSetup.page;
  await openShrineOffer(outcomePage, PLAY_PRICE);
  const noIdBefore = await playSnapshot(outcomePage);
  const noIdAfter = await emitStatus(outcomePage, { status: "purchased", productId: "yields_x3" }, false);
  if (noIdAfter.until !== 0 || noIdAfter.active !== false || fakeCallCount(noIdAfter, "buy") !== fakeCallCount(noIdBefore, "buy")) {
    throw new Error("purchased update without a purchase ID granted time: " + JSON.stringify(noIdAfter));
  }
  if (noIdAfter.savedIds.length !== 0) throw new Error("purchased update without an ID saved an ID: " + JSON.stringify(noIdAfter.savedIds));
  const noIdInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  if (noIdInfo.status !== "Google Play could not complete this: Google Play did not return a purchase ID.") {
    throw new Error("no-ID purchase status is " + JSON.stringify(noIdInfo.status));
  }
  if (noIdInfo.buyDisabled || noIdInfo.buyText !== "Start 24h ×3 Blessing — " + PLAY_PRICE) {
    throw new Error("buy button after no-ID purchase is " + JSON.stringify(noIdInfo.buyText) + " (disabled " + noIdInfo.buyDisabled + ")");
  }
  if (noIdInfo.hudHidden !== true) throw new Error("HUD ×3 badge is visible after no-ID purchase");
  console.log("PASS Odin's Shrine Play purchase without ID is refused (no time granted, buy can be retried)");

  const failStartBefore = await playSnapshot(outcomePage);
  await outcomePage.click("#shopBuy");
  await outcomePage.waitForFunction(
    (count) => {
      return !!(window.Shop && window.__fakePlay.calls.filter((call) => call.method === "buy").length === count + 1 &&
        Shop.status() === "error" && Shop.message() === "Google Play rejected the request (store setup error).");
    },
    fakeCallCount(failStartBefore, "buy"),
    { timeout: 3000 }
  );
  await nextPaint(outcomePage);
  const failStartInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  if (failStartInfo.status !== "Google Play could not complete this: Google Play rejected the request (store setup error).") {
    throw new Error("checkout start error status is " + JSON.stringify(failStartInfo.status));
  }
  if (failStartInfo.buyDisabled || failStartInfo.buyText !== "Start 24h ×3 Blessing — " + PLAY_PRICE) {
    throw new Error("buy button after checkout start error is " + JSON.stringify(failStartInfo.buyText) + " (disabled " + failStartInfo.buyDisabled + ")");
  }
  if (failStartInfo.restoreDisabled || failStartInfo.retryVisible) {
    throw new Error("Restore or Retry is wrong after checkout start error: " + JSON.stringify({ restoreDisabled: failStartInfo.restoreDisabled, retryVisible: failStartInfo.retryVisible }));
  }
  const failStartAfter = await playSnapshot(outcomePage);
  if (failStartAfter.active || failStartAfter.until !== 0 ||
    fakeCallCount(failStartAfter, "purchaseUpdate") !== fakeCallCount(failStartBefore, "purchaseUpdate")) {
    throw new Error("failed checkout start granted time or sent a purchase update: " + JSON.stringify(failStartAfter));
  }
  console.log("PASS Odin's Shrine Play checkout start error (no time, buy enabled, Restore enabled)");

  await outcomePage.evaluate(() => { window.__fakePlay.holdBuy = true; });
  const errorBuyBefore = fakeCallCount(await playSnapshot(outcomePage), "buy");
  await outcomePage.click("#shopBuy");
  await outcomePage.waitForFunction(
    (count) => {
      const buy = document.getElementById("shopBuy");
      const restore = document.getElementById("shopRestore");
      return !!(window.__fakePlay && window.__fakePlay.calls.filter((call) => call.method === "buy").length === count + 1 &&
        buy && buy.disabled && buy.textContent.trim() === "Opening Google Play…" && restore && restore.disabled);
    },
    errorBuyBefore,
    { timeout: 3000 }
  );
  await emitStatus(outcomePage, { status: "error", productId: "yields_x3", message: "No connection" }, false);
  await outcomePage.evaluate(() => { window.__fakePlay.discardBuys(); });
  const errorInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  if (errorInfo.status !== "Google Play could not complete this: No connection") {
    throw new Error("purchase error status is " + JSON.stringify(errorInfo.status));
  }
  if (errorInfo.buyDisabled || errorInfo.buyText !== "Start 24h ×3 Blessing — " + PLAY_PRICE) {
    throw new Error("buy button after purchase error is " + JSON.stringify(errorInfo.buyText) + " (disabled " + errorInfo.buyDisabled + ")");
  }
  if (errorInfo.restoreDisabled || errorInfo.retryVisible) throw new Error("Restore or Retry is wrong after purchase error");
  const errorAfter = await playSnapshot(outcomePage);
  if (errorAfter.active || errorAfter.until !== 0 || fakeCallCount(errorAfter, "buy") !== errorBuyBefore + 1) {
    throw new Error("purchase error granted time or started extra buys: " + JSON.stringify(errorAfter));
  }
  await takeScreenshot(outcomePage, SHOTS.shrine.playBuyError);
  console.log("PASS Odin's Shrine Play purchase error (no time, no $0.99, buy retry enabled, Restore enabled) -> " + SHOTS.shrine.playBuyError);

  await outcomePage.click("#shopBuy");
  await outcomePage.waitForFunction(
    (count) => window.__fakePlay && window.__fakePlay.calls.filter((call) => call.method === "buy").length === count + 1,
    errorBuyBefore + 1,
    { timeout: 3000 }
  );
  await emitStatus(outcomePage, { status: "cancelled", productId: "yields_x3" }, false);
  await outcomePage.evaluate(() => { window.__fakePlay.discardBuys(); });
  const cancelInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  const readyStatus = "24 hours of ×3 gold, XP and runes for " + PLAY_PRICE + ". One-time purchase; buy again while active to add 24 more hours.";
  if (cancelInfo.status !== readyStatus || cancelInfo.buyDisabled || cancelInfo.buyText !== "Start 24h ×3 Blessing — " + PLAY_PRICE) {
    throw new Error("purchase cancel UI is wrong: " + JSON.stringify({ status: cancelInfo.status, buy: cancelInfo.buyText, disabled: cancelInfo.buyDisabled }));
  }
  const cancelAfter = await playSnapshot(outcomePage);
  if (cancelAfter.active || cancelAfter.until !== 0) throw new Error("cancelled purchase granted time: " + JSON.stringify(cancelAfter));
  console.log("PASS Odin's Shrine Play purchase cancel (returns to ready, no time granted, buy enabled)");

  await outcomePage.click("#shopBuy");
  await outcomePage.waitForFunction(
    (count) => window.__fakePlay && window.__fakePlay.calls.filter((call) => call.method === "buy").length === count + 1,
    errorBuyBefore + 2,
    { timeout: 3000 }
  );
  await emitStatus(outcomePage, { status: "pending", productId: "yields_x3" }, false);
  await outcomePage.evaluate(() => { window.__fakePlay.discardBuys(); });
  const pendingInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  if (pendingInfo.status !== "Payment pending — Google will confirm it soon. The 24 hours start when it does.") {
    throw new Error("pending status is " + JSON.stringify(pendingInfo.status));
  }
  if (!pendingInfo.buyDisabled || pendingInfo.buyText !== "Payment pending…") {
    throw new Error("pending buy button is " + JSON.stringify(pendingInfo.buyText) + " (disabled " + pendingInfo.buyDisabled + ")");
  }
  const pendingBefore = await playSnapshot(outcomePage);
  if (pendingBefore.active || pendingBefore.until !== 0) throw new Error("pending purchase granted time early: " + JSON.stringify(pendingBefore));
  await takeScreenshot(outcomePage, SHOTS.shrine.playPending);
  console.log("PASS Odin's Shrine Play purchase pending (no time yet, buy disabled with Payment pending…) -> " + SHOTS.shrine.playPending);

  const pendingBuyCalls = pendingBefore.calls.filter((call) => call.method === "buy");
  const pendingId = pendingBuyCalls[pendingBuyCalls.length - 1].purchaseId;
  const confirmed = await emitStatus(outcomePage, { status: "purchased", productId: "yields_x3", purchaseId: pendingId }, false);
  if (confirmed.until < pendingBefore.now + DAY_MS || confirmed.until > confirmed.now + DAY_MS + 5000) {
    throw new Error("pending confirmation added " + (confirmed.until - pendingBefore.now) + "ms, expected 24h");
  }
  if (!confirmed.active || confirmed.savedIds.indexOf(pendingId) < 0) {
    throw new Error("pending confirmation did not activate or save " + pendingId + ": " + JSON.stringify(confirmed));
  }
  const confirmedInfo = await outcomePage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(confirmedInfo, { active: true, price: PLAY_PRICE });
  if (confirmedInfo.restoreDisabled) throw new Error("Restore stayed disabled after pending confirmation");
  console.log("PASS Odin's Shrine Play pending purchase confirmed (24h granted once: " + confirmedInfo.timer + ")");
  await outcomeSetup.context.close();
}

async function runRestorePendingChecks(browser, targetUrl) {
  // Restore can return a pending purchase at launch: no time yet, buy disabled.
  const restorePendingSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE, pending: ["yields_x3"] }, {
    fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0,
  });
  const restorePendingPage = restorePendingSetup.page;
  await restorePendingPage.waitForFunction(
    () => !!(window.Shop && Shop.status() === "pending" && window.__fakePlay.pending.length === 0 &&
      window.__fakePlay.calls.filter((call) => call.method === "restore").length === 1),
    null,
    { timeout: 5000 }
  );
  await openShrine(restorePendingPage);
  await waitForPlayPriceLabel(restorePendingPage, PLAY_PRICE);
  await restorePendingPage.waitForFunction(
    () => {
      const buy = document.getElementById("shopBuy");
      return !!(buy && buy.disabled && buy.textContent.trim() === "Payment pending…");
    },
    null,
    { timeout: 5000 }
  );
  await nextPaint(restorePendingPage);
  const restorePendingInfo = await restorePendingPage.evaluate(SHRINE_INFO_EXPR);
  if (restorePendingInfo.status !== "Payment pending — Google will confirm it soon. The 24 hours start when it does.") {
    throw new Error("Restore pending status is " + JSON.stringify(restorePendingInfo.status));
  }
  if (!restorePendingInfo.buyDisabled || restorePendingInfo.buyText !== "Payment pending…") {
    throw new Error("Restore pending buy button is " + JSON.stringify(restorePendingInfo.buyText) + " (disabled " + restorePendingInfo.buyDisabled + ")");
  }
  if (restorePendingInfo.restoreDisabled || restorePendingInfo.retryVisible) {
    throw new Error("Restore or Retry is wrong for Restore pending: " + JSON.stringify({ restoreDisabled: restorePendingInfo.restoreDisabled, retryVisible: restorePendingInfo.retryVisible }));
  }
  const restorePendingBefore = await playSnapshot(restorePendingPage);
  if (restorePendingBefore.active || restorePendingBefore.until !== 0 || restorePendingBefore.credits.length !== 0) {
    throw new Error("Restore pending at launch granted time or kept credits: " + JSON.stringify(restorePendingBefore));
  }
  const restorePendingConfirmed = await emitStatus(restorePendingPage, { status: "purchased", productId: "yields_x3", purchaseId: "restore-pending-1" }, false);
  if (restorePendingConfirmed.until < restorePendingBefore.now + DAY_MS || restorePendingConfirmed.until > restorePendingConfirmed.now + DAY_MS + 5000 ||
    !restorePendingConfirmed.active || restorePendingConfirmed.savedIds.indexOf("restore-pending-1") < 0) {
    throw new Error("Restore pending confirmation did not grant 24h once: " + JSON.stringify(restorePendingConfirmed));
  }
  await waitForShrineIdle(restorePendingPage, true);
  const restorePendingDoneInfo = await restorePendingPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(restorePendingDoneInfo, { active: true, price: PLAY_PRICE });
  console.log("PASS Odin's Shrine Play Restore pending (pending at launch gives no time until confirmed, then 24h once: " + restorePendingDoneInfo.timer + ")");
  await restorePendingSetup.context.close();
}

async function runBuyRestoreOverlapChecks(browser, targetUrl) {
  // Buy and Restore cannot overlap in either direction.
  const busySetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE }, {
    fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0,
  });
  const busyPage = busySetup.page;
  await openShrineOffer(busyPage, PLAY_PRICE);
  await busyPage.evaluate(() => { window.__fakePlay.holdBuy = true; });
  const busyBuyBefore = await playSnapshot(busyPage);
  const restoreCallsBeforeBusy = fakeCallCount(busyBuyBefore, "restore");
  await busyPage.click("#shopBuy");
  await busyPage.waitForFunction(
    () => {
      const buy = document.getElementById("shopBuy");
      const restore = document.getElementById("shopRestore");
      return !!(window.__fakePlay && window.__fakePlay.heldBuys.length === 1 &&
        buy && buy.disabled && buy.textContent.trim() === "Opening Google Play…" &&
        restore && restore.disabled && restore.textContent.trim() === "Restore Purchase");
    },
    null,
    { timeout: 3000 }
  );
  const buyBusyInfo = await busyPage.evaluate(SHRINE_INFO_EXPR);
  if (buyBusyInfo.status !== "Opening Google Play…" || buyBusyInfo.buyText !== "Opening Google Play…" || !buyBusyInfo.buyDisabled) {
    throw new Error("buy busy UI is wrong: " + JSON.stringify({ status: buyBusyInfo.status, buy: buyBusyInfo.buyText, disabled: buyBusyInfo.buyDisabled }));
  }
  if (buyBusyInfo.restoreText !== "Restore Purchase" || !buyBusyInfo.restoreDisabled) {
    throw new Error("Restore button while buying is " + JSON.stringify(buyBusyInfo.restoreText) + " (disabled " + buyBusyInfo.restoreDisabled + ")");
  }
  await takeScreenshot(busyPage, SHOTS.shrine.playBuyBusy);
  console.log("PASS Odin's Shrine Play buy busy (buy Opening Google Play…, Restore disabled while checkout runs) -> " + SHOTS.shrine.playBuyBusy);

  const buyBusyBlocked = await busyPage.evaluate(async () => {
    const restore = document.getElementById("shopRestore");
    const before = window.__fakePlay.calls.filter((call) => call.method === "restore").length;
    restore.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    restore.click();
    const tap = await window.Shop.restore();
    const sync = await window.Shop.sync({ loud: false });
    return {
      before: before,
      after: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
      buyCalls: window.__fakePlay.calls.filter((call) => call.method === "buy").length,
      heldBuys: window.__fakePlay.heldBuys.length,
      tap: tap,
      sync: sync,
    };
  });
  if (buyBusyBlocked.after !== buyBusyBlocked.before || buyBusyBlocked.buyCalls !== 1 || buyBusyBlocked.heldBuys !== 1) {
    throw new Error("Restore started during buy: " + JSON.stringify(buyBusyBlocked));
  }
  if (!buyBusyBlocked.tap || buyBusyBlocked.tap.ok !== false || buyBusyBlocked.tap.reason !== "busy" ||
    !buyBusyBlocked.sync || buyBusyBlocked.sync.ok !== false || buyBusyBlocked.sync.reason !== "busy") {
    throw new Error("Restore or sync during buy was not blocked as busy: " + JSON.stringify(buyBusyBlocked));
  }
  await busyPage.evaluate(() => window.__fakePlay.releaseBuys());
  await waitForShrineIdle(busyPage, true);
  const afterBuyBusy = await playSnapshot(busyPage);
  const boughtId = afterBuyBusy.calls.filter((call) => call.method === "buy")[0].purchaseId;
  if (afterBuyBusy.until < busyBuyBefore.now + DAY_MS || afterBuyBusy.until > afterBuyBusy.now + DAY_MS + 5000) {
    throw new Error("released buy gave " + (afterBuyBusy.until - busyBuyBefore.now) + "ms, expected 24h");
  }
  if (afterBuyBusy.savedIds.indexOf(boughtId) < 0 || fakeCallCount(afterBuyBusy, "restore") !== restoreCallsBeforeBusy) {
    throw new Error("released buy did not save its ID or a blocked restore ran: " + JSON.stringify(afterBuyBusy));
  }
  const buyBusyDoneInfo = await busyPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(buyBusyDoneInfo, { active: true, price: PLAY_PRICE });
  console.log("PASS Odin's Shrine Play buy completes after blocked Restore taps (24h granted once: " + buyBusyDoneInfo.timer + ")");

  const activeRestoreBefore = await playSnapshot(busyPage);
  await busyPage.evaluate(() => {
    window.__fakePlay.holdRestore = true;
    window.__fakePlay.credits = [];
  });
  await busyPage.click("#shopRestore");
  await busyPage.waitForFunction(
    (count) => {
      const buy = document.getElementById("shopBuy");
      const restore = document.getElementById("shopRestore");
      return !!(window.__fakePlay && window.__fakePlay.heldRestores.length === 1 &&
        window.__fakePlay.calls.filter((call) => call.method === "restore").length === count + 1 &&
        buy && buy.disabled && buy.textContent.trim() === "Checking Google Play…" &&
        restore && restore.disabled && restore.textContent.trim() === "Checking Google Play…");
    },
    fakeCallCount(activeRestoreBefore, "restore"),
    { timeout: 3000 }
  );
  const activeRestoreBusyInfo = await busyPage.evaluate(SHRINE_INFO_EXPR);
  if (!activeRestoreBusyInfo.visible || activeRestoreBusyInfo.buyText !== "Checking Google Play…" || !activeRestoreBusyInfo.buyDisabled) {
    throw new Error("buy button while active Restore is busy is " + JSON.stringify(activeRestoreBusyInfo.buyText) + " (disabled " + activeRestoreBusyInfo.buyDisabled + ")");
  }
  if (activeRestoreBusyInfo.restoreText !== "Checking Google Play…" || !activeRestoreBusyInfo.restoreDisabled) {
    throw new Error("active Restore button while busy is " + JSON.stringify(activeRestoreBusyInfo.restoreText) + " (disabled " + activeRestoreBusyInfo.restoreDisabled + ")");
  }
  await takeScreenshot(busyPage, SHOTS.shrine.playRestoreActiveBusy);
  console.log("PASS Odin's Shrine Play active Restore busy (buy disabled with Checking Google Play… while Restore runs) -> " + SHOTS.shrine.playRestoreActiveBusy);

  const activeRestoreBlocked = await busyPage.evaluate(async () => {
    const buy = document.getElementById("shopBuy");
    buy.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    buy.click();
    const tap = await window.Shop.buy();
    const again = await window.Shop.restore();
    return {
      buyCalls: window.__fakePlay.calls.filter((call) => call.method === "buy").length,
      restoreCalls: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
      heldRestores: window.__fakePlay.heldRestores.length,
      tap: tap,
      again: again,
    };
  });
  if (activeRestoreBlocked.buyCalls !== fakeCallCount(activeRestoreBefore, "buy") || activeRestoreBlocked.heldRestores !== 1) {
    throw new Error("buy started during active Restore: " + JSON.stringify(activeRestoreBlocked));
  }
  if (!activeRestoreBlocked.tap || activeRestoreBlocked.tap.ok !== false || activeRestoreBlocked.tap.reason !== "busy" ||
    !activeRestoreBlocked.again || activeRestoreBlocked.again.ok !== false || activeRestoreBlocked.again.reason !== "busy") {
    throw new Error("buy or Restore during active Restore was not blocked as busy: " + JSON.stringify(activeRestoreBlocked));
  }
  await busyPage.evaluate(() => window.__fakePlay.releaseRestores());
  await waitForShrineIdle(busyPage, true);
  const activeRestoreAfter = await playSnapshot(busyPage);
  if (activeRestoreAfter.until !== activeRestoreBefore.until || fakeCallCount(activeRestoreAfter, "restore") !== activeRestoreBlocked.restoreCalls) {
    throw new Error("active Restore changed time or made extra calls: " + JSON.stringify({ before: activeRestoreBefore.until, after: activeRestoreAfter.until, calls: activeRestoreAfter.calls }));
  }
  const activeRestoreDoneInfo = await busyPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(activeRestoreDoneInfo, { active: true, price: PLAY_PRICE });
  console.log("PASS Odin's Shrine Play active Restore completes after blocked buy taps (time unchanged: " + activeRestoreDoneInfo.timer + ")");
  await busySetup.context.close();
}

async function runRestoreRetryChecks(browser, targetUrl) {
  // Restore retry: if the automatic Restore fails at launch, the Shrine
  // shows Retry; tapping Retry checks Play again and restores the credit.
  const restoreFailSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE, failRestores: 2 }, {
    fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0,
  });
  const restoreFailPage = restoreFailSetup.page;
  await restoreFailPage.waitForFunction(
    () => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.restoreError() === "Google Play is offline." && Shop.status() === "error" &&
        retry && !retry.hidden);
    },
    null,
    { timeout: 5000 }
  );
  await openShrine(restoreFailPage);
  await waitForPlayPriceLabel(restoreFailPage, PLAY_PRICE);
  await restoreFailPage.waitForFunction(
    () => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.restoreError() === "Google Play is offline." && retry && !retry.hidden &&
        document.getElementById("shopStatus").textContent.indexOf("Could not check Google Play purchases") === 0);
    },
    null,
    { timeout: 5000 }
  );
  await nextPaint(restoreFailPage);
  const restoreFailInfo = await restoreFailPage.evaluate(SHRINE_INFO_EXPR);
  const restoreFailStatus = "Could not check Google Play purchases: Google Play is offline. Tap Retry to try again.";
  if (restoreFailInfo.status !== restoreFailStatus) {
    throw new Error("Restore error status is " + JSON.stringify(restoreFailInfo.status));
  }
  if (restoreFailInfo.retryHidden || !restoreFailInfo.retryVisible || restoreFailInfo.retryDisabled || restoreFailInfo.retryText !== "Retry") {
    throw new Error("Retry is wrong after failed launch Restore: " + JSON.stringify({ hidden: restoreFailInfo.retryHidden, visible: restoreFailInfo.retryVisible, disabled: restoreFailInfo.retryDisabled, text: restoreFailInfo.retryText }));
  }
  if (!restoreFailInfo.buyDisabled || restoreFailInfo.buyText !== "Start 24h ×3 Blessing — " + PLAY_PRICE) {
    throw new Error("buy button after failed Restore is " + JSON.stringify(restoreFailInfo.buyText) + " (disabled " + restoreFailInfo.buyDisabled + ")");
  }
  if (!restoreFailInfo.restoreVisible || restoreFailInfo.restoreDisabled ||
    /0\.99/.test([restoreFailInfo.status, restoreFailInfo.buyText, restoreFailInfo.priceLabel].join(" "))) {
    throw new Error("Restore or price is wrong after failed launch Restore: " + JSON.stringify(restoreFailInfo));
  }
  const restoreFailBefore = await playSnapshot(restoreFailPage);
  if (restoreFailBefore.active || fakeCallCount(restoreFailBefore, "restore") !== 1 || restoreFailBefore.savedIds.length !== 0) {
    throw new Error("failed launch Restore state is wrong: " + JSON.stringify(restoreFailBefore));
  }
  await scrollShrineToTop(restoreFailPage);
  await nextPaint(restoreFailPage);
  await takeScreenshot(restoreFailPage, SHOTS.shrine.playRestoreError);
  console.log("PASS Odin's Shrine Play Restore error (failed launch Restore shows Retry, buy disabled, no price fallback) -> " + SHOTS.shrine.playRestoreError);

  await restoreFailPage.evaluate(() => { window.__fakePlay.credits = ["yields_x3"]; });
  await restoreFailPage.click("#shopRetry");
  await restoreFailPage.waitForFunction(
    () => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && !Shop.active() && Shop.restoreError() === "Google Play is offline." &&
        Shop.status() === "error" && retry && !retry.hidden && !retry.disabled &&
        window.__fakePlay.failRestores === 0 && window.__fakePlay.credits.length === 1 &&
        window.__fakePlay.calls.filter((call) => call.method === "restore").length === 2);
    },
    null,
    { timeout: 5000 }
  );
  await nextPaint(restoreFailPage);
  const restoreFailAgainInfo = await restoreFailPage.evaluate(SHRINE_INFO_EXPR);
  if (restoreFailAgainInfo.status !== restoreFailStatus || restoreFailAgainInfo.retryHidden ||
    restoreFailAgainInfo.retryDisabled || !restoreFailAgainInfo.buyDisabled) {
    throw new Error("second failed Restore UI is wrong: " + JSON.stringify({ status: restoreFailAgainInfo.status, retryHidden: restoreFailAgainInfo.retryHidden, retryDisabled: restoreFailAgainInfo.retryDisabled, buyDisabled: restoreFailAgainInfo.buyDisabled }));
  }
  const restoreFailAgain = await playSnapshot(restoreFailPage);
  if (restoreFailAgain.active || restoreFailAgain.credits.length !== 1 || fakeCallCount(restoreFailAgain, "restore") !== 2) {
    throw new Error("second failed Restore lost the credit or granted time: " + JSON.stringify(restoreFailAgain));
  }
  console.log("PASS Odin's Shrine Play Restore Retry remains available after a second failed Restore (credit kept, no time granted)");

  await restoreFailPage.click("#shopRetry");
  await restoreFailPage.waitForFunction(
    () => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.active() && Shop.restoreError() === "" && retry && retry.hidden &&
        window.__fakePlay.calls.filter((call) => call.method === "restore").length === 3);
    },
    null,
    { timeout: 5000 }
  );
  await waitForShrineIdle(restoreFailPage, true);
  const restoreRetryInfo = await restoreFailPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(restoreRetryInfo, { active: true, price: PLAY_PRICE });
  if (!restoreRetryInfo.retryHidden) throw new Error("Retry is visible after Restore succeeded");
  const restoreRetryAfter = await playSnapshot(restoreFailPage);
  if (restoreRetryAfter.until < restoreFailBefore.now + DAY_MS || restoreRetryAfter.until > restoreRetryAfter.now + DAY_MS + 5000) {
    throw new Error("Restore retry gave " + (restoreRetryAfter.until - restoreFailBefore.now) + "ms, expected 24h");
  }
  if (restoreRetryAfter.credits.length !== 0 || fakeCallCount(restoreRetryAfter, "restore") !== 3 ||
    fakeCallCount(restoreRetryAfter, "buy") !== 0) {
    throw new Error("Restore retry calls or credits are wrong: " + JSON.stringify(restoreRetryAfter));
  }
  await takeScreenshot(restoreFailPage, SHOTS.shrine.playRestoreRetry);
  console.log("PASS Odin's Shrine Play Restore Retry (Retry checks Play again and restores 24h: " + restoreRetryInfo.timer + ") -> " + SHOTS.shrine.playRestoreRetry);
  await restoreFailSetup.context.close();
}

async function runAutoRestoreLaunchCheck(browser, targetUrl) {
  // Automatic Restore at launch: a fake Play credit waiting at boot turns on
  // the blessing without opening the Shrine or tapping Restore.
  const autoLaunchSetup = await newFakePlayPage(browser, targetUrl,
    { price: PLAY_PRICE, credits: ["yields_x3"] },
    { fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0 });
  const autoLaunchPage = autoLaunchSetup.page;
  await autoLaunchPage.waitForFunction(
    () => {
      const modal = document.getElementById("modalShop");
      return !!(window.Shop && Shop.active() && window.__fakePlay.credits.length === 0 &&
        modal && !modal.classList.contains("show"));
    },
    null,
    { timeout: 5000 }
  );
  assertAutoRestoreState(await autoRestoreState(autoLaunchPage), {
    where: "at launch",
    restoreCount: 1,
    modalOpen: false,
    check: function (state) {
      const left = state.until - state.now;
      if (left < 23 * HOUR_MS || left > DAY_MS) return "gave " + left + "ms, expected about 24h";
      return "";
    },
  });
  await openShrine(autoLaunchPage);
  await waitForPlayPrice(autoLaunchPage, PLAY_PRICE);
  const autoLaunchInfo = await autoLaunchPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(autoLaunchInfo, { active: true, price: PLAY_PRICE });
  if (autoLaunchInfo.remainingMs < 23 * HOUR_MS || autoLaunchInfo.remainingMs > DAY_MS) {
    throw new Error("Shrine timer after automatic Restore at launch is " + autoLaunchInfo.remainingMs + "ms, expected about 24h");
  }
  await autoLaunchPage.waitForTimeout(200);
  await takeScreenshot(autoLaunchPage, SHOTS.shrine.playAutoLaunch);
  console.log("PASS Odin's Shrine Play automatic Restore at launch (24h activated at boot without tapping Restore: " + autoLaunchInfo.timer + ") -> " + SHOTS.shrine.playAutoLaunch);
  await autoLaunchSetup.context.close();
}

async function runAutoRestoreBackgroundCheck(browser, targetUrl) {
  // Automatic Restore after returning from the background: a credit that
  // arrives while the app is hidden is restored on the next visibilitychange.
  const autoBackgroundSetup = await newFakePlayPage(browser, targetUrl,
    { price: PLAY_PRICE },
    { fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0 });
  const autoBackgroundPage = autoBackgroundSetup.page;
  await autoBackgroundPage.waitForFunction(
    () => {
      const calls = (window.__fakePlay && window.__fakePlay.calls) || [];
      return !!(window.Shop && !Shop.active() && Shop.priceLabel() && calls.some((call) => call.method === "restore"));
    },
    null,
    { timeout: 5000 }
  );
  const bgBefore = await autoBackgroundPage.evaluate(() => ({
    restoreCount: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
    now: Date.now(),
    badgeHidden: document.getElementById("yieldBoostBadge").hidden,
  }));
  if (bgBefore.badgeHidden !== true) throw new Error("HUD ×3 badge is visible before automatic Restore after background");
  await autoBackgroundPage.evaluate(() => { window.__fakePlay.credits = ["yields_x3"]; });
  await setPageHidden(autoBackgroundPage, true);
  await autoBackgroundPage.waitForTimeout(60);
  const bgHidden = await autoBackgroundPage.evaluate(() => ({
    hidden: document.hidden,
    visibilityState: document.visibilityState,
    active: Shop.active(),
    restoreCount: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
    credits: window.__fakePlay.credits.slice(),
  }));
  if (bgHidden.hidden !== true || bgHidden.visibilityState !== "hidden") {
    throw new Error("background check did not hide the page: hidden " + bgHidden.hidden + ", state " + JSON.stringify(bgHidden.visibilityState));
  }
  if (bgHidden.restoreCount !== bgBefore.restoreCount || bgHidden.active) {
    throw new Error("automatic Restore ran while the app was hidden: " + JSON.stringify(bgHidden));
  }
  if (bgHidden.credits.length !== 1) {
    throw new Error("fake Play credit was consumed while the app was hidden: " + JSON.stringify(bgHidden.credits));
  }
  await setPageHidden(autoBackgroundPage, false);
  await autoBackgroundPage.waitForFunction(
    (count) => {
      const calls = window.__fakePlay.calls;
      return !!(window.Shop && Shop.active() && window.__fakePlay.credits.length === 0 &&
        calls.filter((call) => call.method === "restore").length > count);
    },
    bgBefore.restoreCount,
    { timeout: 5000 }
  );
  const bgAfter = await autoRestoreState(autoBackgroundPage);
  const bgElapsedMs = bgAfter.now - bgBefore.now;
  assertAutoRestoreState(bgAfter, {
    where: "after background",
    restoreCount: bgBefore.restoreCount + 1,
    modalOpen: false,
    check: function (state) {
      const left = state.until - bgBefore.now;
      if (left < DAY_MS || left > DAY_MS + bgElapsedMs) {
        return "gave " + left + "ms from before hide, expected 24h plus " + bgElapsedMs + "ms";
      }
      return "";
    },
  });
  await openShrine(autoBackgroundPage);
  await waitForPlayPrice(autoBackgroundPage, PLAY_PRICE);
  const autoBackgroundInfo = await autoBackgroundPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(autoBackgroundInfo, { active: true, price: PLAY_PRICE });
  if (autoBackgroundInfo.remainingMs < 23 * HOUR_MS || autoBackgroundInfo.remainingMs > DAY_MS) {
    throw new Error("Shrine timer after automatic Restore from background is " + autoBackgroundInfo.remainingMs + "ms, expected about 24h");
  }
  await autoBackgroundPage.waitForTimeout(200);
  await takeScreenshot(autoBackgroundPage, SHOTS.shrine.playAutoBackground);
  console.log("PASS Odin's Shrine Play automatic Restore after background (24h activated on return without tapping Restore: " + autoBackgroundInfo.timer + ") -> " + SHOTS.shrine.playAutoBackground);
  await autoBackgroundSetup.context.close();
}

async function runAutoRestoreActiveCheck(browser, targetUrl) {
  // Automatic Restore while a blessing is active: the restored credit adds
  // exactly 24 hours to the running end time and keeps the active UI valid.
  const autoActiveSetup = await newFakePlayPage(browser, targetUrl,
    { price: PLAY_PRICE },
    { fresh: true, region: 0, villageIndex: 0, offlineGoal: "gold", awayMs: 0, activeMs: SHRINE_ACTIVE_MS });
  const autoActivePage = autoActiveSetup.page;
  await openShrine(autoActivePage);
  await waitForPlayPrice(autoActivePage, PLAY_PRICE);
  const autoActiveBeforeInfo = await autoActivePage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(autoActiveBeforeInfo, { active: true, price: PLAY_PRICE });
  const autoActiveBefore = await autoActivePage.evaluate(() => ({
    until: G.state.purchases.yieldsX3Until,
    restoreCount: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
  }));
  const activeBeforeMin = timerMinutes(autoActiveBeforeInfo.timer);
  if (!Number.isFinite(activeBeforeMin) || !(autoActiveBeforeInfo.remainingMs > SHRINE_ACTIVE_MS - 60000 && autoActiveBeforeInfo.remainingMs <= SHRINE_ACTIVE_MS)) {
    throw new Error("active blessing before automatic Restore has " + autoActiveBeforeInfo.remainingMs + "ms (" + JSON.stringify(autoActiveBeforeInfo.timer) + "), expected about 2h 34m");
  }
  await autoActivePage.evaluate(() => { window.__fakePlay.credits = ["yields_x3"]; });
  await setPageHidden(autoActivePage, true);
  await autoActivePage.waitForTimeout(60);
  const activeHidden = await autoActivePage.evaluate(() => ({
    hidden: document.hidden,
    visibilityState: document.visibilityState,
    active: Shop.active(),
    until: G.state.purchases.yieldsX3Until,
    restoreCount: window.__fakePlay.calls.filter((call) => call.method === "restore").length,
    credits: window.__fakePlay.credits.slice(),
  }));
  if (activeHidden.hidden !== true || activeHidden.visibilityState !== "hidden") {
    throw new Error("active blessing check did not hide the page: hidden " + activeHidden.hidden + ", state " + JSON.stringify(activeHidden.visibilityState));
  }
  if (activeHidden.restoreCount !== autoActiveBefore.restoreCount || activeHidden.until !== autoActiveBefore.until) {
    throw new Error("automatic Restore changed the active blessing while the app was hidden: " + JSON.stringify(activeHidden));
  }
  if (activeHidden.credits.length !== 1) {
    throw new Error("fake Play credit was consumed while the active blessing app was hidden: " + JSON.stringify(activeHidden.credits));
  }
  await setPageHidden(autoActivePage, false);
  await autoActivePage.waitForFunction(
    ({ oldUntil, count }) => {
      const calls = window.__fakePlay.calls;
      return !!(window.Shop && G.state.purchases && G.state.purchases.yieldsX3Until === oldUntil + 24 * 3600 * 1000 &&
        window.__fakePlay.credits.length === 0 &&
        calls.filter((call) => call.method === "restore").length > count);
    },
    { oldUntil: autoActiveBefore.until, count: autoActiveBefore.restoreCount },
    { timeout: 5000 }
  );
  await nextPaint(autoActivePage);
  const autoActiveInfo = await autoActivePage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(autoActiveInfo, { active: true, price: PLAY_PRICE });
  const activeAfterMin = timerMinutes(autoActiveInfo.timer);
  const activeDeltaMin = activeAfterMin - activeBeforeMin;
  if (!Number.isFinite(activeAfterMin) || activeDeltaMin < 24 * 60 - 5 || activeDeltaMin > 24 * 60 + 1) {
    throw new Error("active timer did not extend by about 24h after automatic Restore: " +
      JSON.stringify(autoActiveBeforeInfo.timer) + " -> " + JSON.stringify(autoActiveInfo.timer) + " (" + activeDeltaMin + "m)");
  }
  assertAutoRestoreState(await autoRestoreState(autoActivePage), {
    where: "while active",
    restoreCount: autoActiveBefore.restoreCount + 1,
    modalOpen: true,
    check: function (state) {
      const expected = autoActiveBefore.until + DAY_MS;
      if (state.until !== expected) return "set end time " + state.until + ", expected " + expected;
      return "";
    },
  });
  await autoActivePage.waitForTimeout(200);
  await takeScreenshot(autoActivePage, SHOTS.shrine.playAutoActive);
  console.log("PASS Odin's Shrine Play automatic Restore while active (24h added: " + autoActiveBeforeInfo.timer + " -> " + autoActiveInfo.timer + ") -> " + SHOTS.shrine.playAutoActive);
  await autoActiveSetup.context.close();
}

async function runPriceErrorRetryChecks(browser, targetUrl) {
  // Fake Play build where the first two price loads fail: one at boot and
  // one when the Shrine opens. The Retry button then loads the Play price.
  const priceFailSetup = await newFakePlayPage(browser, targetUrl, { price: PLAY_PRICE, failPriceLoads: 2 }, {
    fresh: true,
    region: 0,
    villageIndex: 0,
    offlineGoal: "gold",
    awayMs: 0,
  });
  const priceFailPage = priceFailSetup.page;
  await priceFailPage.waitForFunction(
    () => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.status() === "price-error" && Shop.priceLabel() === "" && retry && !retry.hidden);
    },
    null,
    { timeout: 5000 }
  );
  const priceFailBeforeOpen = await priceFailPage.evaluate(() =>
    window.__fakePlay.calls.filter((call) => call.method === "getProduct").length
  );
  if (priceFailBeforeOpen !== 1) {
    throw new Error("expected one failed Play price load at boot, got " + priceFailBeforeOpen + ": " +
      JSON.stringify(await fakePlayCalls(priceFailPage)));
  }
  await openShrine(priceFailPage);
  await priceFailPage.waitForFunction(
    (count) => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.status() === "price-error" && Shop.priceLabel() === "" &&
        retry && !retry.hidden &&
        window.__fakePlay.calls.filter((call) => call.method === "getProduct").length > count);
    },
    priceFailBeforeOpen,
    { timeout: 5000 }
  );
  const priceFailCalls = await fakePlayCalls(priceFailPage);
  const priceFailLoads = priceFailCalls.filter((call) => call.method === "getProduct");
  if (priceFailLoads.length !== 2 || priceFailLoads.some((call) => call.productId !== "yields_x3" || call.ok !== false)) {
    throw new Error("expected two failed Play getProduct calls after opening the Shrine: " + JSON.stringify(priceFailCalls));
  }
  if (priceFailCalls.some((call) => call.productId && call.productId !== "yields_x3")) {
    throw new Error("fake Play price error flow used an unexpected product id: " + JSON.stringify(priceFailCalls));
  }
  assertShrinePlayPriceError(await priceFailPage.evaluate(SHRINE_INFO_EXPR));
  await priceFailPage.waitForTimeout(150);
  await takeScreenshot(priceFailPage, SHOTS.shrine.playPriceError);
  console.log("PASS Odin's Shrine Play price error (Play price failed at boot and on open, no $0.99 fallback, Retry visible without scrolling) -> " + SHOTS.shrine.playPriceError);

  await priceFailPage.click("#shopRetry");
  await priceFailPage.waitForFunction(
    (price) => {
      const retry = document.getElementById("shopRetry");
      return !!(window.Shop && Shop.priceLabel() === price && retry && retry.hidden &&
        window.__fakePlay.calls.filter((call) => call.method === "getProduct").length === 3);
    },
    PLAY_PRICE,
    { timeout: 5000 }
  );
  await waitForPlayPrice(priceFailPage, PLAY_PRICE);
  const priceRetryInfo = await priceFailPage.evaluate(SHRINE_INFO_EXPR);
  assertShrinePlay(priceRetryInfo, { active: false, price: PLAY_PRICE });
  if (!priceRetryInfo.retryHidden) throw new Error("Retry is visible after the Play price loaded");
  const priceRetryCalls = await fakePlayCalls(priceFailPage);
  const priceRetryLoads = priceRetryCalls.filter((call) => call.method === "getProduct");
  if (priceRetryLoads.length !== 3 || priceRetryLoads[2].ok !== true || priceRetryLoads[2].productId !== "yields_x3") {
    throw new Error("expected a successful third Play getProduct call after Retry: " + JSON.stringify(priceRetryCalls));
  }
  await priceFailPage.waitForTimeout(150);
  await takeScreenshot(priceFailPage, SHOTS.shrine.playPriceRetry);
  console.log("PASS Odin's Shrine Play price Retry (Retry loads " + PLAY_PRICE + " after failed loads, buy enabled) -> " + SHOTS.shrine.playPriceRetry);
  await priceFailSetup.context.close();
}

// Run every fake Play scenario in order. Each scenario writes its own
// screenshots and logs one or more PASS lines.
async function runPlayChecks(browser, targetUrl) {
  await runPlayReadyAndRestoreChecks(browser, targetUrl);
  await runPurchaseIdFallbackChecks(browser, targetUrl);
  await runRestoreTapOverlapChecks(browser, targetUrl);
  await runPurchaseOutcomeChecks(browser, targetUrl);
  await runRestorePendingChecks(browser, targetUrl);
  await runBuyRestoreOverlapChecks(browser, targetUrl);
  await runRestoreRetryChecks(browser, targetUrl);
  await runAutoRestoreLaunchCheck(browser, targetUrl);
  await runAutoRestoreBackgroundCheck(browser, targetUrl);
  await runAutoRestoreActiveCheck(browser, targetUrl);
  await runPriceErrorRetryChecks(browser, targetUrl);
  const errors = [];
  PLAY_WATCHES.forEach(function (watch) {
    watch.errors.forEach(function (message) { errors.push(watch.label + ": " + message); });
  });
  if (errors.length) {
    throw new Error("Fake Play pages logged browser errors: " + errors.slice(0, 5).join(" | "));
  }
}

module.exports = { runPlayChecks };
