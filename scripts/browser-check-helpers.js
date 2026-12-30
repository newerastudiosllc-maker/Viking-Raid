/* scripts/browser-check-helpers.js
   Shared helpers for scripts/browser-check.js and scripts/browser-check-play.js.
   Holds the page/save helpers, the Chrome and static-server lookup, screenshot
   paths, and the Odin's Shrine page reader and rule checker used by both the web
   checks and the fake Google Play checks.

   New Era Studios LLC
*/
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const os = require("os");
const { spawnSync } = require("child_process");
const { chromium } = require("playwright-core");

const ROOT = path.resolve(__dirname, "..");
const VIEWPORT = { width: 320, height: 693 };
const SHRINE_ACTIVE_MS = (2 * 3600 + 34 * 60 + 50) * 1000; // about 2h 34m, with a 50s margin before the timer rolls a minute

const SHRINE_RULES = [
  "One-time Google Play purchase. No subscription and no auto-renew.",
  "24-hour timer. Starts at once and keeps running while you are away.",
  "Stack the blessing. Buy again while active to add 24 more hours.",
  "Fair play. Weekly Challenge runs stay ×1.",
  "Not multiplied. Saga Shards and Marks of Valhalla stay unchanged.",
];

function timerMinutes(label) {
  const match = /^(\d+)h (\d{2})m left$/.exec(String(label || "").trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

const SHOTS = {
  away: "screenshots/away_report_5h_visible.png",
  ui: {
    legend: "screenshots/icon_legend.png",
    legendWorld: "screenshots/icon_legend_world.png",
    leaderboard: "screenshots/weekly_leaderboard.png",
    leaderboardHistory: "screenshots/weekly_leaderboard_history.png",
    leaderboardQr: "screenshots/weekly_leaderboard_qr.png",
    eventBoss: "screenshots/weekly_event_boss.png",
    eventFight: "screenshots/weekly_event_boss_fight.png",
    guide: "screenshots/saga_guide.png",
    valhalla: "screenshots/valhalla_ready.png",
  },
  shrine: {
    ready: "screenshots/shrine_ready_web.png",
    rules: "screenshots/shrine_rules_web.png",
    active: "screenshots/shrine_active_web.png",
    playReady: "screenshots/shrine_play_ready.png",
    playRestore: "screenshots/shrine_play_restore.png",
    playRestored: "screenshots/shrine_play_restored.png",
    playActive: "screenshots/shrine_play_active.png",
    playExtended: "screenshots/shrine_play_extended.png",
    playDuplicate: "screenshots/shrine_play_duplicate_ignored.png",
    playBuyError: "screenshots/shrine_play_buy_error.png",
    playPending: "screenshots/shrine_play_pending.png",
    playBuyBusy: "screenshots/shrine_play_buy_busy.png",
    playRestoreBusy: "screenshots/shrine_play_restore_busy.png",
    playRestoreActiveBusy: "screenshots/shrine_play_restore_active_busy.png",
    playRestoreBlocked: "screenshots/shrine_play_restore_blocked.png",
    playRestoreError: "screenshots/shrine_play_restore_error.png",
    playRestoreRetry: "screenshots/shrine_play_restore_retry.png",
    playAutoLaunch: "screenshots/shrine_play_auto_restore_launch.png",
    playAutoBackground: "screenshots/shrine_play_auto_restore_background.png",
    playAutoActive: "screenshots/shrine_play_auto_restore_active.png",
    playPriceError: "screenshots/shrine_play_price_error.png",
    playPriceRetry: "screenshots/shrine_play_price_retry.png",
  },
  regions: [
    {
      label: "Region 2",
      region: 1,
      name: "Whispering Fjords",
      modifier: "Swift",
      bossName: "Thane Seawolf's Lair",
      file: "screenshots/region2_boss_swift.png",
    },
    {
      label: "Region 3",
      region: 2,
      name: "Ironwood Forest",
      modifier: "Stalwart",
      bossName: "Skald-King Skulltaker's Lair",
      file: "screenshots/region3_boss_stalwart.png",
    },
    {
      label: "Region 4",
      region: 3,
      name: "Blackpine Marches",
      modifier: "Wealthy",
      bossName: "Drengr Blacktongue's Lair",
      file: "screenshots/region4_boss_wealthy.png",
    },
    {
      label: "Region 5",
      region: 4,
      name: "Stormhold Keep",
      modifier: "Frenzied",
      bossName: "Reaver Redbeard's Lair",
      file: "screenshots/region5_boss_frenzied.png",
    },
    {
      label: "Region 6",
      region: 5,
      name: "Thunder Cliffs",
      modifier: "Wealthy",
      bossName: "Huscarl Ironhand's Lair",
      file: "screenshots/region6_boss_wealthy.png",
    },
  ],
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
};

function option(name) {
  const args = process.argv.slice(2);
  const eq = "--" + name + "=";
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith(eq)) return args[i].slice(eq.length);
    if (args[i] === "--" + name) return args[i + 1] || "";
  }
  return "";
}

function normalizeBaseUrl(input) {
  const url = new URL(input);
  if (!/\.html?$/i.test(url.pathname)) {
    if (!url.pathname.endsWith("/")) url.pathname += "/";
    url.pathname += "index.html";
  }
  url.hash = "";
  return url.toString();
}

function startStaticServer(rootDir) {
  const base = rootDir ? path.resolve(rootDir) : ROOT;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const rel = decodeURIComponent(url.pathname);
    const file = path.resolve(base, "." + (rel === "/" ? "/index.html" : rel));
    if (file !== base && !file.startsWith(base + path.sep)) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end("Forbidden");
      return;
    }
    fs.stat(file, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(file).pipe(res);
    });
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      resolve({ server, url: "http://127.0.0.1:" + port + "/index.html" });
    });
  });
}

function playwrightCacheChromes() {
  const bases = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), ".cache", "ms-playwright"),
    path.join(os.homedir(), "Library", "Caches", "ms-playwright"),
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "ms-playwright") : "",
  ].filter(Boolean);
  const found = [];
  for (const base of bases) {
    let entries;
    try {
      entries = fs.readdirSync(base);
    } catch (err) {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("chromium-")) continue;
      const dir = path.join(base, entry);
      found.push(
        path.join(dir, "chrome-linux", "chrome"),
        path.join(dir, "chrome-linux64", "chrome"),
        path.join(dir, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(dir, "chrome-mac-arm64", "Chromium.app", "Contents", "MacOS", "Chromium"),
        path.join(dir, "chrome-win", "chrome.exe"),
        path.join(dir, "chrome-win64", "chrome.exe")
      );
    }
  }
  return found;
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROME_BIN,
    chromium.executablePath(),
    ...playwrightCacheChromes(),
  ];
  if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium"
    );
  } else if (process.platform === "win32") {
    for (const root of [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]) {
      if (root) {
        candidates.push(
          path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
          path.join(root, "Chromium", "Application", "chrome.exe")
        );
      }
    }
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser"
    );
  }
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }

  const names = process.platform === "win32"
    ? ["chrome.exe", "chromium.exe"]
    : ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  for (const name of names) {
    const result = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8" });
    const hit = result.status === 0 && result.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (hit && fs.existsSync(hit)) return hit;
  }
  throw new Error("Chrome/Chromium not found. Set CHROME_PATH to the browser executable.");
}

// Cloud Save is optional. js/cloud.js loads js/cloud-config.js, which is absent
// unless a developer set up Firebase. Ignore that one expected 404.
function isOptionalCloudConfig(url) {
  return /\/js\/cloud-config\.js(\?.*)?$/.test(url || "");
}

// Watch one page for page errors, console errors, failed requests and HTTP 4xx/5xx.
// Call watch.paused = true while a check expects the network to be offline.
function createPageWatch(page, label) {
  const watch = { label: label || "page", errors: [], paused: false };
  page.on("pageerror", function (err) {
    if (!watch.paused) watch.errors.push("pageerror: " + (err && err.message ? err.message : String(err)));
  });
  page.on("console", function (msg) {
    if (watch.paused || msg.type() !== "error") return;
    const loc = msg.location && msg.location();
    if (loc && isOptionalCloudConfig(loc.url)) return;
    // A fast reload or context close can cancel an in-flight icon request.
    if (/Failed to load resource.*ERR_ABORTED/.test(msg.text())) return;
    watch.errors.push("console.error: " + msg.text());
  });
  page.on("requestfailed", function (req) {
    if (watch.paused || isOptionalCloudConfig(req.url())) return;
    const failure = req.failure();
    // Reloads and closed contexts cancel in-flight requests; real missing files
    // still show up as HTTP 404/403 responses or network failures below.
    if (failure && failure.errorText === "net::ERR_ABORTED") return;
    watch.errors.push("request failed: " + req.url() + " (" + (failure ? failure.errorText : "unknown") + ")");
  });
  page.on("response", function (res) {
    if (watch.paused || isOptionalCloudConfig(res.url())) return;
    if (res.status() >= 400) watch.errors.push("HTTP " + res.status() + ": " + res.url());
  });
  return watch;
}

function saveExpression(cfg) {
  return `(function () {
  var cfg = ${JSON.stringify(cfg)};
  var s = null;
  if (!cfg.fresh) {
    try { s = JSON.parse(localStorage.getItem(State.KEYS.KEY) || "null"); } catch (e) { s = null; }
  }
  if (!s) s = State.defaults();
  var now = Date.now();
  State.save = function () {};
  window.addEventListener("beforeunload", function (e) { e.stopImmediatePropagation(); }, true);
  s.gold = 2000000;
  s.xp = 500000;
  s.level = 60;
  s.highestRegion = 5;
  s.region = cfg.region;
  s.villageIndex = cfg.villageIndex;
  s.shipHp = -1;
  s.offlineGoal = cfg.offlineGoal || "gold";
  s.route = cfg.route || s.route || "calm";
  s.oath = cfg.oath || s.oath || "none";
  if ("dailies" in cfg) s.dailies = cfg.dailies;
  s.purchases = Object.assign({}, s.purchases || {}, { yieldsX3Until: cfg.activeMs ? now + cfg.activeMs : 0 });
  s.onboarding = Object.assign({}, s.onboarding || {}, { step: 0, dismissed: true });
  s.tipsSeen = { valhalla: true, duel: true, event: true, weekly: true, storm: true, cache: true };
  s.seenIntro = true;
  s.welcomeBack = { until: 0, pending: 0 };
  s.meta = s.meta || {};
  s.meta.lastSaved = now - (cfg.awayMs || 0);
  s.meta.lastBackupReminderAt = now;
  s.meta.lastExportAt = now;
  if (window.Sys && Sys.todayKey) s.meta.loginClaimedDay = Sys.todayKey();
  if (window.VIKING_BUILD && VIKING_BUILD.versionCode) s.meta.seenBuild = VIKING_BUILD.versionCode;
  var raw = JSON.stringify(s);
  localStorage.setItem(State.KEYS.KEY, raw);
  localStorage.setItem(State.KEYS.BACKUP_KEY, raw);
})()`;
}

const SHRINE_INFO_EXPR = `(function () {
  var modal = document.getElementById("modalShop");
  var cs = modal ? getComputedStyle(modal) : null;
  var scroller = modal ? modal.querySelector(".shrine-scroll") : null;
  var rulesBox = modal ? modal.querySelector(".shrine-rules") : null;
  var rr = rulesBox ? rulesBox.getBoundingClientRect() : null;
  var sr = scroller ? scroller.getBoundingClientRect() : null;
  function txt(el) { return el ? el.textContent.replace(/\\s+/g, " ").trim() : ""; }
  var title = document.getElementById("shrineTitle");
  var top = modal ? modal.querySelector(".shrine-top-title") : null;
  var badge = document.getElementById("shrineBadge");
  var left = document.getElementById("shrineLeft");
  var status = document.getElementById("shopStatus");
  var buy = document.getElementById("shopBuy");
  var retry = document.getElementById("shopRetry");
  var retryRect = retry ? retry.getBoundingClientRect() : null;
  var restore = document.getElementById("shopRestore");
  var restoreRect = restore ? restore.getBoundingClientRect() : null;
  var hero = document.getElementById("shrineHero");
  var card = document.getElementById("shrineStatusCard");
  var shopBtn = document.getElementById("shopBtn");
  var hud = document.getElementById("yieldBoostBadge");
  var rulesHeading = modal ? modal.querySelector(".shrine-rules .shrine-section-title") : null;
  var rules = modal ? Array.prototype.slice.call(modal.querySelectorAll(".shrine-rules-list li")) : [];
  return {
    visible: !!(modal && modal.classList.contains("show") && cs && cs.display !== "none" && cs.visibility !== "hidden"),
    title: txt(title),
    topTitle: txt(top),
    badge: txt(badge),
    badgeOn: !!(badge && badge.classList.contains("on")),
    timer: txt(left),
    remainingMs: (window.Shop && typeof Shop.left === "function") ? Shop.left() : -1,
    status: txt(status),
    statusOk: !!(status && status.classList.contains("ok")),
    buyText: txt(buy),
    buyDisabled: !!(buy && buy.disabled),
    priceLabel: (window.Shop && typeof Shop.priceLabel === "function") ? Shop.priceLabel() : "",
    retryText: txt(retry),
    retryHidden: !retry || retry.hidden || getComputedStyle(retry).display === "none",
    retryVisible: !!(retry && !retry.hidden && getComputedStyle(retry).display !== "none" && getComputedStyle(retry).visibility !== "hidden"),
    retryDisabled: !!(retry && retry.disabled),
    retryFullyVisible: !!(retryRect && sr && retryRect.top >= sr.top - 1 && retryRect.bottom <= sr.bottom + 1 &&
      retryRect.left >= sr.left - 1 && retryRect.right <= sr.right + 1),
    restoreText: txt(restore),
    restoreDisabled: !!(restore && restore.disabled),
    restoreHidden: !restore || getComputedStyle(restore).display === "none",
    restoreVisible: !!(restore && !restore.hidden && getComputedStyle(restore).display !== "none" && getComputedStyle(restore).visibility !== "hidden"),
    restoreFullyVisible: !!(restoreRect && sr && restoreRect.top >= sr.top - 1 && restoreRect.bottom <= sr.bottom + 1 &&
      restoreRect.left >= sr.left - 1 && restoreRect.right <= sr.right + 1),
    heroActive: !!(hero && hero.classList.contains("active")),
    statusActive: !!(card && card.classList.contains("active")),
    shopOwned: !!(shopBtn && shopBtn.classList.contains("owned")),
    shopAria: shopBtn ? (shopBtn.getAttribute("aria-label") || "") : "",
    hudHidden: !hud || !!hud.hidden,
    hudText: txt(hud),
    rulesHeading: txt(rulesHeading),
    rules: rules.map(function (li) { return txt(li); }),
    scrollTop: scroller ? Math.round(scroller.scrollTop) : 0,
    atBottom: !!(scroller && scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2),
    rulesFullyVisible: !!(rr && sr && rr.top >= sr.top - 1 && rr.bottom <= sr.bottom + 1 &&
      rr.left >= sr.left - 1 && rr.right <= sr.right + 1)
  };
})()`;

function checkShrineRules(info, errors) {
  if (info.rulesHeading !== "Offerings & Rules") {
    errors.push("rules heading is " + JSON.stringify(info.rulesHeading) + ", expected \"Offerings & Rules\"");
  }
  if (info.rules.length !== SHRINE_RULES.length) {
    errors.push("expected " + SHRINE_RULES.length + " rules, got " + info.rules.length);
  }
  SHRINE_RULES.forEach(function (rule, index) {
    if (info.rules[index] !== rule) {
      errors.push("rule " + (index + 1) + " is " + JSON.stringify(info.rules[index]) + ", expected " + JSON.stringify(rule));
    }
  });
}

async function nextPaint(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function enterGame(page) {
  await page.waitForFunction(
    () => !!(window.State && window.G && window.G.state && window.UI),
    null,
    { timeout: 15000 }
  );
  await page.waitForSelector("#splashStart", { state: "visible", timeout: 10000 });
  await page.click("#splashStart");
  await page.waitForFunction(
    () => {
      const splash = document.getElementById("splash");
      return !splash || getComputedStyle(splash).display === "none";
    },
    null,
    { timeout: 4000 }
  );
  if (await page.locator("#onboarding.show").count()) {
    await page.click("#obSkip");
    await page.waitForFunction(
      () => !document.querySelector("#onboarding.show"),
      null,
      { timeout: 3000 }
    );
  }
}

async function openShrine(page) {
  await page.click("#shopBtn");
  await page.waitForFunction(
    () => {
      const modal = document.getElementById("modalShop");
      const title = document.getElementById("shrineTitle");
      return !!(modal && modal.classList.contains("show") && title &&
        (title.textContent || "").indexOf("Odin's Shrine") >= 0);
    },
    null,
    { timeout: 5000 }
  );
  await nextPaint(page);
}

async function scrollShrineToRules(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector("#modalShop .shrine-scroll");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await nextPaint(page);
}

async function scrollShrineOfferIntoView(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector("#modalShop .shrine-scroll");
    const offer = document.querySelector("#modalShop .shrine-offer");
    if (!scroller || !offer) return;
    const s = scroller.getBoundingClientRect();
    const o = offer.getBoundingClientRect();
    scroller.scrollTop += o.top - s.top - 8;
  });
  await nextPaint(page);
}

async function scrollShrineToTop(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector("#modalShop .shrine-scroll");
    if (scroller) scroller.scrollTop = 0;
  });
  await nextPaint(page);
}

async function takeScreenshot(page, relativePath) {
  const buffer = await page.screenshot({ path: path.join(ROOT, relativePath) });
  if (buffer.length < 1000) throw new Error("Screenshot looks empty: " + relativePath);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width !== VIEWPORT.width || height !== VIEWPORT.height) {
    throw new Error(
      "Screenshot " + relativePath + " is " + width + "x" + height +
      ", expected " + VIEWPORT.width + "x" + VIEWPORT.height
    );
  }
}

module.exports = {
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
  timerMinutes,
  checkShrineRules,
  nextPaint,
  enterGame,
  openShrine,
  scrollShrineToRules,
  scrollShrineOfferIntoView,
  scrollShrineToTop,
  takeScreenshot,
};
