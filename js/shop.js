/* ============================================================
   VIKING RAID — shop.js
   "Odin's Favor": a consumable Google Play purchase ($0.99) that
   gives 24 hours of x3 gold, XP and rune yields. Buying again
   adds 24 more hours. The end time is saved, so the boost keeps
   running offline; Google Play credits are restored on launch or
   with Restore Purchase. Weekly Challenge runs stay at x1 yields.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Shop = (global.Shop = {});
  const PRODUCT_ID = CONFIG.SHOP_YIELDS_X3_ID;
  const FALLBACK_PRICE = CONFIG.SHOP_YIELDS_X3_PRICE;
  const BOOST_MS = CONFIG.SHOP_YIELDS_X3_MS || (24 * 3600 * 1000);

  // idle | checking | available | buying | pending | error | unavailable
  let status = "idle";
  let price = FALLBACK_PRICE;
  let message = "";
  let productChecked = false;
  let busy = false;
  let busyTimer = null;
  let listenerBound = false;
  let visBound = false;
  let bound = false;
  let lastActive = null;

  function $(id) { return global.document ? global.document.getElementById(id) : null; }
  function toast(msg, ms) { if (global.UI && typeof UI.toast === "function") UI.toast(msg, ms || 3000); }
  function save() { if (global.State && typeof State.save === "function" && global.G && G.state) State.save(G.state); }
  function nowMs(now) { return now != null ? now : Date.now(); }

  function nativePlugin() {
    const cap = global.Capacitor;
    const native = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!native) return null;
    const plugin = cap.Plugins && cap.Plugins.PlayBilling;
    if (!plugin || typeof plugin.buy !== "function" || typeof plugin.restore !== "function") return null;
    return plugin;
  }

  Shop.productId = PRODUCT_ID;
  Shop.boostMs = BOOST_MS;
  Shop.nativeReady = function () { return !!nativePlugin(); };
  Shop.until = function () {
    return (global.G && G.state && G.state.purchases && Number(G.state.purchases.yieldsX3Until)) || 0;
  };
  Shop.active = function (now) { return Shop.until() > nowMs(now); };
  Shop.left = function (now) { return Math.max(0, Shop.until() - nowMs(now)); };
  Shop.priceLabel = function () { return price; };
  Shop.status = function () { return Shop.active() ? "active" : status; };
  Shop.message = function () { return message; };

  // "23h 12m" / "4m 05s" / "12s"
  function fmtLeft(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + "h " + (m < 10 ? "0" : "") + m + "m";
    if (m > 0) return m + "m " + (s < 10 ? "0" : "") + s + "s";
    return s + "s";
  }
  Shop.fmtLeft = fmtLeft;

  // Add one or more 24h blocks. Time stacks from the current end if still active.
  function addBoost(blocks, now) {
    const s = global.G && G.state;
    if (!s) return 0;
    if (!s.purchases || typeof s.purchases !== "object") s.purchases = { yieldsX3Until: 0 };
    const t = nowMs(now);
    const n = Math.max(1, Math.floor(Number(blocks) || 1));
    const cur = Number(s.purchases.yieldsX3Until) || 0;
    const until = Math.max(t, cur) + n * BOOST_MS;
    s.purchases.yieldsX3Until = until;
    save();
    return until;
  }
  Shop.addBoost = addBoost;

  function statusText() {
    const plugin = nativePlugin();
    if (Shop.active()) {
      const inCh = !!(global.G && G.challengeActive);
      return "Active — gold, XP and runes are ×3 for " + fmtLeft(Shop.left()) + " more." +
        (inCh ? " Weekly Challenge runs stay ×1." : "");
    }
    if (!plugin) return "The 24-hour ×3 blessing is sold inside the Google Play app. This build cannot take payments.";
    if (status === "checking") return "Checking Google Play…";
    if (status === "buying") return "Opening Google Play…";
    if (status === "pending") return "Payment pending — Google will confirm it soon. The 24 hours start when it does.";
    if (status === "error") return "Google Play could not complete this" + (message ? ": " + message : ".");
    return "24 hours of ×3 gold, XP and runes for " + price + ". One-time purchase; buy again while active to add 24 more hours.";
  }

  // --- Render the shrine page and the HUD badge --------------------
  Shop.render = function () {
    lastActive = Shop.active();
    if (!global.document) return;
    const plugin = nativePlugin();
    const active = lastActive;
    const buyBtn = $("shopBuy");
    const statusEl = $("shopStatus");
    const restoreBtn = $("shopRestore");
    const badge = $("yieldBoostBadge");
    const btn = $("shopBtn");
    const hero = $("shrineHero");
    const statusCard = $("shrineStatusCard");
    const stateBadge = $("shrineBadge");
    const timeEl = $("shrineLeft");
    if (badge) badge.hidden = !active;
    if (btn) {
      btn.classList.toggle("owned", active);
      btn.setAttribute("aria-label", active ? "Odin's Shrine — Odin's Favor ×3 active" : "Odin's Shrine — Odin's Favor ×3 yields");
    }
    if (hero) hero.classList.toggle("active", active);
    if (statusCard) statusCard.classList.toggle("active", active);
    if (stateBadge) {
      stateBadge.textContent = active ? "Blessing active" : "Shrine ready";
      stateBadge.classList.toggle("on", active);
    }
    if (timeEl) timeEl.textContent = active ? fmtLeft(Shop.left()) + " left" : "24 hours per offering";
    if (buyBtn) {
      if (!plugin) {
        buyBtn.textContent = "Only on Google Play";
        buyBtn.disabled = true;
      } else if (busy || status === "buying") {
        buyBtn.textContent = "Opening Google Play…";
        buyBtn.disabled = true;
      } else if (status === "pending") {
        buyBtn.textContent = "Payment pending…";
        buyBtn.disabled = true;
      } else if (status === "checking" && !active) {
        buyBtn.textContent = "Checking Google Play…";
        buyBtn.disabled = true;
      } else if (active) {
        buyBtn.textContent = "Add another 24h — " + price;
        buyBtn.disabled = false;
      } else {
        buyBtn.textContent = "Start 24h ×3 Blessing — " + price;
        buyBtn.disabled = false;
      }
    }
    if (restoreBtn) restoreBtn.style.display = plugin ? "" : "none";
    if (statusEl) {
      statusEl.textContent = statusText();
      statusEl.classList.toggle("ok", active);
    }
  };

  function render() { Shop.render(); }

  // Once a second: expire the badge and tick the countdown while the sheet is open.
  Shop.tick = function () {
    if (!global.document) return;
    const modal = $("modalShop");
    const open = !!(modal && modal.classList.contains("show"));
    if (Shop.active() !== lastActive || open) Shop.render();
  };

  // --- Handle a purchaseUpdate event from the native plugin --------
  function onUpdate(ev) {
    if (!ev || !ev.status) return;
    if (ev.productId && ev.productId !== PRODUCT_ID) return;
    busy = false;
    if (busyTimer) { clearTimeout(busyTimer); busyTimer = null; }
    if (ev.status === "purchased") {
      const wasActive = Shop.active();
      const until = addBoost(1);
      status = "available";
      message = "";
      if (global.SFX && SFX.prestige) SFX.prestige();
      if (wasActive) toast("⚡ Odin's Favor extended — " + fmtLeft(Shop.left()) + " of ×3 yields left.", 3600);
      else toast("⚡ Odin's Favor active — gold, XP and runes are ×3 for 24 hours!", 3800);
      render();
    } else if (ev.status === "pending") {
      status = "pending";
      message = "";
      render();
      toast("Payment pending — your 24 hours of ×3 start when Google confirms it.", 3600);
    } else if (ev.status === "cancelled") {
      status = Shop.active() ? "available" : "available";
      message = "";
      render();
    } else if (ev.status === "owned") {
      // Bought earlier or on another device: ask Google Play for unclaimed time.
      Shop.sync({ loud: false });
    } else if (ev.status === "error") {
      status = Shop.active() ? "available" : "error";
      message = ev.message || "google play returned an error";
      render();
      toast("Purchase failed: " + message, 3600);
    }
  }
  Shop.handleUpdate = onUpdate;

  // --- Ask Google Play for unclaimed purchases ---------------------
  // Unconsumed purchases come back as "credits": each credit adds 24h.
  // A failed check keeps the current boost running (offline play works).
  Shop.sync = function (opts) {
    const plugin = nativePlugin();
    if (!plugin) {
      status = "unavailable";
      render();
      return Promise.resolve({ ok: false, credits: 0, active: false, reason: "not-native" });
    }
    return Promise.resolve(plugin.restore({ productId: PRODUCT_ID })).then(function (res) {
      res = res || {};
      if (!res.ok) {
        message = res.message || "could not reach Google Play";
        if (!Shop.active()) status = "error";
        render();
        if (opts && opts.loud) toast("Could not check purchases: " + message, 3400);
        return { ok: false, credits: 0, active: Shop.active(), message: message };
      }
      const creditsList = Array.isArray(res.credits) ? res.credits : [];
      const pendingList = Array.isArray(res.pending) ? res.pending : [];
      let credits = 0;
      creditsList.forEach(function (id) { if (id === PRODUCT_ID) credits++; });
      if (credits > 0) {
        const wasActive = Shop.active();
        addBoost(credits);
        status = "available";
        message = "";
        if (global.SFX && SFX.prestige) SFX.prestige();
        toast(wasActive
          ? "⚡ Odin's Favor extended — " + fmtLeft(Shop.left()) + " of ×3 yields left."
          : "⚡ Purchase restored — ×3 yields for 24 hours!", 3600);
        render();
        return { ok: true, credits: credits, active: true, extended: wasActive };
      }
      if (pendingList.indexOf(PRODUCT_ID) >= 0) {
        status = "pending";
        message = "";
        render();
        if (opts && opts.loud) toast("Payment pending — Google will confirm it soon.", 3400);
        return { ok: true, credits: 0, pending: true, active: Shop.active() };
      }
      if (!Shop.active()) status = "available";
      message = "";
      render();
      if (opts && opts.loud) {
        if (Shop.active()) toast("No new purchase found. Your boost has " + fmtLeft(Shop.left()) + " left.", 3200);
        else toast("No purchase found for this Google account.", 3200);
      }
      return { ok: true, credits: 0, active: Shop.active() };
    }).catch(function (e) {
      message = String((e && e.message) || e || "unknown error");
      if (!Shop.active()) status = "error";
      render();
      if (opts && opts.loud) toast("Could not check purchases: " + message, 3400);
      return { ok: false, credits: 0, active: Shop.active(), message: message };
    });
  };

  // --- Fetch the local price and availability from Google Play -----
  Shop.refreshProduct = function () {
    const plugin = nativePlugin();
    if (!plugin || typeof plugin.getProduct !== "function") {
      status = "unavailable";
      render();
      return Promise.resolve(null);
    }
    if (!Shop.active()) status = "checking";
    render();
    return Promise.resolve(plugin.getProduct({ productId: PRODUCT_ID })).then(function (res) {
      productChecked = true;
      res = res || {};
      if (res.ok) {
        if (res.price) price = String(res.price);
        status = "available";
        message = "";
      } else if (!Shop.active()) {
        status = "error";
        message = res.message || "the item is not available";
      }
      render();
      return res;
    }).catch(function (e) {
      productChecked = true;
      if (!Shop.active()) {
        status = "error";
        message = String((e && e.message) || e || "unknown error");
      }
      render();
      return { ok: false, message: message };
    });
  };

  // --- Open the Google Play purchase sheet -------------------------
  Shop.buy = function () {
    const plugin = nativePlugin();
    if (!plugin) {
      status = "unavailable";
      render();
      toast("The 24-hour ×3 Yields boost is sold inside the Google Play app.", 3200);
      return Promise.resolve({ ok: false, reason: "not-native" });
    }
    if (busy) return Promise.resolve({ ok: false, reason: "busy" });
    busy = true;
    status = "buying";
    message = "";
    render();
    if (busyTimer) clearTimeout(busyTimer);
    // Safety net: if Google Play never answers, let the player try again.
    busyTimer = setTimeout(function () {
      busy = false; busyTimer = null;
      if (status === "buying") { status = "error"; message = "Google Play did not answer"; Shop.render(); }
    }, 120000);
    return Promise.resolve(plugin.buy({ productId: PRODUCT_ID })).then(function (res) {
      res = res || {};
      if (!res.ok) {
        busy = false;
        if (busyTimer) { clearTimeout(busyTimer); busyTimer = null; }
        status = "error";
        message = res.message || "could not start the purchase";
        render();
        toast("Purchase could not start: " + message, 3400);
        return { ok: false, message: message };
      }
      // The native plugin sends purchaseUpdate once Google Play finishes and consumes it.
      return { ok: true, started: true };
    }).catch(function (e) {
      busy = false;
      if (busyTimer) { clearTimeout(busyTimer); busyTimer = null; }
      status = "error";
      message = String((e && e.message) || e || "unknown error");
      render();
      toast("Purchase could not start: " + message, 3400);
      return { ok: false, message: message };
    });
  };

  Shop.restore = function () {
    if (!nativePlugin()) {
      toast("Restore works inside the Google Play app.", 2800);
      return Promise.resolve({ ok: false, reason: "not-native" });
    }
    if (!Shop.active()) status = "checking";
    render();
    return Shop.sync({ loud: true });
  };

  Shop.open = function () {
    if (nativePlugin() && !productChecked) Shop.refreshProduct();
    render();
  };

  Shop.init = function () {
    const plugin = nativePlugin();
    if (plugin && !listenerBound && typeof plugin.addListener === "function") {
      listenerBound = true;
      try {
        const ret = plugin.addListener("purchaseUpdate", function (ev) { onUpdate(ev); });
        if (ret && typeof ret.catch === "function") ret.catch(function () {});
      } catch (e) {}
    }
    if (!bound && global.document && typeof global.document.addEventListener === "function") {
      bound = true;
      const btn = $("shopBtn");
      if (btn) btn.addEventListener("click", function () {
        if (global.UI && UI.openModal) UI.openModal("modalShop");
        const modal = $("modalShop");
        const scroller = modal ? modal.querySelector(".shrine-scroll") : null;
        if (scroller) scroller.scrollTop = 0;
        Shop.open();
      });
      const closeBtn = $("shopClose");
      if (closeBtn) closeBtn.addEventListener("click", function () { if (global.UI && UI.closeModal) UI.closeModal("modalShop"); });
      const buyBtn = $("shopBuy");
      if (buyBtn) buyBtn.addEventListener("click", function () { Shop.buy(); });
      const restoreBtn = $("shopRestore");
      if (restoreBtn) restoreBtn.addEventListener("click", function () { Shop.restore(); });
      if (!visBound) {
        visBound = true;
        global.document.addEventListener("visibilitychange", function () {
          if (!global.document.hidden && nativePlugin()) {
            Shop.sync({ loud: false }).then(function () {
              if (!productChecked) Shop.refreshProduct();
            });
          }
        });
      }
    }
    if (!plugin) {
      status = "unavailable";
      render();
    } else if (!Shop.active()) {
      status = "checking";
      render();
    }
    return Shop;
  };

  // Check Google Play quietly at boot (restores unclaimed time on a new device).
  Shop.autoSync = function () {
    if (!nativePlugin()) return Promise.resolve(null);
    return Shop.sync({ loud: false }).then(function () { return Shop.refreshProduct(); });
  };
})(typeof window !== "undefined" ? window : this);
