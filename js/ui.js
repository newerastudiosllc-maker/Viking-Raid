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

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Render.formatNum(n); }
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
      loadoutRow: $("loadoutRow"), runeShopList: $("runeShopList"), seasonBox: $("seasonBox"),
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
      mapRegionName: $("mapRegionName"), mapProgress: $("mapProgress"), mapClose: $("mapClose"), mapDuel: $("mapDuel"),
      pathBtn: $("pathBtn"), modalPath: $("modalPath"), pathList: $("pathList"), pathCount: $("pathCount"), pathClose: $("pathClose"),
      weeklyBanner: $("weeklyBanner"), valhallaBox: $("valhallaBox"),
      awayGoalRow: $("awayGoalRow"), awayGoalNote: $("awayGoalNote"),
      hallRival: $("hallRival"), hallUniques: $("hallUniques"), hallUniqueCount: $("hallUniqueCount"),
      hallRewards: $("hallRewards"), hallRewardCount: $("hallRewardCount"),
      hallSkins: $("hallSkins"), hallSkinCount: $("hallSkinCount"),
      hallTitles: $("hallTitles"), hallTitleCount: $("hallTitleCount"),
      hallChronicle: $("hallChronicle"), hallChronicleCount: $("hallChronicleCount"),
      stormBanner: $("stormBanner"), stormIcon: $("stormIcon"), stormName: $("stormName"), stormTimer: $("stormTimer"),
      boostBanner: $("boostBanner"), boostText: $("boostText"), boostTimer: $("boostTimer"),
      onboarding: $("onboarding"), obIcon: $("obIcon"), obTitle: $("obTitle"),
      obText: $("obText"), obNext: $("obNext"), obSkip: $("obSkip"), obDots: $("obDots"),
      unspent: $("unspentPts"), statList: $("statList"), gemBuyBtn: $("gemBuyBtn"),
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
      challengeGo: $("challengeGo"), challengeShare: $("challengeShare"), challengeClose: $("challengeClose"),
      challengeMutator: $("challengeMutator"),
      challengeRace: $("challengeRace"), rivalCode: $("rivalCode"), rivalSet: $("rivalSet"),
      rivalClear: $("rivalClear"), rivalNote: $("rivalNote"),
      challengeShareNote: $("challengeShareNote"), challengeBoards: $("challengeBoards"),
      lbWeekly: $("lbWeekly"), lbAllTime: $("lbAllTime"), lbNote: $("lbNote"), lbSignIn: $("lbSignIn"),
      challengeChampions: $("challengeChampions"),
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
      } else if (b.dataset.sumAct === "boss") {
        UI.shareBossKill();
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
    if (el.lbWeekly) el.lbWeekly.addEventListener("click", function () { if (window.Leaderboard) Leaderboard.show("weekly"); });
    if (el.lbAllTime) el.lbAllTime.addEventListener("click", function () { if (window.Leaderboard) Leaderboard.show("allTime"); });
    if (el.lbSignIn) el.lbSignIn.addEventListener("click", function () {
      if (!window.Leaderboard) return;
      Leaderboard.signIn().then(function (r) {
        UI.toast(r && r.authenticated ? "🎮 Signed in to Play Games. Your scores will post." : "Play Games sign-in was not completed.", 3200);
        Leaderboard.refresh();
        UI.refreshChallenge();
      }).catch(function () {});
    });
    if (el.pathBtn) el.pathBtn.addEventListener("click", function () { UI.showPath(); });
    if (el.pathClose) el.pathClose.addEventListener("click", function () { UI.closeModal("modalPath"); });

    // daily quests
    el.dailyBtn.addEventListener("click", function () { Sys.dailyRollover(); UI.refreshDailies(); UI.openModal("modalDaily"); });
    if (el.mapBtn) el.mapBtn.addEventListener("click", function () { UI.showMap(); });
    if (el.mapClose) el.mapClose.addEventListener("click", function () { UI.closeModal("modalMap"); });
    if (el.mapDuel) el.mapDuel.addEventListener("click", function () { UI.acceptRivalDuel(); });
    el.dailyClose.addEventListener("click", function () { UI.closeModal("modalDaily"); });

    // achievements
    el.achBtn.addEventListener("click", function () { UI.refreshAchievements(); UI.openModal("modalAchievements"); });
    if (el.hallBtn) el.hallBtn.addEventListener("click", function () { UI.showHall(); });
    if (el.gemBuyBtn) el.gemBuyBtn.onclick = function () {
      if (Sys.buyStatPoint()) {
        if (SFX.upgrade) SFX.upgrade();
        UI.toast("+1 stat point — tap + on any stat to raise it.");
      } else if (SFX.error) SFX.error();
      UI.refreshHero();
    };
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
      UI.toast("Reminders on: daily quests, Rune Storms, and loot ready.", 2800);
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
    bindClick("inviteCopy", function () { UI.inviteCopy(); });
    bindClick("inviteShare", function () { UI.inviteShare(); });
    bindClick("inviteClaim", function () { UI.inviteClaim(); });
    bindClick("friendsRefresh", function () { UI.refreshFriendsCloud(); });
    bindClick("guildCreate", function () { UI.guildCreate(); });
    bindClick("guildJoin", function () { UI.guildJoin(); });
    bindClick("guildSync", function () { UI.guildSync(); });
    bindClick("guildClaim", function () { UI.guildClaim(); });
    bindClick("guildLeave", function () { UI.guildLeave(); });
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
    if (UI.recoveryNotice) {
      const msg = UI.recoveryNotice; UI.recoveryNotice = null;
      setTimeout(function () { UI.toast(msg, 4800); }, 700);
    }
    UI.maybeBackupReminder();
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
    // 💎 Gems: buy stat points (off in the Weekly Challenge closed economy).
    const gemCost = Sys.gemStatCost ? Sys.gemStatCost() : 1;
    const gems = Number(s.gems) || 0;
    if (el.gemBuyBtn) {
      const inCh = !!(G.challengeActive);
      const canBuy = Sys.canBuyStatPoint ? Sys.canBuyStatPoint() : (gems >= gemCost);
      el.gemBuyBtn.disabled = !canBuy;
      el.gemBuyBtn.classList.toggle("ready", canBuy);
      el.gemBuyBtn.textContent = inCh
        ? "💎 Gems are off in the Weekly Challenge"
        : "💎 " + gems + (gems === 1 ? " gem" : " gems") + " · Buy +1 stat point (" + gemCost + " 💎)";
    }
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

  UI.refreshSaga = function () {
    const s = G.state;
    if (UI.refreshSeason) UI.refreshSeason();
    if (el.weeklyBanner) el.weeklyBanner.style.display = (Sys.pathRevealed && !Sys.pathRevealed("weekly")) ? "none" : "";
    if (el.pathBtn) el.pathBtn.style.display = G.challengeActive ? "none" : "";
    if (el.valhallaBox) el.valhallaBox.classList.toggle("path-locked", !!(Sys.pathRevealed && !Sys.pathRevealed("valhalla")));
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
      let line = G.challengeActive
        ? "Week of " + State.weekLabel(wk) + " — in progress: Region " + (s.highestRegion + 1)
        : (best ? "Week of " + State.weekLabel(wk) + " — your best: Region " + (best.highestRegion + 1) + " · " + best.code
          : (saved ? "Week of " + State.weekLabel(wk) + " — run in progress" : "Week of " + State.weekLabel(wk) + " · Same start for everyone"));
      if (best && !G.challengeActive && Sys.shareReward) {
        const rw = Sys.shareReward(s, wk);
        if (rw && rw.available) line += " · Share it to claim this week's reward";
      }
      el.challengeBannerText.textContent = line;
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
      const gain = Sys.marksAvailable();
      vg.textContent = "+" + gain;
      vb.classList.toggle("disabled", gain < 1 || G.challengeActive);
      vb.textContent = G.challengeActive ? "Not available in Weekly Challenge" : (gain >= 1 ? "ASCEND TO VALHALLA  (+⚡" + gain + ")" : "Earn " + CONFIG.ASCEND_SHARDS_PER_MARK + " lifetime 💎 per ⚡ Mark");
      const list = $("boonList");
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

  // Free 30-day Season Pass track shown in the Saga tab.
  UI.refreshSeason = function () {
    if (!el.seasonBox) return;
    const s = G.state;
    if (!s || !Sys.seasonStatus) return;
    const ss = Sys.seasonStatus();
    if (!ss) return;
    if (ss.challenge) {
      el.seasonBox.innerHTML = '<div class="daily-bounty done">🏅 <b>Season Pass</b> · Off in the Weekly Challenge.</div>';
      return;
    }
    if (ss.locked) {
      el.seasonBox.innerHTML = '<div class="daily-bounty done">🔒 <b>Season Pass</b> · Unlocks at level ' + ss.unlockLevel + '.</div>';
      return;
    }
    const tiers = DATA.SEASON_TIERS || [];
    const maxPts = tiers.length ? tiers[tiers.length - 1].points : 1;
    const pct = Math.min(100, Math.round((ss.xp / maxPts) * 100));
    let rows = "";
    ss.tiers.forEach(function (t) {
      const rw = t.reward || {};
      const parts = [];
      if (rw.gold) parts.push("🪙" + fmt(rw.gold));
      if (rw.runes) parts.push("🔮" + rw.runes);
      if (rw.gems) parts.push("💎" + rw.gems);
      if (rw.title && DATA.TITLE_BY_ID[rw.title]) parts.push("📜 " + DATA.TITLE_BY_ID[rw.title].name);
      rows +=
        '<div class="season-tier' + (t.claimed ? " claimed" : (t.ready ? " ready" : "")) + '">' +
          '<span class="st-num">' + t.tier + '</span>' +
          '<div class="st-body"><b>' + t.points + ' pts</b><span>' + parts.join(" · ") + '</span></div>' +
          (t.claimed ? '<span class="st-done">✓</span>'
            : (t.ready ? '<button type="button" class="lt-btn" data-season="' + t.tier + '">Claim</button>' : '<span class="st-lock">🔒</span>')) +
        '</div>';
    });
    el.seasonBox.innerHTML =
      '<div class="season-head"><b>🏅 Season Pass</b><span class="season-meta">' + ss.xp + ' pts · ends in ' + ss.daysLeft + ' day' + (ss.daysLeft === 1 ? "" : "s") + '</span></div>' +
      '<div class="dq-bar"><div class="dq-fill" style="width:' + pct + '%"></div><span class="dq-text">' + ss.xp + '/' + maxPts + '</span></div>' +
      '<div class="season-sub">Free track. Claim daily quests, the Daily Raid Chest and play the Weekly Challenge to earn points.</div>' +
      '<div class="season-list">' + rows + '</div>';
    el.seasonBox.querySelectorAll("[data-season]").forEach(function (b) {
      b.addEventListener("click", function () {
        const r = Sys.claimSeasonTier(parseInt(b.dataset.season, 10));
        if (r) {
          SFX.level();
          const tn = (r.title && DATA.TITLE_BY_ID[r.title]) ? " · Title: " + DATA.TITLE_BY_ID[r.title].name : "";
          UI.toast("🏅 Season reward! " + (r.gold ? "+🪙" + fmt(r.gold) + " " : "") + (r.runes ? "+🔮" + r.runes + " " : "") + (r.gems ? "+💎" + r.gems : "") + tn, 3200);
        } else SFX.error();
        UI.refreshSeason();
      });
    });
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
    UI.refreshLoadouts();
    UI.refreshRuneShop();
    UI.refreshItemDetail();
  };

  UI.refreshLoadouts = function () {
    if (!el.loadoutRow) return;
    const s = G.state;
    if (!s) return;
    if (G.challengeActive) {
      el.loadoutRow.innerHTML = '<div class="daily-bounty done">🎒 <b>Gear Loadouts</b> · Off in the Weekly Challenge.</div>';
      return;
    }
    if (!Sys.unlocked("loadouts", s)) {
      el.loadoutRow.innerHTML = '<div class="daily-bounty done">🔒 <b>Gear Loadouts</b> · Unlocks at level ' + Sys.unlockLevel("loadouts") + '.</div>';
      return;
    }
    const arr = Array.isArray(s.loadouts) ? s.loadouts : [];
    let html = "";
    arr.forEach(function (lo) {
      const n = lo.items ? Object.keys(lo.items).length : 0;
      html +=
        '<div class="loadout-card">' +
          '<div class="lc-head"><b>' + lo.name + '</b><span class="lc-count">' + (n ? n + ' saved' : 'empty') + '</span></div>' +
          '<div class="lc-btns">' +
            '<button type="button" class="lt-btn" data-loadout-save="' + lo.id + '">Save current</button>' +
            '<button type="button" class="lt-btn' + (n ? "" : " disabled") + '" data-loadout-use="' + lo.id + '"' + (n ? "" : " disabled") + '>Equip</button>' +
          '</div>' +
        '</div>';
    });
    el.loadoutRow.innerHTML = html;
    el.loadoutRow.querySelectorAll("[data-loadout-save]").forEach(function (b) {
      b.addEventListener("click", function () {
        const r = Sys.saveLoadout(b.dataset.loadoutSave);
        if (r) { SFX.upgrade(); UI.toast("Saved current gear as " + r.name + " (" + r.count + " item" + (r.count > 1 ? "s" : "") + ").", 2400); }
        else { SFX.error(); UI.toast("Equip at least one item first."); }
        UI.refreshLoot();
      });
    });
    el.loadoutRow.querySelectorAll("[data-loadout-use]").forEach(function (b) {
      b.addEventListener("click", function () {
        const r = Sys.useLoadout(b.dataset.loadoutUse);
        if (r) {
          SFX.upgrade();
          selectedUid = null;
          UI.toast("Equipped " + r.name + (r.missing ? " (" + r.missing + " saved item" + (r.missing > 1 ? "s" : "") + " no longer owned)" : "") + ".", 2600);
        } else SFX.error();
        UI.refreshLoot();
      });
    });
  };

  UI.refreshRuneShop = function () {
    if (!el.runeShopList) return;
    const s = G.state;
    if (!s) return;
    if (G.challengeActive) {
      el.runeShopList.innerHTML = '<div class="daily-bounty done">🔮 <b>Rune Shop</b> · Off in the Weekly Challenge.</div>';
      return;
    }
    if (!Sys.unlocked("runeshop", s)) {
      el.runeShopList.innerHTML = '<div class="daily-bounty done">🔒 <b>Rune Shop</b> · Unlocks at level ' + Sys.unlockLevel("runeshop") + '.</div>';
      return;
    }
    let html = "";
    (DATA.RUNE_SHOP || []).forEach(function (p) {
      const lvl = Sys.runeShopLevel(p.id);
      const cost = Sys.runeShopCost(p.id);
      const maxed = lvl >= p.cap;
      const can = !maxed && s.loot.runes >= cost;
      html +=
        '<div class="rune-perk' + (maxed ? " maxed" : "") + '">' +
          '<span class="rp-ico">' + p.icon + '</span>' +
          '<div class="rp-body"><b>' + p.name + ' <span class="rp-lv">Lv ' + lvl + '/' + p.cap + '</span></b><span>' + p.desc + '</span></div>' +
          (maxed ? '<span class="rp-lock">MAX</span>'
            : '<button type="button" class="lt-btn' + (can ? "" : " disabled") + '" data-runeperk="' + p.id + '"' + (can ? "" : " disabled") + '>🔮 ' + cost + '</button>') +
        '</div>';
    });
    el.runeShopList.innerHTML = html;
    el.runeShopList.querySelectorAll("[data-runeperk]").forEach(function (b) {
      b.addEventListener("click", function () {
        const r = Sys.buyRuneShopPerk(b.dataset.runeperk);
        if (r) { SFX.upgrade(); UI.toast("🔮 " + r.name + " Lv " + r.level + "!", 2200); }
        else SFX.error();
        UI.refreshLoot();
      });
    });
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
    // Daily raid chest: clear villages today to fill it and claim.
    const rc = (window.Sys && Sys.raidChestStatus) ? Sys.raidChestStatus() : null;
    if (rc) {
      if (rc.challenge) {
        html += '<div class="daily-bounty done">🪙 <b>Daily Raid Chest</b> · Off in the Weekly Challenge.</div>';
      } else if (rc.locked) {
        html += '<div class="daily-bounty done">🔒 <b>Daily Raid Chest</b> · Unlocks at level ' + rc.unlockLevel + '.</div>';
      } else {
        const rw = Sys.raidChestReward(s);
        const pct = Math.round((rc.cleared / rc.goal) * 100);
        const gemDay = window.CONFIG && CONFIG.DAILY_CHEST_GEM_DAY;
        html +=
          '<div class="daily-chest' + (rc.ready ? " ready" : (rc.claimed ? " claimed" : "")) + '">' +
            '<div class="dc-head"><b>🪙 Daily Raid Chest</b><span class="dq-reward">+🪙' + fmt(rw.gold) + '  +🔮' + rw.runes + '</span></div>' +
            '<div class="dc-sub">Clear ' + rc.goal + ' villages today · chest streak ' + rc.streak + (gemDay ? ' · gems every ' + gemDay + 'th day' : '') + '</div>' +
            '<div class="dq-bar"><div class="dq-fill" style="width:' + pct + '%"></div><span class="dq-text">' + rc.cleared + '/' + rc.goal + '</span></div>' +
            (rc.claimed
              ? '<button class="dc-claim done" disabled>✓ Chest claimed today</button>'
              : '<button id="raidChestBtn" class="dc-claim' + (rc.ready ? "" : " disabled") + '" type="button"' + (rc.ready ? "" : " disabled") + '>' + (rc.ready ? "🎁 Claim chest" : "Clear " + rc.goal + " villages to fill") + '</button>') +
          '</div>';
      }
    }
    // Boss bounty of the day.
    const bb = (window.Sys && Sys.bountyStatus) ? Sys.bountyStatus() : null;
    if (bb) {
      html += '<div class="daily-bounty' + (bb.available ? "" : " done") + '">' + (bb.locked && !bb.challenge ? "🔒 " : "🎯 ") + '<b>Boss Bounty</b> · ' +
        (bb.challenge ? "Off in the Weekly Challenge." : (bb.locked ? "Unlocks at level " + bb.unlockLevel + "." : (bb.available ? "First boss lair today pays ×" + bb.mult + " runes." : "Claimed today — back tomorrow."))) + '</div>';
    }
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
    const cb = el.dailyList.querySelector("#raidChestBtn");
    if (cb) cb.addEventListener("click", function () {
      const r = Sys.claimRaidChest();
      if (r) {
        SFX.level();
        UI.toast("🪙 Daily Raid Chest! +🪙" + fmt(r.gold) + " · +🔮" + r.runes + (r.gems ? " · +💎" + r.gems : "") + " · Streak " + r.streak, 3200);
      } else SFX.error();
      UI.refreshDailies();
      updateDailyBadge();
    });
  };

  function updateDailyBadge() {
    const s = G.state;
    if (!s || !s.dailies || !el.dailyBtn) { if (el.dailyBtn) el.dailyBtn.classList.remove("badge"); return; }
    const chestReady = !!(window.Sys && Sys.raidChestStatus && Sys.raidChestStatus().ready);
    const any = chestReady || s.dailies.quests.some(function (q) { return !q.claimed && (q.progress || 0) >= q.goal; }) ||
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
    { icon: "🌀", title: "Endless Saga", text: "Each region ends at a Jarl's fortress, and each land is harder than the last. Reach Region 3 to Set Sail and earn permanent Saga Shards. Much later, Ascend to Valhalla for boons that never reset." },
    { icon: "🏁", title: "Weekly Challenge", text: "The Saga tab holds the Weekly Challenge: the same start for everyone. Finish a run, then paste a friend's score code to race them. Share your score once a week for a small reward, and in the Google Play app your score also posts to the Play Games leaderboard." },
    { icon: "📖", title: "Your Summary", text: "Tap Summary any time for a plain view of what the game is about, how your saga is going, and your next goal." },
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
        el.challengeBar.style.display = "flex";
        const cMut = (window.Sys && Sys.challengeMutator) ? Sys.challengeMutator(wk) : null;
        el.challengeBarText.textContent = "⚔ WEEKLY CHALLENGE · " + State.weekLabel(wk) + " · Region " + (s.region + 1) + " · Village " + (s.villageIndex + 1) + (cMut ? " · " + cMut.icon + " " + cMut.name : "");
        if (State.checkRivalBeaten) {
          const beaten = State.checkRivalBeaten(wk, Sys.challengeResult(s));
          if (beaten) { SFX.level(); UI.toast("🏁 You passed your rival! Region " + (s.highestRegion + 1) + " · Village " + (s.villageIndex + 1) + ".", 3400); }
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
      (v && v.isBoss ? " · BOSS" : "") +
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
        UI._stormSeen = null;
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
    if (rival) html += '<span class="rl-rival">🏴 Rival: Region ' + (rival.highestRegion + 1) + " · Village " + (rival.villageIndex + 1) + " · Lv " + rival.level + '</span>';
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
    el.mapProgress.textContent = cleared + "/" + nodes.length + " conquered";
    if (el.mapRace) {
      const week = State.weekKey();
      const best = State.challengeBest(week);
      const rival = State.challengeRival ? State.challengeRival(week) : null;
      el.mapRace.innerHTML = '<div class="map-race-title">⚔ Weekly Challenge race</div>' +
        ((best || rival) ? UI.raceTrackHtml(best, rival) : '<div class="map-race-empty">No score yet this week. Your best run shows here as a faint flag.</div>');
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
      const sub = !n.scouted
        ? "Scout closer to reveal"
        : (n.isBoss ? "Boss Lair" : n.cache ? "Treasure cache — bonus plunder!" : "Village " + (n.index + 1)) +
          (n.mod ? " · " + n.mod.icon + " " + n.mod.name : "");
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
    // collection rewards: one-time milestone claims
    if (el.hallRewards) {
      const claimed = G.state.collectionRewards || [];
      const rewards = DATA.COLLECTION_REWARDS || [];
      const ready = rewards.filter(function (r) { return claimed.indexOf(r.id) < 0 && Sys.collectionRewardAvailable(r.id); }).length;
      if (el.hallRewardCount) el.hallRewardCount.textContent = claimed.length + "/" + rewards.length + (ready ? " · " + ready + " ready" : "");
      let rwh = "";
      rewards.forEach(function (r) {
        const got = claimed.indexOf(r.id) >= 0;
        const can = !got && Sys.collectionRewardAvailable(r.id);
        const parts = [];
        if (r.reward && r.reward.gold) parts.push("🪙" + r.reward.gold);
        if (r.reward && r.reward.runes) parts.push("🔮" + r.reward.runes);
        if (r.reward && r.reward.gems) parts.push("💎" + r.reward.gems);
        const titleName = (r.title && DATA.TITLE_BY_ID[r.title]) ? " + title " + DATA.TITLE_BY_ID[r.title].name : "";
        rwh += '<div class="hall-reward' + (got ? " claimed" : "") + (can ? " ready" : "") + '">' +
          '<span class="hrw-ico">' + r.icon + '</span>' +
          '<div class="hrw-body"><b>' + r.name + '</b><span>' + (got ? "✓ Claimed" + titleName : r.need + " · " + parts.join(" ")) + '</span></div>' +
          (got ? '' : (can
            ? '<button class="dq-claim hrw-btn" type="button" data-colreward="' + r.id + '">Claim</button>'
            : '<span class="hrw-lock">🔒</span>')) +
        '</div>';
      });
      el.hallRewards.innerHTML = rwh;
      el.hallRewards.querySelectorAll("[data-colreward]").forEach(function (b) {
        b.addEventListener("click", function () {
          const res = Sys.claimCollectionReward(b.dataset.colreward);
          if (res) {
            SFX.level();
            const tn = (res.title && DATA.TITLE_BY_ID[res.title]) ? " · Title: " + DATA.TITLE_BY_ID[res.title].name : "";
            UI.toast("🎁 " + res.name + " reward! +🔮" + res.runes + (res.gems ? " · +💎" + res.gems : "") + tn, 3400);
            UI.showHall();
          } else SFX.error();
        });
      });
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
      ["Weekly Challenge", weekly],
      ["Play time", fmtPlayTime(d.playMin)],
    ];
    h += '<div class="sum-grid">';
    chips.forEach(function (c) {
      h += '<div class="sum-chip"><span>' + c[0] + '</span><b>' + c[1] + '</b></div>';
    });
    h += '</div>';

    const unlocks = (window.Sys && Sys.unlockList) ? Sys.unlockList(s) : [];
    if (unlocks.length) {
      h += '<h3 class="sub-head">Unlocks by level</h3><div class="unlock-list">';
      unlocks.forEach(function (u) {
        h += '<div class="unlock-row' + (u.unlocked ? " on" : " off") + '">' +
          '<span class="unlock-ico">' + (u.unlocked ? u.icon : "🔒") + '</span>' +
          '<b>' + u.name + '</b><span>' + (u.unlocked ? "Open · " + u.where : "Level " + u.level + " · " + u.where) + '</span></div>';
      });
      h += '</div>';
    }

    if (d.goal) {
      h += '<h3 class="sub-head">Next goal</h3>' +
        '<div class="sum-next">' +
          '<span class="sum-next-ico">' + d.goal.icon + '</span>' +
          '<div class="sum-next-body"><b>' + d.goal.title + '</b><span>' + d.goal.detail + '</span></div>' +
          '<button class="ng-go" type="button" data-sum-act="goal">' + d.goal.button + '</button>' +
        '</div>';
    }

    let shareLabel = "📤 Share my saga";
    if (!d.challenge && window.Sys && Sys.shareReward) {
      const rw = Sys.shareReward(s);
      if (rw && rw.available) shareLabel = "📤 Share my saga — claim weekly reward (+🔮" + rw.runes + ")";
    }
    h += '<button class="btn-ghost sum-share" type="button" data-sum-act="share">' + shareLabel + '</button>';
    if (!d.challenge && s.lastBoss) {
      h += '<button class="btn-ghost sum-share" type="button" data-sum-act="boss">🏆 Share my last boss kill</button>';
    }

    body.innerHTML = h;
  };

  // Store link added to share text (empty when CONFIG.SHARE_URL is blank).
  function shareLink() {
    const url = String((window.CONFIG && CONFIG.SHARE_URL) || "").trim();
    return url ? "\n" + url : "";
  }
  UI.shareLink = shareLink;
  UI.summaryShareText = function (s, inChallenge) {
    const d = UI.summaryData(s, inChallenge);
    if (!d) return "";
    return "Viking Raid - my saga: " + d.rank + ". Region " + (d.region + 1) + " (" + d.regionName + ")" +
      ", Level " + d.level + ", " + d.bosses + " boss lair" + (d.bosses === 1 ? "" : "s") + " sacked, " +
      d.achievements + "/" + d.achTotal + " achievements. Can you raid deeper?" + shareLink();
  };

  // Claim the once-a-week share reward after a share or a copy. Returns the
  // reward object when paid, or null when it was already claimed (or the
  // Weekly Challenge is active, where rewards stay off).
  function claimShareReward(doneMsg) {
    const r = (window.Sys && Sys.claimShareReward) ? Sys.claimShareReward() : null;
    if (r) {
      State.save(G.state);
      if (SFX.achievement) SFX.achievement();
      UI.toast(doneMsg + " Weekly reward: 🔮" + r.runes + " runes + " + r.gold + " gold!", 3600);
    } else {
      UI.toast(doneMsg, 2200);
    }
    if (UI.refreshChallenge) UI.refreshChallenge();
    if (UI.refreshSaga) UI.refreshSaga();
    return r;
  }
  UI.shareSummary = function () {
    const text = UI.summaryShareText(G.state, G.challengeActive);
    if (!text) return;
    if (SFX.upgrade) SFX.upgrade();
    const copyFallback = function () {
      const copied = copyText(text);
      if (copied) claimShareReward("Saga summary copied. Paste it to a friend!");
      else UI.toast(text, 4200);
    };
    if (navigator.share) {
      try {
        navigator.share({ title: "Viking Raid - My Saga", text: text }).then(function () {
          claimShareReward("Saga shared!");
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyFallback();
        });
        return;
      } catch (e) { /* fall through to copy */ }
    }
    copyFallback();
  };

  // Battle card for the last boss lair sacked. No reward is paid for this share.
  UI.bossShareText = function (s) {
    const b = s && s.lastBoss;
    if (!b || !b.name) return "";
    const secs = Math.max(1, Math.round(b.timeS || 1));
    const timeTxt = secs >= 60 ? (Math.floor(secs / 60) + "m " + (secs % 60) + "s") : (secs + "s");
    return "Viking Raid - I sacked " + b.name + " in Region " + ((b.region || 0) + 1) + " at level " + (b.level || 1) + " in " + timeTxt + ". Can you raid deeper?" + shareLink();
  };
  UI.shareBossKill = function () {
    const s = G.state;
    if (!s || !s.lastBoss) { UI.toast("Sack a boss lair first to earn a battle card.", 2600); return; }
    const text = UI.bossShareText(s);
    if (!text) return;
    if (SFX.upgrade) SFX.upgrade();
    const copyFallback = function () {
      const copied = copyText(text);
      UI.toast(copied ? "Battle card copied. Share it with a friend!" : text, copied ? 2800 : 4200);
    };
    if (navigator.share) {
      try {
        navigator.share({ title: "Viking Raid - Boss Kill", text: text }).then(function () {
          UI.toast("Battle card shared!");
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
    const i = modalStack.indexOf(id);
    if (i >= 0) modalStack.splice(i, 1);
    modalStack.push(id);
    m.classList.add("show");
  };
  UI.closeModal = function (id) {
    const m = $(id);
    if (m) m.classList.remove("show");
    const i = modalStack.indexOf(id);
    if (i >= 0) modalStack.splice(i, 1);
    if (id === "modalOffline") Sys.activateWelcomeBoost();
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
    el.challengeSummary.innerHTML = "Week of <b>" + State.weekLabel(week) + "</b>. Everyone gets the same starting gold and the same seeded world. Reach the deepest region by Sunday night (UTC). No offline progress and no prestige.";
    if (el.challengeMutator && window.Sys && Sys.challengeMutator) {
      const mut = Sys.challengeMutator(week);
      el.challengeMutator.innerHTML = mut
        ? '<span class="cm-ico">' + mut.icon + '</span><div class="cm-body"><b>This week\'s twist: ' + mut.name + '</b><span>' + mut.desc + ' Same for every player.</span></div>'
        : "";
    }
    if (G.challengeActive) {
      const cur = Sys.challengeResult(G.state);
      el.challengeSummary.innerHTML += " <b>Your run: Region " + (cur.highestRegion + 1) + ", Village " + (cur.villageIndex + 1) + ", Level " + cur.level + ".</b>";
    }
    el.challengeStats.innerHTML =
      '<div><span>Best region</span><b>' + (best ? (best.highestRegion + 1) : "—") + '</b></div>' +
      '<div><span>Best village</span><b>' + (best ? (best.villageIndex + 1) : "—") + '</b></div>' +
      '<div><span>Best level</span><b>' + (best ? best.level : "—") + '</b></div>';
    const rival = State.challengeRival ? State.challengeRival(week) : null;
    const live = G.challengeActive ? Sys.challengeResult(G.state) : null;
    const you = (live && (!best || State.challengeScoreOf(live) >= State.challengeScoreOf(best))) ? live : best;
    if (el.challengeRace) el.challengeRace.innerHTML = UI.raceTrackHtml(you, rival);
    if (el.rivalNote) {
      let note = "Paste a friend's score code to race their run. No server needed.";
      if (rival) {
        const mine = you ? State.challengeScoreOf(you) : null;
        const theirs = State.challengeScoreOf(rival);
        const status = mine == null ? "No score yet — pass their code to win."
          : (mine > theirs ? "🏆 You lead!" : (mine === theirs ? "🤝 Dead even." : "Rival leads by " + (theirs - mine) + " pts."));
        note = "Racing " + rival.code + " — " + status + (rival.beatAt ? " (beaten)" : "");
      }
      el.rivalNote.textContent = note;
    }
    if (el.rivalClear) el.rivalClear.style.display = rival ? "" : "none";
    // Share button: claim the weekly share reward from the main saga.
    const rw = (!G.challengeActive && window.Sys && Sys.shareReward) ? Sys.shareReward(G.state, week) : null;
    const rewardReady = !!(best && rw && rw.available);
    if (best) {
      el.challengeCodeBox.style.display = "block";
      el.challengeCodeBox.innerHTML = '<span>Best score code</span><b>' + best.code + '</b>';
      el.challengeShare.style.display = "block";
      el.challengeShare.textContent = rewardReady
        ? "📤 Share Score Code — claim weekly reward (+🔮" + rw.runes + ")"
        : "📤 Share Score Code";
      if (el.challengeShareNote) {
        el.challengeShareNote.style.display = rewardReady ? "block" : "none";
        el.challengeShareNote.textContent = rewardReady
          ? "Share your score once this week to claim 🔮" + rw.runes + " runes + " + rw.gold + " gold."
          : "";
      }
    } else {
      el.challengeCodeBox.style.display = "none";
      el.challengeShare.style.display = "none";
      if (el.challengeShareNote) { el.challengeShareNote.style.display = "none"; el.challengeShareNote.textContent = ""; }
    }
    // Global Play Games leaderboards (Google Play app only).
    if (el.challengeBoards && window.Leaderboard) {
      const LB = Leaderboard;
      const native = LB.available();
      const wkReady = LB.nativeBoard("weekly");
      const atReady = LB.nativeBoard("allTime");
      if (el.lbWeekly) el.lbWeekly.style.display = wkReady ? "" : "none";
      if (el.lbAllTime) el.lbAllTime.style.display = atReady ? "" : "none";
      if (el.lbSignIn) el.lbSignIn.style.display = ((wkReady || atReady) && !LB.authenticated()) ? "" : "none";
      if (el.lbNote) {
        if (!native) el.lbNote.textContent = "Global leaderboards open in the Google Play app.";
        else if (!wkReady && !atReady) el.lbNote.textContent = "Global leaderboards are not set up yet.";
        else el.lbNote.textContent = "Global boards live in Play Games. Your best scores post automatically.";
      }
    }
    // Hall of Champions: your past weekly bests, newest first.
    if (el.challengeChampions) {
      const hist = State.challengeHistory ? State.challengeHistory() : [];
      let h = "";
      hist.forEach(function (e) {
        const cur = e.week === week;
        h += '<div class="champ-row' + (cur ? " current" : "") + '">' +
          '<span class="champ-rank">' + (cur ? "⚔" : "🏅") + '</span>' +
          '<div class="champ-body"><b>' + State.weekLabel(e.week) + (cur ? " · this week" : "") + '</b>' +
          '<span>Region ' + (e.highestRegion + 1) + ' · Village ' + (e.villageIndex + 1) + ' · Lv ' + e.level + ' · ' + e.code + '</span></div></div>';
      });
      if (!hist.length) h = '<div class="hall-empty">No weekly runs yet. Start this week\'s challenge to carve your name here.</div>';
      el.challengeChampions.innerHTML = h;
    }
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
    const seasonPts = (res.raids > 0 && Sys.claimSeasonWeekly) ? Sys.claimSeasonWeekly(res.week) : 0;
    const seasonTxt = seasonPts ? " · +" + seasonPts + " Season Pass points" : "";
    State.save(G.state);
    UI.closeModal("modalChallenge");
    UI.setTab("raid");
    UI.refreshHero();
    UI.refreshSaga();
    if (window.Notify) Notify.sync(G.state);
    if (best) {
      const rw = Sys.shareReward ? Sys.shareReward(G.state, res.week) : null;
      const hint = (rw && rw.available) ? " Share it from the Weekly Challenge to claim this week's reward." : "";
      UI.toast("⚔ Challenge saved. Best: Region " + (best.highestRegion + 1) + " · " + best.code + hint + seasonTxt, (hint || seasonTxt) ? 4200 : 3400);
      if (window.Leaderboard && Leaderboard.submitWeekly) {
        Leaderboard.submitWeekly(best).then(function (r) {
          if (r && r.ok && !r.skipped) {
            UI.toast("🌍 Weekly score posted to the Play Games leaderboard!", 3000);
          }
        }).catch(function () {});
      }
    } else {
      UI.toast("Challenge saved." + seasonTxt, 3400);
    }
  };
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () {});
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch (e) { return false; }
  }
  UI.shareChallengeScore = function () {
    const week = State.weekKey();
    const best = State.challengeBest(week);
    if (!best) { UI.toast("Finish a Weekly Challenge run to get a score code."); return; }
    const where = "Region " + (best.highestRegion + 1) + ", Village " + (best.villageIndex + 1) + ", Level " + best.level;
    const copyFallback = function () {
      const copied = copyText(best.code);
      if (copied) claimShareReward("Score code copied: " + best.code);
      else UI.toast("Score code: " + best.code, 3600);
    };
    SFX.upgrade();
    // native share sheet where the device has one; copy the code otherwise
    if (navigator.share) {
      try {
        navigator.share({
          title: "Viking Raid - Weekly Saga",
          text: "I reached " + where + " in Viking Raid's Weekly Saga. Race me with code " + best.code + shareLink(),
        }).then(function () {
          claimShareReward("Score shared!");
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          copyFallback();
        });
        return;
      } catch (e) { /* fall through to copy */ }
    }
    copyFallback();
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
    const saved = State.setChallengeRival(week, parsed);
    if (!saved) { SFX.error(); return; }
    input.value = "";
    SFX.upgrade();
    UI.toast("🏁 Racing a rival at Region " + (saved.highestRegion + 1) + " · Village " + (saved.villageIndex + 1) + " · Lv " + saved.level + ".", 3000);
    UI.refreshChallenge();
  };
  UI.clearRival = function () {
    const week = State.weekKey();
    if (State.clearChallengeRival) State.clearChallengeRival(week);
    SFX.upgrade();
    UI.toast("Rival cleared.");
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
    if (!window.Cloud) { if (sec) sec.style.display = "none"; cs.textContent = "Cloud save unavailable."; if (UI.refreshInvite) UI.refreshInvite(false); return; }
    let configured = Cloud.configured();
    if (!configured) { try { configured = await Cloud.ensureConfig(); } catch (e) { configured = false; } }
    // Cloud Save is optional: keep the section hidden until it is set up.
    if (sec) sec.style.display = configured ? "" : "none";
    if (UI.refreshInvite) UI.refreshInvite(configured);
    if (!configured) { cs.textContent = "Not set up — add js/cloud-config.js (see README)."; return; }
    if (Cloud.remoteNewer) cs.textContent = "Newer cloud save ready — tap Download first (auto-upload paused). Linked · code " + Cloud.getCode();
    else cs.textContent = Cloud.isLinked() ? "Linked · code " + Cloud.getCode() + " · auto-upload on" : "Not linked · enter a code or create one.";
    if (UI.checkInvites) UI.checkInvites().catch(function () {});
  };

  // ============================================================
  //  INVITE A FRIEND
  // ============================================================
  UI.refreshInvite = function (configured) {
    const s = G.state;
    if (!s || !window.Sys || !Sys.ensureInviteCode) return;
    if (configured == null) configured = !!(window.Cloud && Cloud.configured());
    const code = Sys.ensureInviteCode();
    const ci = $("inviteCode");
    if (ci) ci.value = code;
    const status = $("inviteStatus");
    const note = $("inviteNote");
    const claimNote = $("inviteClaimNote");
    const claimBtn = $("inviteClaim");
    const copyBtn = $("inviteCopy");
    const shareBtn = $("inviteShare");
    const inCh = !!(G.challengeActive);
    const usedLocal = !!(window.State && State.inviteUsed && State.inviteUsed());
    if (copyBtn) copyBtn.disabled = inCh;
    if (shareBtn) shareBtn.disabled = inCh || !configured;
    if (claimBtn) claimBtn.disabled = inCh || !configured || usedLocal || !Sys.canClaimInvite();
    if (status) {
      if (!configured) status.textContent = "Invites need cloud sync (Firebase) set up. See README.";
      else if (inCh) status.textContent = "Invites are off in the Weekly Challenge.";
      else if (s.invite.invitedBy) status.textContent = "Friend code entered · " + s.invite.invitedBy;
      else if (usedLocal) status.textContent = "This device already entered a friend's invite code.";
      else {
        const paid = (s.invite.claimed || []).length;
        status.textContent = "Your invite code · " + paid + " friend" + (paid === 1 ? "" : "s") + " paid (max " + (CONFIG.INVITE_MAX_REWARDS || 0) + ")";
      }
    }
    if (note) {
      const r = Sys.inviteReward(s);
      note.textContent = (configured && r)
        ? "A friend enters your code in their game. Both of you get 🪙" + fmt(r.gold) + " gold and 🔮" + r.runes + " runes. Each save can enter one friend's code."
        : "A friend enters your code in their game. Both of you get gold and runes. Each save can enter one friend's code.";
    }
    if (claimBtn) claimBtn.textContent = s.invite.invitedBy ? "Friend code already entered" : (usedLocal ? "Invite code already used on this device" : "🎁 Enter Friend's Code");
    if (claimNote) {
      if (!configured) claimNote.textContent = "Add js/cloud-config.js (Firebase) to turn invites on.";
      else if (inCh) claimNote.textContent = "Exit the Weekly Challenge to use invites.";
      else if (s.invite.invitedBy) claimNote.textContent = "You already entered " + s.invite.invitedBy + ".";
      else if (usedLocal) claimNote.textContent = "One invite code per device. Wiping the save does not reset it.";
      else claimNote.textContent = "";
    }
    if (UI.refreshFriends) UI.refreshFriends(configured);
    if (UI.refreshGuild) UI.refreshGuild(configured);
  };

  // ============================================================
  //  FRIENDS LIST + GUILD LONGSHIP
  // ============================================================
  function cleanSocialName(name, fallback) {
    const t = String(name == null ? "" : name).replace(/[<>&"]/g, "").slice(0, 32);
    return t || fallback || "Raider";
  }
  UI.refreshFriends = function (configured) {
    const s = G.state;
    if (!s) return;
    if (configured == null) configured = !!(window.Cloud && Cloud.configured());
    const inCh = !!G.challengeActive;
    const locked = !!(window.Sys && Sys.unlocked && !Sys.unlocked("friends", s));
    const unlockAt = (window.Sys && Sys.unlockLevel) ? Sys.unlockLevel("friends") : 5;
    const st = $("friendsStatus"), list = $("friendsList"), note = $("friendsNote"), btn = $("friendsRefresh");
    if (btn) btn.disabled = inCh || locked || !configured;
    const arr = locked ? [] : (Array.isArray(s.friends) ? s.friends : []);
    if (st) {
      if (inCh) st.textContent = "Friends are off in the Weekly Challenge.";
      else if (locked) st.textContent = "Friends unlock at level " + unlockAt + ".";
      else if (!configured) st.textContent = "Friends need cloud sync (Firebase) set up. See README.";
      else st.textContent = arr.length ? ("Your friends · " + arr.length) : "No friends yet.";
    }
    if (list) {
      let html = "";
      arr.forEach(function (f) {
        html += '<div class="friend-row"><b>' + cleanSocialName(f.name) + '</b><span>Region ' + (Math.max(0, f.region || 0) + 1) + ' · Level ' + (f.level || 1) + '</span></div>';
      });
      list.innerHTML = html;
    }
    if (note) {
      note.textContent = (locked || inCh) ? ""
        : (!configured ? "Add js/cloud-config.js (Firebase) to turn friends on."
          : "Friends are players who entered your invite code, or whose code you entered. Tap Refresh to update.");
    }
  };
  UI.refreshFriendsCloud = async function () {
    if (G.challengeActive) return null;
    if (window.Sys && Sys.unlocked && !Sys.unlocked("friends")) {
      UI.toast("Friends unlock at level " + Sys.unlockLevel("friends") + ".", 3000);
      return null;
    }
    if (!window.Cloud || typeof Cloud.syncFriends !== "function") return null;
    if (!(await Cloud.ensureConfig())) return null;
    try {
      UI.toast("🛡 Syncing friends…");
      const list = await Cloud.syncFriends(G.state);
      const n = Sys.setFriends(list);
      if (n == null) return null;
      State.save(G.state);
      SFX.upgrade();
      UI.refreshFriends(true);
      UI.toast(n ? ("🛡 Friends updated · " + n) : "No friends yet. Share your invite code!", 2800);
      return list;
    } catch (e) { return null; }
  };
  function guildError(e) {
    const m = e && e.message;
    if (m === "cloud-not-configured") return "Cloud sync is not set up yet. Add js/cloud-config.js (see README).";
    if (m === "cloud-auth-failed") return "Cloud sign-in failed. Enable Anonymous auth in Firebase.";
    if (m === "bad-code") return "Enter a valid Longship code (XXXX-XXXX-XXXX-XXXX).";
    if (m === "guild-not-found") return "No Longship found for that code.";
    if (m === "guild-full") return "That Longship is full.";
    return "Guild sync failed. Check your internet connection and Firebase setup.";
  }
  UI.refreshGuild = function (configured) {
    const s = G.state;
    if (!s || !Sys.guildStatus) return;
    if (configured == null) configured = !!(window.Cloud && Cloud.configured());
    const inCh = !!G.challengeActive;
    const st = $("guildStatus"), prog = $("guildProgress"), note = $("guildNote");
    const codeInput = $("guildCode");
    const bCreate = $("guildCreate"), bJoin = $("guildJoin"), bSync = $("guildSync");
    const bClaim = $("guildClaim"), bLeave = $("guildLeave");
    const gs = Sys.guildStatus();
    const locked = !!(gs && gs.locked) || !!(window.Sys && Sys.unlocked && !Sys.unlocked("guild", s));
    const unlockAt = (gs && gs.unlockLevel) || ((window.Sys && Sys.unlockLevel) ? Sys.unlockLevel("guild") : 10);
    const inGuild = !!(gs && gs.active);
    const info = UI._guildInfo;
    const wk = State.weekKey();
    const claimedLocal = !!(s.guild && s.guild.claimedWeek === wk);
    if (codeInput && inGuild) codeInput.value = s.guild.code;
    if (bCreate) bCreate.disabled = inCh || locked || !configured || inGuild;
    if (bJoin) bJoin.disabled = inCh || locked || !configured || inGuild;
    if (bSync) bSync.disabled = inCh || locked || !configured || !inGuild;
    if (bLeave) bLeave.disabled = inCh || locked || !inGuild;
    const goal = (info && info.goal) || (gs && gs.goal) || CONFIG.GUILD_WEEKLY_GOAL || 0;
    const total = (info && info.week === wk) ? (Number(info.total) || 0) : null;
    const canClaim = !inCh && !locked && configured && inGuild && !claimedLocal && total != null && total >= goal && !(info && info.claimed);
    if (bClaim) bClaim.disabled = !canClaim;
    if (st) {
      if (inCh) st.textContent = "Guild Longships are off in the Weekly Challenge.";
      else if (locked) st.textContent = "Guild Longship unlocks at level " + unlockAt + ".";
      else if (!configured) st.textContent = "Guilds need cloud sync (Firebase) set up. See README.";
      else if (!inGuild) st.textContent = "No Longship yet. Create one or join with a code.";
      else st.textContent = (s.guild.name || "Longship") + " · " + s.guild.code + " · you cleared " + (gs ? gs.cleared : 0) + " this week";
    }
    if (prog) {
      if (!inGuild || inCh || locked) prog.innerHTML = "";
      else {
        const pct = total != null ? Math.min(100, Math.round((total / goal) * 100)) : 0;
        let members = "";
        if (info && Array.isArray(info.members)) {
          members = info.members.slice().sort(function (a, b) { return (b.raids || 0) - (a.raids || 0); }).map(function (m) {
            return '<span class="guild-chip"><b>' + cleanSocialName(m.name) + '</b> · ' + (m.raids || 0) + '</span>';
          }).join(" ");
        }
        prog.innerHTML =
          '<div class="guild-line">⛵ Weekly goal: <b>' + (total != null ? total : "?") + '/' + goal + '</b> villages cleared by the crew' +
            ((claimedLocal || (info && info.claimed)) ? ' · <b>Chest claimed this week</b>' : '') + '</div>' +
          '<div class="dq-bar"><div class="dq-fill" style="width:' + pct + '%"></div></div>' +
          (members ? '<div class="guild-members">' + members + '</div>' : '') +
          (total == null ? '<div class="cloud-note">Tap Sync to update the crew total.</div>' : '');
      }
    }
    if (note) {
      if (inCh) note.textContent = "Exit the Weekly Challenge to use a Guild Longship.";
      else if (locked) note.textContent = "Reach level " + unlockAt + " to create or join a Guild Longship.";
      else if (!configured) note.textContent = "Add js/cloud-config.js (Firebase) and the new rules to turn guilds on.";
      else if (!inGuild) note.textContent = "Up to " + (CONFIG.GUILD_MAX_MEMBERS || 12) + " raiders share one weekly goal: clear " + (CONFIG.GUILD_WEEKLY_GOAL || 50) + " villages together. Each member can claim the shared chest once a week.";
      else {
        const r = Sys.guildReward ? Sys.guildReward(s) : null;
        note.textContent = r ? ("Shared chest: 🪙" + fmt(r.gold) + " gold and 🔮" + r.runes + " runes for each member once the crew clears " + (CONFIG.GUILD_WEEKLY_GOAL || 50) + " villages this week.") : "";
      }
    }
  };
  UI.guildCreate = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return null; }
    if (!Sys.unlocked("guild")) { UI.toast("Guild Longship unlocks at level " + Sys.unlockLevel("guild") + ".", 3000); return null; }
    if (!window.Cloud || typeof Cloud.createGuild !== "function") { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
      UI.toast("⛵ Building your Longship…");
      const g = await Cloud.createGuild(G.state);
      if (!g || !Sys.joinGuild(g.code, g.name)) { SFX.error(); return null; }
      UI._guildInfo = null;
      State.save(G.state);
      SFX.upgrade();
      UI.toast("⛵ " + G.state.guild.name + " is ready! Share code " + G.state.guild.code + " with friends.", 4200);
      UI.refreshGuild(true);
      UI.guildSync();
      return g;
    } catch (e) { SFX.error(); UI.toast(guildError(e), 3600); return null; }
  };
  UI.guildJoin = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return null; }
    if (!Sys.unlocked("guild")) { UI.toast("Guild Longship unlocks at level " + Sys.unlockLevel("guild") + ".", 3000); return null; }
    if (!window.Cloud || typeof Cloud.findGuild !== "function") { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
    const input = $("guildCode");
    const raw = input ? input.value : "";
    const code = Cloud.normalizeCode ? Cloud.normalizeCode(raw) : String(raw || "").toUpperCase();
    if (!code || code.replace(/-/g, "").length < 8) { SFX.error(); UI.toast("Enter a valid Longship code (XXXX-XXXX-XXXX-XXXX).", 3000); return null; }
    if (G.state.guild && G.state.guild.code) { SFX.error(); UI.toast("Leave your current Longship first.", 2800); return null; }
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
      UI.toast("🔎 Looking for the Longship…");
      const info = await Cloud.findGuild(code);
      if (!info || !info.found) { SFX.error(); UI.toast("No Longship found for " + code + ".", 3200); return null; }
      if (!Sys.joinGuild(info.code || code, info.name)) { SFX.error(); return null; }
      let sync = null;
      try { sync = await Cloud.syncGuild(G.state); }
      catch (e) {
        Sys.leaveGuild(); State.save(G.state); UI.refreshGuild(true);
        SFX.error(); UI.toast(guildError(e), 3400); return null;
      }
      UI._guildInfo = sync;
      State.save(G.state);
      SFX.upgrade();
      UI.refreshGuild(true);
      UI.toast("⛵ Joined " + (info.name || "the Longship") + "!", 3200);
      return sync;
    } catch (e) { SFX.error(); UI.toast(guildError(e), 3600); return null; }
  };
  UI.guildSync = async function () {
    if (G.challengeActive || !G.state.guild || !G.state.guild.code) return null;
    if (!Sys.unlocked("guild")) return null;
    if (!window.Cloud || typeof Cloud.syncGuild !== "function") return null;
    try {
      if (!(await Cloud.ensureConfig())) return null;
      const info = await Cloud.syncGuild(G.state);
      UI._guildInfo = info;
      State.save(G.state);
      UI.refreshGuild(true);
      return info;
    } catch (e) {
      SFX.error();
      if (e && e.message === "guild-not-found") { UI._guildInfo = null; UI.toast("That Longship no longer exists.", 3200); }
      else UI.toast(guildError(e), 3400);
      UI.refreshGuild(true);
      return null;
    }
  };
  UI.guildClaim = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return null; }
    if (!Sys.unlocked("guild")) { UI.toast("Guild Longship unlocks at level " + Sys.unlockLevel("guild") + ".", 3000); return null; }
    const s = G.state;
    if (!s || !s.guild || !s.guild.code) return null;
    const wk = State.weekKey();
    if (s.guild.claimedWeek === wk) { UI.toast("Crew chest already claimed this week. Back next week!", 2800); return null; }
    if (!window.Cloud || typeof Cloud.claimGuildChest !== "function") { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
    try {
      if (!(await Cloud.ensureConfig())) { UI.toast("Guilds need cloud sync (Firebase) set up. See README.", 3200); return null; }
      UI.toast("🎁 Opening the crew chest…");
      const ok = await Cloud.claimGuildChest(s.guild.code, wk);
      if (!ok) { SFX.error(); UI.toast("The crew chest is not ready yet, or you already claimed it.", 3200); UI.refreshGuild(true); return null; }
      const r = Sys.claimGuildReward(wk);
      if (!r) { SFX.error(); return null; }
      State.save(s);
      SFX.level();
      if (UI._guildInfo) UI._guildInfo.claimed = true;
      UI.toast("🎁 Crew chest! +🪙" + fmt(r.gold) + " gold and +🔮" + r.runes + " runes.", 4200);
      UI.refreshGuild(true);
      return r;
    } catch (e) { SFX.error(); UI.toast(guildError(e), 3600); return null; }
  };
  UI.guildLeave = function () {
    const s = G.state;
    if (!s || G.challengeActive) return false;
    if (window.confirm && !confirm("Leave your Guild Longship? Your weekly guild clears stop counting.")) return false;
    if (!Sys.leaveGuild()) return false;
    UI._guildInfo = null;
    State.save(s);
    const input = $("guildCode"); if (input) input.value = "";
    UI.refreshGuild(true);
    UI.toast("Left the Longship.", 2200);
    return true;
  };
  function inviteText() {
    const code = (window.Sys && Sys.ensureInviteCode) ? Sys.ensureInviteCode() : "";
    return "Join me in Viking Raid! Enter my invite code " + code + " in Settings → Invite a Friend. We both get gold and runes!" + shareLink();
  }
  UI.inviteText = inviteText;
  UI.inviteCopy = function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    if (window.Sys && Sys.ensureInviteCode) Sys.ensureInviteCode();
    const code = G.state.invite.code;
    const copied = copyText(code);
    SFX.upgrade();
    UI.toast(copied ? "Invite code copied: " + code : "Your invite code: " + code, 3000);
    State.save(G.state);
    UI.refreshInvite();
  };
  UI.inviteShare = function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return; }
    if (!window.Cloud || !Cloud.configured()) { UI.toast("Invites need cloud sync (Firebase) set up. See README.", 3200); return; }
    const text = inviteText();
    const doneMsg = "Invite copied. Send it to a friend!";
    if (navigator.share) {
      try {
        navigator.share({ title: "Viking Raid - Invite a Friend", text: text }).then(function () {
          State.save(G.state);
          UI.toast("Invite shared!");
        }).catch(function (err) {
          if (err && err.name === "AbortError") return;
          const copied = copyText(text);
          UI.toast(copied ? doneMsg : text, 3600);
        });
        return;
      } catch (e) { /* fall through to copy */ }
    }
    const copied = copyText(text);
    State.save(G.state);
    UI.toast(copied ? doneMsg : text, copied ? 2800 : 4200);
  };
  UI.inviteClaim = async function () {
    if (G.challengeActive) { UI.toast("Exit the Weekly Challenge first."); return null; }
    if (!window.Cloud || !window.Sys || typeof Cloud.sendInvite !== "function") { UI.toast("Invites need cloud sync (Firebase) set up. See README.", 3200); return null; }
    const s = G.state;
    if (window.State && State.inviteUsed && State.inviteUsed()) {
      SFX.error();
      UI.toast("This device already entered an invite code. One code per device.", 3000);
      return null;
    }
    if (!Sys.canClaimInvite()) {
      SFX.error();
      UI.toast("This save already entered a friend's invite code.", 2800);
      return null;
    }
    const input = $("inviteFriendCode");
    const typed = input ? input.value : "";
    const code = Cloud.normalizeCode(typed);
    if (!code || code.replace(/-/g, "").length < 8) { SFX.error(); UI.toast("Enter a valid invite code (XXXX-XXXX-XXXX-XXXX).", 3000); return null; }
    const own = Sys.ensureInviteCode();
    if (code === own) { SFX.error(); UI.toast("That is your own invite code. Ask a friend for theirs.", 3000); return null; }
    try {
      if (!(await Cloud.ensureConfig())) { SFX.error(); UI.toast("Invites need cloud sync (Firebase) set up. See README.", 3200); return null; }
      UI.toast("🤝 Entering invite code…");
      await Cloud.sendInvite(code);
      const r = Sys.claimInviteReward(code);
      if (!r) { SFX.error(); return null; }
      if (window.State && State.markInviteUsed) State.markInviteUsed(code);
      if (input) input.value = "";
      State.save(s);
      SFX.upgrade();
      UI.toast("🎉 Invite accepted! You got 🪙" + fmt(r.gold) + " gold and 🔮" + r.runes + " runes. Your friend gets a reward too!", 4600);
      UI.refreshInvite();
      return r;
    } catch (e) {
      SFX.error();
      if (e && e.message === "invite-used") {
        if (window.State && State.markInviteUsed) State.markInviteUsed("used");
        UI.toast("This device already entered an invite code. One code per device.", 3600);
        UI.refreshInvite();
        return null;
      }
      UI.toast("Invite failed. Check your internet connection and Firebase setup.", 3600);
      return null;
    }
  };
  UI.checkInvites = async function (opts) {
    if (G.challengeActive || !window.Cloud || !Cloud.configured()) return null;
    const s = G.state;
    if (!s || !window.Sys || !Sys.ensureInviteCode) return null;
    if (!opts || !opts.force) {
      if (Date.now() - (UI._inviteCheckAt || 0) < 15000) return null;
    }
    UI._inviteCheckAt = Date.now();
    try {
      const code = Sys.ensureInviteCode();
      const paid = (s.invite.claimed || []).slice();
      // Atomic claim: picks and marks new friends as paid in one Firestore
      // transaction. Only the device whose transaction commits pays out.
      const fresh = await Cloud.claimInvites(code, paid, CONFIG.INVITE_MAX_REWARDS || 0);
      const ids = Array.isArray(fresh) ? fresh : [];
      if (!ids.length) return { count: 0 };
      const r = Sys.claimInviteRewards(ids.length);
      if (!r) return null;
      ids.forEach(function (id) { if (s.invite.claimed.indexOf(id) < 0) s.invite.claimed.push(id); });
      if (s.invite.claimed.length > 100) s.invite.claimed = s.invite.claimed.slice(-100);
      State.save(s);
      SFX.upgrade();
      UI.toast("🤝 " + ids.length + " friend" + (ids.length > 1 ? "s" : "") + " joined! You got 🪙" + fmt(r.gold) + " gold and 🔮" + r.runes + " runes.", 4600);
      UI.refreshInvite();
      return { count: ids.length, gold: r.gold, runes: r.runes };
    } catch (e) { return null; }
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
      // Paid time on Odin's Favor is not progress: keep the remaining hours.
      const keepUntil = (G.state && G.state.purchases && Number(G.state.purchases.yieldsX3Until)) || 0;
      State.wipe();
      if (window.Cloud) Cloud.clearCode();
      UI.cloudNewer = false;
      if (keepUntil > Date.now()) {
        const fresh = State.defaults();
        fresh.purchases.yieldsX3Until = keepUntil;
        State.save(fresh);
      }
      UI.reload();
    }
  };
})(typeof window !== "undefined" ? window : this);
