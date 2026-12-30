/* scripts/browser-check.js
   Repeatable browser check for the Away Report, Region 2-6 boss screens,
   and the Odin's Shrine page. The web shrine checks cover ready and active
   states, live timer text, rules, and the Play-only notice. The fake Google
   Play checks cover the buy button, Play price, Restore option, and buying
   again to extend an active blessing.

   It boots the real game in headless Chrome, injects saves, clicks the splash
   screen, skips onboarding if it appears, checks the visible HUD/report text,
   and writes these screenshots:
     screenshots/away_report_5h_visible.png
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

   Run:
     npm run browser:check
     npm run browser:check -- --base-url=http://127.0.0.1:3000/index.html

   Requires Node 18+, `npm install`, and Chrome/Chromium. Set CHROME_PATH if the
   browser is not in a standard location.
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
const AWAY_AGE_MS = 5 * 3600 * 1000 + 10 * 1000; // a few extra seconds keep the floor-minute display at "5h"
const SHRINE_ACTIVE_MS = (2 * 3600 + 34 * 60 + 50) * 1000; // about 2h 34m, with a 50s margin before the timer rolls a minute
const PLAY_PRICE = "$1.19"; // differs from the $0.99 fallback, so the check proves the Play price is shown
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
  shrine: {
    ready: "screenshots/shrine_ready_web.png",
    rules: "screenshots/shrine_rules_web.png",
    active: "screenshots/shrine_active_web.png",
    playReady: "screenshots/shrine_play_ready.png",
    playRestore: "screenshots/shrine_play_restore.png",
    playRestored: "screenshots/shrine_play_restored.png",
    playActive: "screenshots/shrine_play_active.png",
    playExtended: "screenshots/shrine_play_extended.png",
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

function startStaticServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const rel = decodeURIComponent(url.pathname);
    const file = path.resolve(ROOT, "." + (rel === "/" ? "/index.html" : rel));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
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

// Fake Capacitor PlayBilling plugin for the Google Play browser check.
// It is installed with addInitScript so it exists before Shop.init().
// `price` must differ from the web fallback so the screen proves the Play
// price was loaded. `calls` records every bridge call for assertions.
function fakePlayInit(price) {
  var listeners = [];
  var state = { calls: [], price: price, credits: [] };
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
          state.calls.push({ method: "getProduct", productId: productId });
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
          state.calls.push({ method: "buy", productId: productId });
          // Google Play finishes and consumes the purchase, then sends purchaseUpdate.
          setTimeout(function () {
            state.calls.push({ method: "purchaseUpdate", productId: productId, status: "purchased" });
            listeners.slice().forEach(function (cb) {
              try { cb({ status: "purchased", productId: productId }); } catch (e) {}
            });
          }, 80);
          return Promise.resolve({ ok: true, started: true });
        },
        restore: function (opts) {
          state.calls.push({ method: "restore", productId: opts && opts.productId });
          var credits = state.credits.slice();
          state.credits = [];
          return Promise.resolve({ ok: true, credits: credits, pending: [] });
        },
      },
    },
  };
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
    restoreText: txt(restore),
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
  if (!info.shopOwned) errors.push("HUD shrine button lacks the active style");
  if (info.shopAria !== "Odin's Shrine — Odin's Favor ×3 active") errors.push("HUD shrine label is " + JSON.stringify(info.shopAria));
  if (info.hudHidden || info.hudText !== "×3") errors.push("HUD ×3 badge is missing while active");
  checkShrineRules(info, errors);
  if (errors.length) {
    throw new Error("Odin's Shrine active check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 700));
  }
}

function assertShrinePlay(info, opts) {
  const errors = [];
  const price = opts.price;
  if (!info.visible) errors.push("shrine page is not visible");
  if (info.title !== "⚡ Odin's Shrine") errors.push("title is " + JSON.stringify(info.title));
  if (info.restoreHidden || !info.restoreVisible) errors.push("Restore Purchase is hidden on the Play build");
  if (info.restoreText !== "Restore Purchase") errors.push("restore button says " + JSON.stringify(info.restoreText));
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
  if (info.buyDisabled || info.buyText !== "Start 24h ×3 Blessing — " + price) {
    errors.push("buy button is " + JSON.stringify(info.buyText) + " (disabled " + info.buyDisabled + "), expected an enabled button at " + price);
  }
  if (errors.length) {
    throw new Error("Odin's Shrine Play Restore check failed: " + errors.join("; ") + ". Got: " + JSON.stringify(info).slice(0, 500));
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
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function scrollShrineToRules(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector("#modalShop .shrine-scroll");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function scrollShrineToTop(page) {
  await page.evaluate(() => {
    const scroller = document.querySelector("#modalShop .shrine-scroll");
    if (scroller) scroller.scrollTop = 0;
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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

async function fakePlayCalls(page) {
  return page.evaluate(() => (window.__fakePlay && Array.isArray(window.__fakePlay.calls))
    ? window.__fakePlay.calls.slice()
    : []);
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
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assertRegion(item, await page.evaluate(REGION_INFO_EXPR));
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

async function run() {
  const baseArg = option("base-url") || process.env.BROWSER_CHECK_URL || process.env.BASE_URL;
  const baseUrl = baseArg ? normalizeBaseUrl(baseArg) : "";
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

    let targetUrl = baseUrl;
    if (!targetUrl) {
      const started = await startStaticServer();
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

    // Odin's Shrine on a fake Google Play build, in its own browser context so
    // the fake native bridge cannot affect any web check.
    const playContext = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      isMobile: true,
    });
    const playPage = await playContext.newPage();
    await playPage.addInitScript(fakePlayInit, PLAY_PRICE);
    await playPage.goto(targetUrl);
    await playPage.evaluate(saveExpression({
      fresh: true,
      region: 0,
      villageIndex: 0,
      offlineGoal: "gold",
      awayMs: 0,
    }));
    await playPage.reload();
    await enterGame(playPage);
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
    await playPage.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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

    const shots = [SHOTS.away]
      .concat(SHOTS.regions.map((item) => item.file))
      .concat([
        SHOTS.shrine.ready,
        SHOTS.shrine.rules,
        SHOTS.shrine.active,
        SHOTS.shrine.playReady,
        SHOTS.shrine.playRestore,
        SHOTS.shrine.playRestored,
        SHOTS.shrine.playActive,
        SHOTS.shrine.playExtended,
      ]);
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
