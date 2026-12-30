/* scripts/browser-check.js
   Repeatable browser check for the Away Report and Region 2-6 boss screens.

   It boots the real game in headless Chrome, injects saves, clicks the splash
   screen, skips onboarding if it appears, checks the visible HUD/report text,
   and writes these screenshots:
     screenshots/away_report_5h_visible.png
     screenshots/region2_boss_swift.png
     screenshots/region3_boss_stalwart.png
     screenshots/region4_boss_wealthy.png
     screenshots/region5_boss_frenzied.png
     screenshots/region6_boss_wealthy.png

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

const SHOTS = {
  away: "screenshots/away_report_5h_visible.png",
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

    console.log("Browser check passed. 6 screenshots written:");
    [SHOTS.away].concat(SHOTS.regions.map((item) => item.file))
      .forEach((relativePath) => console.log("  " + relativePath));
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
