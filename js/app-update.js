/* ============================================================
   VIKING RAID — app-update.js
   Checks the GitHub release for a newer debug APK build and
   shows an Update button. In the Android app, a native plugin
   downloads the APK and opens the phone installer directly; on
   the web, the download link opens in the browser. Works offline:
   a failed check stays silent and the game keeps running.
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
  let state = "idle";        // idle | checking | current | update | downloading | installing | error
  let remoteBuild = 0;
  let progress = 0;
  let lastError = "";

  function $(id) { return global.document ? global.document.getElementById(id) : null; }

  function localBuild() {
    const b = global.VIKING_BUILD;
    if (b && typeof b === "object") return b;
    return { versionCode: 10, versionName: "", commit: "dev" };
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

  function nativePlugin() {
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!native) return null;
    const plugin = cap.Plugins && cap.Plugins.ApkUpdater;
    if (!plugin || typeof plugin.downloadAndInstall !== "function") return null;
    return plugin;
  }

  // True when this build can download and open the installer inside the app.
  AppUpdate.nativeReady = function () { return !!nativePlugin(); };

  function statusText() {
    const code = localCode();
    const vn = versionName();
    const how = AppUpdate.nativeReady() ? " · in-app update ready" : "";
    if (state === "checking") return "Checking for updates…";
    if (state === "current") return "You have the latest build (v" + vn + " · build " + code + ")." + how;
    if (state === "update") {
      if (lastError) return "Download failed: " + lastError + ". Tap Update to try again, or tap Download in Browser.";
      return "New build " + remoteBuild + " is ready. Tap Download Update.";
    }
    if (state === "downloading") return "Downloading build " + remoteBuild + "… " + progress + "%";
    if (state === "installing") return "Opening the installer for build " + remoteBuild + "…";
    if (state === "error") return "Could not check for updates. Check your connection and try again.";
    return "Installed: v" + vn + " · build " + code + how;
  }

  function isBusy() { return state === "downloading" || state === "installing"; }

  function render() {
    const banner = $("apkUpdate");
    const bannerText = $("apkUpdateText");
    const checkBtn = $("updateCheck");
    const installBtn = $("updateInstall");
    const browserBtn = $("updateBrowser");
    const status = $("updateStatus");
    const found = state === "update" || state === "downloading" || state === "installing";
    const failed = state === "update" && !!lastError;
    if (banner) {
      banner.hidden = !found;
      banner.disabled = isBusy();
      const lbl = banner.querySelector ? banner.querySelector(".update-reload") : null;
      if (lbl) lbl.textContent = state === "downloading" ? (progress > 0 ? progress + "%" : "…")
        : state === "installing" ? "Install" : failed ? "Use Browser" : "Update";
    }
    if (bannerText) {
      bannerText.textContent = !found ? "New version available —"
        : failed ? "Download failed — open in browser"
        : "New build " + remoteBuild + " is ready —";
    }
    if (checkBtn) {
      checkBtn.disabled = state === "checking" || isBusy();
      checkBtn.textContent = state === "checking" ? "Checking…" : "🔄 Check for Updates";
    }
    if (installBtn) {
      installBtn.style.display = found ? "" : "none";
      installBtn.disabled = isBusy();
      if (state === "downloading") installBtn.textContent = "⬇ Downloading… " + progress + "%";
      else if (state === "installing") installBtn.textContent = "📲 Opening installer…";
      else if (failed) installBtn.textContent = "🔁 Try In-App Download Again (build " + remoteBuild + ")";
      else if (state === "update") installBtn.textContent = "⬇ Download Update (build " + remoteBuild + ")";
    }
    if (browserBtn) {
      browserBtn.style.display = found ? "" : "none";
      // Always tappable while an update is known, even during a stuck download.
      browserBtn.textContent = failed ? "🌐 Open APK Link in Browser" : "🌐 Download in Browser";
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

  // Native download + install hook. Returns true when the app plugin took over.
  AppUpdate._nativeDownload = function (url, onStatus) {
    const plugin = nativePlugin();
    if (!plugin) return false;
    try {
      if (typeof plugin.addListener === "function") {
        plugin.addListener("status", function (ev) { onStatus(ev); });
      }
      const ret = plugin.downloadAndInstall({ url: url });
      if (ret && typeof ret.catch === "function") {
        ret.catch(function (e) { onStatus({ phase: "error", message: String((e && e.message) || e || "") }); });
      }
      return true;
    } catch (e) {
      return false;
    }
  };

  function toast(msg, ms) {
    if (global.UI && typeof UI.toast === "function") UI.toast(msg, ms || 3600);
  }

  function onNativeStatus(ev) {
    if (!ev || !ev.phase) return;
    if (ev.phase === "permission") {
      progress = 0;
      lastError = "";
      setState("update");
      toast("Allow installs from Viking Raid in phone settings. The download starts when you come back.", 4600);
    } else if (ev.phase === "downloading") {
      const pct = Math.max(0, Math.min(100, Number(ev.percent) || 0));
      if (pct !== progress || state !== "downloading") {
        progress = pct;
        lastError = "";
        setState("downloading");
      }
    } else if (ev.phase === "installing") {
      if (state !== "installing") {
        progress = 100;
        lastError = "";
        setState("installing");
        toast("Download complete. Confirm Install in the phone installer.", 4200);
      }
    } else if (ev.phase === "error") {
      const msg = String(ev.message || "unknown error");
      progress = 0;
      if (/not implemented|not available/i.test(msg) && /plugin/i.test(msg)) {
        // Older app shell without the native plugin: use the phone browser.
        lastError = "";
        setState(remoteBuild > localCode() ? "update" : "idle");
        toast("In-app download is not available in this build. Opening the phone browser.", 4200);
        AppUpdate._open(DOWNLOAD_URL);
        return;
      }
      lastError = msg;
      setState(remoteBuild > localCode() ? "update" : "error");
      toast("Update failed: " + msg + ". Use Browser or try again.", 4600);
    }
  }

  // One-tap browser fallback: opens the same APK link in the phone browser.
  AppUpdate.openInBrowser = function () {
    lastError = "";
    if (state === "update" || state === "downloading" || state === "installing") setState("update");
    toast("Opening the APK link in your phone browser.", 3200);
    return AppUpdate._open(DOWNLOAD_URL);
  };

  AppUpdate.openDownload = function () {
    if (isBusy()) return true;
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (native && !nativePlugin()) {
      toast("In-app download is not available in this build. Opening the phone browser.", 4200);
    }
    if (AppUpdate._nativeDownload(DOWNLOAD_URL, onNativeStatus)) return true;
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
    const browserBtn = $("updateBrowser");
    if (banner) banner.addEventListener("click", function () {
      // After a failed in-app download, the banner itself opens the browser link.
      if (state === "update" && lastError) AppUpdate.openInBrowser();
      else AppUpdate.openDownload();
    });
    if (checkBtn) checkBtn.addEventListener("click", function () { AppUpdate.check(); });
    if (installBtn) installBtn.addEventListener("click", function () { AppUpdate.openDownload(); });
    if (browserBtn) browserBtn.addEventListener("click", function () { AppUpdate.openInBrowser(); });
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
