/* ============================================================
   VIKING RAID — service worker (offline app shell)
   New Era Studios LLC
   ============================================================ */
const CACHE = "viking-raid-v45";
const SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.webmanifest",
  "./js/config.js",
  "./js/roster.js",
  "./js/data.js",
  "./js/state.js",
  "./js/systems.js",
  "./js/render.js",
  "./js/audio.js",
  "./js/notify.js",
  "./js/cloud.js",
  "./js/ui.js",
  "./js/back.js",
  "./js/update.js",
  "./js/build-info.js",
  "./js/app-update.js",
  "./js/shop.js",
  "./js/ads.js",
  "./js/leaderboard.js",
  "./js/main.js",
  "./assets/logo.webp",
  "./assets/hero_chieftain.webp",
  "./assets/scene_village.webp",
  "./assets/scene_forest.webp",
  "./assets/scene_fortress.webp",
  "./assets/scene_frozen_shore.webp",
  "./assets/scene_fjords.webp",
  "./assets/scene_marches.webp",
  "./assets/scene_cliffs.webp",
  "./assets/scene_bosslair.webp",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icons/ab_berserk.webp",
  "./assets/icons/ab_shield.webp",
  "./assets/icons/ab_horn.webp",
  "./assets/icons/ab_valkyrie.webp",
  "./assets/icons/ab_ragnarok.webp",
  "./assets/icons/unit_berserker.webp",
  "./assets/icons/unit_archer.webp",
  "./assets/icons/unit_shieldmaiden.webp",
  "./assets/icons/route_calm.webp",
  "./assets/icons/route_storm.webp",
  "./assets/icons/route_cursed.webp",
  "./assets/map_chart.webp",
  "./assets/icons/tab_raid.webp",
  "./assets/icons/tab_forge.webp",
  "./assets/icons/tab_hero.webp",
  "./assets/icons/tab_loot.webp",
  "./assets/icons/tab_saga.webp",
  "./assets/icons/ui_map.webp",
  "./assets/icons/ui_path.webp",
  "./assets/icons/ui_scroll.webp",
  "./assets/icons/ui_gear.webp",
  "./assets/icons/ui_coin.webp",
  "./assets/icons/ui_gem.webp",
  "./assets/icons/ui_sword.webp",
  "./assets/icons/ui_axe.webp",
  "./assets/icons/ui_anchor.webp",
  "./assets/fonts/PixelifySans.ttf",
  "./assets/fonts/Silkscreen-Regular.ttf",
  "./assets/fonts/Silkscreen-Bold.ttf",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  // Leave other origins (for example the GitHub update check) to the browser.
  let sameOrigin = true;
  try { sameOrigin = new URL(req.url).origin === self.location.origin; } catch (err) {}
  if (!sameOrigin) return;
  // Network-first for the page and app code (HTML, CSS, JS, manifest) so an
  // update shows at once; cache fallback when offline.
  let pathname = "";
  try { pathname = new URL(req.url).pathname; } catch (err) {}
  const isCode = req.mode === "navigate" || /\.(html|css|js|webmanifest)$/i.test(pathname);
  if (isCode) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : r)))
    );
    return;
  }
  // Cache-first for images, fonts and other static assets.
  e.respondWith(
    caches.match(req).then((cached) => {
      return (
        cached ||
        fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        }).catch(() => cached)
      );
    })
  );
});
