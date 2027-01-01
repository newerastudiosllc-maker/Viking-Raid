/* ============================================================
   VIKING RAID — leaderboard.js
   Optional Google Play Games leaderboards: the weekly challenge
   depth and your deepest region in the main saga. Scores are
   stored by Google Play Games inside the Google Play app; the web
   build has no leaderboards. Every call fails soft, so the game
   always works without them.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const LB = (global.Leaderboard = {});
  const BOARD_WEEKLY = "weekly";
  const BOARD_ALLTIME = "allTime";
  let lastSubmit = { weekly: null, allTime: null };
  let status = "idle"; // idle | checking | ready | unavailable | error
  let message = "";
  let authenticated = false;

  function toast(msg, ms) { if (global.UI && typeof UI.toast === "function") UI.toast(msg, ms || 3000); }

  function plugin() {
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!native) return null;
    const p = cap.Plugins && cap.Plugins.PlayGames;
    if (!p || typeof p.submitScore !== "function" || typeof p.showLeaderboard !== "function") return null;
    return p;
  }

  function boardId(board) {
    if (board === BOARD_WEEKLY) return String(CONFIG.PGS_LEADERBOARD_WEEKLY_ID || "").trim();
    if (board === BOARD_ALLTIME) return String(CONFIG.PGS_LEADERBOARD_ALLTIME_ID || "").trim();
    return "";
  }

  LB.BOARD_WEEKLY = BOARD_WEEKLY;
  LB.BOARD_ALLTIME = BOARD_ALLTIME;

  // Same ordering as the share code: deeper region wins, then village, then level.
  LB.scoreOf = function (result) { return State.challengeScoreOf(result || {}); };
  LB.weeklyScore = function (result) { return LB.scoreOf(result); };
  LB.allTimeScore = function (state) {
    const s = state || (global.G && G.state) || {};
    return LB.scoreOf({ highestRegion: s.highestRegion || 0, villageIndex: s.villageIndex || 0, level: s.level || 1 });
  };

  LB.available = function () { return !!plugin(); };
  LB.configured = function (board) {
    if (board) return !!boardId(board);
    return !!(boardId(BOARD_WEEKLY) || boardId(BOARD_ALLTIME));
  };
  LB.nativeBoard = function (board) { return !!plugin() && !!boardId(board); };
  LB.status = function () { return status; };
  LB.message = function () { return message; };
  LB.authenticated = function () { return authenticated; };

  LB.reasonText = function (reason) {
    switch (reason) {
      case "not-native": return "Global leaderboards open in the Google Play app.";
      case "not-configured": return "Global leaderboards are not set up yet.";
      case "sign-in-required": return "Sign in to Play Games to post a score.";
      case "not-authenticated": return "Sign in to Play Games to post a score.";
      default: return "The leaderboard is not available right now.";
    }
  };

  // Refresh the Play Games sign-in state.
  LB.refresh = function () {
    const p = plugin();
    if (!p || typeof p.status !== "function") {
      status = "unavailable";
      authenticated = false;
      message = LB.reasonText("not-native");
      return Promise.resolve({ ok: false, authenticated: false, reason: "not-native" });
    }
    if (!LB.configured()) {
      status = "unavailable";
      message = LB.reasonText("not-configured");
      return Promise.resolve({ ok: false, authenticated: false, reason: "not-configured" });
    }
    status = "checking";
    return Promise.resolve(p.status()).then(function (res) {
      res = res || {};
      authenticated = !!res.authenticated;
      status = "ready";
      message = "";
      if (global.UI && UI.refreshChallenge) UI.refreshChallenge();
      return { ok: true, authenticated: authenticated };
    }).catch(function (e) {
      authenticated = false;
      status = "error";
      message = String((e && e.message) || e || "leaderboard error");
      if (global.UI && UI.refreshChallenge) UI.refreshChallenge();
      return { ok: false, authenticated: false, message: message };
    });
  };

  // Ask Play Games to sign in (shows the Play Games prompt when needed).
  LB.signIn = function () {
    const p = plugin();
    if (!p || typeof p.signIn !== "function") return Promise.resolve({ ok: false, reason: "not-native" });
    return Promise.resolve(p.signIn()).then(function (res) {
      res = res || {};
      authenticated = !!res.authenticated;
      status = authenticated ? "ready" : "error";
      return res;
    }).catch(function (e) {
      return { ok: false, authenticated: false, message: String((e && e.message) || e || "sign-in failed") };
    });
  };

  // Post a score. Never blocks play; returns what happened.
  LB.submit = function (board, score) {
    const p = plugin();
    const id = boardId(board);
    if (!p) return Promise.resolve({ ok: false, reason: "not-native" });
    if (!id) return Promise.resolve({ ok: false, reason: "not-configured" });
    const value = Math.max(0, Math.round(Number(score) || 0));
    if (value <= 0) return Promise.resolve({ ok: false, reason: "no-score" });
    const prev = lastSubmit[board];
    if (prev && prev.id === id && prev.score >= value) return Promise.resolve({ ok: true, skipped: true, score: value });
    return Promise.resolve(p.submitScore({ leaderboardId: id, score: value })).then(function (res) {
      res = res || {};
      if (res.ok) {
        lastSubmit[board] = { id: id, score: value };
        authenticated = true;
        return { ok: true, score: value };
      }
      const reason = res.reason || ((res.message && /sign/i.test(res.message)) ? "sign-in-required" : "error");
      return { ok: false, reason: reason, message: res.message || "" };
    }).catch(function (e) {
      return { ok: false, reason: "error", message: String((e && e.message) || e || "leaderboard error") };
    });
  };

  LB.submitWeekly = function (result) {
    if (!LB.nativeBoard(BOARD_WEEKLY)) return Promise.resolve({ ok: false, reason: plugin() ? "not-configured" : "not-native" });
    return LB.submit(BOARD_WEEKLY, LB.weeklyScore(result));
  };
  LB.submitAllTime = function (state) {
    if (global.G && G.challengeActive) return Promise.resolve({ ok: false, reason: "challenge" });
    if (!LB.nativeBoard(BOARD_ALLTIME)) return Promise.resolve({ ok: false, reason: plugin() ? "not-configured" : "not-native" });
    return LB.submit(BOARD_ALLTIME, LB.allTimeScore(state || (global.G && G.state)));
  };

  // Open Google's own leaderboard screen over the game.
  LB.show = function (board) {
    const p = plugin();
    const id = boardId(board);
    if (!p || !id) {
      const reason = !p ? "not-native" : "not-configured";
      toast(LB.reasonText(reason), 3200);
      return Promise.resolve({ ok: false, reason: reason });
    }
    return Promise.resolve(p.showLeaderboard({ leaderboardId: id, board: board })).then(function (res) {
      return res || { ok: true };
    }).catch(function (e) {
      toast("Could not open the leaderboard.", 2800);
      return { ok: false, message: String((e && e.message) || e || "error") };
    });
  };

  LB.init = function () {
    if (plugin()) LB.refresh();
    else { status = "unavailable"; message = LB.reasonText("not-native"); }
    return LB;
  };
})(typeof window !== "undefined" ? window : this);
