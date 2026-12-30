/* scripts/browser-check.js
   Repeatable browser check for the Away Report, Region 2-6 boss screens,
   and the Odin's Shrine page. The web shrine checks cover ready and active
   states, live timer text, rules, and the Play-only notice. The UI checks
   live in scripts/browser-check-ui.js: locked Saga leaderboard card, Icon
   Legend, Weekly Leaderboard (board, names, past weeks, all-time best, copy,
   add, remove), Escape/focus order, Summary and Saga Chart links, contextual
   legend, accessible names, large text, a 412px phone, and offline reload.
   Every page is watched for page errors, console errors, failed requests and
   HTTP 4xx/5xx responses. The fake Google
   Play checks live in scripts/browser-check-play.js: buy button, Play price,
   Restore option, buying again to extend an active blessing, duplicate
   purchase IDs, purchase ID fallbacks, purchase outcomes, overlapping taps
   and Buy/Restore overlap, automatic Restore, Restore Retry, and Play price
   Retry. Shared helpers live in scripts/browser-check-helpers.js.

   It boots the real game in headless Chrome, injects saves, clicks the splash
   screen, skips onboarding if it appears, checks the visible HUD/report text,
   and writes these screenshots:
     screenshots/away_report_5h_visible.png
     screenshots/icon_legend.png
     screenshots/icon_legend_world.png
     screenshots/weekly_leaderboard.png
     screenshots/weekly_leaderboard_history.png
     screenshots/region2_boss_swift.png
     screenshots/region3_boss_stalwart.png
     screenshots/region4_boss_wealthy.png
     screenshots/region5_boss_frenzied.png
     screenshots/region6_boss_wealthy.png
     screenshots/shrine_ready_web.png
     screenshots/shrine_rules_web.png
     screenshots/shrine_active_web.png
     screenshots/shrine_play_ready.png
     screenshots/shrine_play_restore.png
     screenshots/shrine_play_restored.png
     screenshots/shrine_play_active.png
     screenshots/shrine_play_extended.png
     screenshots/shrine_play_duplicate_ignored.png
     screenshots/shrine_play_buy_error.png
     screenshots/shrine_play_pending.png
     screenshots/shrine_play_buy_busy.png
     screenshots/shrine_play_restore_busy.png
     screenshots/shrine_play_restore_active_busy.png
     screenshots/shrine_play_restore_blocked.png
     screenshots/shrine_play_restore_error.png
     screenshots/shrine_play_restore_retry.png
     screenshots/shrine_play_auto_restore_launch.png
     screenshots/shrine_play_auto_restore_background.png
     screenshots/shrine_play_auto_restore_active.png
     screenshots/shrine_play_price_error.png
     screenshots/shrine_play_price_retry.png

   Run:
     npm run browser:check
     npm run browser:check -- --root www
     npm run browser:check -- --base-url=http://127.0.0.1:3000/index.html

   Requires Node 18+, `npm install`, and Chrome/Chromium. Set CHROME_PATH if the
   browser is not in a standard location.
*/
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright-core");
const {
  ROOT,
  VIEWPORT,
  SHOTS,
  SHRINE_ACTIVE_MS,
  SHRINE_INFO_EXPR,
  option,
  normalizeBaseUrl,
  startStaticServer,
  findChrome,
  saveExpression,
  createPageWatch,
  checkShrineRules,
  nextPaint,
  enterGame,
  openShrine,
  scrollShrineToRules,
  takeScreenshot,
} = require("./browser-check-helpers");
const { runPlayChecks } = require("./browser-check-play");
const { runUiChecks } = require("./browser-check-ui");

const AWAY_AGE_MS = 5 * 3600 * 1000 + 10 * 1000; // a few extra seconds keep the floor-minute display at "5h"

const AWAY_INFO_EXPR = `(function () {
  var m = document.getElementById("modalOffline");
  var r = document.getElementById("offReport");
  var sp = document.getElementById("splash");
  var ob = document.getElementById("onboarding");
  var cs = m ? getComputedStyle(m) : null;
  return {
    visible: !!(m && m.classList.contains("show") && cs && cs.display !== "none" && cs.visibility !== "hidden"),
    text: r ? (r.innerText || r.textContent || "") : "",
    region: G.state.region,
    villageIndex: G.state.villageIndex,
    boss: !!(G.village && G.village.isBoss),
    splashHidden: !sp || getComputedStyle(sp).display === "none",
    onboardingVisible: !!(ob && ob.classList.contains("show"))
  };
})()`;

const REGION_INFO_EXPR = `(function () {
  var badge = document.getElementById("regionBadge");
  var sp = document.getElementById("splash");
  var off = document.getElementById("modalOffline");
  var ob = document.getElementById("onboarding");
  var name = badge ? badge.querySelector(".rb-name") : null;
  var sub = badge ? badge.querySelector(".rb-sub") : null;
  return {
    region: G.state.region,
    villageIndex: G.state.villageIndex,
    regionName: DATA.regionName(G.state.region),
    boss: !!(G.village && G.village.isBoss),
    villageName: G.village ? G.village.name : "",
    modName: G.village && G.village.mod ? G.village.mod.name : "",
    badgeName: name ? name.textContent.trim() : "",
    badgeSub: sub ? sub.textContent.trim() : "",
    bossBanner: G.runtime ? G.runtime.bossBanner : -1,
    splashHidden: !sp || getComputedStyle(sp).display === "none",
    offlineVisible: !!(off && off.classList.contains("show")),
    onboardingVisible: !!(ob && ob.classList.contains("show"))
  };
})()`;

function assertShrineReady(info) {
  const errors = [];
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.title !== "⚡ Odin's Shrine") errors.push("title is " + JSON.stringify(info.title));
  if (info.topTitle !== "TEMPLE OF THE ALLFATHER") errors.push("top bar title is " + JSON.stringify(info.topTitle));
  if (info.badge !== "Shrine ready") errors.push("badge is " + JSON.stringify(info.badge) + ", expected \"Shrine ready\"");
  if (info.badgeOn) errors.push("ready badge has the active style");
  if (info.timer !== "24 hours per offering") errors.push("timer is " + JSON.stringify(info.timer) + ", expected \"24 hours per offering\"");
  if (info.status !== "The 24-hour ×3 blessing is sold inside the Google Play app. This build cannot take payments.") {
    errors.push("Play-only notice is " + JSON.stringify(info.status));
  }
  if (info.statusOk) errors.push("ready status has the active style");
  if (info.buyText !== "Only on Google Play") errors.push("buy button says " + JSON.stringify(info.buyText) + ", expected \"Only on Google Play\"");
  if (!info.buyDisabled) errors.push("web buy button is not disabled");
  if (!info.restoreHidden) errors.push("Restore Purchase is visible on web");
  if (!info.retryHidden) errors.push("Retry is visible on web");
  if (info.heroActive || info.statusActive) errors.push("ready page uses active styling");
  if (info.shopOwned) errors.push("HUD shrine button has the active style before purchase");
  if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 yields") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
  if (!info.hudHidden) errors.push("HUD ×3 badge is visible before purchase");
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine ready check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 700));
  }
}

function assertShrineRulesScreen(info) {
  const errors = [];
  if (!info.visible) errors.push("shrine page is not visible");
  if (!info.atBottom) errors.push("shrine page did not scroll to the bottom (scrollTop " + info.scrollTop + ")");
  if (!info.rulesFullyVisible) errors.push("rules box is not fully visible inside the shrine scroll area after scrolling to the bottom");
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine rules check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 500));
  }
}

function assertShrineActive(info, expectedTimer) {
  const errors = [];
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.title !== "⚡ Odin's Shrine") errors.push("title is " + JSON.stringify(info.title));
  if (info.badge !== "Blessing active") errors.push("badge is " + JSON.stringify(info.badge) + ", expected \"Blessing active\"");
  if (!info.badgeOn) errors.push("active badge lacks the active style");
  if (!/^\d+h \d{2}m left$/.test(info.timer)) errors.push("active timer format is " + JSON.stringify(info.timer));
  if (expectedTimer && info.timer !== expectedTimer) {
    errors.push("active timer is " + JSON.stringify(info.timer) + ", expected " + JSON.stringify(expectedTimer));
  }
  if (!info.statusOk) errors.push("active status lacks the active style");
  if (!/^Active — gold, XP and runes are ×3 for \d+h \d{2}m more\.$/.test(info.status)) {
    errors.push("active status is " + JSON.stringify(info.status));
  }
  if (/^\d+h \d{2}m left$/.test(info.timer) && info.status.indexOf("for " + info.timer.replace(/ left$/, "") + " more.") < 0) {
    errors.push("active status does not match the timer: " + JSON.stringify(info.status));
  }
  if (!info.heroActive) errors.push("active hero lacks the active style");
  if (!info.statusActive) errors.push("active status card lacks the active style");
  if (info.buyText !== "Only on Google Play") errors.push("web buy button says " + JSON.stringify(info.buyText) + ", expected \"Only on Google Play\"");
  if (!info.buyDisabled) errors.push("web buy button is not disabled while active");
  if (!info.restoreHidden) errors.push("Restore Purchase is visible on web");
  if (!info.retryHidden) errors.push("Retry is visible on web");
  if (!info.shopOwned) errors.push("HUD shrine button lacks the active style");
  if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 active") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
  if (info.hudHidden || info.hudText !== "×3") errors.push("HUD ×3 badge is missing while active");
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine active check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 700));
  }
}

function assertAwayReport(info) {
  const text = String(info.text || "").replace(/\s+/g, " ").trim();
  const errors = [];
  if (!info.visible) errors.push("modal is not visible");
  if (!/Away Report/i.test(text)) errors.push("missing Away Report heading");
  if (!/raided for\s+5h\b/i.test(text)) errors.push("missing 5h away duration");
  if (!text.includes("The Frozen Shore · Village 10")) errors.push("missing The Frozen Shore · Village 10");
  if (!/holds at the gates/i.test(text)) errors.push("missing boss-wall note");
  if (info.region !== 0 || info.villageIndex !== 9 || !info.boss) {
    errors.push("expected Region 1 boss wall (region 0, village 9), got region " + info.region +
      ", village index " + info.villageIndex + ", boss " + info.boss);
  }
  if (!info.splashHidden) errors.push("splash is still visible");
  if (info.onboardingVisible) errors.push("onboarding is still visible");
  if (errors.length) {
    throw new Error("Away Report check failed: " + errors.join("; ") + ". Report text: " + text.slice(0, 320));
  }
  return text;
}

function regionExpectations(item) {
  return {
    region: item.region,
    villageIndex: 9,
    regionName: item.name,
    boss: true,
    villageName: item.bossName,
    modName: item.modifier,
    badgeName: item.name,
    badgeSub: "Village 10/10 · BOSS · " + item.modifier,
    splashHidden: true,
    offlineVisible: false,
    onboardingVisible: false,
  };
}

function assertRegion(item, info) {
  const expected = regionExpectations(item);
  const errors = [];
  for (const key of Object.keys(expected)) {
    if (info[key] !== expected[key]) {
      errors.push(key + " is " + JSON.stringify(info[key]) + ", expected " + JSON.stringify(expected[key]));
    }
  }
  if (info.bossBanner > 0) errors.push("boss intro banner is still visible");
  if (errors.length) {
    throw new Error(item.label + " check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info));
  }
}

async function checkShrineTimerTick(page) {
  const start = await page.evaluate(() => {
    G.state.purchases.yieldsX3Until = Date.now() + 30000;
    Shop.render();
    return {
      timer: document.getElementById("shrineLeft").textContent.trim(),
      at: Date.now(),
    };
  });
  const startMatch = /^(\d+)s left$/.exec(start.timer);
  if (!startMatch) throw new Error("short countdown did not show seconds: " + JSON.stringify(start.timer));
  const startSec = Number(startMatch[1]);
  try {
    await page.waitForFunction(
      (previous) => {
        const el = document.getElementById("shrineLeft");
        return !!(el && el.textContent.trim() !== previous);
      },
      start.timer,
      { timeout: 15000 }
    );
  } catch (err) {
    const stuck = await page.evaluate(() => {
      const el = document.getElementById("shrineLeft");
      return el ? el.textContent.trim() : "";
    });
    throw new Error("live timer did not change from " + JSON.stringify(start.timer) + " (still " + JSON.stringify(stuck) + ")");
  }
  const after = await page.evaluate(() => ({
    timer: document.getElementById("shrineLeft").textContent.trim(),
    status: document.getElementById("shopStatus").textContent.trim(),
    at: Date.now(),
  }));
  const nextMatch = /^(\d+)s left$/.exec(after.timer);
  if (!nextMatch) throw new Error("live timer changed to an unexpected value: " + JSON.stringify(after.timer));
  const nextSec = Number(nextMatch[1]);
  const elapsedMs = Math.max(0, after.at - start.at);
  const elapsedSec = Math.ceil(elapsedMs / 1000);
  const drop = startSec - nextSec;
  // Shop.tick() runs every 60 animation frames, so slow runners can jump more than one second.
  if (!(drop >= 1 && drop <= elapsedSec + 2)) {
    throw new Error(
      "live timer did not tick down with elapsed time: " + JSON.stringify(start.timer) + " -> " +
      JSON.stringify(after.timer) + " after " + elapsedMs + "ms"
    );
  }
  if (after.status.indexOf("for " + after.timer.replace(/ left$/, "") + " more.") < 0) {
    throw new Error("active status did not tick with the timer: timer " + JSON.stringify(after.timer) + ", status " + JSON.stringify(after.status));
  }
  return { from: start.timer, to: after.timer, elapsedMs: elapsedMs };
}

async function waitForAwayReport(page) {
  await page.waitForFunction(
    () => {
      const modal = document.getElementById("modalOffline");
      const report = document.getElementById("offReport");
      return !!(modal && modal.classList.contains("show") && report &&
        (report.innerText || report.textContent || "").trim().length > 0);
    },
    null,
    { timeout: 12000 }
  );
}

async function waitForRegion(page, item) {
  const expected = regionExpectations(item);
  try {
    await page.waitForFunction(
      ({ region, badge }) => {
        const sub = document.querySelector("#regionBadge .rb-sub");
        return !!(window.G && G.state && G.runtime && G.state.region === region &&
          G.state.villageIndex === 9 && G.runtime.bossBanner <= 0 &&
          sub && sub.textContent.trim() === badge);
      },
      { region: expected.region, badge: expected.badgeSub },
      { timeout: 10000 }
    );
  } catch (err) {
    const info = await page.evaluate(REGION_INFO_EXPR).catch(() => null);
    throw new Error(
      item.label + " did not reach the expected boss screen: " +
      (info ? JSON.stringify(info) : err.message)
    );
  }
  await nextPaint(page);
  assertRegion(item, await page.evaluate(REGION_INFO_EXPR));
}

async function run() {
  const baseArg = option("base-url") || process.env.BROWSER_CHECK_URL || process.env.BASE_URL;
  const baseUrl = baseArg ? normalizeBaseUrl(baseArg) : "";
  const rootArg = option("root");
  const chromePath = findChrome();

  let browser = null;
  let server = null;
  try {
    console.log("Browser: " + chromePath);
    browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: ["--no-sandbox", "--mute-audio", "--hide-scrollbars"],
    });
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      isMobile: true,
    });
    const page = await context.newPage();
    const mainWatch = createPageWatch(page, "main");

    let targetUrl = baseUrl;
    if (!targetUrl) {
      const serveRoot = rootArg ? path.resolve(__dirname, "..", rootArg) : path.resolve(__dirname, "..");
      if (!fs.existsSync(path.join(serveRoot, "index.html"))) {
        throw new Error("--root " + rootArg + " has no index.html (run npm run build:web first)");
      }
      const started = await startStaticServer(serveRoot);
      server = started.server;
      targetUrl = started.url;
    }
    console.log("URL: " + targetUrl);
    fs.mkdirSync(path.join(ROOT, "screenshots"), { recursive: true });

    await page.goto(targetUrl);
    await page.evaluate(saveExpression({
      fresh: true,
      region: 0,
      villageIndex: 0,
      offlineGoal: "gold",
      awayMs: AWAY_AGE_MS,
    }));
    console.log("Injected 5-hour save and blocked autosave. Reloading...");
    await page.reload();
    await enterGame(page);
    await waitForAwayReport(page);
    const awayText = assertAwayReport(await page.evaluate(AWAY_INFO_EXPR));
    await page.waitForTimeout(350);
    await takeScreenshot(page, SHOTS.away);
    console.log("PASS Away Report (5h visible, The Frozen Shore · Village 10, boss wall) -> " + SHOTS.away);
    console.log("     " + awayText.slice(0, 180));

    for (const item of SHOTS.regions) {
      await page.evaluate(saveExpression({
        region: item.region,
        villageIndex: 9,
        route: "calm",
        oath: "none",
        dailies: null,
        awayMs: 0,
      }));
      await page.reload();
      await enterGame(page);
      await waitForRegion(page, item);
      await takeScreenshot(page, item.file);
      console.log(
        "PASS " + item.label + " — " + item.name + " · Village 10/10 · BOSS · " +
        item.modifier + " · " + item.bossName + " -> " + item.file
      );
    }

    await page.evaluate(saveExpression({
      fresh: true,
      region: 0,
      villageIndex: 0,
      offlineGoal: "gold",
      awayMs: 0,
    }));
    await page.reload();
    await enterGame(page);
    await openShrine(page);
    assertShrineReady(await page.evaluate(SHRINE_INFO_EXPR));
    await page.waitForTimeout(300);
    await takeScreenshot(page, SHOTS.shrine.ready);
    console.log("PASS Odin's Shrine ready (Play-only web notice, disabled buy button, 5 rules) -> " + SHOTS.shrine.ready);

    await scrollShrineToRules(page);
    await page.waitForTimeout(150);
    assertShrineRulesScreen(await page.evaluate(SHRINE_INFO_EXPR));
    await takeScreenshot(page, SHOTS.shrine.rules);
    console.log("PASS Odin's Shrine rules (all 5 rules visible after scrolling) -> " + SHOTS.shrine.rules);

    await page.evaluate(saveExpression({
      fresh: true,
      region: 0,
      villageIndex: 0,
      offlineGoal: "gold",
      awayMs: 0,
      activeMs: SHRINE_ACTIVE_MS,
    }));
    await page.reload();
    await enterGame(page);
    await openShrine(page);
    const activeInfo = await page.evaluate(SHRINE_INFO_EXPR);
    assertShrineActive(activeInfo);
    await page.waitForTimeout(300);
    await takeScreenshot(page, SHOTS.shrine.active);
    const tick = await checkShrineTimerTick(page);
    console.log("PASS Odin's Shrine active (Blessing active, " + activeInfo.timer + ", live timer " + tick.from + " -> " + tick.to + " in " + tick.elapsedMs + "ms) -> " + SHOTS.shrine.active);

    if (mainWatch.errors.length) {
      throw new Error("Main page logged browser errors: " + mainWatch.errors.slice(0, 5).join(" | "));
    }

    await runUiChecks(browser, targetUrl);
    await runPlayChecks(browser, targetUrl);

    if (mainWatch.errors.length) {
      throw new Error("Main page logged browser errors: " + mainWatch.errors.slice(0, 5).join(" | "));
    }

    const shots = [SHOTS.away]
      .concat(SHOTS.regions.map((item) => item.file))
      .concat(Object.values(SHOTS.shrine))
      .concat(Object.values(SHOTS.ui));
    console.log("Browser check passed. " + shots.length + " screenshots written:");
    shots.forEach((relativePath) => console.log("  " + relativePath));
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) {
      if (typeof server.closeAllConnections === "function") server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  }
}

run().catch((err) => {
  console.error("Browser check FAILED: " + err.message);
  process.exitCode = 1;
});
