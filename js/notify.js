/* ============================================================
   VIKING RAID — notify.js
   Local device reminders: daily quests, Rune Storms, offline loot.
   Uses Capacitor Local Notifications on Android (scheduled for the
   next 14 days of dailies and 8 weeks of storms, so reminders keep
   firing while the app is closed) and the browser Notification API
   on the web (which only fires while the page is open; timers are
   rebuilt on every app open). No server or push service.
   New Era Studios LLC
   ============================================================ */
(function (global) {
  "use strict";

  const Notify = (global.Notify = {});
  const ID_OFFLINE = 1003;
  const DAILY_BASE = 1100;
  const DAILY_COUNT = 14;
  const STORM_BASE = 1200;
  const STORM_COUNT = 8; // native scheduling only (web timers cap at ~24 days)
  const WEB_STORM_COUNT = 3;
  const WEEKLY_BASE = 1300;
  const WEEKLY_COUNT = 8;
  const WEB_WEEKLY_COUNT = 3;
  let webTimers = {};

  function plugin() {
    try {
      return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
    } catch (e) { return null; }
  }
  function isNative() {
    if (!plugin()) return false;
    try {
      if (global.Capacitor && typeof global.Capacitor.isNativePlatform === "function") return global.Capacitor.isNativePlatform();
      return true;
    } catch (e) { return false; }
  }
  function webNotifications() {
    return typeof global.Notification === "function";
  }

  function dailyIds() {
    const ids = [];
    for (let i = 0; i < DAILY_COUNT; i++) ids.push(DAILY_BASE + i);
    return ids;
  }
  function stormIds() {
    const ids = [];
    for (let i = 0; i < STORM_COUNT; i++) ids.push(STORM_BASE + i);
    return ids;
  }
  function weeklyIds() {
    const ids = [];
    for (let i = 0; i < WEEKLY_COUNT; i++) ids.push(WEEKLY_BASE + i);
    return ids;
  }
  function reminderIds() { return dailyIds().concat(stormIds(), weeklyIds()); }
  function allIds() { return [ID_OFFLINE].concat(reminderIds()); }

  Notify.supported = function () { return isNative() || webNotifications(); };

  Notify.permission = async function () {
    if (isNative()) {
      try {
        const r = await plugin().checkPermissions();
        return r.display === "granted";
      } catch (e) { return false; }
    }
    if (webNotifications()) return global.Notification.permission === "granted";
    return false;
  };

  Notify.enable = async function () {
    if (isNative()) {
      try {
        const r = await plugin().requestPermissions();
        if (r.display === "granted") {
          await ensureAndroidChannel();
          return true;
        }
        return false;
      } catch (e) { return false; }
    }
    if (webNotifications()) {
      try {
        const p = await global.Notification.requestPermission();
        return p === "granted";
      } catch (e) { return false; }
    }
    return false;
  };

  async function ensureAndroidChannel() {
    if (!isNative() || !plugin().createChannel) return;
    try {
      await plugin().createChannel({
        id: "vikingraid_reminders",
        name: "Viking Raid reminders",
        description: "Daily quests, Rune Storms, and loot ready.",
        importance: 3,
        visibility: 1,
      });
    } catch (e) {}
  }

  // Next UTC midnight + offset minutes, as a Date object.
  function nextUtcDaily(now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    const target = Date.UTC(
      d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1,
      CONFIG.NOTIFY_DAILY_HOUR_UTC, CONFIG.NOTIFY_DAILY_MIN_UTC, 0, 0
    );
    return new Date(target);
  }

  // Next Friday 00:05 UTC (storm start). If this Friday's reminder already
  // passed, target next week's Friday.
  function nextStormStart(now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    const day = d.getUTCDay(); // 0 Sun .. 5 Fri
    const addDays = (5 - day + 7) % 7;
    let target = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + addDays, 0, 5, 0, 0);
    if (target <= t) target += 7 * 86400000;
    return new Date(target);
  }
  // Next Sunday 00:05 UTC: about 24 hours before the Weekly Challenge ends on Monday 00:00 UTC.
  function nextWeeklyReminder(now) {
    const t = now != null ? now : Date.now();
    const d = new Date(t);
    const addDays = (7 - d.getUTCDay()) % 7;
    let target = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + addDays, 0, 5, 0, 0);
    if (target <= t) target += 7 * 86400000;
    return new Date(target);
  }
  Notify._nextUtcDaily = nextUtcDaily;
  Notify._nextStormStart = nextStormStart;
  Notify._nextWeeklyReminder = nextWeeklyReminder;

  // Pure schedule plan, exported for tests and diagnostics.
  Notify._plan = function (now) {
    const t = now != null ? now : Date.now();
    const items = [];
    const firstDaily = nextUtcDaily(t);
    for (let i = 0; i < DAILY_COUNT; i++) {
      items.push({
        id: DAILY_BASE + i,
        kind: "daily",
        title: "Viking Raid — Daily Sagas",
        body: "New daily quests are ready. Plunder and claim your rewards!",
        at: new Date(firstDaily.getTime() + i * 86400000),
      });
    }
    const firstStorm = nextStormStart(t);
    for (let i = 0; i < STORM_COUNT; i++) {
      items.push({
        id: STORM_BASE + i,
        kind: "storm",
        title: "Viking Raid — Rune Storm",
        body: "A Rune Storm is rolling in. Raid this weekend for bonus plunder!",
        at: new Date(firstStorm.getTime() + i * 7 * 86400000),
      });
    }
    const firstWeekly = nextWeeklyReminder(t);
    for (let i = 0; i < WEEKLY_COUNT; i++) {
      items.push({
        id: WEEKLY_BASE + i,
        kind: "weekly",
        title: "Viking Raid — Weekly Saga",
        body: "24 hours left in this week's Saga Challenge. Make your run count!",
        at: new Date(firstWeekly.getTime() + i * 7 * 86400000),
      });
    }
    return items;
  };

  Notify._offlineAt = function (now) {
    const t = now != null ? now : Date.now();
    return new Date(t + CONFIG.NOTIFY_OFFLINE_READY_MIN * 60000);
  };

  async function cancelIds(ids) {
    if (isNative()) {
      try { await plugin().cancel({ notifications: ids.map(function (id) { return { id: id }; }) }); } catch (e) {}
      return;
    }
    if (webNotifications()) {
      ids.forEach(function (id) {
        if (webTimers[id]) { clearTimeout(webTimers[id]); delete webTimers[id]; }
      });
    }
  }

  function scheduleWebItem(item, delay) {
    if (delay > 2147480000) return; // browser timer limit (~24 days)
    if (!webNotifications() || global.Notification.permission !== "granted") return;
    if (webTimers[item.id]) clearTimeout(webTimers[item.id]);
    webTimers[item.id] = setTimeout(function () {
      try {
        const n = new global.Notification(item.title, { body: item.body, tag: "vr-" + item.id, icon: "assets/icon-192.png" });
        if (n && n.onclick) n.onclick = function () { try { global.focus(); n.close(); } catch (e) {} };
      } catch (e) {}
    }, delay);
  }

  async function scheduleItems(items) {
    const now = Date.now();
    if (isNative()) {
      const notifications = items.map(function (item) {
        return {
          id: item.id,
          title: item.title,
          body: item.body,
          schedule: { at: item.at, allowWhileIdle: true },
          channelId: "vikingraid_reminders",
        };
      });
      if (notifications.length) {
        try { await plugin().schedule({ notifications: notifications }); } catch (e) {}
      }
      return;
    }
    items.forEach(function (item) {
      scheduleWebItem(item, Math.max(1000, item.at.getTime() - now));
    });
  }

  // Schedule (or cancel) all reminders from the current settings.
  Notify.sync = async function (state) {
    if (!state || !state.settings) return;
    if (!state.settings.notifications) {
      await cancelIds(allIds());
      return;
    }
    const ok = await Notify.permission();
    if (!ok) return;
    await ensureAndroidChannel();
    await cancelIds(reminderIds());
    const plan = Notify._plan(Date.now());
    // On web, only keep the next few storms that fit in browser timer limits.
    const items = isNative() ? plan : plan.filter(function (it) {
      if (it.kind === "daily") return true;
      if (it.kind === "storm") return (it.id - STORM_BASE) < WEB_STORM_COUNT;
      if (it.kind === "weekly") return (it.id - WEEKLY_BASE) < WEB_WEEKLY_COUNT;
      return false;
    });
    await scheduleItems(items);
    // The offline reminder is scheduled only when the app goes to background.
    await cancelIds([ID_OFFLINE]);
  };

  // Called when the app goes to the background: remind after 2h away.
  Notify.scheduleOffline = async function (state) {
    if (!state || !state.settings || !state.settings.notifications) return;
    if (state.meta && state.meta.challengeWeek) return;
    if (!(await Notify.permission())) return;
    await ensureAndroidChannel();
    await cancelIds([ID_OFFLINE]);
    await scheduleItems([{
      id: ID_OFFLINE,
      kind: "offline",
      title: "Viking Raid — Loot ready",
      body: "Your warband has been raiding. Return for your Away Report!",
      at: Notify._offlineAt(Date.now()),
    }]);
  };

  Notify.cancelOffline = async function () {
    await cancelIds([ID_OFFLINE]);
  };
})(typeof window !== "undefined" ? window : this);
