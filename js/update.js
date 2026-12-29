/* ============================================================
   VIKING RAID — update.js
   Detects service-worker updates and shows a persistent
   "New version ready — Reload" notice. Reload waits for the
   new worker to take control, then saves state and reloads.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Update = (global.Update = {});
  let notice = null;
  let button = null;
  let buttonBound = false;
  let visibilityBound = false;
  let watchedSw = null;
  let watchedWorkers = typeof WeakSet === "function" ? new WeakSet() : null;
  let registration = null;
  let pendingWorker = null;
  let updateReady = false;
  let activated = false;
  let reloading = false;
  let reloaded = false;
  let reloadTimer = null;
  let bootAt = 0;
  let hadController = false;
  let autoReloaded = false;

  function $(id) { return global.document ? global.document.getElementById(id) : null; }

  function bind() {
    if (!notice) notice = $("updateNotice");
    if (!button) button = $("updateReload");
    if (button && !buttonBound) {
      button.addEventListener("click", function () { Update.reload(); });
      buttonBound = true;
    }
  }

  function swContainer() {
    try {
      return (global.navigator && global.navigator.serviceWorker) || null;
    } catch (e) { return null; }
  }

  function hasController() {
    const sw = swContainer();
    return !!(sw && sw.controller);
  }

  function showNotice() {
    bind();
    updateReady = true;
    if (notice) notice.hidden = false;
    if (button) { button.disabled = false; button.textContent = "Reload"; }
  }

  function saveState() {
    try {
      if (global.State && typeof global.State.save === "function" && global.G && global.G.state) {
        global.State.save(global.G.state);
      }
    } catch (e) {}
  }

  // Overridable page reload hook (tests replace this).
  Update._reload = function () {
    if (global.location && typeof global.location.reload === "function") global.location.reload();
  };

  function doReload() {
    if (reloaded) return;
    reloaded = true;
    if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; }
    Update._reload();
  }

  function markActivated() {
    if (!updateReady || activated) return;
    activated = true;
    if (reloading) doReload();
  }

  function checkWorker(worker) {
    if (!worker) return;
    if (worker.state === "installed") {
      if (hasController()) showNotice();
    } else if (worker.state === "activated") {
      if (updateReady) markActivated();
    }
  }

  function watchWorker(worker) {
    pendingWorker = worker;
    if (!worker || typeof worker.addEventListener !== "function") return;
    if (watchedWorkers) {
      if (watchedWorkers.has(worker)) return;
      watchedWorkers.add(worker);
    }
    worker.addEventListener("statechange", function () { checkWorker(worker); });
    checkWorker(worker);
  }

  function track(reg) {
    registration = reg;
    if (!reg) return;
    if (reg.waiting && hasController()) {
      pendingWorker = reg.waiting;
      showNotice();
    }
    if (typeof reg.addEventListener === "function") {
      reg.addEventListener("updatefound", function () {
        watchWorker(reg.installing || reg.waiting);
      });
    }
    watchWorker(reg.installing);
  }

  function isUpdateActive() {
    if (activated) return true;
    if (pendingWorker && pendingWorker.state === "activated") return true;
    return !!(registration && pendingWorker && registration.active === pendingWorker);
  }

  Update.check = function () {
    if (!registration || typeof registration.update !== "function") return;
    try {
      const p = registration.update();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (e) {}
  };

  function bindVisibility() {
    if (visibilityBound || !global.document || typeof global.document.addEventListener !== "function") return;
    global.document.addEventListener("visibilitychange", function () {
      if (!global.document.hidden) Update.check();
    });
    visibilityBound = true;
  }

  Update.init = function (reg) {
    bind();
    bindVisibility();
    updateReady = false;
    activated = false;
    reloading = false;
    reloaded = false;
    pendingWorker = null;
    registration = null;
    bootAt = Date.now();
    hadController = hasController();
    autoReloaded = false;
    if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; }
    if (notice) notice.hidden = true;
    if (button) { button.disabled = false; button.textContent = "Reload"; }
    if (watchedWorkers) watchedWorkers = new WeakSet();

    const sw = swContainer();
    if (sw && typeof sw.addEventListener === "function" && watchedSw !== sw) {
      sw.addEventListener("controllerchange", function () {
        // A new APK can start under the previous cached files. If a fresh
        // worker takes over right after boot, reload once so the player sees
        // the new files at once (no stale title screen).
        const freshBoot = !reloading && hadController && !autoReloaded && (Date.now() - bootAt) < 8000;
        markActivated();
        if (freshBoot) {
          autoReloaded = true;
          saveState();
          Update._reload();
        }
      });
      watchedSw = sw;
    }
    if (reg) {
      track(reg);
      return reg;
    }
    if (!sw || typeof sw.register !== "function") return null;
    const p = sw.register("sw.js");
    if (p && typeof p.then === "function") {
      p.then(function (r) { track(r); }).catch(function () {});
    }
    return p || null;
  };

  Update.reload = function () {
    if (reloading) return;
    reloading = true;
    bind();
    if (button) { button.disabled = true; button.textContent = "Reloading…"; }
    saveState();
    if (activated) { doReload(); return; }
    // Wait for the new worker to take control. If it never does, let the
    // player try again instead of reloading into a mixed old/new cache.
    reloadTimer = setTimeout(function () {
      reloadTimer = null;
      if (!reloading) return;
      if (isUpdateActive()) { doReload(); return; }
      reloading = false;
      if (button) { button.disabled = false; button.textContent = "Reload"; }
    }, 4000);
  };
})(typeof window !== "undefined" ? window : this);
