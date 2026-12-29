/* ============================================================
   VIKING RAID — app-update.js
   Checks the GitHub release for a newer debug APK build and
   shows an Update button that opens the APK download link in the
   phone browser. Works offline: a failed check stays silent and
   the game keeps running.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const AppUpdate = (global.AppUpdate = {});
  const RELEASE_API = "https://api.github.com/repos/newerastudiosllc-maker/Viking-Raid/releases/latest";
  const DOWNLOAD_URL = "https://github.com/newerastudiosllc-maker/Viking-Raid/releases/latest/download/app-debug.apk";
  const AUTO_CHECK_MIN_MS = 30 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 10000;

  let bound = false;
  let visBound = false;
  let checking = null;
  let lastCheckAt = 0;
  let state = "idle";        // idle | checking | current | update | error
  let remoteBuild = 0;

  function $(id) { return global.document ? global.document.getElementById(id) : null; }

  function localBuild() {
    const b = global.VIKING_BUILD;
    if (b && typeof b === "object") return b;
    return { versionCode: 2, versionName: "", commit: "dev" };
  }

  function localCode() { return Number(localBuild().versionCode) || 0; }

  function versionName() {
    const b = localBuild().versionName;
    return b || (global.CONFIG && global.CONFIG.VERSION) || "1.0";
  }

  AppUpdate.buildInfo = localBuild;
  AppUpdate.downloadUrl = DOWNLOAD_URL;

  AppUpdate.isNewer = function (installedBuild, latestBuild) {
    return Number(latestBuild) > Number(installedBuild);
  };

  // The release notes carry a machine line: "- Build: 105".
  AppUpdate.parseRelease = function (release) {
    const body = release && typeof release.body === "string" ? release.body : "";
    const m = body.match(/^\s*-\s*Build:\s*(\d+)\s*$/m);
    if (!m) return null;
    return { versionCode: parseInt(m[1], 10) };
  };

  function statusText() {
    const code = localCode();
    const vn = versionName();
    if (state === "checking") return "Checking for updates…";
    if (state === "current") return "You have the latest build (v" + vn + " · build " + code + ").";
    if (state === "update") return "New build " + remoteBuild + " is ready. Tap Download Update.";
    if (state === "error") return "Could not check for updates. Check your connection and try again.";
    return "Installed: v" + vn + " · build " + code;
  }

  function render() {
    const banner = $("apkUpdate");
    const bannerText = $("apkUpdateText");
    const checkBtn = $("updateCheck");
    const installBtn = $("updateInstall");
    const status = $("updateStatus");
    const found = state === "update";
    if (banner) banner.hidden = !found;
    if (bannerText) bannerText.textContent = found ? "New build " + remoteBuild + " is ready —" : "New version available —";
    if (checkBtn) {
      checkBtn.disabled = state === "checking";
      checkBtn.textContent = state === "checking" ? "Checking…" : "🔄 Check for Updates";
    }
    if (installBtn) {
      installBtn.style.display = found ? "" : "none";
      if (found) installBtn.textContent = "⬇ Download Update (build " + remoteBuild + ")";
    }
    if (status) status.textContent = statusText();
  }

  function setState(next) {
    state = next;
    render();
  }

  // Overridable open hook (tests replace this).
  AppUpdate._open = function (url) {
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    // Inside the Android app, an outside link opens in the phone browser.
    if (native) {
      try { global.location.href = url; return true; } catch (e) {}
    }
    try {
      const win = global.open(url, "_blank", "noopener");
      if (win) return true;
    } catch (e) {}
    try { global.location.href = url; return true; } catch (e) { return false; }
  };

  AppUpdate.openDownload = function () {
    return AppUpdate._open(DOWNLOAD_URL);
  };

  async function fetchRelease() {
    if (typeof global.fetch !== "function") throw new Error("fetch is not available");
    const opts = { cache: "no-store" };
    let timer = null;
    if (typeof global.AbortController === "function") {
      const ctrl = new global.AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, FETCH_TIMEOUT_MS);
    }
    try {
      const res = await global.fetch(RELEASE_API, opts);
      if (!res || !res.ok) throw new Error("release check failed: " + (res ? res.status : "no response"));
      return await res.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  AppUpdate.check = function () {
    if (checking) return checking;
    setState("checking");
    const run = (async function () {
      try {
        if (global.navigator && global.navigator.onLine === false) throw new Error("offline");
        const data = await fetchRelease();
        const info = AppUpdate.parseRelease(data);
        if (!info) throw new Error("release has no build number");
        remoteBuild = info.versionCode;
        lastCheckAt = Date.now();
        if (AppUpdate.isNewer(localCode(), remoteBuild)) {
          setState("update");
          return { status: "update", local: localCode(), remote: remoteBuild };
        }
        setState("current");
        return { status: "current", local: localCode(), remote: remoteBuild };
      } catch (e) {
        setState("error");
        return { status: "error", error: String((e && e.message) || e), local: localCode(), remote: remoteBuild };
      }
    })();
    // Clear after the promise settles, so an early return (offline) never
    // leaves a stale promise behind and locks out later checks.
    checking = run;
    const clear = function () { if (checking === run) checking = null; };
    run.then(clear, clear);
    return run;
  };

  // Silent check on launch and when the app comes back to the screen.
  AppUpdate.autoCheck = function () {
    if (checking) return checking;
    if (lastCheckAt && Date.now() - lastCheckAt < AUTO_CHECK_MIN_MS) return Promise.resolve(null);
    return AppUpdate.check();
  };

  function bind() {
    if (bound || !global.document || typeof global.document.getElementById !== "function") return;
    bound = true;
    const banner = $("apkUpdate");
    const checkBtn = $("updateCheck");
    const installBtn = $("updateInstall");
    if (banner) banner.addEventListener("click", function () { AppUpdate.openDownload(); });
    if (checkBtn) checkBtn.addEventListener("click", function () { AppUpdate.check(); });
    if (installBtn) installBtn.addEventListener("click", function () { AppUpdate.openDownload(); });
  }

  AppUpdate.init = function () {
    bind();
    render();
    if (!visBound && global.document && typeof global.document.addEventListener === "function") {
      visBound = true;
      global.document.addEventListener("visibilitychange", function () {
        if (!global.document.hidden) AppUpdate.autoCheck();
      });
    }
    return AppUpdate;
  };
})(typeof window !== "undefined" ? window : this);
