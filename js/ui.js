/* ============================================================
   VIKING RAID — ui.js
   DOM UI controller: HUD, tabs, panels, modals, toasts.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const UI = (global.UI = {});
  let el = {};
  let tab = "raid";
  let buyMode = 1; // 1 | 10 | "max"
  let toastTimer = null;
  let abilityEls = {};
  let selectedUid = null;
  let nextGoalState = null;
  let goalRefreshAt = 0;
  let goalKey = "";
  let modalStack = [];
  UI.recoveryNotice = null;
  UI.cloudNewer = false;
  UI.pendingInvite = null;

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Render.formatNum(n); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  // The HUD bar runs every frame. Cache the top rival until the saved rival list or week changes.
  let barTopCache = { week: "", raw: "", top: null };
  function topRivalFor(week) {
    let raw = "";
    try { raw = localStorage.getItem(State.KEYS.CHALLENGE_RIVAL_KEY) || ""; } catch (e) {}
    if (barTopCache.week === week && barTopCache.raw === raw) return barTopCache.top;
    const top = (State.allRivalsFor ? State.allRivalsFor(week)[0] : null) || null;
    barTopCache = { week: week, raw: raw, top: top };
    return top;
  }
  // Palette field name -> CSS custom property used by the 16-bit theme.
  const PAL_VARS = {
    gold: "--pal-gold", goldHi: "--pal-gold-hi", goldLo: "--pal-gold-lo",
    goldShadow: "--pal-gold-shadow", goldSoft: "--pal-gold-soft",
    bg: "--pal-bg", bg2: "--pal-bg2", panel: "--pal-panel", panelHi: "--pal-panel-hi",
    edge: "--pal-edge", edgeHi: "--pal-edge-hi", soft: "--pal-soft", pale: "--pal-pale",
    dim: "--pal-dim", tint: "--pal-tint",
  };
  function applyComfort() {
    if (!G.state || !G.state.settings) return;
    const st = G.state.settings;
    document.body.classList.toggle("reduce-motion", !!st.reducedFx);
    document.body.classList.toggle("battery-saver", !!st.batterySaver);
    document.body.classList.toggle("text-large", st.textSize === "large");
    const accent = (window.Sys && Sys.currentAccent) ? Sys.currentAccent() : "#92dbff";
    const bs = document.body.style;
    bs.setProperty("--accent", accent);
    // Profile colors: repaint the whole UI (text, buttons, panels, tabs).
    const pal = (window.Sys && Sys.currentPalette && typeof DATA !== "undefined" && DATA.PALETTES) ? Sys.currentPalette() : null;
    if (pal && pal.vars) {
      Object.keys(PAL_VARS).forEach(function (k) {
        if (pal.vars[k]) bs.setProperty(PAL_VARS[k], pal.vars[k]);
      });
      bs.setProperty("--gold", pal.vars.gold);
      bs.setProperty("--gold-bright", pal.vars.gold);
      bs.setProperty("--gold-soft", pal.vars.goldSoft);
      bs.setProperty("--bg2", pal.vars.bg2);
      document.body.dataset.palette = pal.id;
    }
    if (window.Render && Render.resize) Render.resize();
  }
  UI.applyComfort = applyComfort;

  UI.init = function () {
    el = {
      splash: $("splash"), startBtn: $("splashStart"),
      regionBadge: $("regionBadge"), gold: $("gold"), goldVal: $("goldVal"), shards: $("shards"), shardVal: $("shardVal"),
      levelBadge: $("levelBadge"), xpFill: $("xpFill"), xpText: $("xpText"),
      tapVal: $("tapVal"), crewVal: $("crewVal"), repairBtn: $("repairBtn"),
      menuBtn: $("menuBtn"),
      legendOpen: $("legendOpen"), leaderboardOpen: $("leaderboardOpen"),
      shrineLegend: $("shrineLegend"), challengeLegend: $("challengeLegend"),
      modalLegend: $("modalLegend"), legendList: $("legendList"), legendClose: $("legendClose"),
      stage: $("stage"),
      abilities: $("abilities"),
      nextGoal: $("nextGoal"), ngIcon: $("ngIcon"), ngKind: $("ngKind"),
      ngTitle: $("ngTitle"), ngDetail: $("ngDetail"), ngGo: $("ngGo"),
      panel: $("panel"),
      panelForge: $("panelForge"), panelHero: $("panelHero"),
      panelSaga: $("panelSaga"),
      panelLoot: $("panelLoot"),
      panelSummary: $("panelSummary"), summaryBody: $("summaryBody"),
      modalWhatsNew: $("modalWhatsNew"), wnList: $("wnList"), wnBuild: $("wnBuild"), wnClose: $("wnClose"),
      forgeList: $("forgeList"), buyModeBtn: $("buyMode"),
      unitList: $("unitList"),
      equipSlots: $("equipSlots"), itemDetail: $("itemDetail"),
      invList: $("invList"), invCount: $("invCount"), invCap: $("invCap"),
      lootRunes: $("lootRunes"),
      ltAutoEquip: $("ltAutoEquip"), ltSalvage: $("ltSalvage"),
      ltAutoToggle: $("ltAutoToggle"), ltAutoState: $("ltAutoState"),
      presetRow: $("presetRow"),
      achBtn: $("achBtn"), modalAchievements: $("modalAchievements"),
      hallBtn: $("hallBtn"), modalHall: $("modalHall"), hallClose: $("hallClose"),
      statsBtn: $("statsBtn"), modalStats: $("modalStats"), statsList: $("statsList"), statsClose: $("statsClose"),
      achList: $("achList"), achCount: $("achCount"), achClose: $("achClose"),
      dailyBtn: $("dailyBtn"), modalDaily: $("modalDaily"),
      dailyList: $("dailyList"), dailyStreak: $("dailyStreak"), dailyRepair: $("dailyRepair"), dailyClose: $("dailyClose"),
      modalRoute: $("modalRoute"), routeList: $("routeList"), oathList: $("oathList"), oathHint: $("oathHint"),
      mapBtn: $("mapBtn"), modalMap: $("modalMap"), mapTrail: $("mapTrail"), mapRace: $("mapRace"),
      mapRegionName: $("mapRegionName"), mapProgress: $("mapProgress"), mapClose: $("mapClose"), mapDuel: $("mapDuel"), mapEvent: $("mapEvent"),
      pathBtn: $("pathBtn"), modalPath: $("modalPath"), pathList: $("pathList"), pathCount: $("pathCount"), pathClose: $("pathClose"),
      weeklyBanner: $("weeklyBanner"), valhallaBox: $("valhallaBox"),
      awayGoalRow: $("awayGoalRow"), awayGoalNote: $("awayGoalNote"),
      hallRival: $("hallRival"), hallUniques: $("hallUniques"), hallUniqueCount: $("hallUniqueCount"),
      hallSkins: $("hallSkins"), hallSkinCount: $("hallSkinCount"),
      hallTitles: $("hallTitles"), hallTitleCount: $("hallTitleCount"),
      hallChronicle: $("hallChronicle"), hallChronicleCount: $("hallChronicleCount"),
      stormBanner: $("stormBanner"), stormIcon: $("stormIcon"), stormName: $("stormName"), stormTimer: $("stormTimer"),
      modLegend: $("modLegend"),
      boostBanner: $("boostBanner"), boostText: $("boostText"), boostTimer: $("boostTimer"),
      onboarding: $("onboarding"), obIcon: $("obIcon"), obTitle: $("obTitle"),
      obText: $("obText"), obNext: $("obNext"), obSkip: $("obSkip"), obDots: $("obDots"),
      unspent: $("unspentPts"), statList: $("statList"),
      derivedStats: $("derivedStats"), abilityInfo: $("abilityInfo"),
      sagaGain: $("sagaGain"), sagaBtn: $("sagaPrestige"),
      sagaTotal: $("sagaTotal"), sagaShards: $("sagaShards"), sagaList: $("sagaList"),
      toast: $("toast"),
      modalSettings: $("modalSettings"),
      modalOffline: $("modalOffline"), offReport: $("offReport"),
      modalPrestige: $("modalPrestige"), prestigeDetail: $("prestigeDetail"),
      challengeBar: $("challengeBar"), challengeBarText: $("challengeBarText"), challengeExit: $("challengeExit"),
      challengeOpen: $("challengeOpen"), challengeBannerText: $("challengeBannerText"),
      modalChallenge: $("modalChallenge"), challengeSummary: $("challengeSummary"),
      challengeStats: $("challengeStats"), challengeCodeBox: $("challengeCodeBox"),
      challengeQrBox: $("challengeQrBox"),
      challengeBoard: $("challengeBoard"), challengeAllTime: $("challengeAllTime"),
      challengeRecap: $("challengeRecap"),
      challengeHistory: $("challengeHistory"),
      challengeGo: $("challengeGo"), challengeShare: $("challengeShare"), challengeClose: $("challengeClose"),
      challengeRace: $("challengeRace"), rivalCode: $("rivalCode"), rivalSet: $("rivalSet"),
      rivalName: $("rivalName"), rivalClear: $("rivalClear"), rivalNote: $("rivalNote"), rivalPaste: $("rivalPaste"),
      guideOpen: $("guideOpen"), modalGuide: $("modalGuide"), guideList: $("guideList"), guideClose: $("guideClose"),
      modalTip: $("modalTip"), tipIcon: $("tipIcon"), tipTitle: $("tipTitle"), tipText: $("tipText"), tipGuide: $("tipGuide"), tipClose: $("tipClose"),
      mapEventNote: $("mapEventNote"),
      hallEventBosses: $("hallEventBosses"), hallEventBossCount: $("hallEventBossCount"),
    };
    // Recent script errors, newest last. Report a Problem adds them when present.
    UI.errorLog = UI.errorLog || [];
    UI.noteError = function (msg, where) {
      const text = String(msg == null ? "Unknown error" : msg).replace(/\s+/g, " ").slice(0, 160);
      const at = where ? " @ " + String(where).replace(/^.*\//, "").slice(0, 60) : "";
      UI.errorLog.push(text + at);
      while (UI.errorLog.length > 5) UI.errorLog.shift();
      return text + at;
    };

    // tabs
    document.querySelectorAll("#tabs .tab").forEach(function (btn) {
      btn.addEventListener("click", function () { UI.setTab(btn.dataset.tab); });
    });
    if (el.ngGo) el.ngGo.addEventListener("click", UI.goalGo);
    // summary Next Goal button (delegated: the summary body re-renders live)
    if (el.summaryBody) el.summaryBody.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("[data-sum-act]") : null;
      if (!b) return;
      if (b.dataset.sumAct === "goal") {
        nextGoalState = UI._sumGoal || null;
        UI.goalGo();
      } else if (b.dataset.sumAct === "share") {
        UI.shareSummary();
      } else if (b.dataset.sumAct === "leaderboard") {
        UI.openChallenge();
      } else if (b.dataset.sumAct === "legend") {
        UI.showLegend();
      } else if (b.dataset.sumAct === "guide") {
        UI.showGuide();
      }
    });

    // splash
    el.startBtn.addEventListener("click", UI.startGame);
    el.stage.addEventListener("pointerdown", onStagePointer, { passive: true });
    // the empty part of the Next Goal card sits right under the tap deck, so
    // taps there count as raid taps too (its button keeps its own click)
    if (el.nextGoal) el.nextGoal.addEventListener("pointerdown", onGoalPointer, { passive: true });

    // buy mode
    el.buyModeBtn.addEventListener("click", function () {
      buyMode = buyMode === 1 ? 10 : buyMode === 10 ? "max" : 1;
      el.buyModeBtn.textContent = buyMode === "max" ? "MAX" : "x" + buyMode;
      UI.refreshForge();
    });

    // menu
    el.menuBtn.addEventListener("click", function () { UI.openModal("modalSettings"); UI.refreshSettings(); });
    if (el.legendOpen) el.legendOpen.addEventListener("click", function () { UI.showLegend(); });
    if (el.legendClose) el.legendClose.addEventListener("click", function () { UI.closeModal("modalLegend"); });
    if (el.guideOpen) el.guideOpen.addEventListener("click", function () { UI.showGuide(); });
    if (el.guideClose) el.guideClose.addEventListener("click", function () { UI.closeModal("modalGuide"); });
    if (el.tipClose) el.tipClose.addEventListener("click", function () { UI.closeModal("modalTip"); });
    if (el.tipGuide) el.tipGuide.addEventListener("click", function () {
      UI.closeModal("modalTip");
      UI.showGuide(UI._tipGuide || "");
    });
    if (el.shrineLegend) el.shrineLegend.addEventListener("click", function () { UI.showLegend(); });
    if (el.challengeLegend) el.challengeLegend.addEventListener("click", function () { UI.showLegend(); });
    if (el.stormBanner) el.stormBanner.addEventListener("click", function () {
      UI.showLegend(el.stormBanner.dataset.legendKey || "");
    });
    if (el.modLegend) el.modLegend.addEventListener("click", function () {
      UI.showLegend(el.modLegend.dataset.legendKey || "");
    });
    if (el.leaderboardOpen) el.leaderboardOpen.addEventListener("click", function () {
      UI.closeModal("modalSettings");
      UI.openChallenge();
    });
    el.repairBtn.addEventListener("click", function () {
      if (Sys.repair()) { SFX.upgrade(); UI.toast("Longship repaired!"); }
      else { SFX.error(); UI.toast("Not enough gold."); }
    });

    // saga
    el.sagaBtn.addEventListener("click", function () { UI.openPrestige(); });

    // weekly challenge
    if (el.challengeOpen) el.challengeOpen.addEventListener("click", function () { UI.openChallenge(); });
    if (el.challengeClose) el.challengeClose.addEventListener("click", function () { UI.closeModal("modalChallenge"); });
    if (el.challengeGo) el.challengeGo.addEventListener("click", function () { UI.startChallenge(); });
    if (el.challengeShare) el.challengeShare.addEventListener("click", function () { UI.shareChallengeScore(); });
    if (el.challengeExit) el.challengeExit.addEventListener("click", function () { UI.exitChallenge(); });
    if (el.rivalSet) el.rivalSet.addEventListener("click", function () { UI.setRivalFromInput(); });
    if (el.rivalClear) el.rivalClear.addEventListener("click", function () { UI.clearRival(); });
    if (el.rivalPaste) el.rivalPaste.addEventListener("click", function () { UI.pasteRivalCode(); });
    if (el.challengeQrBox) el.challengeQrBox.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (b && b.id === "challengeQrPng") UI.shareInviteQrPng();
    });
    if (el.challengeBoard) el.challengeBoard.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("[data-rival-remove]") : null;
      if (b) UI.removeRival(b.getAttribute("data-rival-remove"));
    });
    if (el.challengeCodeBox) el.challengeCodeBox.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.id === "challengeCopy") UI.copyChallengeCode();
      else if (b.id === "challengeCard") UI.shareChallengeCard();
      else if (b.id === "challengeInvite") UI.copyChallengeInvite();
      else if (b.id === "challengeQr") UI.toggleInviteQr();
    });
    const cloudQrBtn = $("cloudQr");
    if (cloudQrBtn) cloudQrBtn.addEventListener("click", function () { UI.toggleCloudQr(); });
    const reportBtn = $("reportProblem");
    if (reportBtn) reportBtn.addEventListener("click", function () { UI.reportProblem(); });
    if (el.pathBtn) el.pathBtn.addEventListener("click", function () { UI.showPath(); });
    if (el.pathClose) el.pathClose.addEventListener("click", function () { UI.closeModal("modalPath"); });

    // daily quests
    el.dailyBtn.addEventListener("click", function () { Sys.dailyRollover(); UI.refreshDailies(); UI.openModal("modalDaily"); });
    if (el.mapBtn) el.mapBtn.addEventListener("click", function () { UI.showMap(); });
    if (el.mapClose) el.mapClose.addEventListener("click", function () { UI.closeModal("modalMap"); });
    if (el.mapDuel) el.mapDuel.addEventListener("click", function () { UI.acceptRivalDuel(); });
    if (el.mapEvent) el.mapEvent.addEventListener("click", function () { UI.acceptEventBoss(); });
    if (el.mapRace) el.mapRace.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (b && !b.hasAttribute("data-map-act")) return;
      UI.openChallenge();
    });
    if (el.mapTrail) el.mapTrail.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest("[data-map-mod]") : null;
      if (b) UI.showLegend("mod-" + b.getAttribute("data-map-mod"));
    });
    el.dailyClose.addEventListener("click", function () { UI.closeModal("modalDaily"); });

    // achievements
    el.achBtn.addEventListener("click", function () { UI.refreshAchievements(); UI.openModal("modalAchievements"); });
    if (el.hallBtn) el.hallBtn.addEventListener("click", function () { UI.showHall(); });
    if (el.hallClose) el.hallClose.addEventListener("click", function () { UI.closeModal("modalHall"); });
    if (el.statsBtn) el.statsBtn.addEventListener("click", function () { UI.showStats(); });
    if (el.statsClose) el.statsClose.addEventListener("click", function () { UI.closeModal("modalStats"); });
    if (el.wnClose) el.wnClose.addEventListener("click", function () { UI.closeModal("modalWhatsNew"); });
    el.achClose.addEventListener("click", function () { UI.closeModal("modalAchievements"); });

    // loot QoL
    el.ltAutoEquip.addEventListener("click", function () { const n = Sys.autoEquipBest(); SFX.upgrade(); UI.toast(n ? "Equipped " + n + " better item" + (n > 1 ? "s" : "") + "." : "Already optimal."); });
    el.ltSalvage.addEventListener("click", function () { const r = Sys.salvageBelowRarity(2); SFX.upgrade(); UI.toast(r.count ? "Salvaged " + r.count + " for 🔮" + r.runes : "Nothing to salvage."); });
    el.ltAutoToggle.addEventListener("click", function () { G.state.settings.autoEquip = !G.state.settings.autoEquip; UI.refreshLootTools(); SFX.upgrade(); });

    // onboarding
    el.obNext.addEventListener("click", function () { OB.next(); });
    el.obSkip.addEventListener("click", function () { OB.skip(); });

    el.invCap.textContent = CONFIG.LOOT_INV_CAP;

    buildForge();
    buildUnits();
    buildStats();
    buildSaga();
    buildAbilities();
    buildEquipSlots();
    buildPresets();
    buildAwayGoals();

    // settings buttons
    bindSetting("setSfx", "sfx");
    bindSetting("setHaptics", "haptics");
    bindSetting("setFx", "reducedFx");
    bindSetting("setBattery", "batterySaver");
    const musicBtn = $("setMusic");
    if (musicBtn) musicBtn.addEventListener("click", function () {
      G.state.settings.music = !G.state.settings.music;
      if (window.Music) Music.setEnabled(G.state.settings.music);
      UI.refreshSettings();
    });
    const textBtn = $("setTextSize");
    if (textBtn) textBtn.addEventListener("click", function () {
      G.state.settings.textSize = G.state.settings.textSize === "large" ? "normal" : "large";
      applyComfort();
      UI.refreshSettings();
    });
    const autoTapBtn = $("setAutoTap");
    if (autoTapBtn) autoTapBtn.addEventListener("click", function () {
      G.state.settings.autoTap = !G.state.settings.autoTap;
      UI.refreshSettings();
      SFX.upgrade();
    });
    const colorGrid = $("colorGrid");
    if (colorGrid) colorGrid.addEventListener("click", function (e) {
      const b = e.target && e.target.closest ? e.target.closest(".color-btn") : null;
      if (!b || b.disabled) return;
      const id = b.getAttribute("data-palette");
      const before = Sys.currentPalette().id;
      if (!Sys.equipPalette(id)) { SFX.error(); return; }
      applyComfort();
      buildColorGrid();
      SFX.upgrade();
      UI.toast("🎨 Colors: " + Sys.currentPalette().name, 2200);
      if (id !== before) State.save(G.state);
    });
    const exBtn = $("exportSave");
    if (exBtn) exBtn.addEventListener("click", function () { UI.exportSave(); });
    const imBtn = $("importSave");
    if (imBtn) imBtn.addEventListener("click", function () { const fi = $("importFile"); if (fi) fi.click(); });
    const fi = $("importFile");
    if (fi) fi.addEventListener("change", function (e) { UI.importSave(e); });
    const notifyBtn = $("setNotify");
    if (notifyBtn) notifyBtn.addEventListener("click", async function () {
      const s = G.state.settings;
      if (s.notifications) {
        s.notifications = false;
        UI.refreshSettings();
        if (window.Notify) Notify.sync(G.state);
        State.save(G.state);
        return;
      }
      if (!window.Notify || !Notify.supported()) { UI.toast("Reminders are not supported on this device."); return; }
      const ok = await Notify.enable();
      if (!ok) { SFX.error(); UI.toast("Allow notifications in device settings to use reminders.", 2800); UI.refreshSettings(); return; }
      s.notifications = true;
      UI.refreshSettings();
      if (window.Notify) Notify.sync(G.state);
      State.save(G.state);
      SFX.upgrade();
      UI.toast("Reminders on: daily quests, Rune Storms, weekly challenge, and loot ready.", 2800);
    });
    const bindClick = function (id, fn) { const b = $(id); if (b) b.addEventListener("click", fn); };
    bindClick("cloudConnect", function () { UI.cloudConnect(); });
    bindClick("cloudUpload", function () { UI.cloudUpload(); });
    bindClick("cloudDownload", function () { UI.cloudDownload(); });
    bindClick("cloudNewCode", function () {
      if (!window.Cloud) return;
      const c = $("cloudCode"); if (c) c.value = Cloud.generateCode();
      UI.toast("New code filled in. Tap Upload to save under it.", 2600);
    });
    $("setExport").addEventListener("click", UI.doExport);
    $("setImport").addEventListener("click", UI.doImport);
    $("setWipe").addEventListener("click", UI.confirmWipe);
    $("setClose").addEventListener("click", function () { UI.closeModal("modalSettings"); });
    $("offClose").addEventListener("click", function () { UI.closeModal("modalOffline"); });
    $("prestigeConfirm").addEventListener("click", UI.doPrestige);
    $("prestigeCancel").addEventListener("click", function () { UI.closeModal("modalPrestige"); });

    // close modals on backdrop
    document.querySelectorAll(".modal").forEach(function (m) {
      m.addEventListener("click", function (e) { if (e.target === m) UI.closeModal(m.id); });
    });
    // Escape closes the top window, then the one below it.
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" && e.key !== "Esc") return;
      const onboardShown = !!(el.onboarding && el.onboarding.classList.contains("show"));
      if (!onboardShown && !topOpenModal()) return;
      if (UI.handleBack()) e.preventDefault();
    });
  };

  function bindSetting(btnId, key) {
    const b = $(btnId);
    if (b) b.addEventListener("click", function () {
      G.state.settings[key] = !G.state.settings[key];
      if (key === "sfx") SFX.setEnabled(G.state.settings.sfx);
      if (key === "reducedFx" || key === "batterySaver") applyComfort();
      UI.refreshSettings();
    });
  }

  // one raid tap, wherever it lands (scene, tap deck or Next Goal card body)
  function doTap(x, y) {
    SFX.resume();
          Sys.tap(x, y);
      if (window.Render && Render.swingPlayer) Render.swingPlayer();
      if (window.Render && Render.hitEnemy) Render.hitEnemy();
    SFX.tap(false);
  }

  function onStagePointer(e) {
    if (tab !== "raid" || G.paused) return;
    const r = el.stage.getBoundingClientRect();
    doTap(e.clientX - r.left, e.clientY - r.top);
  }

  function onGoalPointer(e) {
    if (tab !== "raid" || G.paused) return;
    if (e.target && e.target.closest && e.target.closest("button, a, input, select, textarea")) return;
    doTap();
  }

  // --- Tab switching -----------------------------------------------
  UI.setTab = function (name) {
    tab = name;
    document.querySelectorAll("#tabs .tab").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === name);
    });
    const showPanel = name !== "raid";
    el.panel.style.display = showPanel ? "flex" : "none";
    document.querySelectorAll(".panel-pane").forEach(function (p) { p.style.display = "none"; });
    if (name === "forge") { $("panelForge").style.display = "block"; UI.refreshForge(); }
    if (name === "hero") { $("panelHero").style.display = "block"; UI.refreshHero(); }
    if (name === "loot") { $("panelLoot").style.display = "block"; UI.refreshLoot(); }
    if (name === "saga") { $("panelSaga").style.display = "block"; UI.refreshSaga(); }
    if (name === "summary") { if (el.panelSummary) el.panelSummary.style.display = "block"; UI.refreshSummary(); }
    if (name === "raid") UI.refreshNextGoal(true);
    else if (el.nextGoal) el.nextGoal.classList.remove("show");
  };

  // --- Start from splash -------------------------------------------
  UI.startGame = function () {
    UI.started = true;
    Sys.activateWelcomeBoost();
    SFX.resume();
    if (window.Music && G.state.settings.music) Music.setEnabled(true);
    el.splash.classList.add("hidden");
    setTimeout(function () { el.splash.style.display = "none"; }, 450);
    if (window.OB) OB.show();
    if (UI.pendingMilestoneToasts && UI.pendingMilestoneToasts.length) {
      const queued = UI.pendingMilestoneToasts.splice(0);
      queued.forEach(function (msg, i) {
        setTimeout(function () { UI.toast(msg, 4600); }, 1200 + i * 5200);
      });
    }
    if (UI.recoveryNotice) {
      const msg = UI.recoveryNotice; UI.recoveryNotice = null;
      setTimeout(function () { UI.toast(msg, 4800); }, 700);
    }
    UI.maybeBackupReminder();
    UI.openPendingInvite();
    if (UI.cloudNewer) {
      UI.cloudNewer = false;
      setTimeout(function () { UI.toast("☁ A newer cloud save is ready. Open Settings → Cloud Save → Download.", 4800); }, 2400);
    }
  };

  // --- Build static lists ------------------------------------------
  function buildForge() {
    let html = "";
    DATA.UPGRADES.forEach(function (u) {
      html +=
        '<div class="upg" data-id="' + u.id + '">' +
          '<div class="upg-icon">' + u.icon + '</div>' +
          '<div class="upg-body">' +
            '<div class="upg-name">' + u.name + ' <span class="upg-lv" data-lv></span></div>' +
            '<div class="upg-desc">' + u.desc + '</div>' +
          '</div>' +
          '<button class="upg-buy" data-buy><span class="bc"></span></button>' +
        '</div>';
    });
    el.forgeList.innerHTML = html;
    el.forgeList.querySelectorAll(".upg").forEach(function (card) {
      card.querySelector("[data-buy]").addEventListener("click", function () {
        const id = card.dataset.id;
        if (Sys.buyUpgrade(id, buyMode)) { SFX.upgrade(); }
        else { SFX.error(); }
        UI.refreshForge();
      });
    });
  }

  function buildStats() {
    let html = "";
    DATA.STATS.forEach(function (st) {
      html +=
        '<div class="stat" data-id="' + st.id + '">' +
          '<div class="stat-icon" style="color:' + st.color + '">' + st.icon + '</div>' +
          '<div class="stat-body">' +
            '<div class="stat-name">' + st.name + '</div>' +
            '<div class="stat-desc">' + st.desc + '</div>' +
            '<div class="stat-val" data-val>0</div>' +
          '</div>' +
          '<button class="stat-add" data-add>+</button>' +
        '</div>';
    });
    el.statList.innerHTML = html;
    el.statList.querySelectorAll(".stat").forEach(function (row) {
      row.querySelector("[data-add]").addEventListener("click", function () {
        if (Sys.allocStat(row.dataset.id)) { SFX.upgrade(); }
        else { SFX.error(); }
        UI.refreshHero();
      });
    });
  }

  function buildSaga() {
    let html = "";
    DATA.SAGA.forEach(function (s) {
      html +=
        '<div class="saga-upg" data-id="' + s.id + '">' +
          '<div class="upg-icon">' + s.icon + '</div>' +
          '<div class="upg-body">' +
            '<div class="upg-name">' + s.name + ' <span data-lv></span></div>' +
            '<div class="upg-desc">' + s.desc + '</div>' +
          '</div>' +
          '<button class="upg-buy shard" data-buy><span class="bc"></span></button>' +
        '</div>';
    });
    el.sagaList.innerHTML = html;
    el.sagaList.querySelectorAll(".saga-upg").forEach(function (card) {
      card.querySelector("[data-buy]").addEventListener("click", function () {
        if (Sys.buySaga(card.dataset.id)) { SFX.upgrade(); }
        else { SFX.error(); }
        UI.refreshSaga();
      });
    });
    buildBoons();
  }

  function buildBoons() {
    const list = $("boonList");
    if (!list) return;
    let html = "";
    DATA.BOONS.forEach(function (b) {
      html +=
        '<div class="saga-upg boon" data-id="' + b.id + '">' +
          '<div class="upg-icon">' + b.icon + '</div>' +
          '<div class="upg-body">' +
            '<div class="upg-name">' + b.name + ' <span data-lv></span></div>' +
            '<div class="upg-desc">' + b.desc + '</div>' +
          '</div>' +
          '<button class="upg-buy mark" data-buy><span class="bc"></span></button>' +
        '</div>';
    });
    list.innerHTML = html;
    list.querySelectorAll(".boon").forEach(function (card) {
      card.querySelector("[data-buy]").addEventListener("click", function () {
        if (Sys.buyBoon(card.dataset.id)) { SFX.prestige(); UI.refreshSaga(); }
        else { SFX.error(); }
      });
    });
    const ascBtn = $("valAscend");
    if (ascBtn) ascBtn.addEventListener("click", function () {
      if (!Sys.canAscend()) { SFX.error(); return; }
      const gain = Sys.marksAvailable();
      if (window.confirm && !window.confirm("Ascend to Valhalla?\n\nYou will gain ⚡" + gain + " Marks but LOSE your entire Saga: all " + G.state.saga.shards + " shards, all Saga boon levels, and your current run.\n\nValhalla powers are forever.")) return;
      if (Sys.ascend()) { SFX.prestige(); }
    });
  }

  const AB_ART = {
    berserk: "assets/icons/ab_berserk.webp",
    shield: "assets/icons/ab_shield.webp",
    horn: "assets/icons/ab_horn.webp",
    valkyrie: "assets/icons/ab_valkyrie.webp",
  };
  function abIconHtml(id, fallback) {
    const src = id === "ragnarok" ? "assets/icons/ab_ragnarok.webp" : AB_ART[id];
    if (src) return '<img class="ab-art" src="' + src + '" alt="" draggable="false" />';
    return '<span class="ab-icon">' + fallback + "</span>";
  }

  function buildAbilities() {
    let html = "";
    Object.keys(CONFIG.ABILITIES).forEach(function (id) {
      const a = CONFIG.ABILITIES[id];
      html +=
        '<button class="ab-btn locked" data-ab="' + id + '">' +
          abIconHtml(id, a.icon) +
          '<span class="ab-lock">Lv ' + a.unlockLevel + '</span>' +
          '<span class="ab-cd"></span>' +
        '</button>';
    });
    html +=
      '<button class="ab-btn rag" id="ragBtn" aria-label="Ragnarok ultimate">' +
        abIconHtml("ragnarok", "🌩️") +
        '<span class="ab-lock">RAGE</span>' +
        '<span class="ab-cd"></span>' +
      '</button>';
    el.abilities.innerHTML = html;
    abilityEls = {};
    el.abilities.querySelectorAll("[data-ab]").forEach(function (b) {
      const id = b.dataset.ab;
      abilityEls[id] = {
        btn: b, cd: b.querySelector(".ab-cd"), lock: b.querySelector(".ab-lock"),
      };
      b.addEventListener("click", function () {
        if (Sys.activateAbility(id)) SFX.ability();
        else SFX.error();
      });
    });
    const ragBtn = $("ragBtn");
    if (ragBtn) {
      el.ragBtn = ragBtn;
      el.ragCd = ragBtn.querySelector(".ab-cd");
      el.ragLock = ragBtn.querySelector(".ab-lock");
      ragBtn.addEventListener("click", function () {
        if (Sys.unleashRagnarok()) { SFX.boss(); }
        else { SFX.error(); }
      });
    }
  }

  // --- Refresh routines --------------------------------------------
  function buildUnits() {
    if (!el.unitList) return;
    let html = "";
    DATA.UNITS.forEach(function (u) {
      html +=
        '<div class="upg unit" data-unit="' + u.id + '">' +
          '<div class="upg-icon unit-icon"><img src="' + u.icon + '" alt="" onerror="this.outerHTML=\'' + u.emoji + '\'" /></div>' +
          '<div class="upg-body">' +
            '<div class="upg-name">' + u.name + ' <span class="upg-lv" data-count></span></div>' +
            '<div class="upg-desc">' + u.desc + '</div>' +
            '<div class="unit-meta"><span class="unit-tiers" data-tiers></span><span class="unit-train" data-train-lv></span></div>' +
            '<div class="unit-actions">' +
              '<button class="unit-btn" type="button" data-train><span class="ub"></span></button>' +
              '<button class="unit-btn" type="button" data-boost><span class="ub"></span></button>' +
            '</div>' +
          '</div>' +
          '<button class="upg-buy" data-hire><span class="bc"></span></button>' +
        '</div>';
    });
    el.unitList.innerHTML = html;
    el.unitList.querySelectorAll(".unit").forEach(function (card) {
      const id = card.dataset.unit;
      card.querySelector("[data-hire]").addEventListener("click", function () {
        if (Sys.hireUnit(id, buyMode)) { SFX.upgrade(); }
        else { SFX.error(); }
      });
      card.querySelector("[data-train]").addEventListener("click", function () {
        if (Sys.unitTrain(id)) {
          SFX.upgrade();
          UI.toast("⬆ " + DATA.UNIT_BY_ID[id].name + " trained to Lv " + Sys.unitLevel(id) + "!");
        } else { SFX.error(); }
      });
      card.querySelector("[data-boost]").addEventListener("click", function () {
        if (Sys.unitBoost(id)) {
          SFX.upgrade();
          UI.toast("⚡ " + DATA.UNIT_BY_ID[id].name + " rallied: ×2 power for 10 minutes!");
        } else { SFX.error(); }
      });
    });
  }

  UI.refreshForge = function () {
    const gold = G.state.gold;
    el.forgeList.querySelectorAll(".upg").forEach(function (card) {
      const id = card.dataset.id;
      const def = DATA.UPGRADES.find(function (u) { return u.id === id; });
      const lvl = G.state.upgrades[id] || 0;
      card.querySelector("[data-lv]").textContent = "Lv " + lvl;
      const aff = Sys.maxAffordable(id, buyMode === "max" ? 100000 : buyMode);
      const buyBtn = card.querySelector("[data-buy]");
      const label = buyMode === "max"
        ? (aff.count > 0 ? "+" + aff.count + " · 🪙" + fmt(aff.spent) : "🪙" + fmt(Sys.upgradeCost(id, lvl)))
        : "🪙" + fmt(Sys.upgradeCost(id, lvl));
      buyBtn.querySelector(".bc").textContent = label;
      const affordable = buyMode === "max" ? aff.count > 0 : gold >= Sys.upgradeCost(id, lvl);
      buyBtn.classList.toggle("disabled", !affordable);
      card.classList.toggle("maxed", false);
    });
    // warband specialists (roster: rarity tiers, Train level, Rally boost)
    if (el.unitList) el.unitList.querySelectorAll(".unit").forEach(function (card) {
      const id = card.dataset.unit;
      const def = DATA.UNIT_BY_ID[id];
      const entry = Roster.entry(G.state.units && G.state.units[id]);
      const n = Roster.count(entry);
      const locked = !Sys.unitUnlocked(id);
      card.classList.toggle("locked", locked);
      card.querySelector("[data-count]").textContent = "×" + n;
      // rarity badges, highest tier first
      const tiersEl = card.querySelector("[data-tiers]");
      if (tiersEl) {
        let th = "";
        for (let r = Roster.TIER_COUNT - 1; r >= 0; r--) {
          if (!entry.tiers[r]) continue;
          const rd = DATA.RARITY[r];
          th += '<i style="color:' + rd.color + '">' + rd.glyph + " " + rd.name + " ×" + entry.tiers[r] + "</i>";
        }
        tiersEl.innerHTML = th || '<i class="muted">No specialists yet</i>';
      }
      const trainLv = card.querySelector("[data-train-lv]");
      if (trainLv) trainLv.textContent = n > 0 ? "Train Lv " + entry.level + " ×" + Roster.levelMult(entry.level).toFixed(2) : "";
      card.classList.toggle("boosted", Roster.isBoosted(entry));
      const buyBtn = card.querySelector("[data-hire]");
      const trainBtn = card.querySelector("[data-train]");
      const boostBtn = card.querySelector("[data-boost]");
      const setBtn = function (btn, text, disabled) {
        if (!btn) return;
        const ub = btn.querySelector(".ub");
        if (ub) ub.textContent = text;
        btn.classList.toggle("disabled", !!disabled);
        btn.disabled = !!disabled;
      };
      if (locked) {
        buyBtn.querySelector(".bc").textContent = "Lv " + def.unlockLevel;
        buyBtn.classList.add("disabled");
        setBtn(trainBtn, "⬆ Train", true);
        setBtn(boostBtn, "⚡ Rally", true);
        return;
      }
      buyBtn.classList.remove("disabled");
      const aff = Sys.unitMaxAffordable(id, buyMode === "max" ? 100000 : buyMode);
      const label = buyMode === "max"
        ? (aff.count > 0 ? "+" + aff.count + " · 🪙" + fmt(aff.spent) : "🪙" + fmt(Sys.unitCost(id, n)))
        : "🪙" + fmt(Sys.unitCost(id, n));
      buyBtn.querySelector(".bc").textContent = label;
      const affordable = buyMode === "max" ? aff.count > 0 : gold >= Sys.unitCost(id, n);
      buyBtn.classList.toggle("disabled", !affordable);
      // Train (upgrade)
      if (n <= 0) setBtn(trainBtn, "⬆ Train", true);
      else if (Sys.unitTrainMaxed(id)) setBtn(trainBtn, "⬆ Train MAX", true);
      else {
        const tc = Sys.unitTrainCost(id);
        setBtn(trainBtn, "⬆ Train · 🪙" + fmt(tc), gold < tc);
      }
      // Rally (boost ×2 for 10 minutes)
      if (n <= 0) setBtn(boostBtn, "⚡ Rally", true);
      else {
        const left = Sys.unitBoostLeft(id);
        if (left > 0) {
          const mins = Math.floor(left / 60000);
          const secs = Math.floor((left % 60000) / 1000);
          setBtn(boostBtn, "⚡ ×2 " + mins + ":" + (secs < 10 ? "0" : "") + secs, true);
        } else {
          const bcst = Sys.unitBoostCost(id);
          setBtn(boostBtn, "⚡ Rally · 🪙" + fmt(bcst), gold < bcst);
        }
      }
    });
  };

  UI.refreshHero = function () {
    const s = G.state;
    el.unspent.textContent = s.unspentStatPoints;
    el.unspent.classList.toggle("show", s.unspentStatPoints > 0);
    el.statList.querySelectorAll(".stat").forEach(function (row) {
      row.querySelector("[data-val]").textContent = s.stats[row.dataset.id] || 0;
      const can = s.unspentStatPoints > 0;
      row.querySelector("[data-add]").classList.toggle("disabled", !can);
    });
    // derived stats
    const d = G.derived;
    el.derivedStats.innerHTML =
      stat("Tap Damage", '<img class="px-ico sm" src="assets/icons/ui_sword.webp" alt="" />', fmt(d.tapDmg)) +
      stat("Crew DPS", '<img class="px-ico sm" src="assets/icons/ui_axe.webp" alt="" />', fmt(d.crewDps) + "/s") +
      stat("Crit Chance", "🎯", (d.critChance * 100).toFixed(1) + "%") +
      stat("Crit Mult", "💥", d.critMult.toFixed(2) + "x") +
      stat("Longship HP", '<img class="px-ico sm" src="assets/icons/ui_anchor.webp" alt="" />', fmt(d.shipMaxHp)) +
      stat("Gold Bonus", '<img class="px-ico sm" src="assets/icons/ui_coin.webp" alt="" />', "+" + ((d.goldMult - 1) * 100).toFixed(0) + "%") +
      stat("Attack Speed", "🥁", (1 / d.crewInterval).toFixed(2) + "/s") +
      stat("Warband", "⚜️", Sys.totalUnits() + " specialists") +
      stat("Dmg Reduction", "🧿", "-" + ((d.shipDmgReduce || 0) * 100).toFixed(0) + "%") +
      stat("Best Frenzy", "🔥", "x" + (s.totals.maxFrenzy || 0));
    // ability unlock info
    let h = "";
    Object.keys(CONFIG.ABILITIES).forEach(function (id) {
      const a = CONFIG.ABILITIES[id];
      const unlocked = s.level >= a.unlockLevel;
      h += '<div class="ab-info' + (unlocked ? "" : " locked") + '" data-ab="' + id + '">' +
        '<span class="ab-info-icon">' + abIconHtml(id, a.icon) + '</span>' +
        '<div><b>' + a.name + '</b> ' + (unlocked ? "" : '<i>(unlocks Lv ' + a.unlockLevel + ')</i>') +
        '<div class="ab-info-desc">' + a.desc + ' <span class="muted">CD ' + a.cooldownS + 's</span></div></div></div>';
    });
    el.abilityInfo.innerHTML = h;
  };

  // --- Saga Guide and one-time unlock tips -------------------------
  UI.showGuide = function (topicId) {
    const list = el.guideList || $("guideList");
    if (!list || !window.DATA || !DATA.GUIDE_TOPICS) return;
    const s = (window.G && G.state) || {};
    const vst = (window.Sys && Sys.valhallaStatus) ? Sys.valhallaStatus() : null;
    const vh = s.valhalla || { marks: 0, ascensions: 0 };
    let h = "";
    DATA.GUIDE_TOPICS.forEach(function (t) {
      let extra = "";
      if (t.valhalla && vst) {
        if (!vst.revealed) {
          extra = '<div class="guide-status">🔒 Locked: clear Region ' + ((CONFIG.SAGA_MIN_REGION || 2) + 1) + ' and tap SET SAIL FOR NEW LANDS once in the Saga tab. You are in Region ' + ((s.region || 0) + 1) + '.</div>';
        } else if (vst.canAscend) {
          extra = '<div class="guide-status">✅ Ready: ' + vst.marksAvailable + ' ⚡ Mark' + (vst.marksAvailable === 1 ? '' : 's') + ' can be claimed now. Open the Saga tab and tap ASCEND TO VALHALLA.</div>';
        } else {
          extra = '<div class="guide-status">Open in the Saga tab: ' + (vh.marks || 0) + ' ⚡ Marks, ' + (vh.ascensions || 0) + ' ascensions. You have ' + vst.intoMark + ' of ' + vst.perMark + ' lifetime 💎 Shards toward the next Mark — ' + vst.needForNext + ' more to go.</div>';
        }
      }
      h += '<div class="guide-card' + (t.valhalla ? ' guide-valhalla' : '') + (topicId === t.id ? ' guide-focus' : '') + '" data-guide="' + t.id + '"><h3>' + t.icon + ' ' + esc(t.title) + '</h3><p>' + esc(t.text) + '</p>' + extra + '</div>';
    });
    list.innerHTML = h;
    UI.openModal("modalGuide");
    const focus = topicId ? list.querySelector('[data-guide="' + topicId + '"]') : null;
    if (focus && typeof focus.scrollIntoView === "function") {
      try { focus.scrollIntoView({ block: "start" }); } catch (e) {}
    }
  };
  UI.showTip = function (key) {
    const def = DATA.GUIDE_TIPS && DATA.GUIDE_TIPS[key];
    const s = window.G && G.state;
    if (!def || !s || !el.modalTip) return false;
    if (!s.tipsSeen || typeof s.tipsSeen !== "object") s.tipsSeen = {};
    s.tipsSeen[key] = true;
    UI._tipNextAt = Date.now() + 1500;
    UI._tipCooldownUntil = Date.now() + 30000;
    UI._tipGuide = def.guide || "";
    if (el.tipIcon) el.tipIcon.textContent = def.icon;
    if (el.tipTitle) el.tipTitle.textContent = def.title;
    if (el.tipText) el.tipText.textContent = def.text;
    UI.openModal("modalTip");
    if (window.State && State.save) State.save(s);
    return true;
  };
  UI.checkUnlockTips = function (force) {
    const now = Date.now();
    if (!force && UI._tipNextAt && now < UI._tipNextAt) return "";
    if (!force && UI._tipCooldownUntil && now < UI._tipCooldownUntil) return "";
    UI._tipNextAt = now + 1500;
    if (!window.Sys || !window.G || !G.state || G.challengeActive || !window.DATA || !DATA.GUIDE_TIPS) return "";
    const s = G.state;
    if (!force && !UI.started) return "";
    if (el.onboarding && el.onboarding.classList.contains("show")) return "";
    if (document.querySelector && document.querySelector(".modal.show")) return "";
    // Never interrupt a boss, duel or event boss fight with a tip.
    if (G.village && (G.village.isBoss || G.village.isDuel || G.village.isEvent)) return "";
    const seen = (s.tipsSeen && typeof s.tipsSeen === "object") ? s.tipsSeen : {};
    let key = "";
    if (!seen.valhalla && Sys.valhallaStatus && Sys.valhallaStatus().revealed) key = "valhalla";
    else if (!seen.duel && Sys.rivalDuelReady && Sys.rivalDuelReady()) key = "duel";
    else if (!seen.event && Sys.eventBossReady && Sys.eventBossReady()) key = "event";
    else if (!seen.weekly && Sys.pathRevealed && Sys.pathRevealed("weekly")) key = "weekly";
    else if (!seen.storm && Sys.activeStorm && Sys.activeStorm()) key = "storm";
    else if (!seen.cache && Sys.isCacheVillage && Sys.isCacheVillage(s.region || 0, (G.village && G.village.index) || 0) && G.village && !G.village.isBoss && !G.village.isDuel && !G.village.isEvent) key = "cache";
    if (!key) return "";
    return UI.showTip(key) ? key : "";
  };

  UI.refreshSaga = function () {
    const s = G.state;
    const weeklyLocked = !!(Sys.pathRevealed && !Sys.pathRevealed("weekly"));
    if (el.weeklyBanner) {
      el.weeklyBanner.style.display = "";
      el.weeklyBanner.classList.toggle("locked", weeklyLocked);
    }
    if (el.pathBtn) el.pathBtn.style.display = G.challengeActive ? "none" : "";
    // Valhalla stays visible. Before Set Sail it shows what opens it.
    if (el.valhallaBox) el.valhallaBox.classList.remove("path-locked");
    el.sagaShards.textContent = fmt(s.saga.shards);
    el.sagaTotal.textContent = fmt(s.saga.totalEarned);
    const gain = Sys.sagaGain();
    el.sagaGain.textContent = "+" + gain;
    const can = Sys.canPrestige();
    el.sagaBtn.classList.toggle("disabled", !can);
    el.sagaBtn.textContent = G.challengeActive ? "Not available in Weekly Challenge" : (can ? "SET SAIL FOR NEW LANDS" : "Clear Region " + (CONFIG.SAGA_MIN_REGION + 1) + " to unlock");
    if (el.challengeBannerText) {
      const wk = State.weekKey();
      const best = State.challengeBest(wk);
      const saved = State.loadChallenge(wk);
      el.challengeBannerText.textContent = weeklyLocked
        ? "Unlocks after: Treasure Cache chapter · Settings → Help → Weekly Leaderboard opens it now"
        : (G.challengeActive
          ? "Week of " + State.weekLabel(wk) + " — in progress: Region " + (s.highestRegion + 1)
          : (best ? "Week of " + State.weekLabel(wk) + " — your best: Region " + (best.highestRegion + 1) + " · " + best.code
            : (saved ? "Week of " + State.weekLabel(wk) + " — run in progress" : "Week of " + State.weekLabel(wk) + " · Same start for everyone")));
    }
    el.sagaList.querySelectorAll(".saga-upg").forEach(function (card) {
      const id = card.dataset.id;
      const def = DATA.SAGA.find(function (u) { return u.id === id; });
      const lvl = s.saga.upgrades[id] || 0;
      card.querySelector("[data-lv]").textContent = "Lv " + lvl;
      const cost = Sys.sagaCost(id, lvl);
      const b = card.querySelector("[data-buy]");
      b.querySelector(".bc").textContent = "💎 " + cost;
      b.classList.toggle("disabled", s.saga.shards < cost);
    });
    // Valhalla
    const vm = $("valMarks"), va = $("valAsc"), vg = $("valGain"), vb = $("valAscend");
    if (vm) {
      vm.textContent = fmt(s.valhalla.marks);
      va.textContent = s.valhalla.ascensions;
      const vst = Sys.valhallaStatus ? Sys.valhallaStatus() : { revealed: true, marksAvailable: Sys.marksAvailable(), needForNext: CONFIG.ASCEND_SHARDS_PER_MARK, intoMark: 0, perMark: CONFIG.ASCEND_SHARDS_PER_MARK, canAscend: Sys.canAscend() };
      const gain = vst.marksAvailable;
      vg.textContent = "+" + gain;
      vb.classList.toggle("disabled", !vst.canAscend);
      vb.textContent = G.challengeActive ? "Not available in Weekly Challenge" : (!vst.revealed ? "LOCKED — SET SAIL ONCE TO OPEN" : (gain >= 1 ? "ASCEND TO VALHALLA  (+⚡" + gain + ")" : "Earn " + vst.perMark + " lifetime 💎 per ⚡ Mark"));
      const lock = $("valhallaLock"), status = $("valhallaStatus");
      if (lock) lock.textContent = vst.revealed ? (vst.marksAvailable >= 1 ? "READY" : "OPEN") : "LOCKED";
      if (status) {
        status.classList.toggle("ready", !!vst.revealed && vst.marksAvailable >= 1 && !G.challengeActive);
        status.classList.toggle("locked", !vst.revealed);
        if (!vst.revealed) {
          status.innerHTML = "🔒 <b>Locked.</b> Clear Region " + ((CONFIG.SAGA_MIN_REGION || 2) + 1) + " and tap <b>SET SAIL FOR NEW LANDS</b> once. Set Sail opens after you clear Region " + ((CONFIG.SAGA_MIN_REGION || 2) + 1) + ". You are in Region " + ((s.region || 0) + 1) + ".";
        } else if (G.challengeActive) {
          status.innerHTML = "⚡ <b>Open.</b> Ascension is not available in the Weekly Challenge. Your marks carry over from the main saga.";
        } else if (vst.marksAvailable >= 1) {
          status.innerHTML = "✅ <b>Ready to ascend.</b> You can claim " + vst.marksAvailable + " ⚡ Mark" + (vst.marksAvailable === 1 ? "" : "s") + " now. The button below resets your whole Saga and run. Marks and boons stay.";
        } else {
          status.innerHTML = "⚡ <b>Open.</b> You have " + vst.intoMark + " of " + vst.perMark + " lifetime 💎 Shards toward the next Mark. Need " + vst.needForNext + " more. Each Set Sail run earns these Shards.";
        }
      }
      const list = $("boonList");
      if (list) list.style.display = vst.revealed ? "" : "none";
      if (list) list.querySelectorAll(".boon").forEach(function (card) {
        const id = card.dataset.id;
        const def = DATA.BOON_BY_ID[id];
        const rank = Sys.boonRank(id);
        card.querySelector("[data-lv]").textContent = rank >= def.max ? "MAX" : "Rank " + rank + "/" + def.max;
        const b2 = card.querySelector("[data-buy]");
        if (rank >= def.max) { b2.querySelector(".bc").textContent = "MAX"; b2.classList.add("disabled"); }
        else {
          const cost = Sys.boonCost(id);
          b2.querySelector(".bc").textContent = "⚡ " + cost;
          b2.classList.toggle("disabled", s.valhalla.marks < cost);
        }
      });
    }
  };

  function stat(name, icon, val) {
    return '<div class="ds"><span>' + icon + " " + name + '</span><b>' + val + "</b></div>";
  }

  // ============================================================
  //  LOOT / HOARD
  // ============================================================
  function rarityColor(r) { return DATA.RARITY[r].color; }
  function rarityName(r) { return DATA.RARITY[r].name; }
  function fmtAffix(a, level) {
    const def = DATA.AFFIX_BY_ID[a.stat];
    const v = DATA.affixValue(a, level);
    const sign = v >= 0 ? "+" : "";
    if (def.fmt === "pct") return def.icon + " " + def.name + ": " + sign + (v * 100).toFixed(1) + "%";
    return def.icon + " " + def.name + ": " + sign + fmt(v);
  }
  function cmpVal(key, v) {
    switch (key) {
      case "tapDmg": case "crewDps": case "shipMaxHp": return fmt(v);
      case "critChance": return (v * 100).toFixed(1) + "%";
      case "critMult": return v.toFixed(2) + "x";
      case "goldMult": return "+" + ((v - 1) * 100).toFixed(0) + "%";
      case "regenFrac": return (v * 100).toFixed(2) + "%/s";
      case "shipDmgReduce": return "-" + (v * 100).toFixed(0) + "%";
      default: return fmt(v);
    }
  }
  function cmpDelta(key, d) {
    if (Math.abs(d) < 1e-9) return "—";
    const sign = d > 0 ? "+" : "";
    const arrow = d > 0 ? "▲" : "▼";
    switch (key) {
      case "tapDmg": case "crewDps": case "shipMaxHp": return arrow + " " + sign + fmt(d);
      case "critChance": case "regenFrac": return arrow + " " + sign + (d * 100).toFixed(2) + "%";
      case "critMult": return arrow + " " + sign + d.toFixed(2) + "x";
      case "goldMult": return arrow + " " + sign + (d * 100).toFixed(0) + "%";
      case "shipDmgReduce": return arrow + " " + sign + (d * 100).toFixed(0) + "%";
      default: return arrow + " " + sign + fmt(d);
    }
  }
  function fmtCompareRow(r) {
    const cls = r.delta > 1e-9 ? "up" : r.delta < -1e-9 ? "down" : "even";
    return '<div class="dc-row ' + cls + '"><span class="dc-name">' + r.name + '</span>' +
      '<span class="dc-vals">' + cmpVal(r.key, r.before) + ' → ' + cmpVal(r.key, r.after) + '</span>' +
      '<b class="dc-delta">' + cmpDelta(r.key, r.delta) + '</b></div>';
  }

  function buildEquipSlots() {
    let html = "";
    DATA.SLOTS.forEach(function (sl) {
      html +=
        '<div class="eqslot" data-slot="' + sl.id + '">' +
          '<div class="eqslot-icon">' + sl.icon + '</div>' +
          '<div class="eqslot-item"></div>' +
          '<div class="eqslot-name">' + sl.name + '</div>' +
        '</div>';
    });
    el.equipSlots.innerHTML = html;
    el.equipSlots.querySelectorAll(".eqslot").forEach(function (slotEl) {
      slotEl.addEventListener("click", function () {
        const cur = G.state.loot.equipped[slotEl.dataset.slot];
        if (cur) { selectedUid = cur.uid; UI.refreshLoot(); }
      });
    });
  }

  UI.refreshLoot = function () {
    const s = G.state;
    if (!s || !el.equipSlots) return;
    el.lootRunes.textContent = fmt(s.loot.runes);
    el.invCap.textContent = CONFIG.LOOT_INV_CAP;
    el.invCount.textContent = s.loot.inventory.length;

    el.equipSlots.querySelectorAll(".eqslot").forEach(function (slotEl) {
      const it = s.loot.equipped[slotEl.dataset.slot];
      const itemDiv = slotEl.querySelector(".eqslot-item");
      if (it) {
        slotEl.classList.add("filled");
        slotEl.classList.toggle("sel", it.uid === selectedUid);
        slotEl.style.borderColor = rarityColor(it.rarity);
        itemDiv.innerHTML = '<span class="eq-name" style="color:' + rarityColor(it.rarity) + '">' + DATA.RARITY[it.rarity].glyph + " " + it.name + '</span>' +
          '<span class="eq-lv">+' + it.level + '</span>';
      } else {
        slotEl.classList.remove("filled", "sel");
        slotEl.style.borderColor = "";
        itemDiv.innerHTML = '<span class="eq-empty">empty</span>';
      }
    });

    const inv = s.loot.inventory.slice().sort(function (a, b) { return Sys.itemPower(b) - Sys.itemPower(a); });
    let html = "";
    if (!inv.length) html = '<div class="empty-state">No items yet — raid villages and defeat Boss Lairs to find loot!</div>';
    inv.forEach(function (it) {
      const sel = it.uid === selectedUid ? " selected" : "";
      html +=
        '<div class="inv-item r' + it.rarity + sel + '" data-uid="' + it.uid + '">' +
          '<div class="inv-bar" style="background:' + rarityColor(it.rarity) + '"></div>' +
          '<div class="inv-body">' +
            '<div class="inv-name" style="color:' + rarityColor(it.rarity) + '">' + it.name + '</div>' +
            '<div class="inv-sub">' + DATA.SLOT_BY_ID[it.slot].name + " · " + DATA.RARITY[it.rarity].glyph + " " + rarityName(it.rarity) + " · +" + it.level + (it.unique ? " · 💠" : "") + (it.set && DATA.GEAR_SET_BY_ID && DATA.GEAR_SET_BY_ID[it.set] ? " · " + DATA.GEAR_SET_BY_ID[it.set].icon : "") + (it.locked ? " · 🔒" : "") + '</div>' +
          '</div>' +
        '</div>';
    });
    el.invList.innerHTML = html;
    el.invList.querySelectorAll(".inv-item").forEach(function (node) {
      node.addEventListener("click", function () {
        selectedUid = parseInt(node.dataset.uid, 10);
        UI.refreshLoot();
      });
    });
    UI.refreshLootTools();
    UI.refreshItemDetail();
  };

  UI.refreshItemDetail = function () {
    if (selectedUid == null) {
      el.itemDetail.innerHTML = '<div class="empty-state subtle">Tap an item to inspect, equip, sell, salvage, lock, or enchant it.</div>';
      return;
    }
    const s = G.state;
    let it = null, equipped = false, slot = null;
    const invItem = s.loot.inventory.find(function (i) { return i.uid === selectedUid; });
    if (invItem) it = invItem;
    else {
      for (const sl in s.loot.equipped) {
        if (s.loot.equipped[sl] && s.loot.equipped[sl].uid === selectedUid) { it = s.loot.equipped[sl]; equipped = true; slot = sl; break; }
      }
    }
    if (!it) { selectedUid = null; el.itemDetail.innerHTML = ""; return; }
    const R = DATA.RARITY[it.rarity];
    const locked = !!it.locked;
    let aff = "";
    it.affixes.forEach(function (a) { aff += '<div class="detail-affix">' + fmtAffix(a, it.level) + '</div>'; });
    let special = "";
    if (it.unique && DATA.UNIQUE_BY_ID && DATA.UNIQUE_BY_ID[it.unique]) {
      const u = DATA.UNIQUE_BY_ID[it.unique];
      special += '<div class="detail-power">' + u.icon + ' <b>Unique power:</b> ' + u.powerText + '</div>';
    }
    if (it.set && DATA.GEAR_SET_BY_ID && DATA.GEAR_SET_BY_ID[it.set]) {
      const gs = DATA.GEAR_SET_BY_ID[it.set];
      const cnt = Sys.equippedSetCounts ? (Sys.equippedSetCounts()[it.set] || 0) : 0;
      special += '<div class="detail-set"><b>' + gs.icon + ' ' + gs.name + '</b> <span>' + cnt + '/3 equipped' + (equipped ? "" : " · equip to count") + '</span>' +
        '<div class="set-bonus' + (cnt >= 2 ? " on" : "") + '">(2) ' + gs.bonus2.desc + '</div>' +
        '<div class="set-bonus' + (cnt >= 3 ? " on" : "") + '">(3) ' + gs.bonus3.desc + '</div></div>';
    }
    // real stat comparison against the item currently in that slot
    let cmp = "";
    if (!equipped) {
      const rows = Sys.compareEquip(it);
      const shown = rows.filter(function (r) { return Math.abs(r.delta) > 1e-6; });
      cmp = '<div class="detail-compare"><div class="dc-title">Compared with equipped</div>' +
        (shown.length ? shown.map(fmtCompareRow).join("") : '<div class="dc-row even"><span class="dc-name">No stat change</span><b class="dc-delta">—</b></div>') +
        '</div>';
    }
    const cost = Sys.enchantCost(it);
    const maxed = it.level >= CONFIG.LOOT_ENCHANT_MAX_LEVEL;
    const canEnchant = !maxed && s.loot.runes >= cost.runes && s.gold >= cost.gold;
    let actions = "";
    if (equipped) {
      actions += '<button class="loot-act" data-act="unequip">Unequip</button>';
    } else {
      actions += '<button class="loot-act primary" data-act="equip">Equip</button>';
      if (!it.unique) {
        actions += '<button class="loot-act' + (locked ? " disabled" : "") + '" data-act="sell">Sell · 🪙' + fmt(Sys.sellValue(it)) + '</button>';
        actions += '<button class="loot-act' + (locked ? " disabled" : "") + '" data-act="salvage">Salvage · 🔮' + Sys.salvageValue(it) + '</button>';
      }
    }
    actions += '<button class="loot-act' + (locked ? " locked" : "") + '" data-act="lock">' + (locked ? "🔒 Locked" : "🔓 Lock") + '</button>';
    actions += '<button class="loot-act ' + (maxed ? "disabled" : (canEnchant ? "primary" : "")) + '" data-act="enchant">' +
      (maxed ? "Max Level" : "Enchant +1 · 🔮" + cost.runes + " · 🪙" + fmt(cost.gold)) + '</button>';

    el.itemDetail.innerHTML =
      '<div class="detail-head" style="color:' + R.color + '">' + it.name + ' <span class="detail-lv">+' + it.level + '</span></div>' +
      '<div class="detail-sub">' + DATA.SLOT_BY_ID[it.slot].name + " · " + R.glyph + " " + R.name + (it.unique ? ' · 💠 Unique' : '') + (it.set && DATA.GEAR_SET_BY_ID[it.set] ? ' · ' + DATA.GEAR_SET_BY_ID[it.set].icon + ' Set' : '') + (equipped ? ' · <i>Equipped</i>' : '') + (locked ? ' · <i>Locked</i>' : '') + '</div>' +
      aff + special + cmp + '<div class="detail-actions">' + actions + '</div>';

    el.itemDetail.querySelectorAll("[data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        const act = b.dataset.act;
        if (act === "equip") { Sys.equipItem(it.uid) ? SFX.upgrade() : SFX.error(); }
        else if (act === "unequip") { Sys.unequip(slot) ? SFX.upgrade() : SFX.error(); }
        else if (act === "lock") { Sys.toggleLock(it.uid); SFX.upgrade(); UI.refreshLoot(); return; }
        else if (act === "sell") {
          if (it.locked) { SFX.error(); UI.toast("Item is locked. Unlock it first."); return; }
          const r = Sys.sellItem(it.uid); if (r) { SFX.upgrade(); UI.toast("Sold for 🪙" + fmt(r.gold)); selectedUid = null; } else SFX.error();
        }
        else if (act === "salvage") {
          if (it.locked) { SFX.error(); UI.toast("Item is locked. Unlock it first."); return; }
          const r = Sys.salvageItem(it.uid); if (r) { SFX.upgrade(); UI.toast("Salvaged for 🔮" + r.runes + " runes"); selectedUid = null; } else SFX.error();
        }
        else if (act === "enchant") { if (Sys.enchantItem(it.uid)) { SFX.upgrade(); UI.toast("Enchanted to +" + it.level + "!"); } else SFX.error(); }
        UI.refreshLoot();
      });
    });
  };

  // ============================================================
  //  DAILY QUESTS
  // ============================================================
  UI.refreshDailies = function () {
    const s = G.state;
    if (!s || !s.dailies) { Sys.dailyRollover(); }
    const d = s.dailies;
    if (!d) { el.dailyList.innerHTML = ""; return; }
    el.dailyStreak.textContent = d.streak || 0;
    if (el.dailyRepair) {
      const left = Sys.streakRepairsLeft();
      if (d.repair && left > 0) {
        const missed = d.repair.missedDays
          ? (d.repair.missedDays === 1 ? "1 day" : d.repair.missedDays + " days") + " missed · "
          : "";
        el.dailyRepair.style.display = "block";
        el.dailyRepair.innerHTML =
          '<span class="dr-copy">💔 Your <b>' + d.repair.streak + '-day</b> streak broke. <span class="dr-left">' +
            missed + left + " repair" + (left === 1 ? "" : "s") + " left this week" +
          '</span></span>' +
          '<button id="dailyRepairBtn" class="dr-btn" type="button">Repair streak</button>';
        const rb = el.dailyRepair.querySelector("#dailyRepairBtn");
        if (rb) rb.addEventListener("click", function () {
          const r = Sys.repairDailyStreak();
          if (r) { SFX.level(); UI.toast("🔥 Streak repaired! Back to " + r.streak + ".", 2400); }
          else SFX.error();
          UI.refreshDailies();
          updateDailyBadge();
        });
      } else {
        el.dailyRepair.style.display = "none";
        el.dailyRepair.innerHTML = "";
      }
    }
    let html = "";
    d.quests.forEach(function (q, i) {
      const prog = Math.min(q.goal, q.progress || 0);
      const done = prog >= q.goal;
      const claimable = done && !q.claimed;
      const rewardTxt = (q.reward.runes ? "🔮" + q.reward.runes + "  " : "") + (q.reward.shards ? "💎" + q.reward.shards + "  " : "") + "+ 🪙 bonus";
      html +=
        '<div class="daily-q' + (q.claimed ? " claimed" : "") + '">' +
          '<div class="dq-head"><b>' + q.verb + " " + q.goal + " " + q.noun + '</b><span class="dq-reward">' + rewardTxt + '</span></div>' +
          '<div class="dq-bar"><div class="dq-fill" style="width:' + (prog / q.goal * 100) + '%"></div><span class="dq-text">' + prog + '/' + q.goal + '</span></div>' +
          (q.claimed
            ? '<button class="dq-claim done" disabled>✓ Claimed</button>'
            : '<button class="dq-claim' + (claimable ? "" : " disabled") + '" data-dq="' + i + '">' + (claimable ? "Claim" : "In progress") + '</button>') +
        '</div>';
    });
    el.dailyList.innerHTML = html;
    el.dailyList.querySelectorAll("[data-dq]").forEach(function (b) {
      b.addEventListener("click", function () {
        const idx = parseInt(b.dataset.dq, 10);
        const r = Sys.claimDaily(idx);
        if (r) { SFX.level(); UI.toast("Quest complete!  +🔮" + r.runes + (r.shards ? "  💎" + r.shards : "") + "  +🪙" + fmt(r.gold), 2200); }
        else SFX.error();
        UI.refreshDailies();
      });
    });
  };

  function updateDailyBadge() {
    const s = G.state;
    if (!s || !s.dailies || !el.dailyBtn) { if (el.dailyBtn) el.dailyBtn.classList.remove("badge"); return; }
    const any = s.dailies.quests.some(function (q) { return !q.claimed && (q.progress || 0) >= q.goal; }) ||
      (!!s.dailies.repair && Sys.streakRepairsLeft() > 0);
    el.dailyBtn.classList.toggle("badge", any);
  }

  // ============================================================
  //  STAT PRESETS
  // ============================================================
  function buildPresets() {
    if (!el.presetRow) return;
    const presets = [
      { id: "tap", label: "⚔️ Tap", w: { str: 2, fot: 1 } },
      { id: "crew", label: "🪓 Crew", w: { led: 2, fot: 1 } },
      { id: "tank", label: "🛡️ Tank", w: { vit: 2, led: 1 } },
      { id: "balanced", label: "⚖️ Balanced", w: { str: 1, led: 1, vit: 1, fot: 1 } },
    ];
    let html = "";
    presets.forEach(function (p) {
      html += '<button class="preset-btn" data-preset="' + p.id + '">' + p.label + "</button>";
    });
    el.presetRow.innerHTML = html;
    el.presetRow.querySelectorAll("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        const def = presets.find(function (x) { return x.id === b.dataset.preset; });
        const n = Sys.applyStatPreset(def.w);
        if (n > 0) { SFX.upgrade(); UI.toast("Allocated " + n + " points (" + def.label + ")."); }
        else SFX.error();
        UI.refreshHero();
      });
    });
  }

  // ============================================================
  //  AWAY GOAL (offline raid focus)
  // ============================================================
  function buildAwayGoals() {
    if (!el.awayGoalRow) return;
    let html = "";
    DATA.AWAY_GOALS.forEach(function (g) {
      html += '<button class="goal-btn" type="button" data-agoal="' + g.id + '">' + g.icon + " " + g.name + "</button>";
    });
    el.awayGoalRow.innerHTML = html;
    el.awayGoalRow.querySelectorAll("[data-agoal]").forEach(function (b) {
      b.addEventListener("click", function () {
        const id = b.dataset.agoal;
        const def = DATA.AWAY_GOAL_BY_ID[id];
        if (!def) return;
        G.state.offlineGoal = id;
        SFX.upgrade();
        UI.refreshAwayGoals();
        UI.toast(def.icon + " Away goal set to " + def.name + " — " + def.desc, 2800);
      });
    });
    UI.refreshAwayGoals();
  }
  UI.refreshAwayGoals = function () {
    if (!el.awayGoalRow) return;
    const cur = (G.state && G.state.offlineGoal) || "gold";
    el.awayGoalRow.querySelectorAll("[data-agoal]").forEach(function (b) {
      b.classList.toggle("on", b.dataset.agoal === cur);
    });
    const def = DATA.AWAY_GOAL_BY_ID[cur] || DATA.AWAY_GOALS[0];
    if (el.awayGoalNote) el.awayGoalNote.textContent = "While you are away, your crew keeps raiding. " + def.desc + " The crew hauls home gold, XP, caches, and gear — choose what they focus on.";
  };

  // ============================================================
  //  SAGA PATH (guided first week)
  // ============================================================
  UI.showPath = function () {
    if (!el.modalPath || !el.pathList) return;
    if (G.challengeActive) { UI.toast("Saga Path is for your main saga — finish or exit the Weekly Challenge first.", 2800); return; }
    if (window.Sys && Sys.checkSagaPath) Sys.checkSagaPath();
    const list = (window.Sys && Sys.pathStatus) ? Sys.pathStatus() : [];
    const doneCount = list.filter(function (x) { return x.state === "done"; }).length;
    if (el.pathCount) el.pathCount.textContent = doneCount + "/" + list.length;
    let html = "";
    list.forEach(function (st) {
      const c = st.chapter;
      const r = c.reward || {};
      const rtxt = ((r.shards ? "💎" + r.shards + " " : "") + (r.runes ? "🔮" + r.runes + " " : "") + (r.goldFactor ? "🪙 bonus" : "")).trim();
      if (st.state === "done") {
        html += '<div class="path-ch done"><span class="pc-icon">' + c.icon + '</span><div class="pc-body"><b>' + c.title + '</b><span>✓ Complete · ' + rtxt + '</span></div></div>';
      } else if (st.state === "current") {
        html += '<div class="path-ch current"><span class="pc-icon">' + c.icon + '</span><div class="pc-body"><b>' + c.title + '</b>' +
          '<p>' + c.text + '</p>' +
          '<div class="pc-goal">Goal: ' + c.goal + ' · Reward: ' + rtxt + '</div>' +
          '<div class="dq-bar"><div class="dq-fill" style="width:' + Math.round(st.progress * 100) + '%"></div><span class="dq-text">' + Math.round(st.progress * 100) + '%</span></div>' +
          '</div></div>';
      } else {
        html += '<div class="path-ch locked"><span class="pc-icon">🔒</span><div class="pc-body"><b>Chapter ' + (st.index + 1) + ' · Sealed</b><span>Finish the chapter above to reveal it.</span></div></div>';
      }
    });
    el.pathList.innerHTML = html;
    UI.openModal("modalPath");
  };

  // ============================================================
  //  ACHIEVEMENTS
  // ============================================================
  UI.refreshAchievements = function () {
    const s = G.state;
    const unlocked = {};
    s.achievements.forEach(function (id) { unlocked[id] = true; });
    el.achCount.textContent = s.achievements.length + "/" + DATA.ACHIEVEMENTS.length;
    let html = "";
    DATA.ACHIEVEMENTS.forEach(function (a) {
      const got = !!unlocked[a.id];
      const rewardTxt = (a.reward.shards ? "💎" + a.reward.shards + " " : "") + (a.reward.runes ? "🔮" + a.reward.runes + " " : "") + (a.reward.goldFactor ? "🪙" : "");
      html +=
        '<div class="ach' + (got ? " done" : "") + '">' +
          '<div class="ach-icon">' + (got ? a.icon : "🔒") + "</div>" +
          '<div class="ach-body">' +
            '<div class="ach-name">' + a.name + '</div>' +
            '<div class="ach-desc">' + a.desc + '</div>' +
          '</div>' +
          '<div class="ach-reward">' + rewardTxt + '</div>' +
        '</div>';
    });
    el.achList.innerHTML = html;
  };

  // ============================================================
  //  LOOT TOOLS STATE
  // ============================================================
  UI.refreshLootTools = function () {
    if (el.ltAutoState) el.ltAutoState.textContent = G.state.settings.autoEquip ? "On" : "Off";
    if (el.ltAutoToggle) el.ltAutoToggle.classList.toggle("active", G.state.settings.autoEquip);
  };

  // ============================================================
  //  ONBOARDING (first-time coach)
  // ============================================================
  const OB = (global.OB = {});
  OB.steps = [
    { icon: "⚔️", title: "Raid the Coast", text: "Tap anywhere on the raid screen to strike — the dark strip under the fighters is easy for your thumb. Keep tapping to build a COMBO for big damage!" },
    { icon: "🪓", title: "Your Warband", text: "Your crew attacks automatically. Watch the Longship bar — if it falls, reinforce with Armor & Rations." },
    { icon: "🔨", title: "The Forge", text: "Spend plundered gold on upgrades. Tap x1 / x10 / MAX to buy in bulk. Later, hire specialists at the bottom of the Forge." },
    { icon: "🧔", title: "Level Up & Loot", text: "Earn XP, then spend stat points in the Hero tab. Villages and Bosses drop gear: equip it, salvage the rest for runes, and Enchant your favourites." },
    { icon: "🧭", title: "Routes, Oaths & Storms", text: "Each new region asks you to pick a route and an oath. Routes trade safety for gold; oaths change a rule. On weekends a Rune Storm adds a bonus." },
    { icon: "🌀", title: "Endless Saga", text: "Each region ends at a Jarl's fortress, and each land is harder than the last. Reach Region 3 to Set Sail and earn permanent Saga Shards. The ⚡ Valhalla box sits at the bottom of the Saga tab: it shows LOCKED and what opens it, then OPEN and your Shard progress, then READY when you can Ascend for boons that never reset." },
    { icon: "🥇", title: "Weekly Leaderboard", text: "The Weekly Leaderboard (the Weekly Saga Challenge) gives everyone the same start. Open it from Settings → Help → Weekly Leaderboard, from the Summary tab, or from the Saga tab once the Saga Path reveals that card. Finish a run, then add a friend's score code to your board and race them." },
    { icon: "📖", title: "Your Summary", text: "Tap Summary any time for a plain view of the game, how your saga is going, and your next goal. The ❓ Icon Legend button there explains the icons on the screen. The 📖 Saga Guide (Summary or Settings → Help) explains every system, including Valhalla." },
  ];
  OB.show = function () {
    if (!el.onboarding) return;
    if (G.state.onboarding.dismissed) return;
    OB.render();
    el.onboarding.classList.add("show");
  };
  OB.render = function () {
    const step = G.state.onboarding.step || 0;
    const s = OB.steps[step] || OB.steps[0];
    el.obIcon.textContent = s.icon;
    el.obTitle.textContent = s.title;
    el.obText.textContent = s.text;
    el.obNext.textContent = step >= OB.steps.length - 1 ? "Begin Raiding" : "Next";
    let dots = "";
    for (let i = 0; i < OB.steps.length; i++) dots += '<span class="ob-dot' + (i === step ? " on" : "") + '"></span>';
    el.obDots.innerHTML = dots;
  };
  OB.next = function () {
    SFX.upgrade();
    G.state.onboarding.step = (G.state.onboarding.step || 0) + 1;
    if (G.state.onboarding.step >= OB.steps.length) { OB.skip(); return; }
    OB.render();
  };
  OB.skip = function () {
    G.state.onboarding.dismissed = true;
    if (el.onboarding) el.onboarding.classList.remove("show");
    State.save(G.state);
  };

  function buildColorGrid() {
    const grid = $("colorGrid");
    if (!grid || typeof DATA === "undefined" || !DATA.PALETTES || !window.Sys || !Sys.currentPalette) return;
    const cur = Sys.currentPalette().id;
    let h = "";
    DATA.PALETTES.forEach(function (p) {
      const un = Sys.paletteUnlocked(p.id);
      h += '<button class="color-btn' + (un ? "" : " locked") + (cur === p.id ? " selected" : "") + '" type="button" data-palette="' + p.id + '"' + (un ? "" : " disabled") +
        ' style="--c1:' + p.vars.gold + ';--c2:' + p.vars.goldSoft + ';--c3:' + p.vars.bg2 + '">' +
        '<span class="color-swatch" aria-hidden="true"><i></i><i></i><i></i></span>' +
        '<b>' + p.icon + ' ' + p.name + '</b>' +
        '<span>' + (cur === p.id ? "✔ Equipped" : un ? "Tap to equip" : "🔒 " + p.need) + '</span></button>';
    });
    grid.innerHTML = h;
  }

  UI.refreshSettings = function () {
    const s = G.state.settings;
    $("setSfx").classList.toggle("on", s.sfx);
    $("setMusic").classList.toggle("on", s.music);
    $("setHaptics").classList.toggle("on", s.haptics);
    $("setFx").classList.toggle("on", !!s.reducedFx);
    const bat = $("setBattery"); if (bat) bat.classList.toggle("on", !!s.batterySaver);
    const nb = $("setNotify"); if (nb) nb.classList.toggle("on", !!s.notifications);
    const tx = $("setTextSize");
    if (tx) {
      const large = s.textSize === "large";
      tx.classList.toggle("on", large);
      tx.textContent = "🔤 Text Size: " + (large ? "Large" : "Normal");
    }
    const at = $("setAutoTap");
    if (at) {
      at.classList.toggle("on", !!s.autoTap);
      at.textContent = "🤖 Auto-Tap: " + (s.autoTap ? "On" : "Off");
    }
    buildColorGrid();
    applyComfort();
    const bi = $("backupInfo");
    if (bi) {
      const last = (G.state.meta && G.state.meta.lastExportAt) || 0;
      bi.textContent = "Rolling auto-backup is on. Last manual backup: " + (last ? new Date(last).toLocaleDateString() : "never") + ".";
    }
    const ci = $("cloudCode");
    if (ci && !ci.value && window.Cloud) ci.value = Cloud.getCode();
    if (UI.refreshAwayGoals) UI.refreshAwayGoals();
    if (UI.refreshCloud) UI.refreshCloud();
  };
  // Tests and support tools can read the buffer without copying the full report.
  UI.recentErrors = function () { return (UI.errorLog || []).slice(-5); };

  // --- Next goal guide ---------------------------------------------
  // Pick the closest one of: next ability/unit unlock, Set Sail unlock,
  // region boss (or the boss you are fighting), or next upgrade.
  // Progress is a 0..1 fraction; ties keep the earlier candidate
  // (unlock, then boss, then upgrade).
  UI.getNextGoal = function (s, inChallenge) {
    s = s || (global.G && G.state);
    if (!s) return null;
    const inCh = inChallenge == null ? !!(global.G && G.challengeActive) : !!inChallenge;
    const level = s.level || 1;
    const gold = s.gold || 0;
    const candidates = [];

    Object.keys(CONFIG.ABILITIES).forEach(function (id) {
      const a = CONFIG.ABILITIES[id];
      if (level >= a.unlockLevel) return;
      const left = a.unlockLevel - level;
      candidates.push({
        kind: "unlock", icon: a.icon, title: a.name,
        detail: "Lv " + a.unlockLevel + " · " + left + " level" + (left === 1 ? "" : "s") + " to go",
        action: "hero", button: "Hero", selector: '.ab-info[data-ab="' + id + '"]',
        aria: "Open Hero for " + a.name,
        progress: level / a.unlockLevel,
      });
    });
    DATA.UNITS.forEach(function (u) {
      if (level >= u.unlockLevel) return;
      const left = u.unlockLevel - level;
      candidates.push({
        kind: "unlock", icon: u.emoji || "⚜️", title: u.name,
        detail: "Lv " + u.unlockLevel + " · " + left + " level" + (left === 1 ? "" : "s") + " to go",
        action: "forge", button: "Forge", selector: '.upg[data-unit="' + u.id + '"]',
        aria: "Open Forge for " + u.name,
        progress: level / u.unlockLevel,
      });
    });
    if (!inCh && (s.highestRegion || 0) < CONFIG.SAGA_MIN_REGION) {
      const region = s.region || 0;
      candidates.push({
        kind: "unlock", icon: "🌀", title: "Set Sail",
        detail: "Reach Region " + (CONFIG.SAGA_MIN_REGION + 1) + " · now Region " + (region + 1),
        action: "saga", button: "Saga", selector: ".saga-banner",
        aria: "Open Saga for Set Sail",
        progress: Math.min(1, region / CONFIG.SAGA_MIN_REGION),
      });
    }
    const idx = s.villageIndex || 0;
    const atBoss = idx >= CONFIG.BOSS_INDEX;
    const left = Math.max(0, CONFIG.BOSS_INDEX - idx);
    candidates.push({
      kind: "boss", icon: "☠", title: "", region: s.region || 0,
      detail: atBoss ? "Boss lair · Defeat for the Jarl's Chest"
        : "Village " + (idx + 1) + "/" + CONFIG.VILLAGES_PER_REGION + " · " + left + " to go",
      action: "map", button: "Map",
      progress: atBoss ? 1 : idx / CONFIG.BOSS_INDEX,
    });
    let bestUpg = null;
    DATA.UPGRADES.forEach(function (u) {
      const lvl = (s.upgrades && s.upgrades[u.id]) || 0;
      const cost = Sys.upgradeCost(u.id, lvl);
      if (!(cost > 0)) return;
      const rem = Math.max(0, Math.ceil(cost - gold));
      const progress = Math.min(1, gold / cost);
      const cand = { id: u.id, level: lvl, cost: cost, rem: rem, progress: progress };
      const tied = bestUpg && Math.abs(progress - bestUpg.progress) <= 1e-9;
      if (!bestUpg || progress > bestUpg.progress + 1e-9 ||
          (tied && (lvl < bestUpg.level || (lvl === bestUpg.level && cost < bestUpg.cost)))) {
        bestUpg = cand;
      }
    });
    if (bestUpg) {
      const def = DATA.UPGRADES.find(function (u) { return u.id === bestUpg.id; });
      candidates.push({
        kind: "upgrade", icon: def.icon, title: def.name,
        detail: "Lv " + bestUpg.level + (bestUpg.rem <= 0 ? " · Ready · 🪙" + fmt(bestUpg.cost)
          : " · 🪙" + fmt(bestUpg.cost) + " · " + fmt(bestUpg.rem) + " to go"),
        action: "forge", button: "Forge", selector: '.upg[data-id="' + def.id + '"]',
        aria: "Open Forge for " + def.name,
        progress: bestUpg.progress,
      });
    }

    let best = null;
    candidates.forEach(function (c) {
      if (!best || c.progress > best.progress + 1e-9) best = c;
    });
    if (best && best.kind === "boss") {
      // Build the boss name only when the boss goal wins.
      best.title = Sys.genVillage(best.region, CONFIG.BOSS_INDEX).name;
      best.aria = "Open Saga chart for " + best.title;
      delete best.region;
    }
    return best;
  };

  UI.refreshNextGoal = function (force) {
    if (!el.nextGoal) return;
    if (tab !== "raid") { el.nextGoal.classList.remove("show"); return; }
    const now = Date.now();
    if (!force && goalRefreshAt && now - goalRefreshAt < 400) return;
    goalRefreshAt = now;
    const goal = UI.getNextGoal(G.state, G.challengeActive);
    nextGoalState = goal;
    if (!goal) { el.nextGoal.classList.remove("show"); return; }
    const key = goal.kind + "|" + goal.icon + "|" + goal.title + "|" + goal.detail + "|" + goal.button + "|" + goal.action + "|" + (goal.aria || "");
    if (key !== goalKey) {
      goalKey = key;
      el.ngIcon.textContent = goal.icon;
      el.ngKind.textContent = goal.kind;
      el.ngTitle.textContent = goal.title;
      el.ngDetail.textContent = goal.detail;
      el.ngGo.textContent = goal.button;
      el.ngGo.setAttribute("aria-label", goal.aria || goal.button);
    }
    el.nextGoal.classList.add("show");
  };

  UI.focusGoalTarget = function (selector) {
    if (!selector) return;
    const node = document.querySelector(selector);
    if (!node) return;
    node.classList.add("goal-focus");
    if (typeof node.scrollIntoView === "function") {
      try {
        node.scrollIntoView({ block: "center", behavior: document.body.classList.contains("reduce-motion") ? "auto" : "smooth" });
      } catch (e) {}
    }
    setTimeout(function () { node.classList.remove("goal-focus"); }, 1800);
  };

  UI.goalGo = function () {
    const goal = nextGoalState;
    if (!goal) return;
    if (goal.action === "map") { UI.showMap(); return; }
    if (goal.action === "forge") UI.setTab("forge");
    else if (goal.action === "hero") UI.setTab("hero");
    else if (goal.action === "saga") UI.setTab("saga");
    UI.focusGoalTarget(goal.selector);
  };

  // --- Per-frame HUD update ----------------------------------------
  UI.update = function () {
    const s = G.state;
    const d = G.derived;
    if (!s || !d) return;
    const v = G.village;
    // gold pop: scale-bump the counter whenever gold jumps meaningfully
    el.goldVal.textContent = fmt(s.gold);
    if (UI._lastGold != null && s.gold > UI._lastGold * 1.001 + 1) {
      el.gold.classList.remove("pop");
      void el.gold.offsetWidth; // restart animation
      el.gold.classList.add("pop");
    }
    UI._lastGold = s.gold;
    el.shardVal.textContent = fmt(s.saga.shards);
    el.levelBadge.textContent = "LVL " + s.level;
    const need = F.xpForLevel(s.level);
    el.xpFill.style.width = Math.min(100, (s.xp / need) * 100) + "%";
    el.xpText.textContent = fmt(s.xp) + " / " + fmt(need) + " XP";
    if (el.challengeBar) {
      if (G.challengeActive) {
        const wk = State.weekKey();
        const liveRes = Sys.challengeResult(s);
        const topRival = topRivalFor(wk);
        el.challengeBar.style.display = "flex";
        let barText = "⚔ R" + (s.region + 1) + " V" + (s.villageIndex + 1);
        if (topRival) {
          const passed = State.challengeScoreOf(liveRes) > State.challengeScoreOf(topRival);
          barText += " · Rival: R" + (topRival.highestRegion + 1) + " V" + (topRival.villageIndex + 1) + (passed ? " ✓ Passed" : "");
        }
        el.challengeBarText.textContent = barText;
        if (State.checkRivalBeaten) {
          const beaten = State.checkRivalBeaten(wk, liveRes);
          if (beaten) { SFX.level(); UI.toast("🏁 You passed " + (beaten.label || "your rival") + "! Region " + (s.highestRegion + 1) + " · Village " + (s.villageIndex + 1) + ".", 3400); }
        }
      } else {
        el.challengeBar.style.display = "none";
      }
    }
    const regName = DATA.regionName(s.region);
    const rt = Sys.currentRoute ? Sys.currentRoute() : null;
    const oath = Sys.currentOath ? Sys.currentOath(s) : null;
    el.regionBadge.innerHTML = '<span class="rb-name">' + regName + "</span>" +
      '<span class="rb-sub">Village ' + (s.villageIndex + 1) + "/" + CONFIG.VILLAGES_PER_REGION +
      (v && v.isBoss ? (v.isEvent ? " · EVENT" : " · BOSS") : "") +
      (v && v.mod && v.mod.id !== "none" ? " · " + v.mod.name : "") +
      (rt && rt.id !== "calm" ? " · " + rt.name : "") +
      (oath && oath.id !== "none" ? " · " + oath.name : "") +
      (Sys.isCacheVillage && Sys.isCacheVillage(s.region, s.villageIndex) ? " · CACHE" : "") +
      "</span>";
    // map button glows when a treasure cache is within scouting range ahead
    if (el.mapBtn && Sys.cacheIndices) {
      const caches = Sys.cacheIndices(s.region);
      let near = false;
      for (let i = 0; i < caches.length; i++) {
        if (caches[i] >= s.villageIndex && caches[i] <= s.villageIndex + CONFIG.MAP_SCOUT_AHEAD) { near = true; break; }
      }
      el.mapBtn.classList.toggle("gold-badge", near);
    }
    // rune storm banner (weekend event)
    if (el.stormBanner) {
      const storm = Sys.activeStorm();
      const stormsShown = !Sys.pathRevealed || Sys.pathRevealed("storms");
      if (storm && stormsShown) {
        el.stormBanner.style.display = "flex";
        el.stormBanner.dataset.legendKey = "storm-" + storm.id;
        el.stormBanner.setAttribute("aria-label", "Open the Icon Legend for the " + storm.name + " Rune Storm");
        el.stormIcon.textContent = storm.icon;
        el.stormName.textContent = "RUNE STORM: " + storm.name.toUpperCase();
        const ms = Sys.stormEndsIn();
        const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
        el.stormTimer.textContent = h > 0 ? h + "h " + m + "m left" : m + "m left";
        if (UI._stormSeen !== storm.id) {
          UI._stormSeen = storm.id;
          UI.toast(storm.icon + " RUNE STORM — " + storm.name + "! " + storm.desc, 3200);
        }
      } else {
        el.stormBanner.style.display = "none";
        delete el.stormBanner.dataset.legendKey;
        UI._stormSeen = null;
      }
    }
    // current village modifier badge: opens the matching Icon Legend row
    if (el.modLegend) {
      const mod = v && v.mod && v.mod.id && v.mod.id !== "none" ? v.mod : null;
      const key = mod ? "mod-" + mod.id : "";
      if (UI._modKey !== key) {
        UI._modKey = key;
        if (mod) {
          el.modLegend.hidden = false;
          el.modLegend.style.display = "inline-flex";
          el.modLegend.textContent = (mod.icon || "✨") + " " + mod.name + " ❓";
          el.modLegend.dataset.legendKey = key;
          el.modLegend.setAttribute("aria-label", "Open the Icon Legend for the " + mod.name + " village modifier");
        } else {
          el.modLegend.hidden = true;
          el.modLegend.style.display = "none";
          delete el.modLegend.dataset.legendKey;
        }
      }
    }
    // welcome-back boost banner
    if (el.boostBanner) {
      const left = Sys.welcomeBoostLeft ? Sys.welcomeBoostLeft() : 0;
      if (left > 0) {
        el.boostBanner.style.display = "flex";
        const pct = Math.round(CONFIG.WELCOME_BACK_BONUS * 100);
        el.boostText.textContent = "🔥 WELCOME BACK +" + pct + "% GOLD & XP";
        el.boostTimer.textContent = Math.max(1, Math.ceil(left / 60000)) + "m left";
      } else {
        el.boostBanner.style.display = "none";
      }
    }
    el.tapVal.textContent = fmt(d.tapDmg);
    el.crewVal.textContent = fmt(d.crewDps) + "/s";

    // repair button visibility
    const damaged = s.shipHp < d.shipMaxHp * 0.999;
    el.repairBtn.style.display = damaged ? "flex" : "none";

    // abilities
    Object.keys(CONFIG.ABILITIES).forEach(function (id) {
      const a = CONFIG.ABILITIES[id];
      const st = s.abilities[id];
      const e = abilityEls[id];
      if (!e) return;
      const unlocked = s.level >= a.unlockLevel;
      const sealed = Sys.abilitySealed ? Sys.abilitySealed(id) : false;
      e.btn.classList.toggle("locked", !unlocked);
      e.btn.classList.toggle("sealed", sealed);
      e.btn.classList.toggle("active", st.activeLeft > 0);
      const ready = unlocked && !sealed && st.cdLeft <= 0 && st.activeLeft <= 0;
      e.btn.classList.toggle("ready", ready);
      if (sealed) { e.cd.style.height = "0%"; e.lock.textContent = "OATH"; }
      else if (!unlocked) { e.cd.style.height = "100%"; e.lock.textContent = "Lv " + a.unlockLevel; }
      else if (st.cdLeft > 0) { const cdMax = (Sys.abilityCooldown ? Sys.abilityCooldown(id) : a.cooldownS) || a.cooldownS; e.cd.style.height = Math.min(100, (st.cdLeft / cdMax) * 100) + "%"; e.lock.textContent = Math.ceil(st.cdLeft) + "s"; }
      else if (st.activeLeft > 0) { e.cd.style.height = "0%"; e.lock.textContent = "ON"; }
      else { e.cd.style.height = "0%"; e.lock.textContent = ""; }
    });

    // Ragnarök ultimate button
    if (el.ragBtn) {
      const sealed = Sys.abilitySealed ? Sys.abilitySealed("ragnarok") : false;
      const rf = Sys.rageFrac();
      const ready = rf >= 1 && !sealed;
      el.ragCd.style.height = (1 - rf) * 100 + "%";
      el.ragLock.textContent = sealed ? "OATH" : (ready ? "GO!" : Math.floor(rf * 100) + "%");
      el.ragBtn.classList.toggle("sealed", sealed);
      el.ragBtn.classList.toggle("ready", ready);
      el.ragBtn.classList.toggle("active", Sys.ragnarokActive());
    }
    if (el.pathBtn) el.pathBtn.style.display = G.challengeActive ? "none" : "";

    if (tab === "forge") UI.refreshForge();
    if (tab === "raid") UI.refreshNextGoal();
    if (tab === "summary") {
      const now = Date.now();
      if (!UI._sumAt || now - UI._sumAt > 1000) { UI._sumAt = now; UI.refreshSummary(); }
    }
    updateDailyBadge();
    if (UI.checkUnlockTips) UI.checkUnlockTips();
  };

  // --- Toast & modals ----------------------------------------------
  // A race track comparing your weekly best with a rival score.
  UI.raceTrackHtml = function (best, rival) {
    if (!best && !rival) return "";
    const perRegion = CONFIG.VILLAGES_PER_REGION || 10;
    const depthOf = function (x) { return ((x && x.highestRegion) || 0) * perRegion + ((x && x.villageIndex) || 0) + 1; };
    const maxDepth = Math.max(depthOf(best), depthOf(rival), perRegion);
    const pct = function (x) { return Math.max(0, Math.min(92, (depthOf(x) / (maxDepth + 1)) * 100)); };
    let html = '<div class="race-track" aria-hidden="true">';
    if (best) html += '<span class="race-mark best" style="left:' + pct(best).toFixed(1) + '%"><b>🚩</b></span>';
    if (rival) html += '<span class="race-mark rival" style="left:' + pct(rival).toFixed(1) + '%"><b>🏴</b></span>';
    html += '</div><div class="race-labels">';
    html += '<span class="rl-you">🚩 ' + (best ? "Your best: Region " + (best.highestRegion + 1) + " · Village " + (best.villageIndex + 1) + " · Lv " + best.level : "Your best: —") + '</span>';
    if (rival) {
      const rivalName = rival.label ? esc(rival.label) + " (Rival)" : "Rival";
      html += '<span class="rl-rival">🏴 ' + rivalName + ': Region ' + (rival.highestRegion + 1) + " · Village " + (rival.villageIndex + 1) + " · Lv " + rival.level + '</span>';
    }
    html += '</div>';
    return html;
  };

  // --- Saga Chart (map) ---------------------------------------------
  UI.showMap = function () {
    if (!el.modalMap) return;
    const s = G.state;
    const nodes = Sys.regionNodes();
    el.mapRegionName.textContent = DATA.regionName(s.region);
    const cleared = nodes.filter(function (n) { return n.cleared; }).length;
    const every = CONFIG.REGION_MILESTONE_EVERY || 5;
    let nextM = -1;
    for (let mr = every - 1; mr <= (s.region || 0) + every * 3; mr += every) {
      if ((s.milestones || []).indexOf(mr) < 0) { nextM = mr; break; }
    }
    el.mapProgress.textContent = cleared + "/" + nodes.length + " conquered" + (nextM >= 0 ? " · Next milestone: Region " + (nextM + 1) + " (+gold, +runes, Rare+ item)" : "");
    if (el.mapRace) {
      const week = State.weekKey();
      const best = State.challengeBest(week);
      const rival = State.allRivalsFor ? (State.allRivalsFor(week)[0] || null) : (State.challengeRival ? State.challengeRival(week) : null);
      el.mapRace.innerHTML = '<div class="map-race-head"><div class="map-race-title">🥇 Weekly Leaderboard race</div>' +
        '<button class="btn-ghost map-race-open" type="button" data-map-act="leaderboard" aria-label="Open the Weekly Leaderboard">Open</button></div>' +
        ((best || rival) ? UI.raceTrackHtml(best, rival) : '<div class="map-race-empty">No score yet this week. Your best run shows here as a gold flag.</div>');
    }
    let html = "";
    nodes.forEach(function (n, i) {
      const cls = ["map-node"];
      if (n.cleared) cls.push("cleared");
      if (n.current) cls.push("current");
      if (!n.scouted) cls.push("fog");
      if (n.isBoss) cls.push("boss");
      if (n.cache) cls.push("cache");
      const icon = !n.scouted ? "🌫" : n.isBoss ? "☠" : n.cache ? "💰" : n.cleared ? "✓" : "⚔";
      const subBase = !n.scouted
        ? "Scout closer to reveal"
        : (n.isBoss ? "Boss Lair" : n.cache ? "Treasure cache — bonus plunder!" : "Village " + (n.index + 1));
      const sub = subBase + (n.scouted && n.mod && n.mod.id && n.mod.id !== "none"
        ? ' · <button class="map-mod-link" type="button" data-map-mod="' + n.mod.id + '" aria-label="Open the Icon Legend for the ' + esc(n.mod.name) + ' village modifier">' + n.mod.icon + " " + esc(n.mod.name) + "</button>"
        : "");
      html +=
        '<div class="' + cls.join(" ") + '">' +
          (i > 0 ? '<span class="map-link' + (n.cleared || n.current ? " lit" : "") + '"></span>' : "") +
          '<span class="map-dot">' + icon + '</span>' +
          '<span class="map-info">' +
            '<span class="map-name">' + n.name + '</span>' +
            '<span class="map-detail">' + sub + '</span>' +
          '</span>' +
          (n.scouted && !n.cleared && n.gold ? '<span class="map-gold">🪙 ' + fmt(n.gold) + '</span>' : "") +
          (n.cleared ? '<span class="map-gold done">plundered</span>' : "") +
        '</div>';
    });
    // next region teaser — the hook to keep pushing
    html +=
      '<div class="map-node teaser">' +
        '<span class="map-link"></span>' +
        '<span class="map-dot">🧭</span>' +
        '<span class="map-info">' +
          '<span class="map-name">' + DATA.regionName(s.region + 1) + '</span>' +
          '<span class="map-detail">Conquer this land to chart a new course…</span>' +
        '</span>' +
      '</div>';
    // Rival Jarl duel offer (once per region)
    if (el.mapDuel) {
      const inDuel = !!(G.village && G.village.isDuel);
      const ready = !!(window.Sys && Sys.rivalDuelReady && Sys.rivalDuelReady());
      el.mapDuel.style.display = (inDuel || ready) ? "block" : "none";
      el.mapDuel.disabled = inDuel;
      if (inDuel) el.mapDuel.textContent = "⚔ Rival duel in progress";
      else if (ready) {
        const r = Sys.rival();
        const rule = Sys.rivalRule(r);
        el.mapDuel.textContent = "⚔ Duel " + r.name + " (" + rule.name + ")";
      }
    }
    // Weekly event boss offer (one reward per UTC week)
    if (el.mapEvent && window.Sys && Sys.eventBossDef) {
      const def = Sys.eventBossDef();
      const active = !!(G.village && G.village.isEvent);
      const done = !!(Sys.eventBossDefeated && Sys.eventBossDefeated());
      const unlocked = (s.region || 0) >= (CONFIG.EVENT_BOSS_UNLOCK_REGION || 0) && !G.challengeActive;
      const ready = !!(Sys.eventBossReady && Sys.eventBossReady());
      const show = !!(unlocked && def && (active || done || ready));
      el.mapEvent.style.display = show ? "block" : "none";
      el.mapEvent.disabled = active || done || !ready;
      el.mapEvent.classList.toggle("done", done);
      if (active) el.mapEvent.textContent = "🐉 Weekly event boss in progress";
      else if (done) el.mapEvent.textContent = "🏆 Weekly event boss defeated (" + def.icon + " " + def.name + ")";
      else if (def) el.mapEvent.textContent = "🐉 Weekly event boss: " + def.icon + " " + def.name + " — " + def.ruleName;
      const note = el.mapEventNote || $("mapEventNote");
      if (note) {
        if (show) {
          const left = fmtCountdown(Sys.msUntilWeekEnd ? Sys.msUntilWeekEnd() : 0);
          if (done) {
            note.textContent = "Reward claimed this week. The next boss arrives in " + left + ".";
          } else if (active) {
            note.textContent = "Win this fight for the weekly reward. The week resets in " + left + ".";
          } else {
            const pv = Sys.eventBossRewardPreview ? Sys.eventBossRewardPreview(s.region, def) : null;
            note.textContent = pv ? "First win: +" + fmt(pv.gold) + " gold · +" + pv.runes + " runes · " + pv.rarityName + "+ item. Retreat and retry as you like. Week resets in " + left + "." : "";
          }
          note.style.display = note.textContent ? "block" : "none";
        } else {
          note.style.display = "none";
          note.textContent = "";
        }
      }
    }
    el.mapTrail.innerHTML = html;
    UI.openModal("modalMap");
    // auto-scroll the trail to the current node
    const cur = el.mapTrail.querySelector(".map-node.current");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "center" });
  };

  UI.acceptRivalDuel = function () {
    if (!window.Sys || !Sys.rivalDuelReady || !Sys.rivalDuelReady()) {
      SFX.error();
      UI.toast("No rival duel is open in this region.");
      return;
    }
    const r = Sys.rival();
    const rule = Sys.rivalRule(r);
    if (window.confirm && !confirm("Duel " + r.name + "?\n" + rule.name + ": " + rule.desc + "\n\nWin: runes, plunder, and a line in the Saga Chronicle. Lose: the ambush is gone for this region.")) return;
    if (Sys.startRivalDuel()) {
      SFX.boss();
      UI.closeModal("modalMap");
    } else { SFX.error(); }
  };

  UI.acceptEventBoss = function () {
    const done = !!(window.Sys && Sys.eventBossDefeated && Sys.eventBossDefeated());
    if (!window.Sys || !Sys.eventBossReady || !Sys.eventBossReady()) {
      SFX.error();
      UI.toast(done ? "You already beat this week's event boss. A new one comes next week." :
        "The weekly event boss waits for a clear village in Region 2 or later.", 3000);
      return;
    }
    const def = Sys.eventBossDef();
    if (!def) return;
    if (window.confirm && !confirm("Fight the weekly event boss " + def.name + "?\n" + (def.blurb ? def.blurb + "\n" : "") +
      def.ruleName + ": " + def.ruleDesc +
      "\n\nWin once this week for bonus gold, runes, and a rare item. If you retreat, you can try again.")) return;
    if (Sys.startEventBoss()) {
      SFX.boss();
      UI.closeModal("modalMap");
    } else { SFX.error(); }
  };

  // --- Expedition route choice + region oath -----------------------
  UI.showRouteChoice = function () {
    if (!el.modalRoute) return;
    let html = "";
    DATA.ROUTES.forEach(function (r) {
      html +=
        '<button class="route-card" data-route="' + r.id + '">' +
          '<img class="route-img" src="' + r.icon + '" alt="" onerror="this.style.display=\'none\'" />' +
          '<span class="route-body">' +
            '<span class="route-name">' + r.emoji + " " + r.name + '</span>' +
            '<span class="route-desc">' + r.desc + '</span>' +
            '<span class="route-flavor">' + r.flavor + '</span>' +
          '</span>' +
        '</button>';
    });
    el.routeList.innerHTML = html;
    UI._pendingOath = (G.state && G.state.oath) || "none";
    if (el.oathList) {
      let oh = "";
      DATA.OATHS.forEach(function (o) {
        oh +=
          '<button class="oath-card" type="button" data-oath="' + o.id + '">' +
            '<span class="oath-icon">' + o.icon + '</span>' +
            '<span class="oath-body">' +
              '<span class="oath-name">' + o.name + '</span>' +
              '<span class="oath-desc">' + o.desc + '</span>' +
              '<span class="oath-flavor">' + o.flavor + '</span>' +
            '</span>' +
          '</button>';
      });
      el.oathList.innerHTML = oh;
      el.oathList.querySelectorAll(".oath-card").forEach(function (b) {
        b.addEventListener("click", function () {
          UI._pendingOath = b.dataset.oath;
          markOaths();
          if (SFX.upgrade) SFX.upgrade();
        });
      });
    }
    function markOaths() {
      if (!el.oathList) return;
      el.oathList.querySelectorAll(".oath-card").forEach(function (b) {
        b.classList.toggle("selected", b.dataset.oath === UI._pendingOath);
      });
      if (el.oathHint) {
        const o = DATA.OATH_BY_ID[UI._pendingOath] || DATA.OATHS[0];
        el.oathHint.textContent = (UI._pendingOath && UI._pendingOath !== "none")
          ? "Selected: " + o.icon + " " + o.name + ". Now pick a route to sail."
          : "Pick an oath, then a route to sail. The oath lasts until this region's boss falls.";
      }
    }
    markOaths();
    el.routeList.querySelectorAll(".route-card").forEach(function (b) {
      b.addEventListener("click", function () {
        const want = UI._pendingOath || "none";
        if (want !== ((G.state && G.state.oath) || "none") && DATA.OATH_BY_ID && DATA.OATH_BY_ID[want]) Sys.chooseOath(want);
        Sys.chooseRoute(b.dataset.route);
        UI._pendingOath = null;
        UI.closeModal("modalRoute");
        SFX.ability && SFX.ability();
      });
    });
    UI.openModal("modalRoute");
  };

  // --- Hall of Legends -----------------------------------------------
  UI.showHall = function () {
    if (!el.modalHall) return;
    const c = G.state.collection || { jarls: {}, rarity: [0,0,0,0,0,0], mods: {} };
    const sum = Sys.collectionSummary();
    $("hallScore").textContent = "Legend " + sum.score;
    // jarls
    const names = Object.keys(c.jarls).sort(function (a, b) { return c.jarls[b] - c.jarls[a]; });
    $("hallJarlCount").textContent = names.length + " slain · " + sum.jarlKills + " kills";
    let jh = "";
    names.slice(0, 40).forEach(function (n) {
      jh += '<div class="hall-jarl"><span class="hj-skull">☠</span><span class="hj-name">' + n + '</span><span class="hj-kills">×' + c.jarls[n] + '</span></div>';
    });
    if (!names.length) jh = '<div class="hall-empty">No jarls have fallen to your axe… yet. Reach the Boss Lair at the end of a region.</div>';
    $("hallJarls").innerHTML = jh;
    // weekly event boss trophies
    if (el.hallEventBosses) {
      const eb = (c.eventBosses && typeof c.eventBosses === "object") ? c.eventBosses : {};
      const bosses = DATA.EVENT_BOSSES || [];
      let won = 0, eh = "";
      bosses.forEach(function (b) {
        const n = eb[b.id] || 0;
        if (n > 0) won++;
        eh += '<div class="hall-chip' + (n > 0 ? "" : " locked") + '" style="--chip:' + (n > 0 ? "#d98a49" : "#555") + '">' +
          '<b>' + (n > 0 ? b.icon + " " + esc(b.name) : "???") + '</b><span>' + (n > 0 ? "×" + n + " · " + esc(b.ruleName || "") : "not felled yet") + '</span></div>';
      });
      el.hallEventBosses.innerHTML = eh || '<div class="hall-empty">No weekly event bosses yet. From Region 2 the Saga Chart offers one each week.</div>';
      if (el.hallEventBossCount) el.hallEventBossCount.textContent = won + "/" + bosses.length + " felled";
    }
    // rarities
    $("hallRarityCount").textContent = sum.raritiesFound + "/6";
    let rh = "";
    DATA.RARITY.forEach(function (R, i) {
      const n = c.rarity[i] || 0;
      rh += '<div class="hall-chip' + (n > 0 ? "" : " locked") + '" style="--chip:' + R.color + '">' +
        '<b>' + (n > 0 ? R.glyph + " " + R.name : "???") + '</b><span>' + (n > 0 ? "×" + n : "undiscovered") + '</span></div>';
    });
    $("hallRarities").innerHTML = rh;
    // modifiers faced
    $("hallModCount").textContent = sum.modsFaced + "/" + sum.modsTotal;
    let mh = "";
    DATA.MODIFIERS.forEach(function (m) {
      if (m.id === "none") return;
      const n = c.mods[m.id] || 0;
      mh += '<div class="hall-chip' + (n > 0 ? "" : " locked") + '" style="--chip:#db9249">' +
        '<b>' + (n > 0 ? m.icon + " " + m.name : "???") + '</b><span>' + (n > 0 ? "×" + n : "unfaced") + '</span></div>';
    });
    $("hallMods").innerHTML = mh;
    // recurring rival Jarl
    if (el.hallRival) {
      const rv = Sys.rival();
      const defeats = (G.state.rival && G.state.rival.defeats) || 0;
      const line = defeats ? rv.slain[(defeats - 1) % rv.slain.length] : rv.taunt[0];
      el.hallRival.innerHTML = '<span class="hr-icon">' + rv.icon + '</span><div class="hr-body"><b>' + rv.name + '</b>' +
        '<span>Sworn rival · defeated ' + defeats + ' time' + (defeats === 1 ? "" : "s") + ' · "' + line + '"</span></div>';
    }
    // unique relics found
    const ownedU = c.uniques || {};
    const uniqFound = DATA.UNIQUE_RELICS.filter(function (u) { return ownedU[u.id]; }).length;
    if (el.hallUniqueCount) el.hallUniqueCount.textContent = uniqFound + "/" + DATA.UNIQUE_RELICS.length;
    if (el.hallUniques) {
      let uh = "";
      DATA.UNIQUE_RELICS.forEach(function (u) {
        const got = !!ownedU[u.id];
        uh += '<div class="hall-chip' + (got ? "" : " locked") + '" style="--chip:#b66ddb" title="' + (got ? u.powerText : "Undiscovered") + '">' +
          '<b>' + (got ? u.icon + " " + u.name : "???") + '</b><span>' + (got ? u.powerText : "undiscovered") + '</span></div>';
      });
      el.hallUniques.innerHTML = uh;
    }
    // earned ship skins (cosmetic accent colour)
    if (el.hallSkins) {
      const curSkin = (G.state.cosmetics && G.state.cosmetics.skin) || "default";
      const unlockedSkins = DATA.SKINS.filter(function (k) { return Sys.skinUnlocked(k.id); }).length;
      if (el.hallSkinCount) el.hallSkinCount.textContent = unlockedSkins + "/" + DATA.SKINS.length;
      let sh = "";
      DATA.SKINS.forEach(function (k) {
        const un = Sys.skinUnlocked(k.id);
        sh += '<button class="skin-btn' + (un ? "" : " locked") + (curSkin === k.id ? " selected" : "") + '" type="button" data-skin="' + k.id + '"' + (un ? "" : " disabled") + ' style="--skin:' + k.accent + '">' +
          '<span class="skin-ico">' + k.icon + '</span><b>' + k.name + '</b><span>' + (un ? (curSkin === k.id ? "Equipped" : k.desc) : "🔒 " + k.desc) + '</span></button>';
      });
      el.hallSkins.innerHTML = sh;
      el.hallSkins.querySelectorAll("[data-skin]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (Sys.equipSkin(b.dataset.skin)) { SFX.upgrade(); UI.showHall(); }
          else SFX.error();
        });
      });
    }
    // earned titles
    if (el.hallTitles) {
      const curTitle = (G.state.cosmetics && G.state.cosmetics.title) || "none";
      const unlockedTitles = DATA.TITLES.filter(function (t) { return Sys.titleUnlocked(t.id); }).length;
      if (el.hallTitleCount) el.hallTitleCount.textContent = unlockedTitles + "/" + DATA.TITLES.length;
      let th = "";
      DATA.TITLES.forEach(function (t) {
        const un = Sys.titleUnlocked(t.id);
        th += '<button class="title-btn' + (un ? "" : " locked") + (curTitle === t.id ? " selected" : "") + '" type="button" data-title="' + t.id + '"' + (un ? "" : " disabled") + '>' + (un ? t.name : "🔒 " + t.name) + '</button>';
      });
      el.hallTitles.innerHTML = th;
      el.hallTitles.querySelectorAll("[data-title]").forEach(function (b) {
        b.addEventListener("click", function () {
          if (Sys.equipTitle(b.dataset.title)) { SFX.upgrade(); UI.showHall(); }
          else SFX.error();
        });
      });
    }
    // Saga Chronicle
    if (el.hallChronicle) {
      const ch = G.state.chronicle || [];
      if (el.hallChronicleCount) el.hallChronicleCount.textContent = ch.length + " line" + (ch.length === 1 ? "" : "s");
      let chh = "";
      ch.slice().reverse().slice(0, 12).forEach(function (e) {
        const dt = new Date(e.t);
        const ds = isNaN(dt.getTime()) ? "" : (dt.getUTCMonth() + 1) + "/" + dt.getUTCDate();
        chh += '<div class="chron-line"><span>' + ds + '</span>' + e.text + '</div>';
      });
      if (!ch.length) chh = '<div class="hall-empty">Your chronicle is blank. Defeat a Jarl to carve the first line.</div>';
      el.hallChronicle.innerHTML = chh;
    }
    UI.openModal("modalHall");
  };

  // ============================================================
  //  SAGA SUMMARY (plain-language progress overview)
  // ============================================================
  function summaryRank(s) {
    const t = s.totals || {};
    const highest = s.highestRegion || 0;
    const bosses = t.bosses || 0;
    const raids = t.raids || 0;
    if (((s.valhalla && s.valhalla.ascensions) || 0) > 0) return "Valhalla-Touched";
    if ((s.saga && s.saga.totalEarned) > 0) return "Saga-Bound Raider";
    if (highest >= 5) return "Sea-King of the North";
    if (highest >= 2) return "Deep-Water Raider";
    if (bosses >= 1) return "Jarl-Slayer";
    if (raids >= 20) return "Coast Raider";
    if (raids >= 1) return "Shore Raider";
    return "New Blood";
  }

  // Everything the summary shows, gathered into one plain object.
  UI.summaryData = function (s, inChallenge) {
    s = s || (global.G && G.state);
    if (!s) return null;
    const t = s.totals || {};
    const per = CONFIG.VILLAGES_PER_REGION || 10;
    const region = s.region || 0;
    const highest = s.highestRegion || 0;
    const idx = s.villageIndex || 0;
    const lvl = s.level || 1;
    const xpNeed = F.xpForLevel(lvl);
    const d = (global.G && G.derived) || {};
    const col = (window.Sys && Sys.collectionSummary) ? Sys.collectionSummary() : null;
    const path = (window.Sys && Sys.pathStatus) ? Sys.pathStatus() : [];
    const pathDone = path.filter(function (x) { return x.state === "done"; }).length;
    const achTotal = (DATA.ACHIEVEMENTS || []).length;
    const week = State.weekKey();
    const best = State.challengeBest ? State.challengeBest(week) : null;
    const loot = s.loot || {};
    const bestRarity = loot.bestRarity || 0;
    const rarityDef = DATA.RARITY[bestRarity] || DATA.RARITY[0];
    const uniques = Object.keys((s.collection && s.collection.uniques) || {}).length;
    const uniquesTotal = (DATA.UNIQUE_RELICS || []).length;
    const valhalla = s.valhalla || {};
    const dailies = s.dailies || null;
    const goal = UI.getNextGoal(s, inChallenge);
    return {
      challenge: !!inChallenge,
      rank: summaryRank(s),
      region: region, regionName: DATA.regionName(region),
      villageIndex: idx, perRegion: per,
      regionPct: Math.max(0, Math.min(100, Math.round((idx / per) * 100))),
      highest: highest,
      level: lvl, xp: s.xp || 0, xpNeed: xpNeed,
      raids: t.raids || 0, bosses: t.bosses || 0, caches: t.caches || 0,
      taps: t.taps || 0, goldEarned: t.goldEarned || 0,
      units: (window.Sys && Sys.totalUnits) ? Sys.totalUnits() : 0,
      tapDmg: d.tapDmg || 0, crewDps: d.crewDps || 0,
      bestRarity: rarityDef.name, bestRarityGlyph: rarityDef.glyph,
      runes: loot.runes || 0,
      uniques: uniques, uniquesTotal: uniquesTotal,
      shards: (s.saga && s.saga.shards) || 0,
      shardsTotal: (s.saga && s.saga.totalEarned) || 0,
      marks: valhalla.marks || 0, ascensions: valhalla.ascensions || 0,
      achievements: (s.achievements || []).length, achTotal: achTotal,
      pathDone: pathDone, pathTotal: path.length,
      streak: (dailies && dailies.streak) || 0,
      weeklyBest: best || null,
      jarlKills: col ? col.jarlKills : 0,
      playMin: Math.floor(((s.meta && s.meta.playtimeS) || 0) / 60),
      goal: goal,
    };
  };

  function fmtCountdown(ms) {
    const totalMin = Math.max(0, Math.floor((ms || 0) / 60000));
    const d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), m = totalMin % 60;
    if (d > 0) return d + "d " + h + "h";
    if (h > 0) return h + "h " + m + "m";
    return m + "m";
  }

  function fmtPlayTime(min) {
    if (min < 1) return "Under 1 min";
    const h = Math.floor(min / 60), m = min % 60;
    if (h < 1) return m + " min";
    return h + "h" + (m ? " " + m + "m" : "");
  }

  UI.refreshSummary = function () {
    const body = el.summaryBody;
    if (!body) return;
    const s = G.state;
    if (!s) return;
    const d = UI.summaryData(s, G.challengeActive);
    if (!d) return;
    UI._sumGoal = d.goal;

    let fare;
    if (!d.raids) {
      fare = "Your voyage has just begun. Open the Raid tab and tap the shore to raid your first village.";
    } else {
      fare = "You have raided " + fmt(d.raids) + " village" + (d.raids === 1 ? "" : "s") + " and sacked " + fmt(d.bosses) +
        " boss lair" + (d.bosses === 1 ? "" : "s") + ". You stand in " + d.regionName + " at village " +
        (d.villageIndex + 1) + " of " + d.perRegion + ".";
    }

    let h = "";
    if (d.challenge) h += '<div class="sum-note">⚔ This is your Weekly Challenge run. Your main saga is saved and waits on the Saga tab.</div>';

    h += '<div class="sum-hero">' +
      '<div class="sum-standing"><span class="sum-rank">🛡️ ' + d.rank + '</span><span class="sum-region">Region ' + (d.region + 1) + '</span></div>' +
      '<p class="sum-fare">' + fare + '</p></div>';

    h += '<h3 class="sub-head">What Viking Raid is about</h3>' +
      '<p class="sum-about">You are a Viking chieftain. Tap the shore to raid villages, take their gold, and grow a warband. ' +
      'Every land ends at a Jarl\'s fortress. Sack it, and sail on to a harder, richer region. There is no final shore.</p>' +
      '<div class="sum-loop">' +
        '<div class="sum-step"><span class="sum-ico">⚔️</span><div class="sum-step-body"><b>Raid</b><span>Tap the shore to strike. Your warband attacks on its own.</span></div></div>' +
        '<div class="sum-step"><span class="sum-ico">🔨</span><div class="sum-step-body"><b>Grow</b><span>Spend gold in the Forge and points on your Chieftain.</span></div></div>' +
        '<div class="sum-step"><span class="sum-ico">🎒</span><div class="sum-step-body"><b>Gear up</b><span>Villages and boss lairs drop loot. Equip it, or salvage it for runes.</span></div></div>' +
        '<div class="sum-step"><span class="sum-ico">🌀</span><div class="sum-step-body"><b>Set sail</b><span>Clear Region 3, then Set Sail for Saga Shards and permanent power.</span></div></div>' +
        '<div class="sum-step"><span class="sum-ico">⚡</span><div class="sum-step-body"><b>Ascend</b><span>Trade your whole Saga for Marks of Valhalla and godly boons that never reset.</span></div></div>' +
      '</div>';

    h += '<h3 class="sub-head">How you are faring</h3>' +
      '<div class="sum-map">' +
        '<div class="sum-map-top"><b>' + d.regionName + '</b><span>Village ' + (d.villageIndex + 1) + ' / ' + d.perRegion + '</span></div>' +
        '<div class="sum-bar"><i style="width:' + d.regionPct + '%"></i></div>' +
        '<div class="sum-map-sub">' + d.region + ' region' + (d.region === 1 ? '' : 's') + ' conquered · deepest landing: Region ' +
          (d.highest + 1) + ' (' + DATA.regionName(d.highest) + ')</div>' +
      '</div>';

    const weekly = d.weeklyBest
      ? 'Region ' + (d.weeklyBest.highestRegion + 1) + ' · ' + d.weeklyBest.code
      : 'Not played this week';
    const chips = [
      ["Chieftain", "Lv " + d.level + ' · ' + fmt(d.xp) + '/' + fmt(d.xpNeed) + ' XP'],
      ["Villages raided", fmt(d.raids)],
      ["Boss lairs sacked", fmt(d.bosses) + (d.jarlKills ? ' · ' + fmt(d.jarlKills) + ' Jarls' : '')],
      ["Warband", fmt(d.units) + ' specialist' + (d.units === 1 ? '' : 's')],
      ["Tap damage", fmt(d.tapDmg)],
      ["Crew damage", fmt(d.crewDps) + '/s'],
      ["Best loot found", d.bestRarityGlyph + ' ' + d.bestRarity + (d.uniques ? ' · 💠 ' + d.uniques + '/' + d.uniquesTotal : '')],
      ["Runes", '🔮 ' + fmt(d.runes)],
      ["Saga shards", '💎 ' + fmt(d.shards) + ' · ' + fmt(d.shardsTotal) + ' lifetime'],
      ["Valhalla", '⚡ ' + fmt(d.marks) + ' · ' + d.ascensions + ' ascension' + (d.ascensions === 1 ? '' : 's')],
      ["Achievements", d.achievements + ' / ' + d.achTotal],
      ["Saga Path", d.pathDone + ' / ' + d.pathTotal + ' chapters'],
      ["Daily streak", d.streak + ' day' + (d.streak === 1 ? '' : 's')],
      ["Weekly leaderboard", weekly],
      ["Play time", fmtPlayTime(d.playMin)],
    ];
    h += '<div class="sum-grid">';
    chips.forEach(function (c) {
      if (c[0] === "Weekly leaderboard") {
        h += '<button class="sum-chip sum-chip-btn" type="button" data-sum-act="leaderboard" aria-label="Open the Weekly Leaderboard"><span>' + c[0] + ' ↗</span><b>' + c[1] + '</b></button>';
      } else {
        h += '<div class="sum-chip"><span>' + c[0] + '</span><b>' + c[1] + '</b></div>';
      }
    });
    h += '</div>';

    if (d.goal) {
      h += '<h3 class="sub-head">Next goal</h3>' +
        '<div class="sum-next">' +
          '<span class="sum-next-ico">' + d.goal.icon + '</span>' +
          '<div class="sum-next-body"><b>' + d.goal.title + '</b><span>' + d.goal.detail + '</span></div>' +
          '<button class="ng-go" type="button" data-sum-act="goal">' + d.goal.button + '</button>' +
        '</div>';
    }

    h += '<button class="btn-ghost sum-share" type="button" data-sum-act="share">📤 Share my saga</button>' +
      '<button class="btn-ghost sum-share" type="button" data-sum-act="guide">📖 Saga Guide</button>' +
      '<button class="btn-ghost sum-share" type="button" data-sum-act="legend">❓ Icon Legend</button>';

    body.innerHTML = h;
  };

  UI.summaryShareText = function (s, inChallenge) {
    const d = UI.summaryData(s, inChallenge);
    if (!d) return "";
    return "Viking Raid - my saga: " + d.rank + ". Region " + (d.region + 1) + " (" + d.regionName + ")" +
      ", Level " + d.level + ", " + d.bosses + " boss lair" + (d.bosses === 1 ? "" : "s") + " sacked, " +
      d.achievements + "/" + d.achTotal + " achievements. Can you raid deeper?";
  };

  UI.shareSummary = function () {
    const text = UI.summaryShareText(G.state, G.challengeActive);
    if (!text) return;
    if (SFX.upgrade) SFX.upgrade();
    const copyFallback = function () {
      copyText(text).then(function (copied) {
        UI.toast(copied ? "Saga summary copied. Paste it to a friend!" : text, copied ? 2600 : 4200);
      });
    };
    if (navigator.share) {
      try {
        navigator.share({ title: "Viking Raid - My Saga", text: text }).then(function () {
          UI.toast("Saga shared!", 2200);
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyFallback();
        });
        return;
      } catch (e) { /* fall through to copy */ }
    }
    copyFallback();
  };

  // ============================================================
  //  WHAT'S NEW (one note per new build, for players already playing)
  // ============================================================
  UI.showWhatsNew = function (build) {
    if (!el.modalWhatsNew || !el.wnList) return false;
    const list = (window.DATA && DATA.WHATS_NEW) || [];
    if (!list.length) return false;
    let h = "";
    list.forEach(function (w) {
      h += '<div class="wn-item"><span class="wn-ico">' + w.icon + '</span><div class="wn-body"><b>' + w.title + '</b><span>' + w.text + '</span></div></div>';
    });
    el.wnList.innerHTML = h;
    if (el.wnBuild) el.wnBuild.textContent = "build " + build;
    UI.openModal("modalWhatsNew");
    return true;
  };

  UI.checkWhatsNew = function () {
    const s = G.state;
    if (!s || G.challengeActive) return false;
    const bi = window.VIKING_BUILD || {};
    const build = Number(bi.versionCode) || 0;
    if (!(build > 0)) return false;
    if (!s.meta) s.meta = {};
    const seen = Number(s.meta.seenBuild) || 0;
    if (build <= seen) return false;
    s.meta.seenBuild = build;
    const returning = !!((s.totals && ((s.totals.raids || 0) > 0 || (s.meta.playtimeS || 0) > 30)));
    if (!returning) return false; // first launch: the onboarding already says hello
    if (s.onboarding && !s.onboarding.dismissed) return false;
    return UI.showWhatsNew(build);
  };

  UI.showStats = function () {
    if (!el.modalStats) return;
    const s = G.state;
    const t = s.totals || {};
    const rows = [
      ["Taps", t.taps || 0],
      ["Critical hits", t.crits || 0],
      ["Max combo", t.maxCombo || 0],
      ["Villages cleared", t.raids || 0],
      ["Boss lairs sacked", t.bosses || 0],
      ["Weekly event bosses felled", t.eventBosses || 0],
      ["Treasure caches", t.caches || 0],
      ["Max frenzy", t.maxFrenzy || 0],
      ["Gold earned", t.goldEarned || 0],
      ["Weekly runs", t.challenges || 0],
      ["Highest region", (s.highestRegion || 0) + 1],
      ["Login streak", (s.meta && s.meta.loginStreak) || 0],
      ["Play time (min)", Math.floor((s.meta && s.meta.playtimeS || 0) / 60)],
    ];
    let h = "";
    rows.forEach(function (r) {
      h += '<div class="stat-row"><span>' + r[0] + '</span><b>' + Render.formatNum(r[1]) + '</b></div>';
    });
    el.statsList.innerHTML = h;
    UI.openModal("modalStats");
  };

  // Icon Legend: the key icons on the screen and what they mean.
  // Pass a row key (for example "mod-wealthy") to jump to that row.
  UI.showLegend = function (focusKey) {
    if (!el.modalLegend || !el.legendList) return;
    const groups = (window.DATA && DATA.ICON_LEGEND) || [];
    let h = "";
    groups.forEach(function (g) {
      h += '<h3 class="legend-group">' + g.title + '</h3>';
      g.rows.forEach(function (r) {
        const ico = r.img ? '<img src="assets/icons/' + r.img + '.webp" alt="" />' : r.ico;
        h += '<div class="legend-row"' + (r.key ? ' data-legend-key="' + r.key + '"' : "") + '><span class="legend-ico" aria-hidden="true">' + ico + '</span>' +
          '<div class="legend-body"><b>' + r.name + '</b><span>' + r.text + '</span></div></div>';
      });
    });
    el.legendList.innerHTML = h;
    UI.openModal("modalLegend");
    if (focusKey) {
      const row = el.legendList.querySelector('[data-legend-key="' + focusKey + '"]');
      if (row) {
        row.classList.add("legend-focus");
        if (row.scrollIntoView) row.scrollIntoView({ block: "center" });
      }
    } else {
      const card = el.modalLegend.querySelector(".modal-card");
      if (card) card.scrollTop = 0;
    }
  };

  UI.exportSave = function () {
    try {
      State.save(G.state);
      const blob = new Blob([JSON.stringify(G.state)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = "viking-raid-save.json";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      UI.toast("Save exported.", 2200);
    } catch (e) { UI.toast("Export failed."); }
  };
  UI.importSave = function (e) {
    const file = e && e.target && e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const obj = JSON.parse(reader.result);
        if (!obj || typeof obj !== "object") throw new Error("bad");
        if (!window.confirm("Replace current progress with this save? Any remaining Odin's Favor time is kept.")) { if (e.target) e.target.value = ""; return; }
        Sys.init(State.mergePurchases(G.state, obj));
        State.save(G.state);
        UI.applyComfort();
        UI.setTab("raid");
        UI.update();
        UI.toast("Save imported.", 2200);
      } catch (err) { UI.toast("Import failed: bad file."); }
      if (e.target) e.target.value = "";
    };
    reader.readAsText(file);
  };

  // --- Epic+ drop banner (AAA loot moment) ---------------------------
  UI.dropBanner = function (it) {
    const bn = $("dropBanner");
    if (!bn) return;
    const R = DATA.RARITY[it.rarity];
    bn.style.setProperty("--db-color", R.color);
    bn.style.setProperty("--db-glow", R.color + "88");
    $("dbRarity").textContent = R.glyph + " " + R.name + " DROP";
    $("dbName").textContent = it.name;
    $("dbSub").textContent = DATA.SLOT_BY_ID[it.slot].name + " · " + it.affixes.length + " affixes";
    const calm = G.state && (G.state.settings.reducedFx || G.state.settings.batterySaver);
    bn.classList.remove("show", "static");
    void bn.offsetWidth;
    if (calm) {
      bn.classList.add("static", "show");
      clearTimeout(UI._dropTimer);
      UI._dropTimer = setTimeout(function () { bn.classList.remove("show", "static"); }, 1800);
    } else {
      bn.classList.add("show");
    }
  };

  UI.toast = function (msg, ms) {
    el.toast.textContent = msg;
    el.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove("show"); }, ms || 1800);
  };
  UI.openModal = function (id) {
    const m = $(id);
    if (!m) return;
    const wasOpen = m.classList.contains("show");
    if (!wasOpen) {
      const active = document.activeElement;
      m._opener = active && active !== document.body ? active : null;
    }
    const i = modalStack.indexOf(id);
    if (i >= 0) modalStack.splice(i, 1);
    modalStack.push(id);
    // The top modal must paint above older modals, whatever the DOM order is.
    modalStack.forEach(function (mid, idx) {
      const mm = $(mid);
      if (mm) mm.style.zIndex = String(100 + idx * 10);
    });
    m.classList.add("show");
    if (!wasOpen) {
      const card = m.querySelector(".modal-card") || m.firstElementChild || m;
      if (card && typeof card.focus === "function") {
        if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "-1");
        try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
      }
    }
  };
  UI.closeModal = function (id) {
    const m = $(id);
    const opener = m ? m._opener : null;
    if (m) { m.classList.remove("show"); m._opener = null; }
    const i = modalStack.indexOf(id);
    if (i >= 0) modalStack.splice(i, 1);
    modalStack.forEach(function (mid, idx) {
      const mm = $(mid);
      if (mm) mm.style.zIndex = String(100 + idx * 10);
    });
    if (id === "modalOffline") Sys.activateWelcomeBoost();
    if (opener && document.body.contains(opener) && typeof opener.focus === "function") {
      const host = opener.closest ? opener.closest(".modal") : null;
      if (!host || host.classList.contains("show")) {
        try { opener.focus({ preventScroll: true }); } catch (e) { opener.focus(); }
      }
    }
  };
  function topOpenModal() {
    while (modalStack.length) {
      const id = modalStack[modalStack.length - 1];
      const m = $(id);
      if (m && m.classList.contains("show")) return id;
      modalStack.pop();
    }
    const open = document.querySelectorAll(".modal.show");
    return open.length ? open[open.length - 1].id : null;
  }
  UI.handleBack = function () {
    if (el.onboarding && el.onboarding.classList.contains("show")) {
      OB.skip();
      return true;
    }
    const modalId = topOpenModal();
    if (modalId) {
      UI.closeModal(modalId);
      return true;
    }
    if (tab !== "raid") {
      UI.setTab("raid");
      return true;
    }
    return false;
  };

  function formatAwayDuration(seconds) {
    const totalMin = Math.max(1, Math.floor(seconds / 60));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return h + "h" + (m ? " " + m + "m" : "");
    return totalMin + " min";
  }
  UI.showOffline = function (report) {
    if (!report) return;
    const capHours = report.capHours || CONFIG.OFFLINE_CAP_HOURS;
    let capNote = "";
    if (report.timeCapped || (report.capped && report.timeCapped === undefined)) capNote = " (capped at " + capHours + "h)";
    else if (report.valueCapped) capNote = " (region reward cap)";
    const goal = report.goal || { icon: "🪙", name: "Gold" };
    let html =
      "<h3>⚖️ Away Report</h3>" +
      "<p>Your warband raided for <b>" + formatAwayDuration(report.seconds) + "</b>" +
      capNote + " on the <b>" + goal.icon + " " + goal.name + "</b> goal.</p>" +
      '<div class="off-row"><span>🪙 Gold plundered</span><b>+' + fmt(report.gold) + "</b></div>" +
      '<div class="off-row"><span>⭐ Experience</span><b>+' + fmt(report.xp) + "</b></div>";
    if (report.cleared) {
      html += '<div class="off-row"><span>⚔ Villages cleared</span><b>' + report.cleared + "</b></div>";
      if (report.caches) html += '<div class="off-row"><span>💰 Caches opened</span><b>' + report.caches + "</b></div>";
      if (report.bosses) html += '<div class="off-row"><span>☠ Boss lairs sacked</span><b>' + report.bosses + "</b></div>";
      if (report.runes) html += '<div class="off-row"><span>🔮 Runes found</span><b>+' + report.runes + "</b></div>";
      if (report.items && report.items.length) {
        html += '<div class="off-loot-title">🎒 Loot brought home</div><div class="off-items">';
        report.items.forEach(function (it) {
          const R = DATA.RARITY[it.rarity] || DATA.RARITY[0];
          const tag = it.unique ? " 💠" : "";
          html += '<span class="off-item" style="color:' + R.color + '">' + R.glyph + " " + it.name + tag + "</span>";
        });
        html += "</div>";
      }
      if (report.depth && (report.depth.to.region !== report.depth.from.region || report.depth.to.index !== report.depth.from.index)) {
        html += '<div class="off-row"><span>🗺️ Now at</span><b>' + DATA.regionName(report.depth.to.region) + " · Village " + (report.depth.to.index + 1) + "</b></div>";
      }
      if (report.milestones && report.milestones.length) {
        report.milestones.forEach(function (m) {
          html += '<div class="off-row"><span>🏅 Region ' + m.displayRegion + ' milestone</span><b>+' + fmt(m.gold) + ' 🪙 · +' + m.runes + ' 🔮' + (m.item ? " · " + esc(m.item) : "") + "</b></div>";
        });
      }
      if (report.heldBoss) {
        html += '<div class="off-note">🛡 The crew holds at the gates of <b>' + report.heldBoss + "</b>. Return to lead the assault.</div>";
      }
      if (report.timeline && report.timeline.length) {
        html += '<div class="off-timeline">';
        report.timeline.slice(-8).forEach(function (e) {
          html += '<div class="off-tl"><span>' + formatAwayDuration(e.at) + '</span>' + e.text + "</div>";
        });
        html += "</div>";
      }
    }
    if (report.welcomeBoost) {
      html += '<div class="off-boost">🔥 <b>Welcome-back boost!</b> +' + report.welcomeBoost.bonusPct +
        "% gold and XP for " + report.welcomeBoost.minutes + " min.</div>";
    }
    const d = G.state && G.state.dailies;
    if (d && d.repair && Sys.streakRepairsLeft() > 0) {
      html += '<div class="off-note">📜 Daily streak broken at <b>' + d.repair.streak +
        " days</b> — open Daily Quests to repair it.</div>";
    }
    el.offReport.innerHTML = html;
    UI.openModal("modalOffline");
  };

  UI.openPrestige = function () {
    if (G.challengeActive) { SFX.error(); UI.toast("Not available in the Weekly Challenge."); return; }
    if (!Sys.canPrestige()) { SFX.error(); UI.toast("Defeat more region bosses first."); return; }
    const gain = Sys.sagaGain();
    el.prestigeDetail.innerHTML =
      "<p>Sail beyond the known seas. Your gold, upgrades, level and regions reset — but you earn <b>💎 " + gain +
      " Saga Shards</b> and keep all permanent Saga bonuses.</p>" +
      '<div class="off-row"><span>Highest region reached</span><b>' + (G.state.highestRegion + 1) + "</b></div>" +
      '<div class="off-row"><span>Shards earned now</span><b>+' + gain + "</b></div>" +
      '<div class="off-row"><span>Total shards after</span><b>' + (G.state.saga.shards + gain) + "</b></div>";
    UI.openModal("modalPrestige");
  };
  UI.doPrestige = function () {
    Sys.doPrestige();
    SFX.prestige();
    UI.closeModal("modalPrestige");
    UI.setTab("raid");
    UI.toast("A new saga begins! ⛵");
  };

  UI.openChallenge = function () {
    if (!el.modalChallenge) return;
    UI.refreshChallenge();
    UI.openModal("modalChallenge");
  };
  UI.refreshChallenge = function () {
    if (!el.modalChallenge) return;
    const week = State.weekKey();
    const saved = State.loadChallenge(week);
    const best = State.challengeBest(week);
    const rivals = State.challengeRivalsFor ? State.challengeRivalsFor(week) : [];
    const boardRivals = State.allRivalsFor ? State.allRivalsFor(week) : rivals;
    const recap = State.challengeRecap ? State.challengeRecap(week) : null;
    const maxRivals = State.MAX_CHALLENGE_RIVALS || 10;
    const allTime = State.challengeAllTime ? State.challengeAllTime() : null;
    const history = State.challengeHistory ? State.challengeHistory(week) : [];
    el.challengeSummary.innerHTML = "Weekly Saga Challenge: <b>Week of " + State.weekLabel(week) + "</b>. Everyone gets the same starting gold and the same seeded world. Reach the deepest region by Sunday night (UTC). No offline progress and no prestige. Your best run, three weekly House rivals and your friend rivals make up your leaderboard; there is no worldwide leaderboard.";
    if (G.challengeActive) {
      const cur = Sys.challengeResult(G.state);
      el.challengeSummary.innerHTML += " <b>Your run: Region " + (cur.highestRegion + 1) + ", Village " + (cur.villageIndex + 1) + ", Level " + cur.level + ".</b>";
    }
    el.challengeStats.innerHTML =
      '<div><span>Best region</span><b>' + (best ? (best.highestRegion + 1) : "—") + '</b></div>' +
      '<div><span>Best village</span><b>' + (best ? (best.villageIndex + 1) : "—") + '</b></div>' +
      '<div><span>Best level</span><b>' + (best ? best.level : "—") + '</b></div>';
    const live = G.challengeActive ? Sys.challengeResult(G.state) : null;
    const liveChosen = !!(live && (!best || State.challengeScoreOf(live) >= State.challengeScoreOf(best)));
    const you = liveChosen ? live : best;
    if (el.challengeAllTime) {
      el.challengeAllTime.innerHTML = allTime
        ? '<span>👑 All-time best:</span> <b>Region ' + (allTime.highestRegion + 1) + " · Village " + (allTime.villageIndex + 1) + " · Lv " + allTime.level + '</b> <span class="muted">(' + State.weekLabel(allTime.week) + ')</span>'
        : "";
    }
    if (el.challengeBoard) {
      const rows = [];
      if (you) {
        rows.push({
          you: true, live: liveChosen,
          name: liveChosen ? "You · this run" : "You",
          code: liveChosen ? State.challengeCode(live, week) : (best ? best.code : ""),
          score: State.challengeScoreOf(you), depth: you, rival: null
        });
      }
      boardRivals.forEach(function (r) {
        rows.push({
          you: false, house: !!r.house, name: r.label || (r.house ? "House rival" : "Friend"),
          code: r.code, score: State.challengeScoreOf(r), depth: r, rival: r.house ? null : r, foe: r
        });
      });
      if (!rows.length) {
        el.challengeBoard.innerHTML = '<div class="board-empty">No scores yet. Start a run, or add a friend\'s code below.</div>';
      } else {
        if (!you) rows.push({ you: true, name: "You", code: "", score: -1, depth: null, rival: null });
        rows.sort(function (a, b) {
          if (b.score !== a.score) return b.score - a.score;
          if (a.you !== b.you) return a.you ? -1 : 1;
          return ((b.foe && b.foe.at) || 0) - ((a.foe && a.foe.at) || 0);
        });
        let bh = "";
        rows.forEach(function (row, index) {
          const d = row.depth;
          const scoreTxt = d
            ? "Region " + (d.highestRegion + 1) + " · Village " + (d.villageIndex + 1) + " · Lv " + d.level + (row.live ? " · In progress" : "")
            : "No run yet";
          const beaten = !!(row.foe && you && State.challengeScoreOf(you) > row.score);
          const rowKind = row.you ? "you" : (row.house ? "house" : "rival");
          bh += '<div class="board-row' + (row.you ? " board-you" : "") + (row.house ? " board-house" : "") + (beaten ? " board-beaten" : "") + '" data-board-row="' + rowKind + '">' +
            '<span class="board-rank">#' + (index + 1) + '</span>' +
            '<div class="board-main">' +
              '<div class="board-who"><b>' + esc(row.name) + '</b>' + (row.code ? '<small>' + (row.house ? 'House rival · ' : '') + esc(row.code) + '</small>' : '') + '</div>' +
              '<span class="board-score">' + scoreTxt + (beaten ? ' <i aria-label="You passed this rival">✓</i>' : '') + '</span>' +
            '</div>' +
            (row.rival ? '<button class="board-remove" type="button" data-rival-remove="' + esc(row.rival.code) + '" aria-label="Remove ' + esc(row.name) + ' from the board">×</button>' : '<span class="board-remove-gap" aria-hidden="true"></span>') +
            '</div>';
        });
        el.challengeBoard.innerHTML = bh;
      }
    }
    if (el.challengeRecap) {
      let rh = "";
      if (recap) {
        if (recap.best) {
          rh = '<b>Last week (' + State.weekLabel(recap.week) + '):</b> Region ' + (recap.best.highestRegion + 1) +
            ' · Village ' + (recap.best.villageIndex + 1) + ' · Lv ' + recap.best.level +
            ' — rank #' + recap.rank + ' of ' + recap.total + '. You passed ' + recap.passed + ' rival' + (recap.passed === 1 ? "" : "s") + '.' +
            (recap.ties ? ' Dead even with ' + recap.ties + ' rival' + (recap.ties === 1 ? "" : "s") + '.' : '');
        } else {
          rh = '<b>Last week (' + State.weekLabel(recap.week) + '):</b> no run. This week is a fresh start.';
        }
      }
      el.challengeRecap.innerHTML = rh;
      el.challengeRecap.style.display = rh ? "block" : "none";
    }
    const rival = boardRivals[0] || null;
    if (el.challengeRace) el.challengeRace.innerHTML = UI.raceTrackHtml(you, rival);
    if (el.challengeHistory) {
      let hh = "";
      if (history.length) {
        hh += '<h3 class="sub-head">Past weeks</h3><div class="challenge-history">';
        history.forEach(function (e) {
          hh += '<div class="history-row"><span>Week of ' + State.weekLabel(e.week) + '</span><b>Region ' + (e.highestRegion + 1) + ' · Village ' + (e.villageIndex + 1) + ' · Lv ' + e.level + '</b><small>' + esc(e.code) + '</small></div>';
        });
        hh += '</div>';
      }
      el.challengeHistory.innerHTML = hh;
    }
    if (el.rivalNote) {
      const houseCount = boardRivals.filter(function (r) { return r.house; }).length;
      const houseNote = houseCount + " house rival" + (houseCount === 1 ? "" : "s") + (houseCount === 1 ? " races" : " race") + " every week.";
      let note = houseNote + " Paste a friend's VRWC score code to add them to your board (up to " + maxRivals + "). Add a name if you like. New codes join the board; the same code updates that rival. No server needed.";
      if (rival) {
        const mine = you ? State.challengeScoreOf(you) : null;
        const theirs = State.challengeScoreOf(rival);
        const status = mine == null ? "No score yet — pass their code to win."
          : (mine > theirs ? "🏆 You lead!" : (mine === theirs ? "🤝 Dead even." : "Rival leads by " + (theirs - mine) + " pts."));
        note = "Top rival: " + (rival.label || "Friend") + " (" + rival.code + ") — " + status + " " + houseNote + " Your board holds " + rivals.length + " friend rival" + (rivals.length === 1 ? "" : "s") + ".";
      }
      el.rivalNote.textContent = note;
    }
    if (el.rivalClear) el.rivalClear.style.display = rivals.length ? "" : "none";
    if (best) {
      const hasLink = !!UI.inviteLink(best.code);
      el.challengeCodeBox.style.display = "block";
      el.challengeCodeBox.innerHTML = '<span>Best score code</span><b>' + best.code + '</b>' +
        '<button id="challengeCopy" class="btn-ghost copy-code" type="button" aria-label="Copy your best score code">📋 Copy code</button>' +
        '<button id="challengeCard" class="btn-ghost card-code" type="button" aria-label="Share your result as a picture">🖼 Share card</button>' +
        '<button id="challengeInvite" class="btn-ghost card-code" type="button" aria-label="' + (hasLink ? "Copy an invite link with your score code" : "Copy an invite text with your score code") + '">' + (hasLink ? "🔗 Copy invite link" : "📨 Copy invite text") + '</button>' +
        '<button id="challengeQr" class="btn-ghost card-code" type="button" aria-label="' + (hasLink ? "Show a QR code for your invite link" : "Show a QR code for your score code") + '">🔳 QR</button>';
      el.challengeShare.style.display = "block";
    } else {
      el.challengeCodeBox.style.display = "none";
      el.challengeShare.style.display = "none";
    }
    if (el.challengeQrBox) { el.challengeQrBox.style.display = "none"; el.challengeQrBox.innerHTML = ""; }
    if (G.challengeActive) {
      el.challengeGo.style.display = "none";
    } else {
      el.challengeGo.style.display = "";
      el.challengeGo.textContent = saved ? "Continue This Week's Challenge (Region " + (saved.state.highestRegion + 1) + ")" : "Start This Week's Challenge";
    }
  };
  UI.startChallenge = function () {
    if (G.challengeActive) { UI.closeModal("modalChallenge"); return; }
    const week = State.weekKey();
    State.save(G.state); // keep the main save safe
    const mainSettings = Object.assign({}, G.state.settings);
    const saved = State.loadChallenge(week);
    let chState;
    if (saved) {
      chState = saved.state;
      chState.settings = Object.assign({}, chState.settings, mainSettings);
    } else {
      chState = Sys.startChallenge(week);
    }
    Sys.init(chState);
    State.save(G.state); // persist the challenge run immediately
    SFX.prestige();
    UI.closeModal("modalChallenge");
    UI.setTab("raid");
    UI.refreshHero();
    UI.refreshSaga();
    if (window.Notify) Notify.sync(G.state);
    UI.toast("⚔ Weekly Challenge! Same start for everyone. Reach the deepest region.", 3800);
  };
  UI.exitChallenge = function () {
    if (!G.challengeActive) return;
    if (window.confirm && !confirm("Leave the Weekly Challenge? Your run is saved for this week.")) return;
    const res = Sys.challengeResult(G.state);
    const best = State.recordChallengeBest(res.week, res);
    State.save(G.state); // saved under the challenge key
    const main = State.load();
    Sys.init(main ? main.state : State.defaults());
    // Only a run with at least one cleared village counts as playing the Weekly Saga.
    if (res.raids > 0) {
      G.state.totals.challenges = (G.state.totals.challenges || 0) + 1;
      if (Sys.addChronicle) Sys.addChronicle("Fought in the Weekly Saga — Region " + (res.highestRegion + 1) + ", Village " + (res.villageIndex + 1));
    }
    State.save(G.state);
    UI.closeModal("modalChallenge");
    UI.setTab("raid");
    UI.refreshHero();
    UI.refreshSaga();
    if (window.Notify) Notify.sync(G.state);
    UI.toast(best ? "⚔ Challenge saved. Best: Region " + (best.highestRegion + 1) + " · " + best.code : "Challenge saved.", 3400);
  };
  // Copy text and report the real result. A rejected clipboard write falls
  // back to execCommand; only a completed copy resolves true.
  function copyText(text) {
    return new Promise(function (resolve) {
      let settled = false;
      function finish(ok) { if (settled) return; settled = true; resolve(!!ok); }
      function fallback() {
        let ta = null;
        try {
          ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          let ok = false;
          try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
          document.body.removeChild(ta);
          finish(ok);
        } catch (e) {
          if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
          finish(false);
        }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { finish(true); }, fallback);
          return;
        }
      } catch (e) { /* fall through */ }
      fallback();
    });
  }
  UI.shareChallengeScore = function () {
    const week = State.weekKey();
    const best = State.challengeBest(week);
    if (!best) { UI.toast("Finish a Weekly Challenge run to get a score code."); return; }
    const where = "Region " + (best.highestRegion + 1) + ", Village " + (best.villageIndex + 1) + ", Level " + best.level;
    const copyFallback = function () {
      return copyText(best.code).then(function (copied) {
        UI.toast(copied ? "Score code copied: " + best.code : "Score code: " + best.code, 3600);
      });
    };
    SFX.upgrade();
    // native share sheet where the device has one; copy the code otherwise
    if (navigator.share) {
      try {
        return navigator.share({
          title: "Viking Raid - Weekly Saga",
          text: "I reached " + where + " in Viking Raid's Weekly Saga. Race me with code " + best.code,
        }).then(function () {
          UI.toast("Score shared!", 2200);
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          return copyFallback();
        });
      } catch (e) { /* fall through to copy */ }
    }
    return copyFallback();
  };
  UI.copyChallengeCode = function () {
    const week = State.weekKey();
    const best = State.challengeBest(week);
    if (!best) { UI.toast("Finish a Weekly Challenge run to get a score code."); return Promise.resolve(false); }
    return copyText(best.code).then(function (copied) {
      UI.toast(copied ? "Score code copied: " + best.code : "Score code: " + best.code, 3000);
      return copied;
    });
  };
  // Invite links: ?rival=VRWC-... opens the leaderboard with the code filled in.
  // On Android the app runs at a local https://vikingraid.app origin, so use
  // CONFIG.INVITE_BASE_URL when set; with no public URL, return "" and let the
  // caller fall back to the score code text and a score-code QR.
  UI.inviteBase = function () {
    let native = false;
    try { native = !!(window.Capacitor && typeof Capacitor.isNativePlatform === "function" && Capacitor.isNativePlatform()); } catch (e) {}
    if (native) {
      try {
        if (window.CONFIG && CONFIG.INVITE_BASE_URL) return String(CONFIG.INVITE_BASE_URL).replace(/\/+$/, "") + "/";
      } catch (e) {}
      return "";
    }
    // In a browser, invites always point at the page the player is on.
    try {
      const loc = window.location;
      if (loc && /^https?:$/.test(loc.protocol) && loc.origin && loc.origin !== "null") return loc.origin + (loc.pathname || "/");
    } catch (e) {}
    return "";
  };
  UI.inviteLink = function (code) {
    const base = UI.inviteBase();
    return base ? base + "?rival=" + encodeURIComponent(code || "") : "";
  };
  UI.inviteText = function (code, week) {
    return "Viking Raid Weekly Challenge - beat my run! Score code: " + code + " (Week of " + State.weekLabel(week || State.weekKey()) +
      "). Paste it in Settings > Help > Weekly Leaderboard.";
  };
  UI.inviteFromSearch = function (search, week) {
    const m = /[?&]rival=([^&#]+)/.exec(search || "");
    if (!m || !State.parseChallengeCode) return "";
    let raw = "";
    try { raw = decodeURIComponent(m[1]); } catch (e) { return ""; }
    const parsed = State.parseChallengeCode(raw);
    if (!parsed) return "";
    const wk = week || State.weekKey();
    return parsed.week === wk ? parsed.code : "";
  };
  UI.prepareInvite = function () {
    if (typeof window === "undefined" || !window.location || !State.parseChallengeCode) return "";
    const code = UI.inviteFromSearch(location.search, State.weekKey());
    if (!code) return "";
    UI.pendingInvite = code;
    try {
      if (window.history && history.replaceState) history.replaceState(null, "", location.pathname + location.hash);
    } catch (e) {}
    return code;
  };
  UI.openPendingInvite = function () {
    if (!UI.pendingInvite) return false;
    const code = UI.pendingInvite;
    UI.pendingInvite = null;
    const input = $("rivalCode");
    if (input) input.value = code;
    const ob = $("onboarding");
    if (ob && ob.classList.contains("show")) {
      UI.toast("Invite link ready: your friend's code is filled in on the Weekly Leaderboard.", 3600);
      return true;
    }
    setTimeout(function () {
      UI.openChallenge();
      const ri = $("rivalCode");
      if (ri) {
        ri.value = code;
        if (typeof ri.focus === "function") { try { ri.focus({ preventScroll: true }); } catch (e) { ri.focus(); } }
      }
      UI.toast("Invite link: your friend's code is filled in. Tap Add to race them.", 3600);
    }, 650);
    return true;
  };
  UI.copyChallengeInvite = function () {
    const week = State.weekKey();
    const best = State.challengeBest(week);
    if (!best) { UI.toast("Finish a Weekly Challenge run to get an invite link."); return Promise.resolve(false); }
    const link = UI.inviteLink(best.code);
    const payload = link || UI.inviteText(best.code, week);
    return copyText(payload).then(function (copied) {
      UI.toast(copied ? (link ? "Invite link copied. Send it to a friend!" : "Invite text copied with your score code. Send it to a friend!") : payload, copied ? 3000 : 4400);
      return copied;
    });
  };
  function qrPanelHtml(text, caption, extra) {
    const svg = (window.QR && QR.toSvg) ? QR.toSvg(text, { dark: "#0b1030", light: "#ffffff" }) : "";
    if (!svg) return "";
    return '<div class="qr-frame">' + svg + '</div><div class="qr-caption">' + esc(caption) + '</div>' + (extra || "");
  }
  function closeQrBox(box) {
    box.style.display = "none";
    box.innerHTML = "";
  }
  function openQrBox(box, payload, caption, extra) {
    if (box.style.display !== "none") { closeQrBox(box); return "closed"; }
    const html = qrPanelHtml(payload, caption, extra);
    if (!html) return "failed";
    box.innerHTML = html;
    box.style.display = "block";
    if (box.scrollIntoView) { try { box.scrollIntoView({ block: "nearest" }); } catch (e) {} }
    return "open";
  }
  UI.inviteQrPayload = function () {
    const best = State.challengeBest(State.weekKey());
    if (!best) return null;
    const link = UI.inviteLink(best.code);
    return {
      code: best.code, link: link, payload: link || best.code,
      caption: link
        ? "Invite link QR. Scan to open Viking Raid with your rival code filled in."
        : "Score code QR. Scan to copy your score code. Paste it in Settings > Help > Weekly Leaderboard.",
    };
  };
  UI.toggleInviteQr = function () {
    const box = el.challengeQrBox || $("challengeQrBox");
    if (!box) return;
    if (box.style.display !== "none") { closeQrBox(box); return; }
    const info = UI.inviteQrPayload();
    if (!info) { UI.toast("Finish a Weekly Challenge run to get an invite QR."); return; }
    const extra = '<div class="qr-actions"><button id="challengeQrPng" class="btn-ghost" type="button" aria-label="Share the invite QR as a PNG picture">🖼 Share QR PNG</button></div>';
    const res = openQrBox(box, info.payload, info.caption, extra);
    if (res === "failed") UI.toast(info.link ? "Could not make a QR code for this link." : "Could not make a QR code for this code.");
  };
  // Save or share the invite QR as a PNG picture (web download / share sheet).
  // Save or share a PNG canvas. Web downloads a file; phones use the share
  // sheet when it takes files, then fall back to the caller's text action.
  UI.saveOrSharePng = function (canvas, fileName, opts) {
    const o = opts || {};
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          if (o.onMissing) { resolve(o.onMissing()); return; }
          UI.toast(o.missingToast || "Could not save the picture.", 3000);
          resolve(false);
          return;
        }
        let file = null;
        try { file = new File([blob], fileName, { type: "image/png" }); } catch (e) { file = null; }
        let native = false;
        try { native = !!(window.Capacitor && typeof Capacitor.isNativePlatform === "function" && Capacitor.isNativePlatform()); } catch (e) {}
        const download = function () {
          if (native) {
            // The Android WebView cannot reliably save blob downloads. Use the text fallback.
            if (o.nativeToast) UI.toast(o.nativeToast, 3200);
            if (o.fallback) resolve(o.fallback()); else resolve(false);
            return;
          }
          try {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url; a.download = fileName;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
            if (o.savedToast) UI.toast(o.savedToast, 2800);
            resolve(true);
          } catch (e) {
            if (o.fallback) resolve(o.fallback()); else resolve(false);
          }
        };
        if (file && navigator.share && navigator.canShare) {
          let can = false;
          try { can = navigator.canShare({ files: [file] }); } catch (e) { can = false; }
          if (can) {
            try {
              navigator.share({ files: [file], title: o.title || "Viking Raid", text: o.text || "" }).then(function () {
                if (o.sharedToast) UI.toast(o.sharedToast, 2200);
                resolve(true);
              }).catch(function (err) {
                if (err && err.name === "AbortError") { resolve(false); return; }
                download();
              });
              return;
            } catch (e) { /* fall through */ }
          }
        }
        download();
      }, "image/png");
    });
  };
  UI.shareInviteQrPng = function () {
    const info = UI.inviteQrPayload();
    if (!info) { UI.toast("Finish a Weekly Challenge run to get an invite QR."); return Promise.resolve(false); }
    if (!window.QR || !QR.matrix) { UI.toast("QR generator is not ready."); return Promise.resolve(false); }
    const mat = QR.matrix(info.payload);
    if (!mat || !mat.length) { UI.toast("Could not make a QR code for this invite."); return Promise.resolve(false); }
    let canvas = null, ctx = null;
    try {
      canvas = document.createElement("canvas");
      ctx = canvas.getContext && canvas.getContext("2d");
    } catch (e) { ctx = null; }
    if (!ctx || typeof canvas.toBlob !== "function") { UI.toast("This browser cannot save the QR picture. Use a screenshot instead."); return Promise.resolve(false); }
    const n = mat.length;
    const cell = Math.max(4, Math.floor(300 / n));
    const quiet = 4;
    const qrSide = (n + quiet * 2) * cell;
    const W = Math.max(380, qrSide + 64);
    const qy = 56;
    const footer = info.link ? ["Scan to open Viking Raid", "with my rival code filled in."] : ["Scan to copy my score code:", info.code];
    const H = qy + qrSide + 26 + footer.length * 20;
    canvas.width = W; canvas.height = H;
    ctx.fillStyle = "#0b1030"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#d9b649";
    ctx.fillRect(8, 8, W - 16, 4); ctx.fillRect(8, H - 12, W - 16, 4);
    const qx = Math.round((W - qrSide) / 2);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(qx, qy, qrSide, qrSide);
    ctx.fillStyle = "#0b1030";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (mat[r][c]) ctx.fillRect(qx + (c + quiet) * cell, qy + (r + quiet) * cell, cell, cell);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#f3c84b"; ctx.font = "bold 20px Silkscreen, monospace"; ctx.fillText("VIKING RAID", W / 2, 36);
    ctx.fillStyle = "#e8e8f0"; ctx.font = "13px Silkscreen, monospace";
    const ty = qy + qrSide + 26;
    footer.forEach(function (line, i) { ctx.fillText(line, W / 2, ty + i * 20); });
    return UI.saveOrSharePng(canvas, "viking-raid-invite-qr.png", {
      title: "Viking Raid - invite QR",
      text: "Race me in Viking Raid's Weekly Saga. My code: " + info.code,
      savedToast: "Invite QR saved as a PNG.",
      sharedToast: "Invite QR shared!",
      missingToast: "Could not save the QR picture.",
      nativeToast: "QR picture needs a share sheet on this phone. Sharing your invite text instead.",
      fallback: function () { return UI.copyChallengeInvite ? UI.copyChallengeInvite() : false; },
    });
  };
  UI.toggleCloudQr = function () {
    const box = $("cloudQrBox");
    if (!box) return;
    if (box.style.display !== "none") { closeQrBox(box); return; }
    const ci = $("cloudCode");
    let code = ((ci && ci.value) || "").trim().toUpperCase();
    if (!code && window.Cloud && Cloud.getCode) code = String(Cloud.getCode() || "").toUpperCase();
    if (!code) { UI.toast("Create or enter a cloud sync code first.", 2800); return; }
    const res = openQrBox(box, code, "Scan to copy your cloud save code: " + code);
    if (res === "failed") UI.toast("Could not make a QR code for this code.");
  };
  // Share the weekly result as a picture. Uses the share sheet when it can
  // take files, and saves a PNG otherwise.
  UI.resultCardLines = function (week, best) {
    if (!best) return null;
    return {
      title: "VIKING RAID", subtitle: "WEEKLY SAGA", week: "Week of " + State.weekLabel(week),
      score: "Region " + (best.highestRegion + 1) + " · Village " + (best.villageIndex + 1) + " · Lv " + best.level,
      code: best.code, footer: "Can you raid deeper? Race me in Viking Raid.",
    };
  };
  UI.shareChallengeCard = function () {
    const week = State.weekKey();
    const best = State.challengeBest(week);
    if (!best) { UI.toast("Finish a Weekly Challenge run to get a result card."); return Promise.resolve(false); }
    let canvas = null, ctx = null;
    try {
      canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 360;
      ctx = canvas.getContext && canvas.getContext("2d");
    } catch (e) { ctx = null; }
    if (!ctx || typeof canvas.toBlob !== "function") return UI.shareChallengeScore();
    const card = UI.resultCardLines(week, best);
    ctx.fillStyle = "#0b1030"; ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = "#d9b649";
    ctx.fillRect(12, 12, 616, 6); ctx.fillRect(12, 342, 616, 6);
    ctx.fillRect(12, 12, 6, 336); ctx.fillRect(622, 12, 6, 336);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f3c84b"; ctx.font = "bold 40px Silkscreen, monospace"; ctx.fillText(card.title, 320, 82);
    ctx.fillStyle = "#e8e8f0"; ctx.font = "bold 20px Silkscreen, monospace"; ctx.fillText(card.subtitle, 320, 122);
    ctx.fillStyle = "#b9c4e8"; ctx.font = "16px Silkscreen, monospace"; ctx.fillText(card.week, 320, 155);
    ctx.fillStyle = "#ffffff"; ctx.font = "bold 26px Silkscreen, monospace"; ctx.fillText(card.score, 320, 210);
    ctx.fillStyle = "rgba(217,182,73,0.16)"; ctx.fillRect(70, 235, 500, 50);
    ctx.strokeStyle = "#d9b649"; ctx.lineWidth = 2; ctx.strokeRect(70, 235, 500, 50);
    ctx.fillStyle = "#f3c84b"; ctx.font = "bold 20px Silkscreen, monospace"; ctx.fillText(card.code, 320, 268);
    ctx.fillStyle = "#b9c4e8"; ctx.font = "14px Silkscreen, monospace"; ctx.fillText(card.footer, 320, 320);
    return UI.saveOrSharePng(canvas, "viking-raid-weekly.png", {
      title: "Viking Raid - Weekly Saga",
      text: "I reached " + card.score + " in Viking Raid's Weekly Saga. Code: " + card.code,
      savedToast: "Result card saved as a PNG.",
      sharedToast: "Result card shared!",
      nativeToast: "Card image needs a share sheet on this phone. Sharing your score code instead.",
      onMissing: function () { return UI.shareChallengeScore(); },
      fallback: function () { return UI.shareChallengeScore(); },
    });
  };
  // Report a problem: copy device, build and play details to paste into a bug report.
  UI.reportText = function () {
    const s = (global.G && G.state) || {};
    const bi = window.VIKING_BUILD || {};
    const ver = (window.CONFIG && CONFIG.VERSION) || "?";
    let platform = "Web";
    try {
      if (window.Capacitor && typeof Capacitor.isNativePlatform === "function" && Capacitor.isNativePlatform()) platform = "Android app";
    } catch (e) {}
    let screenTxt = "unknown";
    try { if (window.screen) screenTxt = screen.width + "x" + screen.height; } catch (e) {}
    const where = (global.G && G.challengeActive) ? "Weekly Challenge run" : "Main saga";
    const lines = [
      "Viking Raid problem report",
      "Version: v" + ver + " · build " + (bi.versionCode || "?"),
      "Platform: " + platform + " · screen " + screenTxt,
      "Device: " + String((navigator && navigator.userAgent) || "unknown").slice(0, 160),
      "Play state: " + where + " · Region " + ((s.region || 0) + 1) + " · Village " + ((s.villageIndex || 0) + 1) + " · Level " + (s.level || 1),
      "What happened: (describe the bug here)",
      "Steps to repeat: 1. ... 2. ...",
    ];
    const errs = (UI.errorLog || []).slice(-5);
    if (errs.length) {
      lines.push("Recent errors:");
      errs.forEach(function (err) { lines.push(" - " + err); });
    }
    return lines.join("\n");
  };
  UI.reportProblem = function () {
    const text = UI.reportText();
    return copyText(text).then(function (copied) {
      if (copied) {
        UI.toast("Problem report copied. Paste it where you report the bug.", 3200);
        return true;
      }
      // Clipboard and execCommand both failed: show the text so it is not lost.
      UI.toast("Could not copy the problem report. Copy it from the box.", 3200);
      try { if (typeof window.prompt === "function") window.prompt("Copy this problem report:", text); } catch (e) {}
      return false;
    });
  };
  UI.pasteRivalCode = function () {
    const input = $("rivalCode");
    if (!input) return Promise.resolve(false);
    const apply = function (txt) {
      const t = String(txt == null ? "" : txt).trim().slice(0, 40);
      if (!t) { SFX.error(); UI.toast("Clipboard is empty. Copy a friend code first.", 2400); return false; }
      input.value = t;
      if (input.focus) input.focus();
      UI.toast("Friend code pasted. Tap Add to race them.", 2200);
      return true;
    };
    if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
      return navigator.clipboard.readText().then(apply).catch(function () {
        SFX.error();
        UI.toast("Could not read the clipboard. Long-press the box and paste there.", 2800);
        return false;
      });
    }
    SFX.error();
    UI.toast("This browser cannot paste for you. Long-press the box and paste there.", 2800);
    return Promise.resolve(false);
  };
  UI.setRivalFromInput = function () {
    const input = $("rivalCode");
    if (!input || !window.State || !State.parseChallengeCode) return;
    const raw = (input.value || "").trim();
    if (!raw) { SFX.error(); UI.toast("Paste a friend's VRWC score code first.", 2400); return; }
    const parsed = State.parseChallengeCode(raw);
    if (!parsed) { SFX.error(); UI.toast("That is not a valid VRWC score code.", 2600); return; }
    const week = State.weekKey();
    if (parsed.week !== week) { SFX.error(); UI.toast("That code is from the week of " + State.weekLabel(parsed.week) + ", not this week.", 3200); return; }
    const list = State.challengeRivalsFor ? State.challengeRivalsFor(week) : [];
    const exists = list.some(function (r) { return r.code === parsed.code; });
    const maxRivals = State.MAX_CHALLENGE_RIVALS || 10;
    if (!exists && list.length >= maxRivals) {
      SFX.error();
      UI.toast("Your board is full (" + maxRivals + " rivals). Remove one first.", 3200);
      return;
    }
    const nameInput = $("rivalName");
    const saved = State.setChallengeRival(week, parsed, nameInput ? nameInput.value : "");
    if (!saved) { SFX.error(); return; }
    input.value = "";
    if (nameInput) nameInput.value = "";
    SFX.upgrade();
    UI.toast((exists ? "Updated " : "Added ") + (saved.label || "rival") + ": Region " + (saved.highestRegion + 1) + " · Village " + (saved.villageIndex + 1) + " · Lv " + saved.level + ".", 3000);
    UI.refreshChallenge();
  };
  UI.removeRival = function (code) {
    if (!code) return;
    const week = State.weekKey();
    if (State.removeChallengeRival) State.removeChallengeRival(week, code);
    SFX.upgrade();
    UI.toast("Rival removed.");
    UI.refreshChallenge();
  };
  UI.clearRival = function () {
    const week = State.weekKey();
    if (State.clearChallengeRival) State.clearChallengeRival(week);
    SFX.upgrade();
    UI.toast("Friend board cleared.");
    UI.refreshChallenge();
  };

  // ============================================================
  //  CLOUD SAVE
  // ============================================================
  UI.refreshCloud = async function () {
    const cs = $("cloudStatus");
    if (!cs) return;
    const ci = $("cloudCode");
    if (ci && !ci.value && window.Cloud) ci.value = Cloud.getCode();
    const sec = $("cloudSection");
    if (!window.Cloud) { if (sec) sec.style.display = "none"; cs.textContent = "Cloud save unavailable."; return; }
    let configured = Cloud.configured();
    if (!configured) { try { configured = await Cloud.ensureConfig(); } catch (e) { configured = false; } }
    // Cloud Save is optional: keep the section hidden until it is set up.
    if (sec) sec.style.display = configured ? "" : "none";
    if (!configured) { cs.textContent = "Not set up — add js/cloud-config.js (see README)."; return; }
    if (Cloud.remoteNewer) cs.textContent = "Newer cloud save ready — tap Download first (auto-upload paused). Linked · code " + Cloud.getCode();
    else cs.textContent = Cloud.isLinked() ? "Linked · code " + Cloud.getCode() + " · auto-upload on" : "Not linked · enter a code or create one.";
  };
  function cloudError(e) {
    const m = e && e.message;
    if (m === "cloud-not-configured") return "Cloud save is not set up yet. Add js/cloud-config.js (see README).";
    if (m === "cloud-auth-failed") return "Cloud sign-in failed. Enable Anonymous auth in Firebase.";
    if (m === "no-code" || m === "bad-code") return "Enter a valid sync code (or tap New Code).";
    if (m === "cloud-save-damaged") return "That cloud save is damaged and cannot be loaded.";
    return "Cloud sync failed. Check your internet connection and Firebase setup.";
  }
  UI.reload = function () { location.reload(); };
  // Download a confirmed cloud save and link this device to its code.
  UI.cloudApplySave = function (res, code) {
    // Keep the later paid boost end time from this device and the cloud copy.
    Sys.init(State.mergePurchases(G.state, res.state));
    State.save(G.state);
    if (window.Cloud) Cloud.setCode(code);
    UI.cloudNewer = false;
    UI.closeModal("modalSettings");
    SFX.upgrade();
    UI.toast("☁ Cloud save downloaded!");
    UI.reload();
  };
  UI.cloudConnect = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    if (!window.Cloud) { UI.toast("Cloud save unavailable."); return; }
    const input = $("cloudCode");
    const typed = input ? input.value : "";
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast(cloudError({ message: "cloud-not-configured" }), 3600); return; }
      const code = typed || Cloud.getCode();
      if (!code) { UI.toast("Enter a sync code or tap New Code."); return; }
      UI.toast("☁ Connecting…");
      const res = await Cloud.connect(code);
      if (res.found) {
        const when = res.updatedAt ? new Date(res.updatedAt).toLocaleString() : "unknown time";
        if (window.confirm && !confirm("Cloud save found (last synced " + when + ").\n\nReplace this device's progress with the cloud save? Any remaining Odin's Favor time is kept.")) return;
        UI.cloudApplySave(res, res.code);
      } else {
        if (window.confirm && !confirm("No cloud save was found for " + res.code + ".\n\nUpload this device's progress under this code?")) return;
        UI.toast("☁ Creating cloud save…");
        const savedCode = await Cloud.save(G.state, res.code);
        State.save(G.state); // Cloud.save may have kept a later cloud boost time
        Cloud.setCode(savedCode);
        UI.cloudNewer = false;
        if (input) input.value = savedCode;
        SFX.upgrade();
        UI.toast("☁ Cloud save created! Your sync code is " + savedCode + ". Keep it safe.", 4600);
        UI.refreshCloud();
      }
    } catch (e) { SFX.error(); UI.toast("☁ " + cloudError(e), 3600); }
  };
  UI.cloudUpload = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    if (!window.Cloud) { UI.toast("Cloud save unavailable."); return; }
    const input = $("cloudCode");
    let code = (input && input.value) || Cloud.getCode();
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast(cloudError({ message: "cloud-not-configured" }), 3600); return; }
      if (!code) { code = Cloud.generateCode(); if (input) input.value = code; }
      UI.toast("☁ Uploading…");
      const savedCode = await Cloud.save(G.state, code);
      State.save(G.state); // Cloud.save may have kept a later cloud boost time
      Cloud.setCode(savedCode);
      UI.cloudNewer = false;
      SFX.upgrade();
      UI.toast("☁ Uploaded! Sync code: " + savedCode, 4200);
      UI.refreshCloud();
    } catch (e) { SFX.error(); UI.toast("☁ " + cloudError(e), 3600); }
  };
  UI.cloudDownload = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    if (!window.Cloud) { UI.toast("Cloud save unavailable."); return; }
    const input = $("cloudCode");
    const code = (input && input.value) || Cloud.getCode();
    if (!code) { UI.toast("Enter a sync code first."); return; }
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast(cloudError({ message: "cloud-not-configured" }), 3600); return; }
      UI.toast("☁ Checking cloud…");
      const res = await Cloud.load(code);
      if (!res) { UI.toast("No cloud save found for that code."); return; }
      const when = res.updatedAt ? new Date(res.updatedAt).toLocaleString() : "unknown time";
      if (window.confirm && !confirm("Cloud save found (last synced " + when + ").\n\nReplace this device's progress with it? Any remaining Odin's Favor time is kept.")) return;
      UI.cloudApplySave(res, res.code);
    } catch (e) { SFX.error(); UI.toast("☁ " + cloudError(e), 3600); }
  };
  UI.checkCloudNewer = function () {
    if (!window.Cloud || !Cloud.isLinked() || G.challengeActive) return;
    Cloud.checkNewer(G.state).then(function (remote) {
      if (!remote) return;
      UI.cloudNewer = true;
      if (UI.started) UI.toast("☁ A newer cloud save is ready. Open Settings → Cloud Save → Download.", 4800);
    }).catch(function () {});
  };

  // ============================================================
  //  BACKUP REMINDER
  // ============================================================
  UI.maybeBackupReminder = function () {
    const s = G.state;
    if (!s || !s.meta) return;
    const weekMs = 7 * 86400000;
    const now = Date.now();
    const lastExp = s.meta.lastExportAt || 0;
    const lastRem = s.meta.lastBackupReminderAt || 0;
    const played = (s.totals.raids || 0) >= 10 || (s.highestRegion || 0) >= 1;
    if (played && now - lastRem > weekMs && (!lastExp || now - lastExp > weekMs)) {
      s.meta.lastBackupReminderAt = now;
      setTimeout(function () {
        UI.toast("⚠ Progress lives only on this device. Export a backup in Settings.", 4600);
      }, 1400);
    }
  };

  UI.doExport = function () {
    const code = State.exportCode(G.state);
    $("exportCode").value = code;
    $("exportCode").select();
    try { document.execCommand("copy"); UI.toast("Save code copied!"); } catch (e) {}
    if (G.state.meta) G.state.meta.lastExportAt = Date.now();
    State.save(G.state);
    UI.refreshSettings();
  };
  UI.doImport = function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    const code = prompt("Paste your VR1- save code:");
    if (!code) return;
    const st = State.importCode(code, G.state);
    if (!st) { SFX.error(); UI.toast("Invalid save code."); return; }
    Sys.init(st);
    State.save(G.state);
    UI.closeModal("modalSettings");
    UI.toast("Save imported!");
    location.reload();
  };
  UI.confirmWipe = function () {
    if (confirm("Erase ALL progress? This cannot be undone. This device will also be disconnected from its cloud sync code.")) {
      // Paid time on Odin's Favor is not progress: keep the remaining hours
      // and the already-granted purchase IDs.
      const keepPurchases = (G.state && G.state.purchases) || {};
      const keepUntil = Number(keepPurchases.yieldsX3Until) || 0;
      const keepRedeemed = Array.isArray(keepPurchases.yieldsX3Redeemed)
        ? keepPurchases.yieldsX3Redeemed.slice() : [];
      State.wipe();
      if (window.Cloud) Cloud.clearCode();
      UI.cloudNewer = false;
      if (keepUntil > Date.now() || keepRedeemed.length) {
        const fresh = State.defaults();
        fresh.purchases.yieldsX3Until = keepUntil > Date.now() ? keepUntil : 0;
        fresh.purchases.yieldsX3Redeemed = keepRedeemed;
        State.save(fresh);
      }
      UI.reload();
    }
  };
})(typeof window !== "undefined" ? window : this);
