/* ============================================================
   VIKING RAID — app-update.js
   Update check and action. Three modes:
   - play: Google Play build. Uses the Play In-App Updates API
     through the native PlayUpdate plugin, with Google Play as the
     fallback. The Play build never downloads an APK itself.
   - sideload: Debug APK installed outside Google Play. Checks the
     GitHub release and downloads the APK through ApkUpdater.
   - web: Browser/PWA. Checks the GitHub release and opens the
     download link in the browser.
   Works offline: a failed check stays silent and the game keeps
   running.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const AppUpdate = (global.AppUpdate = {});
  const RELEASE_API = "https://api.github.com/repos/newerastudiosllc-maker/Viking-Raid/releases/latest";
  const DOWNLOAD_URL = "https://github.com/newerastudiosllc-maker/Viking-Raid/releases/latest/download/app-debug.apk";
  const STORE_URL = "https://play.google.com/store/apps/details?id=com.newerastudios.vikingraid";
  const AUTO_CHECK_MIN_MS = 30 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 10000;

  let bound = false;
  let visBound = false;
  let checking = null;
  let lastCheckAt = 0;
  let state = "idle";        // idle | checking | current | update | downloading | installing | ready | updating | error
  let remoteBuild = 0;
  let progress = 0;
  let lastError = "";
  let mode = "web";          // web | sideload | play
  let detected = false;
  let detecting = null;
  let playBoundPlugin = null;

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
  AppUpdate.storeUrl = STORE_URL;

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

  function isNative() {
    const cap = global.Capacitor;
    return !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  }

  function nativePlugin() {
    if (!isNative()) return null;
    const cap = global.Capacitor;
    const plugin = cap.Plugins && cap.Plugins.ApkUpdater;
    if (!plugin || typeof plugin.downloadAndInstall !== "function") return null;
    return plugin;
  }

  function playPlugin() {
    if (!isNative()) return null;
    const cap = global.Capacitor;
    const plugin = cap.Plugins && cap.Plugins.PlayUpdate;
    if (!plugin) return null;
    if (typeof plugin.check !== "function" || typeof plugin.startUpdate !== "function") return null;
    return plugin;
  }

  // True when this build can download and open the installer inside the app.
  AppUpdate.nativeReady = function () { return !!nativePlugin(); };
  AppUpdate.mode = function () { return mode; };
  AppUpdate.isPlayMode = function () { return mode === "play"; };

  function statusText() {
    const code = localCode();
    const vn = versionName();
    if (mode === "play") {
      if (state === "checking") return "Checking Google Play for updates…";
      if (state === "current") return "You have the latest version (v" + vn + "). Updates install through Google Play.";
      if (state === "update") {
        if (lastError) return "Google Play could not start the update. Tap Update via Google Play to try again, or tap Open Google Play.";
        return "A new version is ready on Google Play. Tap Update via Google Play.";
      }
      if (state === "ready") return "Update downloaded. Tap Restart & Update to finish.";
      if (state === "updating") return "Opening Google Play update…";
      if (state === "error") return "Could not check Google Play for updates. Check your connection and try again.";
      return "Installed: v" + vn + " · build " + code + " · updates through Google Play";
    }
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

  function isBusy() {
    return state === "downloading" || state === "installing" || state === "updating";
  }

  function render() {
    const banner = $("apkUpdate");
    const bannerText = $("apkUpdateText");
    const checkBtn = $("updateCheck");
    const installBtn = $("updateInstall");
    const browserBtn = $("updateBrowser");
    const status = $("updateStatus");
    const found = state === "update" || state === "ready" || state === "downloading" || state === "installing";
    const failed = mode !== "play" && state === "update" && !!lastError;
    if (banner) {
      banner.hidden = !found;
      banner.disabled = isBusy() && state !== "updating" ? true : (mode === "play" ? state === "updating" : isBusy());
      const lbl = banner.querySelector ? banner.querySelector(".update-reload") : null;
      if (lbl) {
        if (mode === "play") lbl.textContent = state === "ready" ? "Restart" : state === "updating" ? "…" : "Update";
        else lbl.textContent = state === "downloading" ? (progress > 0 ? progress + "%" : "…")
          : state === "installing" ? "Install" : failed ? "Use Browser" : "Update";
      }
    }
    if (bannerText) {
      if (mode === "play") {
        bannerText.textContent = !found ? "New update available on Google Play —"
          : state === "ready" ? "Update downloaded — restart to finish —"
          : "New version on Google Play is ready —";
      } else {
        bannerText.textContent = !found ? "New version available —"
          : failed ? "Download failed — open in browser"
          : "New build " + remoteBuild + " is ready —";
      }
    }
    if (checkBtn) {
      checkBtn.disabled = state === "checking" || (isBusy() && state !== "updating");
      checkBtn.textContent = state === "checking" ? "Checking…" : "🔄 Check for Updates";
    }
    if (installBtn) {
      installBtn.style.display = found ? "" : "none";
      installBtn.disabled = isBusy();
      if (mode === "play") {
        if (state === "ready") installBtn.textContent = "🔄 Restart & Update";
        else if (state === "updating") installBtn.textContent = "⏳ Opening Google Play…";
        else installBtn.textContent = "▶ Update via Google Play";
      } else if (state === "downloading") installBtn.textContent = "⬇ Downloading… " + progress + "%";
      else if (state === "installing") installBtn.textContent = "📲 Opening installer…";
      else if (failed) installBtn.textContent = "🔁 Try In-App Download Again (build " + remoteBuild + ")";
      else if (state === "update") installBtn.textContent = "⬇ Download Update (build " + remoteBuild + ")";
      else if (state === "ready") installBtn.textContent = "🔄 Restart & Update";
      else installBtn.textContent = "⬇ Download Update";
    }
    if (browserBtn) {
      if (mode === "play") {
        browserBtn.style.display = "";
        browserBtn.disabled = false;
        browserBtn.textContent = "🏪 Open Google Play";
      } else {
        browserBtn.style.display = found ? "" : "none";
        // Always tappable while an update is known, even during a stuck download.
        browserBtn.textContent = failed ? "🌐 Open APK Link in Browser" : "🌐 Download in Browser";
      }
    }
    if (status) status.textContent = statusText();
  }

  function setState(next) {
    state = next;
    render();
  }

  // Overridable open hook (tests replace this).
  AppUpdate._open = function (url) {
    const native = isNative();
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

  function openPlayStore() {
    const pp = playPlugin();
    if (pp && typeof pp.openStore === "function") {
      try {
        const ret = pp.openStore();
        if (ret && typeof ret.catch === "function") {
          ret.catch(function () { AppUpdate._open(STORE_URL); });
        }
        return true;
      } catch (e) {}
    }
    return AppUpdate._open(STORE_URL);
  }

  function saveBeforeUpdate() {
    try {
      if (global.State && typeof State.save === "function" && global.G && G.state) State.save(G.state);
    } catch (e) {}
  }

  function playUpdateAction() {
    saveBeforeUpdate();
    const pp = playPlugin();
    if (!pp) {
      toast("Opening Google Play.", 2200);
      return openPlayStore();
    }
    if (state === "ready") {
      lastError = "";
      setState("updating");
      try {
        const done = pp.completeUpdate();
        if (done && typeof done.then === "function") {
          done.then(function () { setState("update"); }).catch(function (e) {
            lastError = String((e && e.message) || e || "complete failed");
            setState("ready");
          });
        }
      } catch (e) {
        lastError = String((e && e.message) || e || "complete failed");
        setState("ready");
      }
      return true;
    }
    lastError = "";
    setState("updating");
    try {
      const ret = pp.startUpdate({});
      if (ret && typeof ret.then === "function") {
        ret.then(function (res) {
          if (!res || !res.started) {
            lastError = "Play update could not start";
            setState("update");
            toast("Opening Google Play to update.", 2600);
            openPlayStore();
          } else if (res.mode === "flexible") {
            lastError = "";
            setState("update");
            toast("Update downloads in the background. You can keep playing.", 3800);
          } else {
            setState("update");
          }
        }).catch(function (e) {
          lastError = String((e && e.message) || e || "update failed");
          setState("update");
          openPlayStore();
        });
      }
      return true;
    } catch (e) {
      lastError = String((e && e.message) || e || "update failed");
      setState("update");
      openPlayStore();
      return true;
    }
  }

  // One-tap fallback: opens Google Play in play mode, or the APK link in the browser.
  AppUpdate.openInBrowser = function () {
    if (mode === "play") {
      lastError = "";
      toast("Opening Google Play.", 2200);
      return openPlayStore();
    }
    lastError = "";
    if (state === "update" || state === "downloading" || state === "installing") setState("update");
    toast("Opening the APK link in your phone browser.", 3200);
    return AppUpdate._open(DOWNLOAD_URL);
  };

  AppUpdate.openDownload = function () {
    if (isBusy()) return true;
    if (mode === "play") return playUpdateAction();
    const native = isNative();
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

  // Ask the native side which update path this install uses. Play release
  // builds return { play: true }; debug sideload builds return { play: false }.
  function detectMode(force) {
    const pp = playPlugin();
    if (!pp || typeof pp.getMode !== "function") {
      mode = isNative() ? "sideload" : "web";
      detected = true;
      render();
      return Promise.resolve(mode);
    }
    if (detecting && !force) return detecting;
    const run = Promise.resolve().then(function () { return pp.getMode(); }).then(function (res) {
      mode = res && res.play ? "play" : "sideload";
      detected = true;
      if (mode === "play" && playBoundPlugin !== pp && typeof pp.addListener === "function") {
        playBoundPlugin = pp;
        try {
          pp.addListener("updateStatus", function (ev) {
            if (!ev) return;
            if (ev.status === "downloaded") {
              remoteBuild = Number(ev.versionCode) || remoteBuild;
              lastError = "";
              setState("ready");
              toast("Update downloaded. Tap Restart & Update to finish.", 4200);
            } else if (ev.status === "failed") {
              lastError = ev.message || "update failed";
              if (state === "updating" || state === "ready") setState("update");
            }
          });
        } catch (e) {}
      }
      render();
      return mode;
    }).catch(function () {
      mode = isNative() ? "sideload" : "web";
      detected = true;
      render();
      return mode;
    });
    detecting = run;
    const clear = function () { if (detecting === run) detecting = null; };
    run.then(clear, clear);
    return run;
  }

  AppUpdate.detect = function () { return detectMode(true); };

  async function checkPlayRun() {
    try {
      if (global.navigator && global.navigator.onLine === false) throw new Error("offline");
      const pp = playPlugin();
      if (!pp) throw new Error("Play update plugin is not available");
      const data = await pp.check();
      lastCheckAt = Date.now();
      remoteBuild = Number(data && data.availableVersionCode) || remoteBuild || 0;
      if (data && data.downloaded) {
        setState("ready");
        return { status: "ready", remote: remoteBuild };
      }
      if (data && data.available) {
        setState("update");
        return { status: "update", remote: remoteBuild };
      }
      setState("current");
      return { status: "current", remote: remoteBuild };
    } catch (e) {
      setState("error");
      return { status: "error", error: String((e && e.message) || e) };
    }
  }

  async function checkGithubRun() {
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
  }

  function performCheck() {
    setState("checking");
    const run = mode === "play" ? checkPlayRun() : checkGithubRun();
    // Clear after the promise settles, so an early return (offline) never
    // leaves a stale promise behind and locks out later checks.
    checking = run;
    const clear = function () { if (checking === run) checking = null; };
    run.then(clear, clear);
    return run;
  }

  AppUpdate.check = function () {
    if (checking) return checking;
    if (playPlugin() && !detected) {
      const run = detectMode(true).then(function () { return performCheck(); });
      checking = run;
      const clear = function () { if (checking === run) checking = null; };
      run.then(clear, clear);
      return run;
    }
    return performCheck();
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
      if (mode !== "play" && state === "update" && lastError) AppUpdate.openInBrowser();
      else AppUpdate.openDownload();
    });
    if (checkBtn) checkBtn.addEventListener("click", function () { AppUpdate.check(); });
    if (installBtn) installBtn.addEventListener("click", function () { AppUpdate.openDownload(); });
    if (browserBtn) browserBtn.addEventListener("click", function () { AppUpdate.openInBrowser(); });
  }

  AppUpdate.init = function () {
    bind();
    render();
    detectMode(false).catch(function () {});
    if (!visBound && global.document && typeof global.document.addEventListener === "function") {
      visBound = true;
      global.document.addEventListener("visibilitychange", function () {
        if (global.document.hidden) return;
        // Play may finish a flexible update in the background, so refresh
        // the Play status each time the player comes back.
        if (mode === "play" && detected) AppUpdate.check();
        else AppUpdate.autoCheck();
      });
    }
    return AppUpdate;
  };
})(typeof window !== "undefined" ? window : this);
