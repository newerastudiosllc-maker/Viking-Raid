# ⚔️ Viking Raid

> **Plunder. Level. Set sail for new lands.**
> An epic incremental raiding RPG — built mobile-first, packaged for the **Google Play Store**.
> © **New Era Studios LLC**

Viking Raid is a deep, systems-driven tap/idle RPG. You command a longship and warband,
raid procedurally generated coastal villages, defeat regional bosses, level your Chieftain,
invest in a permanent upgrade tree, and ultimately **prestige** by sailing to new lands for
ever-greater power. The world scales endlessly — there is always a harder shore.

---

## ✨ Features

| You asked for | How Viking Raid delivers |
|---|---|
| **Loops** | A tight core loop (raid → loot → upgrade → harder raid) layered over a long-loop prestige ("Saga") system and an offline/idle loop. |
| **Systematic** | Every number derives from `config.js` formulas. Stats, upgrades, abilities, and Saga bonuses compose multiplicatively. Save/export/import are deterministic. |
| **Leveling** | Chieftain XP/levels grant allocatable stat points (Strength, Leadership, Vitality, Fortune) plus ability unlocks. |
| **Difficulty scaling** | Region HP grows ~2.6× per tier from a higher base HP, with a shorter first shore and tougher bosses; enemy defense scales to create real "walls" that demand upgrades. Endless procedural regions. |
| **Visually appealing** | Canvas-rendered animated scenes, HP rings, damage floaters, particle bursts, screen shake, ability auras, procedural SFX, and AI-generated Norse art. |

---

## 🧩 Progression depth (the advanced systems)

- **🎒 Loot & rarity** — Villages and Boss Lairs drop equippable gear across **6 rarity tiers** (Common → Mythic), each with 1–4 rolled affixes (tap dmg, crew dmg, ship HP, crit, crit dmg, gold, regen, flat power). Fortune acts as **Magic Find**, shifting drops toward higher rarities. Four slots: Weapon, Helm, Armor, Relic.
- **🔮 Rune-crafting / Enchanting** — Salvage unwanted items into **Runes** (also dropped by bosses), then spend Runes + gold to **Enchant** any item, raising its level and scaling every affix. A second resource economy layered on top of gold.
- **📜 Daily Saga Quests** — Three rotating daily objectives (raid, defeat bosses, strike, plunder, forge, enchant) with progress tracking, a **streak** system, and rewards in runes, gold, and Saga shards. Resets at UTC midnight. A 📜 button in the HUD shows a badge when a quest is claimable. If a streak breaks, you can repair it **once per UTC week** from the Daily Quests window; the offer stays open through that week until used.

Every equipment bonus feeds directly back into the derived-stat formulas, so the gear you find and forge changes your real combat numbers.

---

## 🛡️ Safety, comfort & tools

- **Rolling save backup** — the last valid local save is kept as a backup. If the main save is damaged or fails to read, the game recovers the backup and tells you. A gentle reminder suggests exporting a backup now and then.
- **☁ Optional cloud save** — link a 16-character sync code across two devices (Firebase anonymous auth + Firestore, no account or email). Nothing loads until you link a code. After linking, the game checks for a newer cloud save at boot, and auto-upload pauses while a newer cloud copy is waiting. Erase All Progress disconnects the local link; the cloud copy stays. Full setup is below.
- **🔔 Local reminders** — optional reminders for daily quest resets, the Friday Rune Storm, and the Away Report after 2 hours away. Uses Capacitor Local Notifications on Android and the browser Notification API on web. No server or push service. On Android, schedules repeat even while the app is closed (14 days of daily reminders and 8 weeks of storm reminders are laid out each time the app opens, and refreshed on each open). On the web, reminders fire only while the page or installed app stays open, and are rebuilt on each open.
- **Accessibility & comfort** — **Reduce Motion** turns off screen shake, burst particles, flashes, and ambient CSS animation; **Battery Saver** caps visual rendering at 30fps (on any screen refresh rate), lowers pixel density, and thins weather; **Haptics** can be turned off; every rarity has a distinct glyph (● ◆ ▲ ★ ✦ ✹) so rarity never depends on color alone.
- **Next goal guide** — a small card on the raid screen points to the closest ability, unit, or Set Sail unlock, region boss, or upgrade. Its button jumps straight to the right tab or opens the Saga Chart.
- **Returning-player catch-up** — a break of 24h or more grants a 30-minute **Welcome-back boost** (+50% gold and XP from raids); its timer starts when you begin play. **Mimir's Vigil** (Valhalla boon) adds +8h to the offline progress cap per rank, up to 32h, and raises offline rewards in step. A broken daily streak can be repaired once per UTC week in the Daily Quests window; the offer stays open through that week until used, and the repair restores the streak you had before the break.
- **Android Back button** — Back closes the onboarding coach, the top open window (Settings, Saga Chart, Daily Quests, and other modals), or a non-Raid tab. On the Raid screen, Back asks before leaving the app, then saves your progress. Uses `@capacitor/app` on Android.
- **New version ready notice** — the game checks for a new offline cache at launch and whenever the app returns to the foreground. When one finishes installing, a "New version ready — Reload" bar stays in the HUD until you reload. Reload saves your progress, waits for the new service worker to take control, then reloads once. First installs show no notice. This notice is for the web/PWA build; native Android updates come from the Play Store.
- **Loot lock & comparison** — lock items so bulk salvage and auto-salvage skip them. Selecting an item shows the real change to Tap Damage, Crew DPS, Longship HP, Crit, Gold, Regen, and Damage Reduction before you equip it.
- **⚔ Weekly Saga Challenge** — a fresh deterministic run each UTC week with the same starting gold and seeded world for everyone. No offline progress and no prestige: the score is how deep you raid. Best runs are kept per week and produce a shareable code such as `VRWC-261221-R4-V7-L18`.
- **Optimized art** — runtime scenes, portraits, logo, map, and icons ship as WebP (~1.6 MB total instead of ~27 MB of PNG). The PNG sources were removed; `scripts/screenshot.js` now reads the WebP files.
- **Automated balance bot** — `npm run balance` simulates an active player through 12 regions: upgrades and units, abilities and Ragnarök, enchanting, prestige into Saga, and ascension into Valhalla for boons. It flags stalls, retreat-heavy walls, and trivial early regions. CI runs it with `--strict` so a stall, wall, or easy early region fails the build.

---

## 🎬 Game feel & polish (the AAA pass)

- **Combo system** — rapid taps build a combo meter (up to **3× tap damage**) with an escalating heat display and milestone bursts; rewards active play over pure idle.
- **Juice** — hit-stop on crits/boss kills, screen shake, coin-and-shard bursts on plunder, a cracking emblem as a target weakens, a dramatic **boss-intro banner**, region-transition wipes, and a golden **level-up shockwave**.
- **Living world** — each region has its own **weather** (drifting snow, rain, glowing embers, mist, lightning-split storms) rendered as canvas particles.
- **Onboarding** — a 6-step first-time coach that teaches raiding, the Forge, Hero stats, loot, and prestige.
- **Achievements** — 14 meta milestones (First Blood, Giantslayer, Mythic Fortune, Living Legend…) with rune/shard/gold rewards and a 🏆 gallery.
- **Quality of life** — **auto-equip best**, **bulk salvage** below a rarity, **auto-equip new drops**, and one-tap **stat presets** (Tap / Crew / Tank / Balanced).
- **Generative ambient music** — a procedural Norse drone with bell motifs (WebAudio, no files), plus combo-escalation SFX.

---

## ⚔️ Combat depth (the gameplay upgrade)

- **Village modifiers** — every fight can roll an affix that changes the encounter: **Wealthy/Golden** (bonus gold), **Stalwart** (fortified HP), **Frenzy/Bloodthirsty/Raging** (deadlier defenses), **Swift**, **Plagued**, or **Hexed** (no crits — but double gold). Chance scales with region depth; bosses always carry one. Shown as a badge on the target and in the HUD.
- **Ragnarök ultimate** — a **Rage meter** charges from tapping and clearing villages. When full, unleash a screen-shaking burst of damage **plus an 8-second 2× power buff**. A dedicated glowing button with a live charge readout.
- **Boss Fury / Stagger** — below 35% HP a boss **staggers** (a burst window where it takes double damage), then **enrages** — its defenses hit far harder, so time your **Shield Wall**. Reactive boss fights, not just bigger HP pools.
- **Warband Specialists** — hire elite crew units with gold (Forge tab): **Berserkers** (+2% Crew DPS each, Lv 6), **Archers** (+2% Tap damage & +0.05% Crit each, Lv 10), and **Shieldmaidens** (−0.8% ship damage taken & +0.04% regen each, capped at −60%, Lv 14). Painted portrait cards with x1/x10/MAX hiring; counts reset on prestige for a fresh build each Saga.
- **Expedition Routes** — entering each new region (from region 2 on), chart your course: **Calm Passage** (safe), **Storm Strait** (+40% enemy attack, but +65% gold / +30% XP / +6% drops), or **Cursed Channel** (+60% village HP & +25% attack, but 2.2× gold / +50% XP / +12% drops). The route shapes every raid in that region, shows in the HUD, resets to Calm on prestige, and feeds two achievements (Storm Chaser, Grave Robber).
- **Saga Chart (region map)** — a 🗺️ HUD button opens the voyage trail through the current region on an aged Norse sea chart: conquered villages, your position (pulsing), scouting fog (you see 2 villages ahead — bosses always loom visible), **💰 treasure caches** (2 per region, deterministic; bonus plunder ≈ 6 villages of gold + runes), and the boss lair. Clearing the boss opens **the Jarl's Chest** — a huge gold payout plus a guaranteed high-rarity item — and teases the next region. The map button glows gold when a cache is within scouting range, cache villages carry a bobbing 💰 marker on the raid screen, and a "CACHE" tag appears in the HUD.
- **🔥 Plunder Frenzy** — clear villages back-to-back (within 14s) to stack a momentum multiplier up to **x5**: +8% tap & crew damage and +10% plunder per stack. A burning ember vignette closes in as stacks rise, a banner with a draining timer bar keeps the pressure on, and MAX FRENZY pulses gold. Lapse and it all resets — the "one more village" engine. Two achievements (Blood Rush x3, Unstoppable Tide x5) and a Best Frenzy stat in the Hero panel.
- **AAA feedback pass** — emblem **shatter debris** (heavy spinning stone shards with gravity) on every clear, a cinematic **rarity-colored drop banner** for Epic+ loot (slide-punch scale animation, glow matched to rarity), and a **gold-counter pop** whenever plunder lands.
- **🏛️ Hall of Legends** — a collection log carved in stone: every jarl slain (name + kill count), every rarity tier discovered, every village curse faced, rolled into a Legend score. Undiscovered entries show as ??? to tease completionists.
- **🌩 Rune Storms** — weekend events (Fri–Sun UTC) with zero backend: 5 storms rotate deterministically by UTC week, identical for every player worldwide. Gold Gale (+50% gold), Wyrd Tide (+15% drops), Blood Moon (+30% damage/+25% XP), Rune Rain (double boss runes), Allfather's Eye (a bit of everything). Glowing violet HUD banner with live countdown.
- **⚡ Valhalla Ascension** — the layer above Saga: every 25 lifetime Saga Shards earn a **Mark of Valhalla**. Ascending sacrifices your *entire* Saga (shards, boon levels, current run) for Marks to spend on 5 godly powers that never reset: Odin's Wrath (+25% all damage/rank), Freyja's Favor (+30% gold/rank), Heimdall's Sight (+15% prestige shards/rank), Thor's Vigor (−10% ship damage/rank), and Mimir's Vigil (+8h offline progress cap/rank). The three-layer loop: run → Saga → Valhalla.

---

## 🎮 How to play

- **Tap the raid target** to strike it (your Tap Damage). Your **Warband** auto-attacks for continuous DPS.
- Drain a village's health to **plunder** gold & XP, then the next, harder target appears.
- The **10th target of each region is a Boss Lair** — huge HP, huge rewards.
- Watch your **Longship durability** (bottom bar). Enemy defenses drain it; if it hits 0 you **retreat** and must re-take the village. Reinforce with **Armor** & **Rations**, or tap **⚓ Repair**.
- Spend gold in **🔨 The Forge** on 7 compounding upgrades (buy ×1 / ×10 / MAX).
- Level up in **🧔 Hero** and spend stat points; unlock & fire **Abilities** (🔥 Berserker, 🛡️ Shield Wall, 📯 Raid Horn, ⚡ Valkyrie's Wrath).
- Reach Region 3 to **🌀 Set Sail** (prestige): reset progress for **💎 Saga Shards** that buy **permanent** multipliers.
- Your warband keeps raiding while you're away — collect the **Away Report** on return. Come back after 24h or more for a 30-minute welcome-back boost.

---

## 🔁 The loops

1. **Micro-loop (seconds):** tap → damage → clear village → loot → next target.
2. **Mid-loop (minutes):** gold → Forge upgrades & Hero stats → break through region walls & bosses → new region.
3. **Macro-loop (hours):** prestige into Saga Shards → permanent boons → climb faster & deeper each cycle.
4. **Idle-loop (offline):** crew auto-plunders at 45% efficiency (capped at 8h, or up to 32h with Mimir's Vigil) — always progressing.

---

## 🚀 Run / preview locally

It's a static web app — any static server works (opening `index.html` via `file://` is *not*
recommended because the service worker won't register; use a local server).

```bash
# from the project root
python3 -m http.server 8080
# then open http://localhost:8080  (use your machine's IP to test on a real phone)
```

> Tip: in Chrome DevTools toggle the device toolbar (📱) and pick a phone for the intended portrait experience. Add to Home Screen to test the installable PWA.

---

## ✅ Tests

```bash
npm install            # pulls jsdom for the DOM test
npm test               # runs both suites
#   • test_logic.js  — 226 core-simulation assertions (combat, leveling, upgrades, loot, runes, daily quests, combo, achievements, modifiers, Ragnarök, boss mechanics, warband units, expedition routes, saga chart map, plunder frenzy, hall of legends, rune storms, valhalla ascension, returning-player catch-up, prestige, offline, save backup/recovery, loot locks/compare, weekly challenge)
#   • dom_smoke.js   — 76 full-runtime checks in a real DOM (jsdom) with mocked canvas/audio
npm run balance        # optional balance report (bot plays to region 12 through prestige and Valhalla; add --strict to fail on stalls, walls, or easy early regions)
```

---

## ☁ Optional cloud save setup

Cloud save is off by default. The game is fully playable offline without it.

1. Create a free **Firebase** project and a **Firestore Database**.
2. In Firebase Authentication → Sign-in method, enable **Anonymous**.
3. In Firebase Project settings → Your apps → Web app, copy the config.
4. Copy `js/cloud-config.example.js` to `js/cloud-config.js` and paste the config values. That file is gitignored.
5. Set Firestore rules so signed-in players can read/write their own save documents:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /saves/{docId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

In the game: **Settings → Cloud Save → New Code**, then **Upload**. Enter the same code on another device and tap **Link & Sync** (or **Download**). The sync code is the secret; anyone who has it can access that cloud save, so treat it like a password. Saves auto-upload at most once per minute while linked and online.

Safety: **Link & Sync** reads the cloud copy first and asks before replacing local progress. A new code asks before creating a cloud save. The device links a code only after a confirmed download or a successful upload. If a newer cloud save exists at launch, auto-upload pauses until you download it or upload on purpose. **Erase All Progress** unlinks this device but leaves the cloud copy. Remember to update the Play Store **Data safety** form if you enable this.

---

## 📦 Build for the Google Play Store (Android AAB)

The game ships as an **offline-first PWA**. To produce a Play Store **Android App Bundle**, we wrap it with [Capacitor](https://capacitorjs.com). One-time prerequisites: **Node 18+**, **Android Studio**, and the **Android SDK** (Java 17).

```bash
# 1. Install dependencies (Capacitor + tooling)
npm install

# 2. Build the offline web bundle into ./www
npm run build:web

# 3. Generate native icons & splash screens (zero-config — the assets/ folder
#    already contains icon-only/icon-foreground/icon-background/splash/splash-dark)
npm install -D @capacitor/assets && npx capacitor-assets generate --android

# 4. Add the Android platform (creates ./android)
npx cap add android
npx cap sync android

# 5. Open in Android Studio and build the release AAB
npx cap open android
#    → Build ▸ Generate Signed Bundle / APK ▸ Android App Bundle
```

Then upload the `.aab` to the **Google Play Console** under your **New Era Studios LLC** developer account.

> **Local reminders:** `npm install` now includes `@capacitor/local-notifications`. `npx cap add android` / `npx cap sync android` registers it automatically. Reminders are local device notifications only — no Firebase Cloud Messaging or server is needed.

**Before release, update the Android identity in `capacitor.config.json`:**
- `appId` — `com.newerastudios.vikingraid` (reverse-DNS package name)
- `appName` — `Viking Raid`
- App version lives in `package.json` → `version` and is read during the native build.
- Sign the AAB with your upload keystore (keep `*.keystore` / `keystore.properties` out of git — they're in `.gitignore`).

> The Capacitor WebView serves the bundled `www/` files locally, so the app is **fully offline** with no service-worker dependency.

---

## 🗂️ Project structure

```
Viking-Raid/
├─ index.html               # App shell: splash, HUD, canvas, tabs, modals
├─ style.css                # Norse-themed mobile UI
├─ manifest.webmanifest     # PWA manifest (installable, offline)
├─ sw.js                    # Service worker (offline app shell)
├─ capacitor.config.json    # Android packaging config (Play Store)
├─ assets/                  # AI-generated art — runtime scenes (6 regions + boss lair,
│                           #   hero, logo, PWA icons) + packaging sources
│                           #   (icon-only/foreground/background, splash, splash-dark)
├─ assets/icons/            # Game-ready UI icons: 5 ability medallions + 5 tab glyphs
│                           #   (raw/ holds the AI sources; scripts/process-icons.js rebuilds)
├─ js/
│  ├─ config.js             # ⚙️ All balance constants & formula helpers (TUNE HERE)
│  ├─ data.js               # Static defs: stats, upgrades, saga, regions, names
│  ├─ state.js              # Save/load, offline detection, export/import codes
│  ├─ systems.js            # The simulation: combat, leveling, prestige, offline, loot, weekly challenge RNG
│  ├─ render.js             # Canvas renderer + G.fx particle/shake API (Reduce Motion / Battery Saver aware)
│  ├─ audio.js              # Procedural WebAudio SFX (no asset files)
│  ├─ notify.js             # Local reminders (Capacitor Local Notifications / Web Notifications)
│  ├─ cloud.js              # Optional Firebase cloud save sync
│  ├─ cloud-config.example.js # Copy to js/cloud-config.js (gitignored) to enable cloud save
│  ├─ ui.js                 # DOM UI controller (HUD, panels, modals, Back handling)
│  ├─ back.js               # Android Back button (Capacitor App plugin)
│  ├─ update.js             # Service-worker update notice + safe reload
│  └─ main.js               # Bootstrap, fixed-timestep loop, event wiring
├─ scripts/build-web.js     # Copies the game into ./www for Capacitor
├─ scripts/balance-sim.js   # Automated balance bot / wall detector
├─ test_logic.js            # Headless core-logic tests
└─ dom_smoke.js             # Full-runtime DOM smoke test (jsdom)
```

---

## ⚙️ Tuning the game

All balance lives in **`js/config.js`**. Key levers:

- `VILLAGE_BASE_HP` (280) and `VILLAGE_HP_REGION_GROWTH` (2.6) — starting village health and the rise between region tiers.
- `VILLAGE_FIRST_REGION_HP_MULT` (0.35) — makes the first shore shorter before the climb starts.
- `VILLAGE_HP_PER_INDEX` (0.2) — extra health for later villages in a region, including the boss.
- `BOSS_HP_MULT` (12) — boss health multiplier over a normal village.
- `VILLAGE_*_GROWTH` — gold/XP/dps curves.
- `XP_GROWTH` (1.165) — leveling pace.
- `UPG_COST_GROWTH` — how fast upgrades get expensive.
- `SAGA_*` — prestige currency formula and minimum region.
- `ABILITIES` — cooldowns, durations, unlock levels.

Enemy stats are deterministic per `(region, villageIndex)` via a seeded RNG, so a given
save always faces the same sequence — fair and reproducible.

---

## 🗺️ Roadmap

**Shipped:**
- ✅ Equippable loot & 6 rarity tiers with rolled affixes
- ✅ Runes + Enchanting (second resource economy)
- ✅ Daily Saga Quests with streaks
- ✅ Rolling save backup, recovery notice, and export reminder
- ✅ Optional Firebase cloud save (sync code, cross-device; needs your Firebase config)
- ✅ Local reminders for daily quests, Rune Storms, and Away Report
- ✅ Accessibility/comfort: Reduce Motion, Battery Saver, haptics toggle, rarity glyphs
- ✅ Android Back handling and "New version ready" reload notice
- ✅ Returning-player catch-up: welcome-back boost, Mimir's Vigil boon, weekly streak repair
- ✅ Loot lock + real stat comparison
- ✅ Weekly Saga Challenge with deterministic seed and shareable score code
- ✅ WebP runtime art pass + automated balance bot

**Planned next:**
- Leaderboards / async "raiding rivals" (Play Games Services)
- Set bonuses (equipping multiple items from a "set")
- Event regions & limited-time bosses
- Localized strings (i18n)

---

## 📜 Credits & license

- **Game design & code:** New Era Studios LLC
- **Art:** AI-generated Norse illustrations
- **Fonts:** Cinzel / Cinzel Decorative (Google Fonts)
- Proprietary — **All rights reserved, © New Era Studios LLC.** Not for redistribution.
