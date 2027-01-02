/* ============================================================
   VIKING RAID — main.js
   Bootstrap, fixed-timestep loop, input, autosave, offline,
   event wiring (sfx + toast + fx hooks).
   New Era Studios LLC
   ============================================================ */
(function () {
  "use strict";

  let canvas, lastFrame, acc = 0;
  let hiddenAt = 0;
  let frameCount = 0;
  let lastRenderAt = 0;
  let autoTapAcc = 0;

  function boot() {
    canvas = document.getElementById("stage");
    Render.init(canvas);
    UI.init();

    // load or fresh
    const loaded = State.load();
    let offlineReport = null;
    if (loaded) {
      Sys.init(loaded.state);
      SFX.setEnabled(G.state.settings.sfx);
      if (loaded.restoredFromBackup) UI.recoveryNotice = "⚠ Your save was damaged. Restored from the latest backup.";
      if (loaded.offlineMs > 60000) {
        offlineReport = Sys.applyOffline(loaded.offlineMs, null, { deferBoost: true });
      }
    } else {
      Sys.init(State.defaults());
      SFX.setEnabled(true);
    }

    wireEvents();
    Sys.dailyLogin();
    UI.setTab("raid");
    UI.refreshHero();
    UI.refreshSaga();
    UI.applyComfort();
    if (UI.checkWhatsNew) {
      UI.checkWhatsNew();
      State.save(G.state);
    }
    if (window.Notify) Notify.sync(G.state);
    UI.checkCloudNewer();
    if (window.Back) Back.init();
    if (window.AppUpdate) {
      AppUpdate.init();
      setTimeout(function () { AppUpdate.autoCheck(); }, 2500);
    }
    if (window.Shop) {
      Shop.init();
      Shop.autoSync();
    }
    if (window.Ads) Ads.init();
    if (window.Leaderboard) {
      Leaderboard.init();
      // Re-post the deepest region on boot so players who already went deep
      // appear on the all-time board before they clear another region.
      if (G.state && !G.challengeActive && (G.state.highestRegion || 0) > 0) {
        Leaderboard.submitAllTime(G.state).catch(function () {});
      }
    }

    // autosave (plus optional cloud auto-upload)
    setInterval(function () {
      State.save(G.state);
      if (window.Cloud) Cloud.autosave(G.state);
    }, CONFIG.SAVE_INTERVAL_MS);
    window.addEventListener("beforeunload", function () {
      State.save(G.state);
      if (window.Notify) Notify.scheduleOffline(G.state);
    });
    document.addEventListener("visibilitychange", onVisibility);

    lastFrame = performance.now();
    requestAnimationFrame(loop);

    // If the crew crossed into a new region while away, offer the route choice
    // first so it sits under the Away Report.
    if (offlineReport && offlineReport.routeChoice) setTimeout(function () { UI.showRouteChoice(); }, 450);
    if (offlineReport) setTimeout(function () { UI.showOffline(offlineReport); }, 600);
  }

  function onVisibility() {
    if (document.hidden) {
      G.paused = true;
      hiddenAt = Date.now();
      State.save(G.state);
      if (window.Notify) Notify.scheduleOffline(G.state);
      if (window.Cloud) Cloud.autosave(G.state);
    } else {
      G.paused = false;
      if (window.Notify) { Notify.cancelOffline(); Notify.sync(G.state); }
      const away = Date.now() - hiddenAt;
      if (hiddenAt && away > 60000 && !G.challengeActive) {
        const rep = Sys.applyOffline(away, null, { deferBoost: true });
        if (rep) UI.showOffline(rep);
      }
      hiddenAt = 0;
      lastFrame = performance.now();
      acc = 0;
    }
  }

  function wireEvents() {
    G.on("clear", function (d) {
      if (G.fx) G.fx.clearBurst(d.boss);
      if (d.boss) { SFX.boss(); UI.toast("☠ BOSS LAIR SACKED! +" + Render.formatNum(d.gold) + " 🪙", 2400); if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate([40, 30, 60]); }
      else { SFX.clear(); if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate(12); }
    });
    G.on("cache", function (d) {
      if (G.fx) G.fx.clearBurst(true);
      SFX.upgrade();
      UI.toast("💰 TREASURE CACHE! +" + Render.formatNum(d.gold) + " 🪙 · +" + d.runes + " 🔮", 2600);
      if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate([15, 20, 15]);
    });
    G.on("regionChest", function (d) {
      if (G.fx) G.fx.levelUp();
      SFX.boss();
      UI.toast("🗝️ THE JARL'S CHEST! +" + Render.formatNum(d.gold) + " 🪙 + " + d.item.name, 3000);
      if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate([30, 40, 50]);
    });
    G.on("bounty", function (d) {
      SFX.upgrade();
      UI.toast("🎯 BOSS BOUNTY! +" + d.runes + " 🔮 bonus runes", 2600);
    });
    G.on("frenzy", function (stacks) {
      if (G.fx && G.fx.frenzyUp) G.fx.frenzyUp(stacks);
      if (SFX.combo) SFX.combo(Math.min(10, stacks * 2));
    });
    G.on("ascend", function (marks) {
      if (G.fx) { G.fx.levelUp(); G.fx.ragnarok && G.fx.ragnarok(); }
      SFX.prestige();
      UI.toast("⚡ ASCENDED TO VALHALLA! +" + marks + " Marks — spend them on godly boons.", 3600);
      if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate([60, 40, 60, 40, 80]);
      UI.refreshAll && UI.refreshAll();
    });
    G.on("boon", function (d) {
      const def = DATA.BOON_BY_ID[d.id];
      UI.toast(def.icon + " " + def.name + " — Rank " + d.rank + "! This power is forever.", 2600);
    });
    G.on("levelup", function (lvl) {
      if (G.fx) G.fx.levelUp();
      SFX.level();
      UI.toast("⭐ Level " + lvl + "! +" + CONFIG.STAT_POINTS_PER_LEVEL + " stat points");
      if (G.state.settings.haptics && navigator.vibrate) navigator.vibrate([20, 30, 40]);
      UI.refreshHero();
    });
    G.on("dailyLogin", function (d) {
      UI.toast("🎁 Day " + d.day + " login reward: +" + Render.formatNum(d.gold) + " gold" + (d.runes ? " +" + d.runes + " runes" : ""), 3000);
    });
    G.on("retreat", function (d) {
      if (G.fx) G.fx.retreatFx();
      SFX.retreat();
      const lost = (d && d.lost) || 0;
      UI.toast(lost ? "⛵ Driven back! You lost " + lost + " specialist" + (lost === 1 ? "" : "s") + "." : "⛵ Your longship retreated! Repair or reinforce.", 2800);
    });
    G.on("newRegion", function (reg) {
      UI.toast("🗺️ New region: " + DATA.regionName(reg));
      // the village is swapped in right after this event, so check on the next turn
      setTimeout(function () {
        if (window.Sys && Sys.rivalDuelReady && Sys.rivalDuelReady()) {
          UI.toast("⚔ " + Sys.rival().name + " waits on the Saga Chart - tap the map to duel him.", 3600);
        }
      }, 1600);
    });
    G.on("bossStagger", function () { SFX.ability(); UI.toast("💥 BOSS STAGGERED — burst it down!", 2200); });
    G.on("bossFury", function () { SFX.retreat(); UI.toast("😡 The Boss ENRAGES — raise shields!", 2400); });
    G.on("bossTell", function () { if (SFX.warn) SFX.warn(); });
    G.on("braceOpen", function () {
      if (SFX.brace) SFX.brace();
      if (G.state && G.state.settings.haptics && navigator.vibrate) navigator.vibrate(18);
    });
    G.on("brace", function () { if (SFX.upgrade) SFX.upgrade(); });
    G.on("rivalDuel", function (d) {
      if (!d || !d.rival) return;
      UI.toast("⚔ " + d.rival.name + " accepts your challenge - " + d.rule.name + ": " + d.rule.desc, 3800);
    });
    G.on("rivalDuelWon", function (d) {
      if (!d || !d.rival) return;
      UI.toast("🏆 Duel won! +🔮" + d.runes + " runes · " + d.rival.name + ': "' + d.line + '"', 3800);
    });
    G.on("bossBlocked", function (d) {
      if (window.Render && Render.swingEnemy) Render.swingEnemy();
      if (SFX.block) SFX.block();
      UI.toast(d && d.byShield ? "🛡 SHIELD WALL BLOCKS IT — boss staggered!" : "🛡 BRACED! Heavy strike stopped — boss staggered!", 2200);
    });
    G.on("bossHeavy", function (d) {
      if (window.Render && Render.swingEnemy) Render.swingEnemy();
      if (G.fx && G.fx.shake) G.fx.shake(9);
      SFX.retreat();
      UI.toast("💥 Heavy strike lands! −" + Render.formatNum((d && d.dmg) || 0) + " ship HP — tap late to brace!", 2400);
    });
    G.on("path", function (list) {
      SFX.achievement();
      (list || []).forEach(function (c) { UI.toast("🛤️ Saga Path: " + c.title + " — reward claimed!", 3200); });
      if (UI.refreshSaga) UI.refreshSaga();
    });
    G.on("uniqueDrop", function (it) {
      SFX.boss();
      const def = DATA.UNIQUE_BY_ID[it.unique];
      UI.toast("💠 UNIQUE RELIC: " + it.name + (def ? " — " + def.powerText : ""), 4400);
    });
    G.on("rivalTaunt", function (d) {
      if (!d || !d.rival) return;
      // wait for the boss intro banner to finish before the taunt toast drops in
      setTimeout(function () { UI.toast(d.rival.icon + " " + d.rival.name + ': "' + d.line + '"', 2800); }, 1700);
    });
    G.on("rivalSlain", function (d) {
      if (!d || !d.rival) return;
      setTimeout(function () { UI.toast(d.rival.icon + " " + d.rival.name + ': "' + d.line + '"', 3200); }, 1800);
    });
    G.on("oath", function (o) {
      if (o && o.id !== "none") UI.toast(o.icon + " " + o.name + " sworn — " + o.desc, 3400);
    });
    G.on("cosmetic", function () { if (UI.applyComfort) UI.applyComfort(); });
    G.on("drop", function (it) {
      const R = DATA.RARITY[it.rarity];
      if (it.rarity >= 3) {
        SFX.boss();
        UI.dropBanner(it);
        if (G.fx) G.fx.burst(window.innerWidth / 2, window.innerHeight * 0.34, R.color, 30);
      }
      else UI.toast(R.name + " loot — " + it.name, 1400);
    });
    G.on("newDay", function () {
      SFX.level();
      const repair = G.state.dailies && G.state.dailies.repair;
      UI.toast(repair ? "📜 New daily quests! 💔 Streak broken — repair it in Daily Quests." : "📜 New daily Saga quests available!", repair ? 3600 : 2800);
      if (window.Notify) Notify.sync(G.state);
    });
    G.on("dailyClaim", function () { SFX.level(); });
    G.on("achievements", function (list) {
      SFX.achievement();
      list.forEach(function (a) {
        UI.toast(a.icon + " Achievement: " + a.name + "!", 2800);
      });
      UI.refreshAchievements && UI.refreshAchievements();
      UI.refreshHero();
    });
    G.on("loot", function () { UI.refreshLoot && UI.refreshLoot(); });
    G.on("enchant", function () { SFX.upgrade(); });
    G.on("stat", function () { UI.refreshHero(); });
    G.on("upgrade", function () { UI.refreshForge(); });
    G.on("hire", function (e) {
      UI.refreshForge();
      const def = DATA.UNIT_BY_ID[e.id];
      if (!def) return;
      const r = DATA.RARITY[e.best];
      UI.toast("⚜️ Hired " + e.count + " " + def.name + (r ? " · best: " + r.glyph + " " + r.name : "") + "!", 2800);
    });
    G.on("unitLost", function (e) {
      const def = DATA.UNIT_BY_ID[e.id];
      if (!def) return;
      const r = DATA.RARITY[e.rarity] || DATA.RARITY[0];
      const one = def.name.replace(/s$/, "");
      UI.toast("☠ Your " + r.name + " " + one + " fell in battle!", 2600);
      UI.refreshForge();
    });
    G.on("unitTrain", function () { UI.refreshForge(); });
    G.on("unitBoost", function () { UI.refreshForge(); });
    G.on("routeChoice", function () { UI.showRouteChoice(); });
    G.on("route", function (rt) {
      if (rt.id !== "calm") UI.toast(rt.emoji + " " + rt.name + " — " + rt.flavor);
    });
    G.on("sagaUpgrade", function () { UI.refreshSaga(); });
    G.on("newRegion", function () {
      if (window.Leaderboard && Leaderboard.submitAllTime) Leaderboard.submitAllTime(G.state).catch(function () {});
    });
    G.on("abilityEnd", function () {});
    G.on("prestige", function () {});
  }

  function loop(now) {
    let dtMs = now - lastFrame;
    lastFrame = now;
    if (dtMs > 250) dtMs = 250; // clamp after stalls
    frameCount++;
    // Battery Saver: keep the simulation at full speed and cap visual updates
    // at CONFIG.BATTERY_SAVER_FPS (by time, so 120Hz screens also slow down).
    const saver = !!(G.state && G.state.settings && G.state.settings.batterySaver);
    const minFrameMs = 1000 / Math.max(1, CONFIG.BATTERY_SAVER_FPS || 30);
    const throttled = !!(saver && lastRenderAt && (now - lastRenderAt) < minFrameMs * 0.9);
    if (!G.paused) {
      acc += dtMs;
      const step = 1000 / CONFIG.TICK_HZ;
      let guard = 0;
      while (acc >= step && guard < 12) {
        Sys.tick(step / 1000);
        acc -= step;
        guard++;
      }
      if (acc > step * 6) acc = 0;
      // Auto-tap idle assist: a steady trickle of taps while enabled.
      if (G.state && G.state.settings && G.state.settings.autoTap) {
        autoTapAcc += dtMs;
        if (autoTapAcc >= (CONFIG.AUTO_TAP_INTERVAL || 0.25) * 1000) {
          autoTapAcc = 0;
          if (G.village) Sys.tap(160, 280);
        }
      } else { autoTapAcc = 0; }
      if (!throttled) Render.frame(dtMs);
      // music tension follows the fight: enraged boss or max Plunder Frenzy
      if (window.Music && Music.setTension) {
        const dv = G.village;
        const hot = !!((dv && dv.isBoss && dv.fury) || (G.runtime && G.runtime.frenzy >= CONFIG.FRENZY_MAX_STACKS));
        Music.setTension(!!(G.state && G.state.settings.music) && hot);
      }
    }
    if (frameCount % 60 === 0 && window.Shop && Shop.tick) Shop.tick();
    if (frameCount % 60 === 0 && window.Ads && Ads.tick) Ads.tick();
    if (frameCount % 120 === 0) {
      Sys.dailyRollover();      // detect midnight while playing
      Sys.checkAchievements();  // unlock milestone rewards
      if (Sys.checkSagaPath) Sys.checkSagaPath(); // guided first-week chapters
    }
    if (!throttled) { UI.update(); lastRenderAt = now; }
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
