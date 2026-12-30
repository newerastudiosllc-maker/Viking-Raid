/* scripts/browser-check-ui.js
   Real-browser checks for the Weekly Leaderboard, the Icon Legend, modal
   Escape/focus, named rivals, large text, a wider phone, and offline reload.
   Called by scripts/browser-check.js after the web Shrine checks.

   Writes these screenshots:
     screenshots/icon_legend.png
     screenshots/icon_legend_world.png
     screenshots/weekly_leaderboard.png
     screenshots/weekly_leaderboard_history.png
     screenshots/weekly_leaderboard_qr.png
     screenshots/weekly_event_boss.png
     screenshots/weekly_event_boss_fight.png
     screenshots/saga_guide.png
     screenshots/valhalla_ready.png

   Every page is watched for page errors, console errors, failed requests and
   HTTP 4xx/5xx responses. The offline reload check pauses its watch while the
   network is off, then reloads online.

   New Era Studios LLC
*/
"use strict";

const fs = require("fs");
const {
  VIEWPORT,
  SHOTS,
  saveExpression,
  enterGame,
  nextPaint,
  takeScreenshot,
  createPageWatch,
} = require("./browser-check-helpers");

const WIDE_VIEWPORT = { width: 412, height: 915 };

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function openNewPage(browser, targetUrl, viewport, label) {
  const context = await browser.newContext({
    viewport: viewport,
    deviceScaleFactor: 1,
    isMobile: true,
  });
  const page = await context.newPage();
  const watch = createPageWatch(page, label);
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(targetUrl).origin });
  } catch (e) { /* clipboard checks fall back to the toast text */ }
  await page.goto(targetUrl);
  await page.evaluate(saveExpression({
    fresh: true,
    region: 0,
    villageIndex: 0,
    offlineGoal: "gold",
    awayMs: 0,
  }));
  await page.reload();
  await enterGame(page);
  return { context, page, watch };
}

function assertQuiet(watch, label) {
  if (watch.errors.length) {
    throw new Error(label + " logged browser errors: " + watch.errors.slice(0, 5).join(" | "));
  }
}

const LEGEND_INFO_EXPR = `(function () {
  var modal = document.getElementById("modalLegend");
  var card = modal ? modal.querySelector(".modal-card") : null;
  var list = document.getElementById("legendList");
  var close = document.getElementById("legendClose");
  var imgs = list ? Array.prototype.slice.call(list.querySelectorAll(".legend-ico img")) : [];
  var cr = card ? card.getBoundingClientRect() : null;
  var br = close ? close.getBoundingClientRect() : null;
  var focusRow = list ? list.querySelector(".legend-row.legend-focus") : null;
  var fr = focusRow ? focusRow.getBoundingClientRect() : null;
  return {
    shown: !!(modal && modal.classList.contains("show")),
    settingsShown: !!document.getElementById("modalSettings").classList.contains("show"),
    title: document.getElementById("legendTitle") ? document.getElementById("legendTitle").textContent : "",
    text: list ? list.textContent : "",
    rows: list ? list.querySelectorAll(".legend-row").length : 0,
    groups: list ? list.querySelectorAll("h3.legend-group").length : 0,
    imgCount: imgs.length,
    broken: imgs.filter(function (im) { return !im.complete || !im.naturalWidth; }).map(function (im) { return im.getAttribute("src"); }),
    focusInside: !!(document.activeElement && modal && modal.contains(document.activeElement)),
    activeId: document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : "",
    hOverflow: !!(card && card.scrollWidth > card.clientWidth + 1),
    cardFits: !!(cr && cr.left >= -1 && cr.right <= innerWidth + 1 && cr.top >= -1 && cr.bottom <= innerHeight + 1),
    closeVisible: !!(br && br.top >= -1 && br.bottom <= innerHeight + 1),
    focusKey: focusRow ? focusRow.getAttribute("data-legend-key") : "",
    focusInView: !!(fr && cr && fr.top >= cr.top - 1 && fr.bottom <= cr.bottom + 1 && fr.bottom > 0 && fr.top < innerHeight)
  };
})()`;

const BOARD_INFO_EXPR = `(function () {
  var modal = document.getElementById("modalChallenge");
  var card = modal ? modal.querySelector(".modal-card") : null;
  var rows = Array.prototype.slice.call(document.querySelectorAll("#challengeBoard .board-row"));
  var close = document.getElementById("challengeClose");
  var cr = card ? card.getBoundingClientRect() : null;
  var clr = close ? close.getBoundingClientRect() : null;
  function txt(id) { var el = document.getElementById(id); return el ? el.textContent : ""; }
  return {
    shown: !!(modal && modal.classList.contains("show")),
    rows: rows.map(function (r) {
      var who = r.querySelector(".board-who b");
      var code = r.querySelector(".board-who small");
      return {
        text: r.textContent,
        you: r.classList.contains("board-you"),
        name: who ? who.textContent : "",
        code: code ? code.textContent : ""
      };
    }),
    allTime: txt("challengeAllTime"),
    history: txt("challengeHistory"),
    summary: txt("challengeSummary"),
    codeBox: txt("challengeCodeBox"),
    toast: txt("toast"),
    focusInside: !!(document.activeElement && modal && modal.contains(document.activeElement)),
    hOverflow: !!(card && card.scrollWidth > card.clientWidth + 1),
    cardFits: !!(cr && cr.left >= -1 && cr.right <= innerWidth + 1 && cr.top >= -1 && cr.bottom <= innerHeight + 1),
    closeVisible: !!(clr && clr.top >= -1 && clr.bottom <= innerHeight + 1),
    legendBtn: !!document.getElementById("challengeLegend")
  };
})()`;

async function runUiChecks(browser, targetUrl) {
  const first = await openNewPage(browser, targetUrl, VIEWPORT, "ui-320");
  const page = first.page;
  try {
    // 1. Fresh save: the Saga tab keeps a locked Weekly Leaderboard card.
    await page.click('#tabs .tab[data-tab="saga"]');
    await nextPaint(page);
    const locked = await page.evaluate(() => {
      const banner = document.getElementById("weeklyBanner");
      return {
        shown: getComputedStyle(banner).display !== "none",
        locked: banner.classList.contains("locked"),
        text: document.getElementById("challengeBannerText").textContent,
        label: document.getElementById("challengeOpen").getAttribute("aria-label"),
      };
    });
    assert(locked.shown && locked.locked, "fresh save: Saga Weekly Leaderboard card is hidden or not locked");
    assert(locked.text.indexOf("Unlocks after: Treasure Cache chapter") >= 0 && locked.text.indexOf("Settings") >= 0,
      "locked card lacks the unlock hint: " + locked.text);
    assert(locked.label === "Open the Weekly Leaderboard", "Saga card button lacks the leaderboard label: " + locked.label);
    await page.click("#challengeOpen");
    await page.waitForSelector("#modalChallenge.show");
    assert((await page.textContent("#challengeSummary")).indexOf("no worldwide leaderboard") >= 0,
      "locked Saga card did not open the Weekly Leaderboard");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    await page.click('#tabs .tab[data-tab="raid"]');
    await nextPaint(page);
    console.log("PASS Weekly Leaderboard locked Saga card (unlock hint + Settings path, opens on tap)");

    // 2. Seed the current week and an older week for the board checks.
    await page.evaluate(() => {
      const wk = State.weekKey();
      State.clearChallengeRival(wk);
      State.recordChallengeBest("2020-01-06", { highestRegion: 0, villageIndex: 3, level: 4, raids: 2 });
      State.recordChallengeBest(State.prevWeek(wk), { highestRegion: 1, villageIndex: 0, level: 6, raids: 3 });
      State.recordChallengeBest(wk, { highestRegion: 2, villageIndex: 4, level: 12, raids: 6, bosses: 1 });
      State.setChallengeRival(wk, State.challengeCode({ highestRegion: 3, villageIndex: 0, level: 8 }, wk), "");
      State.setChallengeRival(wk, State.challengeCode({ highestRegion: 1, villageIndex: 2, level: 5 }, wk), "Astrid");
      UI.refreshSaga();
    });

    // 3. Settings -> Help -> Icon Legend at 320px.
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    await nextPaint(page);
    await page.click("#legendOpen");
    await page.waitForSelector("#modalLegend.show");
    await nextPaint(page);
    const legend = await page.evaluate(LEGEND_INFO_EXPR);
    assert(legend.shown && legend.settingsShown, "legend did not open over Settings");
    assert(legend.title.indexOf("Icon Legend") >= 0, "legend title wrong: " + legend.title);
    const legendExpected = await page.evaluate(() => ({
      rows: DATA.ICON_LEGEND.reduce((n, g) => n + g.rows.length, 0),
      groups: DATA.ICON_LEGEND.length,
      imgs: DATA.ICON_LEGEND.reduce((n, g) => n + g.rows.filter((r) => r.img).length, 0),
    }));
    assert(legend.rows === legendExpected.rows && legend.groups === legendExpected.groups,
      "legend rows/groups " + legend.rows + "/" + legend.groups + " do not match DATA " + legendExpected.rows + "/" + legendExpected.groups);
    assert(legend.broken.length === 0, "legend images failed to load: " + legend.broken.join(", "));
    assert(legend.imgCount === legendExpected.imgs && legend.imgCount > 0, "legend image count wrong: " + legend.imgCount + " vs " + legendExpected.imgs);
    ["Wealthy", "Gold Gale", "Calm Passage", "Berserkers", "Weekly Leaderboard"].forEach(function (word) {
      assert(legend.text.indexOf(word) >= 0, "legend lost the word " + word);
    });
    assert(legend.focusInside, "focus did not move into the legend");
    assert(!legend.hOverflow && legend.cardFits, "legend overflows the 320px screen");
    await page.waitForTimeout(300);
    await takeScreenshot(page, SHOTS.ui.legend);
    await page.evaluate(() => {
      const row = document.querySelector('#legendList [data-legend-key="mod-wealthy"]');
      if (row) row.scrollIntoView({ block: "center" });
    });
    await page.waitForTimeout(200);
    await takeScreenshot(page, SHOTS.ui.legendWorld);
    const worldPos = await page.evaluate(() => {
      const card = document.querySelector("#modalLegend .modal-card");
      const row = document.querySelector('#legendList [data-legend-key="mod-wealthy"]');
      if (!card || !row) return { ok: false };
      const r = row.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      return { ok: r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.bottom > 0 && r.top < innerHeight };
    });
    assert(worldPos.ok, "modifier rows did not scroll into view in the legend");
    await page.evaluate(() => {
      const card = document.querySelector("#modalLegend .modal-card");
      card.scrollTop = card.scrollHeight;
    });
    await nextPaint(page);
    const legendBottom = await page.evaluate(LEGEND_INFO_EXPR);
    assert(legendBottom.closeVisible, "legend Close button is off screen after scrolling to the end");
    assert(!legendBottom.hOverflow, "legend overflows sideways at the end");
    console.log("PASS Icon Legend in browser (" + legend.rows + " rows, " + legend.groups + " groups, " + legend.imgCount + " icons loaded, 320px fits) -> " + SHOTS.ui.legend + ", " + SHOTS.ui.legendWorld);

    // 4. Escape closes the top window, then the one below it, and returns focus.
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalLegend").classList.contains("show"));
    const afterLegendEsc = await page.evaluate(() => ({
      settings: document.getElementById("modalSettings").classList.contains("show"),
      active: document.activeElement ? document.activeElement.id : "",
    }));
    assert(afterLegendEsc.settings, "Escape closed Settings together with the legend");
    assert(afterLegendEsc.active === "legendOpen", "Escape did not return focus to legendOpen: " + afterLegendEsc.active);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalSettings").classList.contains("show"));
    const afterSettingsEsc = await page.evaluate(() => (document.activeElement ? document.activeElement.id : ""));
    assert(afterSettingsEsc === "menuBtn", "Escape did not return focus to the menu button: " + afterSettingsEsc);
    console.log("PASS Modal Escape and focus (legend closes first, focus returns to the opener)");

    // 5. Settings -> Help -> Weekly Leaderboard: board, history, copy, add and remove.
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    await page.click("#leaderboardOpen");
    await page.waitForSelector("#modalChallenge.show");
    await nextPaint(page);
    const board = await page.evaluate(BOARD_INFO_EXPR);
    assert(board.shown, "Weekly Leaderboard did not open from Settings");
    assert(board.rows.length === 6, "board should hold 6 rows (You, 2 friends, 3 house), got " + board.rows.length);
    const friendRows = board.rows.filter(function (r) { return !r.you && r.name.indexOf("House ") !== 0; });
    const houseRows = board.rows.filter(function (r) { return r.name.indexOf("House ") === 0; });
    const youRow = board.rows.filter(function (r) { return r.you; })[0];
    assert(friendRows.length === 2, "board should hold 2 friend rows, got " + friendRows.length);
    assert(friendRows[0].name === "Friend" && friendRows[0].text.indexOf("Region 4") >= 0, "top rival row wrong: " + JSON.stringify(friendRows[0]));
    assert(youRow && youRow.name === "You" && youRow.text.indexOf("Region 3") >= 0, "You row wrong: " + JSON.stringify(youRow));
    assert(friendRows[1].name === "Astrid" && friendRows[1].text.indexOf("Region 2") >= 0, "Astrid row wrong: " + JSON.stringify(friendRows[1]));
    assert(houseRows.length === 3 && houseRows.every(function (r) { return r.code.indexOf("House rival") >= 0; }), "house rival rows wrong: " + JSON.stringify(houseRows));
    assert(board.summary.indexOf("no worldwide leaderboard") >= 0, "summary lacks the no worldwide leaderboard note");
    assert(board.summary.indexOf("friend rivals") >= 0, "summary lacks friend rivals");
    assert(board.allTime.indexOf("All-time best") >= 0 && board.allTime.indexOf("Region 3") >= 0, "all-time best missing: " + board.allTime);
    assert(board.history.indexOf("Past weeks") >= 0 && board.history.indexOf("Jan 6, 2020") >= 0, "past weeks missing: " + board.history);
    const recapText = await page.textContent("#challengeRecap");
    assert(recapText.indexOf("Last week") >= 0 && recapText.indexOf("rank #") >= 0 && recapText.indexOf("passed") >= 0, "last week recap missing: " + recapText);
    assert(board.codeBox.indexOf("Copy code") >= 0 && board.codeBox.indexOf("Share card") >= 0 && board.codeBox.indexOf("Copy invite link") >= 0 && board.codeBox.indexOf("QR") >= 0, "code box buttons missing: " + board.codeBox);
    assert(board.legendBtn, "leaderboard legend button missing");
    assert(board.focusInside, "focus did not move into the leaderboard");
    assert(!board.hOverflow && board.cardFits, "leaderboard overflows the 320px screen");
    const removeSize = await page.evaluate(() => {
      const b = document.querySelector("#challengeBoard .board-remove");
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    assert(removeSize && removeSize.w >= 34 && removeSize.h >= 34, "board remove button is too small: " + JSON.stringify(removeSize));
    await page.waitForTimeout(300);
    await takeScreenshot(page, SHOTS.ui.leaderboard);

    const unnamed = await page.evaluate(() => {
      return Array.prototype.slice.call(document.querySelectorAll("button.icon-btn, button.board-remove, button.legend-help"))
        .filter(function (b) {
          const name = b.getAttribute("aria-label") || b.getAttribute("title") || (b.textContent || "").trim();
          return !name;
        })
        .map(function (b) { return b.id || b.className; });
    });
    assert(unnamed.length === 0, "icon-only buttons without accessible names: " + unnamed.join(", "));
    console.log("PASS Icon-only buttons have accessible names (HUD, leaderboard rows, legend buttons)");

    const bestCode = await page.evaluate(() => State.challengeBest(State.weekKey()).code);
    await page.click("#challengeCopy");
    let copied = "";
    for (let i = 0; i < 12 && copied !== bestCode; i++) {
      copied = await page.evaluate(() => (navigator.clipboard && navigator.clipboard.readText)
        ? navigator.clipboard.readText().catch(() => "") : "");
      if (copied !== bestCode) await page.waitForTimeout(100);
    }
    if (copied !== bestCode) {
      const toastNow = await page.textContent("#toast");
      assert(toastNow.indexOf(bestCode) >= 0,
        "copy code button copied " + JSON.stringify(copied) + " and the toast says " + JSON.stringify(toastNow));
    }
    // Invite link copies a URL with the score code.
    await page.click("#challengeInvite");
    let inviteCopied = "";
    for (let i = 0; i < 12; i++) {
      inviteCopied = await page.evaluate(() => (navigator.clipboard && navigator.clipboard.readText)
        ? navigator.clipboard.readText().catch(() => "") : "");
      if (inviteCopied.indexOf("rival=" + encodeURIComponent(bestCode)) >= 0) break;
      await page.waitForTimeout(100);
    }
    if (inviteCopied.indexOf("rival=" + encodeURIComponent(bestCode)) < 0) {
      const inviteToast = await page.textContent("#toast");
      assert(inviteToast.indexOf("rival=" + encodeURIComponent(bestCode)) >= 0,
        "invite link button copied " + JSON.stringify(inviteCopied) + " and the toast says " + JSON.stringify(inviteToast));
    }
    // Invite QR opens an offline SVG code that fits the 320px screen, then closes again.
    await page.click("#challengeQr");
    await page.waitForSelector("#challengeQrBox svg", { timeout: 3000 });
    await nextPaint(page);
    const qrInfo = await page.evaluate(() => {
      const box = document.getElementById("challengeQrBox");
      const svg = box ? box.querySelector("svg") : null;
      const card = document.querySelector("#modalChallenge .modal-card");
      const br = box ? box.getBoundingClientRect() : null;
      const sr = svg ? svg.getBoundingClientRect() : null;
      return {
        shown: !!(box && getComputedStyle(box).display !== "none"),
        caption: box ? box.textContent : "",
        viewBox: svg ? svg.getAttribute("viewBox") : "",
        svgW: sr ? Math.round(sr.width) : 0,
        svgH: sr ? Math.round(sr.height) : 0,
        fits: !!(br && br.left >= -1 && br.right <= innerWidth + 1),
        overflow: !!(card && card.scrollWidth > card.clientWidth + 1),
      };
    });
    assert(qrInfo.shown && qrInfo.svgW >= 120 && qrInfo.svgH >= 120, "invite QR did not render at a readable size: " + JSON.stringify(qrInfo));
    assert(qrInfo.viewBox.indexOf("0 0 ") === 0 && qrInfo.caption.indexOf("Invite link QR. Scan to open Viking Raid") >= 0,
      "invite QR lacks its viewBox or caption: " + JSON.stringify(qrInfo));
    assert(qrInfo.fits && !qrInfo.overflow, "invite QR overflows the 320px screen: " + JSON.stringify(qrInfo));
    await page.waitForTimeout(200);
    await takeScreenshot(page, SHOTS.ui.leaderboardQr);
    // The invite QR panel also saves or shares the QR as a PNG picture.
    const qrDownloadPromise = page.waitForEvent("download", { timeout: 6000 }).catch(() => null);
    await page.click("#challengeQrPng");
    const qrDownload = await qrDownloadPromise;
    assert(qrDownload && qrDownload.suggestedFilename() === "viking-raid-invite-qr.png",
      "Share QR PNG did not download viking-raid-invite-qr.png: " + (qrDownload ? qrDownload.suggestedFilename() : "no download"));
    console.log("PASS Share QR PNG downloads the invite QR picture");
    await page.click("#challengeQr");
    const qrHidden = await page.evaluate(() => {
      const box = document.getElementById("challengeQrBox");
      return !!box && box.style.display === "none" && !box.querySelector("svg");
    });
    assert(qrHidden, "invite QR panel did not close on second tap");
    // Result card downloads a PNG picture.
    const downloadPromise = page.waitForEvent("download", { timeout: 6000 }).catch(() => null);
    await page.click("#challengeCard");
    const cardDownload = await downloadPromise;
    assert(cardDownload && cardDownload.suggestedFilename() === "viking-raid-weekly.png",
      "result card did not download a PNG: " + (cardDownload && cardDownload.suggestedFilename()));
    if (cardDownload) {
      const cardPath = await cardDownload.path();
      assert(cardPath && fs.statSync(cardPath).size > 1000, "result card PNG is empty");
    }
    // On the Android app with no file share, Share card falls back to the score code, not a silent blob download.
    await page.evaluate(() => {
      window.__origCap = window.Capacitor;
      window.Capacitor = { isNativePlatform: function () { return true; } };
      window.__anchorClicks = 0;
      window.__origAnchorClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { window.__anchorClicks++; return window.__origAnchorClick.apply(this, arguments); };
    });
    await page.click("#challengeCard");
    await page.waitForFunction(() => document.getElementById("toast").textContent.indexOf("Score code") >= 0, null, { timeout: 4000 });
    const nativeCard = await page.evaluate(() => ({ clicks: window.__anchorClicks, toast: document.getElementById("toast").textContent }));
    assert(nativeCard.clicks === 0, "Android card fallback tried a blob download: " + JSON.stringify(nativeCard));
    assert(nativeCard.toast.indexOf("Score code") >= 0 && nativeCard.toast.indexOf("saved as a PNG") < 0, "Android card fallback toast wrong: " + nativeCard.toast);
    await page.evaluate(() => {
      if (window.__origCap === undefined) { try { delete window.Capacitor; } catch (e) {} } else window.Capacitor = window.__origCap;
      delete window.__origCap;
      HTMLAnchorElement.prototype.click = window.__origAnchorClick;
      delete window.__origAnchorClick;
      delete window.__anchorClicks;
    });
    // A rejected clipboard write must not report success.
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: function () { return Promise.reject(new Error("denied")); },
        configurable: true,
      });
      window.__origExecCommand = document.execCommand;
      document.execCommand = function () { return false; };
    });
    await page.click("#challengeCopy");
    await page.waitForFunction(() => document.getElementById("toast").textContent.indexOf("Score code: ") === 0, null, { timeout: 4000 });
    const failToast = await page.textContent("#toast");
    assert(failToast.indexOf("copied") < 0, "copy code claims success when the clipboard rejects: " + failToast);
    await page.evaluate(() => {
      delete navigator.clipboard.writeText;
      document.execCommand = window.__origExecCommand;
      delete window.__origExecCommand;
    });

    const newCode = await page.evaluate(() => State.challengeCode({ highestRegion: 0, villageIndex: 2, level: 3 }, State.weekKey()));
    await page.fill("#rivalName", "Bjorn");
    await page.fill("#rivalCode", newCode);
    await page.click("#rivalSet");
    await page.waitForFunction(() => document.querySelectorAll("#challengeBoard .board-row").length === 7);
    const board2 = await page.evaluate(BOARD_INFO_EXPR);
    const bjornRow = board2.rows.filter(function (r) { return r.name === "Bjorn"; })[0];
    assert(bjornRow && bjornRow.text.indexOf("Region 1") >= 0, "new rival row wrong: " + JSON.stringify(board2.rows));
    assert((await page.inputValue("#rivalName")) === "", "name input not cleared after adding a rival");
    await page.evaluate(() => {
      const row = Array.prototype.slice.call(document.querySelectorAll("#challengeBoard .board-row"))
        .find(function (r) { return r.textContent.indexOf("Astrid") >= 0; });
      if (row) row.querySelector("[data-rival-remove]").click();
    });
    await page.waitForFunction(() => document.querySelectorAll("#challengeBoard .board-row").length === 6);
    await page.evaluate(() => {
      const hist = document.getElementById("challengeHistory");
      if (hist) hist.scrollIntoView({ block: "center" });
    });
    await page.waitForTimeout(300);
    await takeScreenshot(page, SHOTS.ui.leaderboardHistory);
    console.log("PASS Weekly Leaderboard in browser (house rivals, recap, ranked board, names, past weeks, all-time, copy, share card, invite link, add, remove) -> " + SHOTS.ui.leaderboard + ", " + SHOTS.ui.leaderboardHistory);

    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    const afterBoardEsc = await page.evaluate(() => (document.activeElement ? document.activeElement.id : ""));
    assert(afterBoardEsc === "menuBtn", "Escape did not return focus to the menu button after the leaderboard: " + afterBoardEsc);

    // 6. Contextual legend: the current village modifier badge opens its row.
    await page.evaluate(() => {
      window.__origMod = G.village ? G.village.mod : null;
      if (G.village) G.village.mod = DATA.MODIFIER_BY_ID.wealthy;
      UI.update();
    });
    await nextPaint(page);
    const modBadge = await page.evaluate(() => {
      const b = document.getElementById("modLegend");
      const r = b.getBoundingClientRect();
      return { hidden: b.hidden, text: b.textContent, shown: getComputedStyle(b).display !== "none", w: r.width, h: r.height };
    });
    assert(!modBadge.hidden && modBadge.shown && modBadge.text.indexOf("Wealthy") >= 0, "modifier badge missing: " + JSON.stringify(modBadge));
    await page.click("#modLegend");
    await page.waitForSelector("#modalLegend.show");
    await nextPaint(page);
    const modLegend = await page.evaluate(LEGEND_INFO_EXPR);
    assert(modLegend.focusKey === "mod-wealthy", "contextual legend did not highlight the modifier row: " + modLegend.focusKey);
    assert(modLegend.focusInView, "contextual legend row is not in view");
    assert(modLegend.focusInside, "focus did not move into the contextual legend");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalLegend").classList.contains("show"));
    await page.evaluate(() => {
      if (G.village) G.village.mod = window.__origMod || DATA.MODIFIER_BY_ID.none;
      delete window.__origMod;
      UI.update();
    });
    await nextPaint(page);
    console.log("PASS Contextual Icon Legend (modifier badge opens its row)");

    // 7. Summary buttons and the Saga Chart button open the leaderboard / legend.
    await page.click('#tabs .tab[data-tab="summary"]');
    await nextPaint(page);
    const summary = await page.evaluate(() => ({
      chip: !!document.querySelector('#summaryBody button[data-sum-act="leaderboard"]'),
      legend: !!document.querySelector('#summaryBody [data-sum-act="legend"]'),
    }));
    assert(summary.chip && summary.legend, "Summary lacks the leaderboard chip button or the legend button");
    await page.click('#summaryBody button[data-sum-act="leaderboard"]');
    await page.waitForSelector("#modalChallenge.show");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    await page.click('#summaryBody [data-sum-act="legend"]');
    await page.waitForSelector("#modalLegend.show");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalLegend").classList.contains("show"));
    await page.click('#tabs .tab[data-tab="raid"]');
    await nextPaint(page);
    await page.click("#mapBtn");
    await page.waitForSelector("#modalMap.show");
    const mapBtnBox = await page.evaluate(() => {
      const b = document.querySelector("#mapRace [data-map-act='leaderboard']");
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height) };
    });
    assert(mapBtnBox && mapBtnBox.h >= 40 && mapBtnBox.w >= 44, "Saga Chart Open button is too small: " + JSON.stringify(mapBtnBox));
    await page.click("#mapRace .map-race-title");
    await page.waitForSelector("#modalChallenge.show");
    assert(await page.evaluate(() => document.getElementById("modalMap").classList.contains("show")),
      "Saga Chart closed under the leaderboard");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    assert(await page.evaluate(() => document.getElementById("modalMap").classList.contains("show")),
      "Escape closed the Saga Chart together with the leaderboard");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalMap").classList.contains("show"));
    console.log("PASS Summary and Saga Chart links (leaderboard chip, legend button, tappable race block, stacked Escape)");

    // 7b. Active challenge: compact rival bar, Passed mark and live row code.
    await page.click('#tabs .tab[data-tab="saga"]');
    await page.click("#challengeOpen");
    await page.waitForSelector("#modalChallenge.show");
    await page.click("#challengeGo");
    await page.waitForFunction(() => window.G && G.challengeActive);
    await nextPaint(page);
    const barInfo = await page.evaluate(() => {
      const bar = document.getElementById("challengeBar");
      const r = bar.getBoundingClientRect();
      return { shown: getComputedStyle(bar).display !== "none", height: Math.round(r.height), text: document.getElementById("challengeBarText").textContent };
    });
    assert(barInfo.shown && barInfo.text.indexOf("Rival: R") >= 0, "active challenge bar lacks the rival target: " + JSON.stringify(barInfo));
    assert(barInfo.height <= 52, "active challenge bar is too tall at 320px: " + barInfo.height + "px (" + barInfo.text + ")");
    await page.evaluate(() => {
      const s = G.state;
      s.region = 5; s.highestRegion = 5; s.villageIndex = 2; s.level = 20;
      UI.update();
      UI.refreshChallenge();
    });
    const liveInfo = await page.evaluate(() => {
      const row = document.querySelector("#challengeBoard .board-row.board-you");
      return {
        row: row ? row.textContent : "",
        liveCode: State.challengeCode(G.state, State.weekKey()),
        bestCode: (State.challengeBest(State.weekKey()) || {}).code || "",
        bar: document.getElementById("challengeBarText").textContent,
        barH: Math.round(document.getElementById("challengeBar").getBoundingClientRect().height),
      };
    });
    assert(liveInfo.bestCode && liveInfo.liveCode !== liveInfo.bestCode, "test setup: live code should differ from the best code");
    assert(liveInfo.row.indexOf(liveInfo.liveCode) >= 0, "live You row lacks the live code: " + liveInfo.row);
    assert(liveInfo.row.indexOf(liveInfo.bestCode) < 0, "live You row mixes the old best code: " + liveInfo.row);
    assert(liveInfo.row.indexOf("this run") >= 0 && liveInfo.row.indexOf("In progress") >= 0, "live You row lacks the in-progress label: " + liveInfo.row);
    assert(liveInfo.bar.indexOf("✓ Passed") >= 0, "challenge bar lacks the Passed mark: " + liveInfo.bar);
    assert(liveInfo.barH <= 52, "passed challenge bar is too tall at 320px: " + liveInfo.barH + "px (" + liveInfo.bar + ")");
    await page.evaluate(() => { window.confirm = () => true; });
    await page.click("#challengeExit");
    await page.waitForFunction(() => !G.challengeActive);
    await page.evaluate(() => { window.confirm = () => false; });
    await page.click('#tabs .tab[data-tab="raid"]');
    await nextPaint(page);
    console.log("PASS Active challenge (compact rival bar, Passed mark, live row code at 320px)");

    // 7c. Report a Problem copies build, device and play details.
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    const privacyRow = await page.evaluate(() => {
      const a = document.getElementById("privacyLink");
      if (!a) return null;
      const r = a.getBoundingClientRect();
      return {
        tag: a.tagName, href: a.getAttribute("href"), target: a.getAttribute("target"),
        rel: a.getAttribute("rel") || "", text: a.textContent.trim(),
        fits: r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1
      };
    });
    assert(privacyRow && privacyRow.tag === "A" && privacyRow.href === "https://viking-raid-9aeiik.freebuff.site/privacy" &&
      privacyRow.target === "_blank" && privacyRow.rel.indexOf("noopener") >= 0 && privacyRow.text.indexOf("Privacy Policy") >= 0 && privacyRow.fits,
      "Privacy Policy row missing, wrong link, or off screen: " + JSON.stringify(privacyRow));
    await page.click("#reportProblem");
    await page.waitForFunction(() => document.getElementById("toast").textContent.indexOf("Problem report copied") >= 0, null, { timeout: 4000 });
    let reportTxt = "";
    for (let i = 0; i < 10; i++) {
      reportTxt = await page.evaluate(() => (navigator.clipboard && navigator.clipboard.readText) ? navigator.clipboard.readText().catch(() => "") : "");
      if (reportTxt.indexOf("Viking Raid problem report") >= 0) break;
      await page.waitForTimeout(100);
    }
    assert(reportTxt.indexOf("Viking Raid problem report") === 0 && reportTxt.indexOf("Version: v") >= 0 && reportTxt.indexOf("What happened:") >= 0,
      "problem report clipboard text wrong: " + reportTxt);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalSettings").classList.contains("show"));
    console.log("PASS Report a Problem copies build, device and play details");

    // 8. Large text at 320px: both windows fit and Close stays on screen.
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    await page.click("#setTextSize");
    await page.waitForFunction(() => document.body.classList.contains("text-large"));
    await page.click("#legendOpen");
    await page.waitForSelector("#modalLegend.show");
    await nextPaint(page);
    await page.evaluate(() => {
      const card = document.querySelector("#modalLegend .modal-card");
      card.scrollTop = card.scrollHeight;
    });
    await nextPaint(page);
    const bigLegend = await page.evaluate(LEGEND_INFO_EXPR);
    assert(!bigLegend.hOverflow && bigLegend.cardFits, "large text: legend overflows the 320px screen");
    assert(bigLegend.closeVisible, "large text: legend Close is off screen");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalLegend").classList.contains("show"));
    await page.click("#leaderboardOpen");
    await page.waitForSelector("#modalChallenge.show");
    await nextPaint(page);
    await page.evaluate(() => {
      const card = document.querySelector("#modalChallenge .modal-card");
      card.scrollTop = card.scrollHeight;
    });
    await nextPaint(page);
    const bigBoard = await page.evaluate(BOARD_INFO_EXPR);
    assert(!bigBoard.hOverflow && bigBoard.cardFits, "large text: leaderboard overflows the 320px screen");
    assert(bigBoard.closeVisible, "large text: leaderboard Close is off screen");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    await page.click("#setTextSize");
    await page.waitForFunction(() => !document.body.classList.contains("text-large"));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalSettings").classList.contains("show"));
    await nextPaint(page);
    console.log("PASS Large text at 320px (legend and leaderboard fit, Close stays on screen)");

    // 9. Offline reload: the cached app boots with the new leaderboard and legend.
    const swReady = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      try { await navigator.serviceWorker.ready; } catch (e) { return false; }
      return true;
    });
    assert(swReady, "service worker did not register");
    await page.reload();
    await enterGame(page);
    const controlled = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
    assert(controlled, "service worker did not control the page before the offline check");
    first.watch.paused = true;
    await first.context.setOffline(true);
    let offlineOk = false;
    try {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => !!(window.UI && typeof UI.showLegend === "function" && window.DATA && DATA.ICON_LEGEND &&
        document.getElementById("modalLegend") && document.getElementById("challengeBoard")), null, { timeout: 15000 });
      offlineOk = await page.evaluate(() => !!(
        window.UI && typeof UI.showLegend === "function" && window.DATA && DATA.ICON_LEGEND &&
        document.querySelector("#modalLegend #legendList") && document.getElementById("challengeBoard")
      ));
    } finally {
      await first.context.setOffline(false);
      first.watch.paused = false;
    }
    assert(offlineOk, "offline reload did not boot the game with the new leaderboard and legend");
    await page.reload();
    await enterGame(page);
    console.log("PASS Offline reload (cached app boots with the Weekly Leaderboard and Icon Legend)");

    // 9b. Invite link: ?rival=CODE opens the leaderboard with the code filled in.
    const inviteCode = await page.evaluate(() => State.challengeBest(State.weekKey()).code);
    await page.goto(targetUrl + (targetUrl.indexOf("?") >= 0 ? "&" : "?") + "rival=" + encodeURIComponent(inviteCode));
    await enterGame(page);
    await page.waitForSelector("#modalChallenge.show", { timeout: 4000 });
    const inviteState = await page.evaluate(() => ({
      value: document.getElementById("rivalCode").value,
      search: location.search,
    }));
    assert(inviteState.value === inviteCode, "invite link did not fill the rival code: " + JSON.stringify(inviteState));
    assert(inviteState.search === "", "invite parameter stayed in the URL: " + inviteState.search);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    console.log("PASS Invite link fills the rival code and cleans the URL");

    // 9c. Weekly event boss card on the Saga Chart at 320px.
    await page.evaluate(() => {
      const s = G.state;
      s.region = 1; s.villageIndex = 2;
      if (!(s.highestRegion >= 1)) s.highestRegion = 1;
      s.eventBoss = { week: State.weekKey(), defeated: false };
      s.tipsSeen = { valhalla: true, duel: true, event: true, weekly: true, storm: true, cache: true };
      State.save(s);
      Sys.init(s);
      Sys.recompute();
      UI.refreshSaga();
    });
    // A one-time unlock tip appears once in a calm moment and closes cleanly.
    const tipInfo = await page.evaluate(() => {
      G.state.tipsSeen = {};
      const key = UI.checkUnlockTips(true);
      const m = document.getElementById("modalTip");
      return {
        key: key,
        shown: !!(m && m.classList.contains("show")),
        title: document.getElementById("tipTitle").textContent,
        text: document.getElementById("tipText").textContent,
        seen: !!(G.state.tipsSeen && G.state.tipsSeen[key]),
      };
    });
    assert(tipInfo.key && tipInfo.shown && tipInfo.seen && tipInfo.title.length > 0 && tipInfo.text.indexOf("Saga Chart") >= 0,
      "unlock tip did not show or was not marked seen: " + JSON.stringify(tipInfo));
    const tipHp0 = await page.evaluate(() => ({ hp: G.village ? G.village.hp : 0, ship: G.state.shipHp }));
    await page.waitForTimeout(450);
    const tipHp1 = await page.evaluate(() => ({ hp: G.village ? G.village.hp : 0, ship: G.state.shipHp }));
    assert(tipHp1.hp === tipHp0.hp && tipHp1.ship === tipHp0.ship, "the fight moved behind an open tip: " + JSON.stringify({ before: tipHp0, after: tipHp1 }));
    await page.click("#tipClose");
    await page.waitForFunction(() => !document.getElementById("modalTip").classList.contains("show"));
    await page.evaluate(() => {
      G.state.tipsSeen = { valhalla: true, duel: true, event: true, weekly: true, storm: true, cache: true };
      State.save(G.state);
    });
    console.log("PASS Unlock tip shows once, pauses the fight and closes (" + tipInfo.title + ")");
    await page.click("#mapBtn");
    await page.waitForSelector("#modalMap.show");
    await nextPaint(page);
    const evInfo = await page.evaluate(() => {
      const btn = document.getElementById("mapEvent");
      const card = document.querySelector("#modalMap .modal-card");
      const def = Sys.eventBossDef();
      const cr = card ? card.getBoundingClientRect() : null;
      const br = btn ? btn.getBoundingClientRect() : null;
      return {
        shown: !!btn && getComputedStyle(btn).display !== "none",
        disabled: !!(btn && btn.disabled),
        text: btn ? btn.textContent : "",
        def: def ? def.name : "",
        rule: def ? def.ruleName : "",
        fits: !!(br && br.left >= -1 && br.right <= innerWidth + 1),
        cardFits: !!(cr && cr.left >= -1 && cr.right <= innerWidth + 1),
        overflow: !!(card && card.scrollWidth > card.clientWidth + 1),
      };
    });
    assert(evInfo.shown && !evInfo.disabled, "event boss card hidden or disabled on Saga Chart: " + JSON.stringify(evInfo));
    assert(evInfo.text.indexOf("Weekly event boss") >= 0 && evInfo.text.indexOf(evInfo.def) >= 0 && evInfo.text.indexOf(evInfo.rule) >= 0,
      "event boss card text wrong: " + evInfo.text);
    assert(evInfo.fits && evInfo.cardFits && !evInfo.overflow, "event boss card overflows the 320px screen: " + JSON.stringify(evInfo));
    const evNote = await page.evaluate(() => {
      const note = document.getElementById("mapEventNote");
      const card = document.querySelector("#modalMap .modal-card");
      const nr = note ? note.getBoundingClientRect() : null;
      return {
        shown: !!note && getComputedStyle(note).display !== "none",
        text: note ? note.textContent : "",
        fits: !!(nr && nr.left >= -1 && nr.right <= innerWidth + 1),
        overflow: !!(card && card.scrollWidth > card.clientWidth + 1),
      };
    });
    assert(evNote.shown && evNote.text.indexOf("First win: +") >= 0 && evNote.text.indexOf("gold") >= 0 && evNote.text.indexOf("runes") >= 0 &&
      evNote.text.indexOf("Rare+ item") >= 0 && evNote.text.indexOf("Week resets in") >= 0,
      "event boss reward preview or timer missing: " + JSON.stringify(evNote));
    assert(evNote.fits && !evNote.overflow, "event boss reward preview overflows the 320px screen: " + JSON.stringify(evNote));
    await page.evaluate(() => {
      const b = document.getElementById("mapEvent");
      if (b && b.scrollIntoView) b.scrollIntoView({ block: "center" });
    });
    await nextPaint(page);
    await page.waitForTimeout(200);
    await takeScreenshot(page, SHOTS.ui.eventBoss);
    console.log("PASS Weekly event boss card on the Saga Chart (320px, weekly rule, reward preview, timer, fits screen) -> " + SHOTS.ui.eventBoss);

    // Start the event boss, retreat, then start again and win. The boss must be
    // the weekly boss, a retreat must offer a retry, and a win must mark the
    // week done, pay rewards and add the Hall trophy.
    await page.evaluate(() => { window.confirm = () => true; });
    await page.click("#mapEvent");
    await page.waitForFunction(() => !!(G.village && G.village.isEvent === true) && !document.getElementById("modalMap").classList.contains("show"), null, { timeout: 4000 });
    await nextPaint(page);
    await page.waitForTimeout(200);
    await takeScreenshot(page, SHOTS.ui.eventFight);
    const fightInfo = await page.evaluate(() => {
      const def = Sys.eventBossDef();
      return { event: !!(G.village && G.village.isEvent), name: G.village ? G.village.name : "", def: def ? def.name : "", rule: def ? def.ruleName : "" };
    });
    assert(fightInfo.event && fightInfo.name === fightInfo.def, "event boss did not start from the Saga Chart: " + JSON.stringify(fightInfo));
    assert(fightInfo.rule && fightInfo.rule.length > 0, "event boss started without its weekly rule: " + JSON.stringify(fightInfo));
    console.log("PASS Weekly event boss starts from the Saga Chart -> " + SHOTS.ui.eventFight);
    await page.evaluate(() => { G.state.shipHp = -1e6; Sys.tick(0.2); });
    const retreatInfo = await page.evaluate(() => ({
      active: !!(G.village && G.village.isEvent), ready: Sys.eventBossReady(), defeated: Sys.eventBossDefeated(),
    }));
    assert(!retreatInfo.active && retreatInfo.ready && !retreatInfo.defeated, "retreat did not leave the event boss ready for a retry: " + JSON.stringify(retreatInfo));
    console.log("PASS Weekly event boss retreat keeps the retry open");
    await page.click("#mapBtn");
    await page.waitForSelector("#modalMap.show");
    await page.click("#mapEvent");
    await page.waitForFunction(() => !!(G.village && G.village.isEvent === true) && !document.getElementById("modalMap").classList.contains("show"), null, { timeout: 4000 });
    await page.evaluate(() => { G.village.hp = 0; Sys.tick(0.05); });
    const winInfo = await page.evaluate(() => {
      const s = G.state;
      const def = Sys.eventBossDef();
      return {
        boss: def ? def.name : "",
        defeated: Sys.eventBossDefeated(), ready: Sys.eventBossReady(),
        trophies: (s.collection.eventBosses || {})[def ? def.id : ""] || 0,
        total: s.totals.eventBosses || 0,
        active: !!(G.village && G.village.isEvent),
        toast: document.getElementById("toast").textContent,
      };
    });
    assert(winInfo.defeated && !winInfo.ready && !winInfo.active && winInfo.trophies >= 1 && winInfo.total >= 1,
      "event boss win did not record the reward, week and trophy: " + JSON.stringify(winInfo));
    await page.evaluate(() => { UI.showHall(); });
    await page.waitForSelector("#modalHall.show");
    const hallTrophy = await page.textContent("#hallEventBosses");
    assert(hallTrophy.indexOf(winInfo.boss) >= 0, "Hall of Legends does not show the felled event boss: " + hallTrophy);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalHall").classList.contains("show"));
    await page.click("#mapBtn");
    await page.waitForSelector("#modalMap.show");
    const doneInfo = await page.evaluate(() => {
      const btn = document.getElementById("mapEvent");
      const note = document.getElementById("mapEventNote");
      return { text: btn ? btn.textContent : "", disabled: !!(btn && btn.disabled), note: note ? note.textContent : "" };
    });
    assert(doneInfo.disabled && doneInfo.text.indexOf("defeated") >= 0 && doneInfo.note.indexOf("Reward claimed this week") >= 0,
      "map card after the win does not show the claimed reward: " + JSON.stringify(doneInfo));
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalMap").classList.contains("show"));
    console.log("PASS Weekly event boss win pays once, marks the week done, shows the Hall trophy and next-week timer");

    // Saga Guide opens from Settings → Help and fits 320px, including the live Valhalla status.
    await page.click("#menuBtn");
    await page.waitForSelector("#modalSettings.show");
    await page.click("#guideOpen");
    await page.waitForSelector("#modalGuide.show");
    await nextPaint(page);
    const guideInfo = await page.evaluate(() => {
      const card = document.querySelector("#modalGuide .modal-card");
      const list = document.getElementById("guideList");
      const txt = list ? list.textContent : "";
      const cr = card ? card.getBoundingClientRect() : null;
      return {
        cards: list ? list.querySelectorAll(".guide-card").length : 0,
        total: DATA.GUIDE_TOPICS.length,
        text: txt,
        fits: !!(cr && cr.left >= -1 && cr.right <= innerWidth + 1),
        overflow: !!(card && card.scrollWidth > card.clientWidth + 1),
      };
    });
    assert(guideInfo.cards === guideInfo.total && guideInfo.cards >= 8, "guide topic cards missing: " + JSON.stringify({ cards: guideInfo.cards, total: guideInfo.total }));
    assert(guideInfo.text.indexOf("Valhalla ascension") >= 0 && guideInfo.text.indexOf("Valhalla") >= 0, "guide lacks the Valhalla topic");
    assert(guideInfo.fits && !guideInfo.overflow, "Saga Guide overflows the 320px screen: " + JSON.stringify(guideInfo));
    await page.waitForTimeout(200);
    await takeScreenshot(page, SHOTS.ui.guide);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("modalGuide").classList.contains("show"));
    console.log("PASS Saga Guide opens from Settings and fits 320px -> " + SHOTS.ui.guide);

    // Valhalla box stays visible in the Saga tab and shows READY after enough lifetime shards.
    await page.evaluate(() => {
      const s = G.state;
      s.saga.totalEarned = Math.max(s.saga.totalEarned || 0, 30);
      s.tipsSeen = s.tipsSeen || {}; s.tipsSeen.valhalla = true;
      UI.closeModal("modalSettings");
      UI.setTab("saga");
      UI.refreshSaga();
      window.scrollTo(0, 0);
    });
    await nextPaint(page);
    await page.waitForTimeout(200);
    const valInfo = await page.evaluate(() => {
      const box = document.getElementById("valhallaBox");
      const status = document.getElementById("valhallaStatus");
      const panel = document.getElementById("panelSaga");
      const br = box ? box.getBoundingClientRect() : null;
      const pr = panel ? panel.getBoundingClientRect() : null;
      return {
        shown: !!box && getComputedStyle(box).display !== "none" && !box.classList.contains("path-locked"),
        badge: document.getElementById("valhallaLock").textContent,
        status: status ? status.textContent : "",
        button: document.getElementById("valAscend").textContent,
        buttonDisabled: document.getElementById("valAscend").classList.contains("disabled"),
        br: br ? { left: Math.round(br.left), right: Math.round(br.right), width: Math.round(br.width) } : null,
        pr: pr ? { left: Math.round(pr.left), right: Math.round(pr.right), sw: panel.scrollWidth, cw: panel.clientWidth } : null,
        vw: innerWidth,
        wideKids: panel ? Array.from(panel.querySelectorAll("*")).filter(function (e) { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 && r.width > 0; }).slice(0, 5).map(function (e) { return (e.id || e.className || e.tagName) + "@" + Math.round(e.getBoundingClientRect().right); }) : [],
        fits: !!(br && br.left >= -1 && br.right <= innerWidth + 1 && panel && panel.scrollWidth <= panel.clientWidth + 1),
      };
    });
    assert(valInfo.shown && valInfo.badge === "READY" && valInfo.status.indexOf("Ready to ascend") >= 0 && !valInfo.buttonDisabled && valInfo.button.indexOf("+⚡1") >= 0,
      "Valhalla box is not READY in the Saga tab: " + JSON.stringify(valInfo));
    assert(valInfo.fits, "Valhalla box overflows the 320px screen: " + JSON.stringify(valInfo));
    // Let the win toasts expire, then scroll the Valhalla box into view for the picture.
    await page.waitForTimeout(4800);
    await page.evaluate(() => {
      const b = document.getElementById("valhallaStatus") || document.getElementById("valhallaBox");
      if (b && b.scrollIntoView) b.scrollIntoView({ block: "center" });
    });
    await nextPaint(page);
    await page.waitForTimeout(250);
    await takeScreenshot(page, SHOTS.ui.valhalla);
    console.log("PASS Valhalla box stays visible in the Saga tab and shows READY with progress -> " + SHOTS.ui.valhalla);
  } finally {
    await first.context.close().catch(() => {});
  }
  assertQuiet(first.watch, "ui-320");

  // 10. A wider phone: both windows fit at 412x915 too.
  const wide = await openNewPage(browser, targetUrl, WIDE_VIEWPORT, "ui-412");
  try {
    const wp = wide.page;
    await wp.click("#menuBtn");
    await wp.waitForSelector("#modalSettings.show");
    await wp.click("#legendOpen");
    await wp.waitForSelector("#modalLegend.show");
    await nextPaint(wp);
    const wideLegend = await wp.evaluate(LEGEND_INFO_EXPR);
    assert(wideLegend.shown && !wideLegend.hOverflow && wideLegend.cardFits, "412px: legend does not fit");
    assert(wideLegend.broken.length === 0, "412px: legend images failed to load");
    await wp.keyboard.press("Escape");
    await wp.waitForFunction(() => !document.getElementById("modalLegend").classList.contains("show"));
    await wp.click("#leaderboardOpen");
    await wp.waitForSelector("#modalChallenge.show");
    await nextPaint(wp);
    const wideBoard = await wp.evaluate(BOARD_INFO_EXPR);
    assert(wideBoard.shown && !wideBoard.hOverflow && wideBoard.cardFits, "412px: leaderboard does not fit");
    await wp.keyboard.press("Escape");
    await wp.waitForFunction(() => !document.getElementById("modalChallenge").classList.contains("show"));
    console.log("PASS Wider phone at 412px (legend and leaderboard fit)");
  } finally {
    await wide.context.close().catch(() => {});
  }
  assertQuiet(wide.watch, "ui-412");
}

module.exports = { runUiChecks };
