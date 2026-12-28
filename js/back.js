/* ============================================================
   VIKING RAID — back.js
   Android hardware Back button: close overlays and tabs,
   return to the raid, or ask before leaving the app.
   Uses the Capacitor App plugin on Android; no-op on the web.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Back = (global.Back = {});
  let listening = false;

  function plugin() {
    try {
      return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.App;
    } catch (e) { return null; }
  }

  function saveBeforeExit() {
    try {
      if (global.State && typeof global.State.save === "function" && global.G && global.G.state) {
        global.State.save(global.G.state);
      }
    } catch (e) {}
    try {
      if (global.Notify && typeof global.Notify.scheduleOffline === "function" && global.G && global.G.state) {
        global.Notify.scheduleOffline(global.G.state);
      }
    } catch (e) {}
  }

  Back.leave = function () {
    saveBeforeExit();
    const app = plugin();
    if (app && typeof app.exitApp === "function") {
      try {
        const r = app.exitApp();
        if (r && typeof r.catch === "function") r.catch(function () {});
      } catch (e) {}
    }
  };

  Back.handle = function () {
    if (global.UI && typeof global.UI.handleBack === "function" && global.UI.handleBack()) return true;
    const ok = typeof global.confirm === "function"
      ? global.confirm("Leave Viking Raid?\n\nYour progress is saved.")
      : true;
    if (!ok) return true;
    Back.leave();
    return true;
  };

  Back.init = function () {
    if (listening) return true;
    const app = plugin();
    if (!app || typeof app.addListener !== "function") return false;
    try {
      const handle = app.addListener("backButton", function () { Back.handle(); });
      if (handle && typeof handle.catch === "function") {
        handle.catch(function () { listening = false; });
      }
      listening = true;
    } catch (e) {
      listening = false;
      return false;
    }
    return true;
  };
})(typeof window !== "undefined" ? window : this);
