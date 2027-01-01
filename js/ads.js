/* ============================================================
   VIKING RAID — ads.js
   Optional rewarded video (Google AdMob) in the Google Play app:
   watch a short video to earn 💎 gems. Gems buy stat points in
   the Chieftain tab. There is a daily video limit (UTC day), and
   the reward is off during Weekly Challenge runs. The web build
   has no ads. Every call fails soft, so the game always works
   without ads. Players can change ad consent in ⚡ → Privacy
   options (Google UMP).
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Ads = (global.Ads = {});
  let status = "idle"; // idle | showing | error
  let message = "";
  let busy = false;
  let bound = false;
  let tickKey = "";

  function $(id) { return global.document ? global.document.getElementById(id) : null; }
  function toast(msg, ms) { if (global.UI && typeof UI.toast === "function") UI.toast(msg, ms || 3000); }
  function save() { if (global.State && typeof State.save === "function" && global.G && G.state) State.save(G.state); }
  function nowMs(now) { return now != null ? now : Date.now(); }

  function nativePlugin() {
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!native) return null;
    const plugin = cap.Plugins && cap.Plugins.RewardedAds;
    if (!plugin || typeof plugin.showRewarded !== "function") return null;
    return plugin;
  }

  Ads.unitId = function () { return String(CONFIG.AD_REWARDED_UNIT_ID || "").trim(); };
  Ads.available = function () { return !!nativePlugin(); };
  Ads.configured = function () { return !!nativePlugin() && !!Ads.unitId(); };
  Ads.status = function () { return status; };
  Ads.message = function () { return message; };
  Ads.limit = function () { return Math.max(0, Math.floor(CONFIG.AD_DAILY_LIMIT || 0)); };
  Ads.gemsPerVideo = function () { return Math.max(0, Math.floor(CONFIG.AD_GEMS_REWARD || 0)); };
  Ads.leftToday = function (now) {
    if (global.Sys && Sys.adVideosLeft) return Sys.adVideosLeft(now);
    return Ads.limit();
  };

  function gemsText(n) { return n + " 💎 gem" + (n === 1 ? "" : "s"); }

  // Why the button is off right now, or "" when the player can watch.
  Ads.blockReason = function (now) {
    const t = nowMs(now);
    if (!nativePlugin()) return "not-native";
    if (!Ads.unitId()) return "not-configured";
    if (global.G && G.challengeActive) return "challenge";
    if (busy || status === "showing") return "busy";
    if (Ads.leftToday(t) <= 0) return "daily-limit";
    return "";
  };
  Ads.canWatch = function (now) { return Ads.blockReason(now) === ""; };

  function statusText() {
    if (!nativePlugin()) return "Rewarded videos play inside the Google Play app. This build cannot show ads.";
    if (!Ads.unitId()) return "Ad rewards are not set up yet.";
    if (global.G && G.challengeActive) return "Ad rewards are off during the Weekly Challenge — every run stays equal.";
    if (busy || status === "showing") return "Loading your video…";
    const limit = Ads.limit();
    const left = Ads.leftToday();
    const gems = Ads.gemsPerVideo();
    if (left <= 0) return "Daily limit reached — " + limit + " of " + limit + " videos watched today. Come back after 00:00 UTC.";
    return "Watch a short video for " + gemsText(gems) + ". " + left + " of " + limit + " videos left today. Spend gems on stat points in the Chieftain tab.";
  }

  Ads.render = function () {
    if (!global.document) return;
    const btn = $("adWatch");
    const statusEl = $("adStatus");
    const reason = Ads.blockReason();
    const gems = Ads.gemsPerVideo();
    const left = Ads.leftToday();
    const limit = Ads.limit();
    if (btn) {
      if (reason === "busy") { btn.textContent = "Loading your video…"; btn.disabled = true; }
      else if (reason === "not-native") { btn.textContent = "Only on Google Play"; btn.disabled = true; }
      else if (reason === "not-configured") { btn.textContent = "Ad reward not set up yet"; btn.disabled = true; }
      else if (reason === "challenge") { btn.textContent = "Off in Weekly Challenge"; btn.disabled = true; }
      else if (reason === "daily-limit") { btn.textContent = "Daily limit reached — back tomorrow"; btn.disabled = true; }
      else {
        btn.textContent = "▶ Watch video — +" + gemsText(gems) + " (" + left + "/" + limit + " left today)";
        btn.disabled = false;
      }
    }
    if (statusEl) {
      statusEl.textContent = statusText();
      statusEl.classList.toggle("ok", reason === "");
    }
    const privacyBtn = $("adPrivacy");
    if (privacyBtn) privacyBtn.hidden = !Ads.privacyAvailable();
  };

  // Refresh the ad button once a second while the sheet is open, or when
  // the daily count, gem count or boost state changes.
  Ads.tick = function () {
    if (!global.document) return;
    const modal = $("modalShop");
    const open = !!(modal && modal.classList.contains("show"));
    const left = Ads.leftToday();
    const gems = (global.G && G.state && Number(G.state.gems)) || 0;
    const key = Ads.blockReason() + "|" + left + "|" + gems;
    if (open || key !== tickKey) { tickKey = key; Ads.render(); }
  };

  // Privacy options: the native plugin can open Google's consent form again so
  // EEA/UK players can change or withdraw their ad choice. Shown only when ads
  // are set up (Android app + ad unit ID) and the plugin has the method.
  function privacyPlugin() {
    const plugin = nativePlugin();
    if (!plugin || typeof plugin.showPrivacyOptions !== "function") return null;
    return plugin;
  }
  Ads.privacyAvailable = function () { return !!privacyPlugin() && !!Ads.unitId(); };

  Ads.openPrivacyOptions = function () {
    const plugin = privacyPlugin();
    if (!plugin || !Ads.unitId()) {
      toast("Privacy options are only available inside the Google Play app.", 3000);
      return Promise.resolve({ ok: false, reason: "not-native" });
    }
    return Promise.resolve(plugin.showPrivacyOptions()).then(function (res) {
      res = res || {};
      if (res.ok === false) {
        toast("Privacy options could not open. Try again in a moment.", 3200);
        return { ok: false, reason: res.reason || "error" };
      }
      if (res.notRequired === true || res.shown !== true) {
        toast("Ad privacy choices are not required in your region.", 3400);
        return { ok: true, notRequired: true };
      }
      toast("Ad privacy choices updated.", 3000);
      return { ok: true, shown: true };
    }).catch(function (e) {
      toast("Privacy options could not open. Try again in a moment.", 3200);
      return { ok: false, reason: "error", message: String((e && e.message) || e) };
    });
  };

  // Show a rewarded video. Grants gems only when Google reports the reward
  // was earned, and counts the video against the daily limit.
  Ads.watch = function () {
    const plugin = nativePlugin();
    const reason = Ads.blockReason();
    if (reason) {
      const msg = reason === "not-native" ? "Rewarded videos play inside the Google Play app."
        : reason === "not-configured" ? "Ad rewards are not set up yet."
        : reason === "challenge" ? "Ad rewards are off during the Weekly Challenge."
        : reason === "daily-limit" ? "Daily video limit reached. Come back after 00:00 UTC."
        : "";
      if (msg) toast(msg, 3000);
      Ads.render();
      return Promise.resolve({ ok: false, reason: reason });
    }
    busy = true; status = "showing"; message = "";
    Ads.render();
    return Promise.resolve(plugin.showRewarded({ adUnitId: Ads.unitId() })).then(function (res) {
      res = res || {};
      busy = false;
      status = "idle";
      if (res.rewarded === true && global.Sys && Sys.grantAdReward) {
        const granted = Sys.grantAdReward();
        Ads.render();
        if (granted) {
          save();
          if (global.SFX && SFX.prestige) SFX.prestige();
          if (global.Shop && Shop.render) Shop.render();
          if (global.UI && UI.refreshHero) UI.refreshHero();
          toast("🎬 +" + gemsText(granted.gems) + "! " + granted.left + " video" + (granted.left === 1 ? "" : "s") + " left today.", 3800);
          return { ok: true, granted: granted };
        }
        toast("Daily video limit reached. Come back after 00:00 UTC.", 3200);
        return { ok: false, reason: "daily-limit" };
      }
      Ads.render();
      const why = res.reason === "consent" ? "Ads need your consent choice first."
        : res.reason === "load-failed" ? "No video is ready right now. Try again in a moment."
        : res.reason === "show-failed" ? "The video could not start. Try again in a moment."
        : res.reason === "unavailable" ? "Ads are not available on this device."
        : "No reward this time — the video was closed early.";
      toast(why, 3200);
      return { ok: false, reason: res.reason || "not-rewarded" };
    }).catch(function (e) {
      busy = false; status = "error";
      message = String((e && e.message) || e || "unknown error");
      Ads.render();
      toast("The video could not be shown.", 3000);
      return { ok: false, reason: "error", message: message };
    });
  };

  Ads.init = function () {
    if (!bound && global.document && typeof global.document.addEventListener === "function") {
      bound = true;
      const btn = $("adWatch");
      if (btn) btn.addEventListener("click", function () { Ads.watch(); });
      const privacyBtn = $("adPrivacy");
      if (privacyBtn) privacyBtn.addEventListener("click", function () { Ads.openPrivacyOptions(); });
    }
    Ads.render();
    return Ads;
  };
})(typeof window !== "undefined" ? window : this);
