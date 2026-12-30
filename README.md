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

- **🎒 Loot & rarity** — Villages and Boss Lairs drop equippable gear across **6 rarity tiers** (Common → Mythic), each with 1–4 rolled affixes (tap dmg, crew dmg, ship HP, crit, crit dmg, gold, regen, flat power). Fortune acts as **Magic Find**, shifting drops toward higher rarities. Four slots: Weapon, Helm, Armor, Relic. **Unique relics** (10 named trophies, boss drops only, never duplicated) carry one special power such as +15% boss damage or faster Raid Horn recharge. Normal gear can roll as part of one of **3 gear sets** (Wolfsea Raider, Hearth-Warden, Stormcaller) with 2-piece and 3-piece bonuses.
- **🔮 Rune-crafting / Enchanting** — Salvage unwanted items into **Runes** (also dropped by bosses), then spend Runes + gold to **Enchant** any item, raising its level and scaling every affix. A second resource economy layered on top of gold.
- **📜 Daily Saga Quests** — Three rotating daily objectives (raid, defeat bosses, strike, plunder, forge, enchant) with progress tracking, a **streak** system, and rewards in runes, gold, and Saga shards. Resets at UTC midnight. A 📜 button in the HUD shows a badge when a quest is claimable. If a streak breaks, you can repair it **once per UTC week** from the Daily Quests window; the offer stays open through that week until used.

Every equipment bonus feeds directly back into the derived-stat formulas, so the gear you find and forge changes your real combat numbers.

---

## 🛡️ Safety, comfort & tools

- **Rolling save backup** — the last valid local save is kept as a backup. If the main save is damaged or fails to read, the game recovers the backup and tells you. A gentle reminder suggests exporting a backup now and then.
- **Versioned saves** — every save carries a save version. On load, older saves run through ordered migration steps before the usual fill-in of defaults, so a later update can change the save shape without losing progress.
- **☁ Optional cloud save** — link a 16-character sync code across two devices (Firebase anonymous auth + Firestore, no account or email). Nothing loads until you link a code. When Cloud Save is set up, **Show Sync QR** shows an offline QR code of the sync code to read on the second phone. After linking, the game checks for a newer cloud save at boot, and auto-upload pauses while a newer cloud copy is waiting. Erase All Progress disconnects the local link; the cloud copy stays. Full setup is below.
- **🔔 Local reminders** — optional reminders for daily quest resets, the Friday Rune Storm, the Sunday Weekly Challenge final-day notice, and the Away Report after 2 hours away. Uses Capacitor Local Notifications on Android and the browser Notification API on web. No server or push service. On Android, schedules repeat even while the app is closed (14 days of daily reminders and 8 weeks of storm and weekly reminders are laid out each time the app opens, and refreshed on each open). On the web, reminders fire only while the page or installed app stays open, and are rebuilt on each open.
- **Accessibility & comfort** — **Reduce Motion** turns off screen shake, burst particles, flashes, and ambient CSS animation; **Battery Saver** caps visual rendering at 30fps (on any screen refresh rate), lowers pixel density, and thins weather; **Haptics** can be turned off; every rarity has a distinct glyph (● ◆ ▲ ★ ✦ ✹) so rarity never depends on color alone; **Text Size** (Normal / Large) scales panel and modal text.
- **❓ Icon Legend** — **Settings → Help → Icon Legend** opens a key for the screen icons: top bar, HUD row, buttons, Saga Chart, village modifiers, Rune Storms, routes, specialists, battle abilities and the weekly race flags (52 rows in 6 groups). The Summary tab, Odin's Shrine and the Weekly Leaderboard have an Icon Legend button too. Tap the storm banner, the village modifier badge, or a modifier on the Saga Chart to jump to that row. Each row shows the icon, its name and a one-line meaning.
- **🛠 Report a Problem** — Settings → Help → Report a Problem copies a short report with the version, build, platform, screen size, device text, and your current region, village and level. Paste it into a bug report and fill in what happened.
- **📄 Privacy Policy** — Settings → Help → Privacy Policy opens the hosted policy page at `https://viking-raid-9aeiik.freebuff.site/privacy` in a browser. On Android it opens in the default browser; on the web it opens in a new tab.
- **Next goal guide** — a small card on the raid screen points to the closest ability, unit, or Set Sail unlock, region boss, or upgrade. Its button jumps straight to the right tab or opens the Saga Chart.
- **Returning-player catch-up** — a break of 24h or more grants a 30-minute **Welcome-back boost** (+50% gold and XP from raids); its timer starts when you begin play. **Mimir's Vigil** (Valhalla boon) adds +8h to the offline progress cap per rank, up to 32h, and raises offline rewards in step. You can also choose an **Away Goal** in Settings (Gold, Depth, or Loot) to steer what the crew does while you are gone. A broken daily streak can be repaired once per UTC week in the Daily Quests window; the offer stays open through that week until used, and the repair restores the streak you had before the break.
- **Android Back button** — Back closes the onboarding coach, the top open window (Settings, Saga Chart, Daily Quests, and other modals), or a non-Raid tab. On the Raid screen, Back asks before leaving the app, then saves your progress. Uses `@capacitor/app` on Android.
- **New version ready notice** — the game checks for a new offline cache at launch and whenever the app returns to the foreground. When one finishes installing, a "New version ready — Reload" bar stays in the HUD until you reload. Reload saves your progress, waits for the new service worker to take control, then reloads once. First installs show no notice. This notice is for the web/PWA build; native Android updates come from the Play Store.
- **Loot lock & comparison** — lock items so bulk salvage and auto-salvage skip them. Selecting an item shows the real change to Tap Damage, Crew DPS, Longship HP, Crit, Gold, Regen, and Damage Reduction before you equip it.
- **🥇 Weekly Leaderboard (Weekly Saga Challenge) + rivals** — **where the leaderboard is:** open **Settings → Help → Weekly Leaderboard** (always available), the **Summary** tab chip, or the **Saga Chart** race button. The Saga tab shows a locked **Weekly Leaderboard** card until the Saga Path cache chapter, then shows your best run. Viking Raid has no online or worldwide leaderboard and needs no server: your board is your best run this week, three weekly **House rivals** (Ivar, Astrid and Bjorn, with fixed codes that change each week), plus up to 10 friend score codes (names optional). Add codes in the Weekly Leaderboard window; remove a friend with its × button. The top rival and you race on a two-lane track there and on the Saga Chart. The window also shows a Last week recap (rank and passed rivals), your all-time best, your past weeks (last 8 kept), a Copy code button, a Share card button (a PNG picture, or the share sheet on phones) and a Copy invite link button (`?rival=VRWC-…` opens the leaderboard with the code filled in) plus a QR button that draws an offline QR code on a white card. In a browser the QR holds the current page link. In the Android app, invite links use the public game URL in `CONFIG.INVITE_BASE_URL`, set to `https://viking-raid-9aeiik.freebuff.site` (the public web build hosted by Sites, also in `sites.json` and `deploy.json`); when it is empty, the buttons copy invite text with your score code and show a QR of the score code instead. The invite QR has an Invite link QR or Score code QR caption and a Share QR PNG button. Each UTC week is a fresh deterministic run with the same starting gold and seeded world for everyone. No offline progress and no prestige: the score is how deep you raid. Best runs are kept per week and produce a shareable code such as `VRWC-261221-R4-V7-L18`. Share Score Code opens the device share sheet with your best result and code (it copies the code instead if the device has no share sheet). A run is a closed economy: Saga Path rewards and offline progress are off during the challenge, and only a run with at least one cleared village counts toward titles, achievements, and the Saga Path.
- **🛤 Saga Path** — the guided first week. Ten chapters unlock in order (first raid, Forge, first Jarl, first route, cache, warband, Set Sail, Weekly Saga, rival duel, weekly event boss), each with a goal, a progress bar, and a reward in gold, runes, or shards. Chapters reveal systems as they become relevant: Rune Storms after the route chapter, the Weekly Challenge after the cache chapter, Valhalla after the first prestige. The 🛤 HUD button opens the chapter list.
- **📖 Saga Guide and unlock tips** — Settings → Help → Saga Guide (also a Summary button) explains raiding, caches and storms, duels, the weekly event boss, the Weekly Leaderboard, Valhalla, daily quests and cloud saves. The Valhalla card includes live progress (LOCKED with the Set Sail step, OPEN with Shard progress, or READY). One-time tips mark each new feature as seen per save, wait 30 seconds between tips, never open over another window or during a boss, duel or event boss fight, and pause the fight while open (the Saga Guide pauses it too).
- **⚡ Valhalla stays visible** — the Valhalla box is always at the bottom of the Saga tab. Before Set Sail it shows LOCKED and the exact step (clear Region 3, tap SET SAIL FOR NEW LANDS). After Set Sail it shows OPEN and how many lifetime Shards you have toward the next Mark (25 per Mark), then READY with the ascend button when a Mark is available. Boons stay hidden until Valhalla opens.
- **🏅 Region milestones and new goals** — every fifth region (5, 10, 15, …) pays bonus gold, runes and a Rare or better item when you first reach it, including offline marches (listed in the Away Report). The Saga Chart shows the next milestone. Daily quests can also ask for rival Jarl duels and weekly event bosses (Region 2+), with matching Saga Path chapters and achievements (Duelist, Slayer of the Week, Seasoned Slayer).
- **🤝 Region oaths** — at every route choice (new region, from region 2) swear an optional oath that twists the rules for that region: Open Hand seals Shield Wall for +2 boss runes and +30% chest gold; Red Mist seals Ragnarök for 25% shorter cooldowns; Ironbound bosses skip stagger and enrage at 50% (boss loot +1 rarity); Fair Wind seals auto-heal for +25% drops and +15% gold. Oaths end when the region's boss falls or on prestige.
- **🐉 Weekly event boss** — from region 2, the Saga Chart offers one optional weekly boss: ❄️ Ymir the Frostbound (Frozen Hide), 🐍 Jörmun the Tide-Wyrm (Tidal Fury), 🔥 Logi the Ember-Jarl (Ember Hoard) or 🏹 Skadi of the Long Winter (Winter's Mark). The boss rotates each UTC week with its own rule, uses the boss lair mechanics (stagger, fury, heavy strikes), and never blocks region progress. A win pays bonus gold, runes and a guaranteed rare item once per week; a retreat lets you try again. During a Weekly Challenge run the event boss is off.
- **🏴 Rival Jarl & Saga Chronicle** — every save has a recurring rival Jarl (Hrafn, Sigrun, or Bjarke) who taunts you at boss lairs and returns with a new line every time you slay him. From region 2, the Saga Chart also offers an optional **duel** with him once per region: each rival brings one rule (Hrafn's Unbroken: no crits unless Valkyrie's Wrath is active; Sigrun's Wolf Pack: the rival hits 30% harder; Bjarke's Iron Wall: the rival has 50% more health). A win pays runes, plunder and a Saga Chronicle line; a retreat spends the ambush for that region and writes a line too. Boss kills (in play or sacked by the crew while away) and finished Weekly runs write lines into the Saga Chronicle in the Hall of Legends. Unique relics are locked trophies: they cannot be sold or salvaged.
- **🎨 Earned ship skins & titles** — five longship accent skins (Storm-Grey, Frostwolf, Ember-Tide, Goldenthane, Runebound) and six titles unlock from deeds (bosses, caches, prestige, unique relics, challenge runs, level 50). Equip them in the Hall; the skin accent recolours combat effects too. No purchases.
- **⚡ Odin's Favor (24-hour in-app purchase)** — $0.99 through Google Play buys **24 hours** of ×3 gold, XP and rune yields from villages, boss lairs, treasure caches, the Jarl's Chest, rival duels and offline hauls. Tap the ⚡ button in the top bar to open **Odin's Shrine**, a full-screen temple page with the blessing status, the ×3 offering and the rules. The HUD shows a ×3 badge and the page shows the time left. Buy again while active to add 24 more hours. The end time is saved so the timer runs offline, and Google Play restores unclaimed purchases on launch or with Restore Purchase. Cloud download, save import and upload keep the later end time, so time bought on one device is not lost when two saves meet. Weekly Challenge runs stay ×1 so every score is fair; Saga Shards and Marks of Valhalla are not multiplied. Product ID: `yields_x3`, a **consumable** in-app product (Google Play Billing 7.1.1 through the native `PlayBilling` plugin, which consumes each purchase so it can be bought again). Purchase repeats are safe: each granted purchase ID (the Google Play order ID, or the purchase token when the order ID is missing) is saved with the game, and a repeat notice with the same ID is ignored. A purchase notice with no ID is refused with an error. Buy and Restore block each other, so only one Google Play action runs at a time. If a check fails while the blessing is off, the Shrine offers Retry and blocks Buy until a check succeeds; a running blessing keeps going. The web build has no billing, so Odin's Shrine shows the Play-only notice and disables the purchase button.
- **🎒 Away goals & real offline raids** — pick how the crew raids while you are gone in Settings: Gold (+30% gold, slower march), Depth (+50% march pace), or Loot (+60% gear drops, −10% gold). The crew now really marches: it clears villages, opens caches, sacks boss lairs, collects runes and gear until the time budget or a boss wall stops it (it never auto-fights a boss it cannot finish). If the crew crosses into a new region it ends your old oath, returns to the calm route, and offers a fresh route choice when you return. The Away Report lists the goal, cleared villages, caches, lairs, runes, loot brought home, your new position, the boss holding you back, and a timestamped timeline.
- **Sega Genesis (16-bit) pixel-art look** — the whole game is styled as a Mega Drive cartridge. Scenes and the Saga map are 160×287 pixel art, the logo 144×78, the old hero portrait 72×128, ability/unit icons 32×32, route icons 56×56, tab icons 24×24 and HUD icons 12×12, all quantised to the Mega Drive 9-bit palette (512 colours, 3 bits per channel, ordered dithering) and shipped as small lossless WebP files (the painted sources stay in git history; `scripts/genesis-art.py` re-quantises each image in its `JOBS` list from the pre-Genesis originals and rewrites it in `assets/` in place, so run it after any art change). The canvas draws hand-made shaded sprites — a 32×32 horned chieftain (fur mantle, round shield, bearded axe), a 32×32 iron raider, a 36×36 boss warlord with a great double axe, plus the longship bar, skull/crossed-axes emblems and stepped pixel rings — with nearest-neighbour scaling. On the raid screen the village name and HP bar sit in a plate under the HUD; the hero and foe fight in front of the open scene, above a quiet dark deck strip at the bottom. The tap sigil and the longship bar sit in that strip, just above the Next Goal card, so the thumb that taps there stays below the fighters and the scene. Damage numbers pop on the raider, and the boss banner, boss state pill, combo meter and Plunder Frenzy stack under the plate. Combat and emblem effects use flat Mega Drive colours (only the short full-screen frenzy/flash/region-wipe overlays still fade). The UI uses local `Pixelify Sans` + `Silkscreen` pixel fonts (SIL OFL, in `assets/fonts/`), square corners, deep-blue panels with gold bevels, chunky drop shadows and Mega Drive colours, with no web fonts fetched. Fully offline.
- **Automated balance bot** — `npm run balance` simulates an active player through 12 regions: upgrades and units, abilities and Ragnarök, enchanting, prestige into Saga, and ascension into Valhalla for boons. It flags stalls, retreat-heavy walls, and trivial early regions. CI runs it with `--strict` so a stall, wall, or easy early region fails the build.

---

## 🎬 Game feel & polish (the AAA pass)

- **Combo system** — rapid taps build a combo meter (up to **3× tap damage**) with an escalating heat display and milestone bursts; rewards active play over pure idle.
- **Juice** — hit-stop on crits/boss kills, screen shake, coin-and-shard bursts on plunder, a shrinking HP ring on the target as it weakens, a dramatic **boss-intro banner**, region-transition wipes, and a golden **level-up shockwave**.
- **Living world** — each region has its own **weather** (drifting snow, rain, glowing embers, mist, lightning-split storms) rendered as canvas particles.
- **Onboarding** — a 6-step first-time coach that teaches raiding, the Forge, Hero stats, loot, and prestige.
- **Achievements** — 27 meta milestones (First Blood, Giantslayer, Mythic Fortune, Living Legend, Legacy Hunter, Full Regalia, Oath Sworn, Rival's Bane…) with rune/shard/gold rewards and a 🏆 gallery.
- **Quality of life** — **auto-equip best**, **bulk salvage** below a rarity, **auto-equip new drops**, and one-tap **stat presets** (Tap / Crew / Tank / Balanced).
- **Generative ambient music** — a procedural Norse drone with bell motifs (WebAudio, no files), plus combo-escalation SFX. A drum layer joins while a boss is enraged or Plunder Frenzy is at max stacks.
- **Warband battle actions** — hired specialists act on the deck: berserkers lunge at the foe, archers loose arrows, and shieldmaidens raise a round shield during a boss wind-up or enemy swing.

---

## ⚔️ Combat depth (the gameplay upgrade)

- **Village modifiers** — every fight can roll an affix that changes the encounter: **Wealthy/Golden** (bonus gold), **Stalwart** (fortified HP), **Frenzy/Bloodthirsty/Raging** (deadlier defenses), **Swift**, **Plagued**, or **Hexed** (no crits — but double gold). Chance scales with region depth; bosses from Region 2 on always carry one (Region 1 stays clean). Shown as a badge on the target and in the HUD.
- **Ragnarök ultimate** — a **Rage meter** charges from tapping and clearing villages. When full, unleash a screen-shaking burst of damage **plus an 8-second 2× power buff**. A dedicated glowing button with a live charge readout.
- **Boss Fury / Stagger** — below 35% HP a boss **staggers** (a burst window where it takes double damage), then **enrages** — its defenses hit far harder, so time your **Shield Wall**. Reactive boss fights, not just bigger HP pools.
- **Boss heavy strikes & brace** — every 8s a boss winds up for 1.6s (shrinking ring and a red `⚠ HEAVY STRIKE x.xs` pill). Tap in the final 0.5s to **brace** — or have Shield Wall active — to block the blow (worth 4s of boss defenses) and stagger the boss. When the window opens, a rising tick, a short vibration and a white pulsing ring signal it, and the deck cue beside the tap sigil changes from TAP to BRACE. A brace resets your tap combo, so tap-spam and perfect defense trade off.
- **Warband Specialists** — hire elite crew units with gold (Forge tab): **Berserkers** (+2% Crew DPS each, Lv 6), **Archers** (+2% Tap damage & +0.05% Crit each, Lv 10), and **Shieldmaidens** (−0.8% ship damage taken & +0.04% regen each, capped at −60%, Lv 14). Painted portrait cards with x1/x10/MAX hiring; counts reset on prestige for a fresh build each Saga.
- **Expedition Routes** — entering each new region (from region 2 on), chart your course: **Calm Passage** (safe), **Storm Strait** (+40% enemy attack, but +65% gold / +30% XP / +6% drops), or **Cursed Channel** (+60% village HP & +25% attack, but 2.2× gold / +50% XP / +12% drops). The route shapes every raid in that region, shows in the HUD, resets to Calm on prestige, and feeds two achievements (Storm Chaser, Grave Robber).
- **Saga Chart (region map)** — a 🗺️ HUD button opens the voyage trail through the current region on an aged Norse sea chart: conquered villages, your position (pulsing), scouting fog (you see 2 villages ahead — bosses always loom visible), **💰 treasure caches** (2 per region, deterministic; bonus plunder ≈ 6 villages of gold + runes), and the boss lair. Clearing the boss opens **the Jarl's Chest** — a huge gold payout plus a guaranteed high-rarity item — and teases the next region. The map button glows gold when a cache is within scouting range, cache villages carry a bobbing 💰 marker on the raid screen, and a "CACHE" tag appears in the HUD.
- **🔥 Plunder Frenzy** — clear villages back-to-back (within 14s) to stack a momentum multiplier up to **x5**: +6% tap & crew damage and +10% plunder per stack. A burning ember vignette closes in as stacks rise, a banner with a draining timer bar keeps the pressure on, and MAX FRENZY pulses gold. Lapse and it all resets — the "one more village" engine. Two achievements (Blood Rush x3, Unstoppable Tide x5) and a Best Frenzy stat in the Hero panel.
- **AAA feedback pass** — emblem **shatter debris** (heavy spinning stone shards with gravity) on every clear, a cinematic **rarity-colored drop banner** for Epic+ loot (slide-punch scale animation, glow matched to rarity), and a **gold-counter pop** whenever plunder lands.
- **🏛️ Hall of Legends** — a collection log carved in stone: every jarl slain (name + kill count), every rarity tier discovered, every village curse faced, rolled into a Legend score. Undiscovered entries show as ??? to tease completionists.
- **🌩 Rune Storms** — weekend events (Fri–Sun UTC) with zero backend: 5 storms rotate deterministically by UTC week, identical for every player worldwide. Gold Gale (+50% gold), Wyrd Tide (+15% drops), Blood Moon (+30% damage/+25% XP), Rune Rain (double boss runes), Allfather's Eye (a bit of everything). Glowing violet HUD banner with live countdown.
- **⚡ Valhalla Ascension** — the layer above Saga: every 25 lifetime Saga Shards earn a **Mark of Valhalla**. Ascending sacrifices your *entire* Saga (shards, boon levels, current run) for Marks to spend on 5 godly powers that never reset: Odin's Wrath (+25% all damage/rank), Freyja's Favor (+30% gold/rank), Heimdall's Sight (+15% prestige shards/rank), Thor's Vigor (−10% ship damage/rank), and Mimir's Vigil (+8h offline progress cap/rank). The three-layer loop: run → Saga → Valhalla.

---

## 🎮 How to play

- **Tap the raid target** — any tap on the raid screen counts: the scene, the dark deck strip at the bottom (easiest for the thumb) or the Next Goal card. The rune sigil sits on that deck strip, with the longship bar under it. Each tap deals your Tap Damage and pops the number on the raider. Your **Warband** auto-attacks for continuous DPS.
- Drain a village's health to **plunder** gold & XP, then the next, harder target appears.
- The **10th target of each region is a Boss Lair** — huge HP, huge rewards.
- Watch your **Longship durability** (bar on the deck strip at the bottom). Enemy defenses drain it; if it hits 0 you **retreat** and must re-take the village. Reinforce with **Armor** & **Rations**, or tap **⚓ Repair**.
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
npm install            # pulls jsdom and playwright-core for the checks
npm test               # runs the logic and DOM suites plus the release check: 614 logic + 133 DOM checks
#   • test_logic.js  — 614 core-simulation assertions (combat, leveling, upgrades, loot, runes, daily quests, combo, achievements, modifiers, Ragnarök, boss mechanics, boss tells/brace, warband units, expedition routes, region oaths, saga chart map, weekly event boss, QR codes, plunder frenzy, hall of legends, rune storms, valhalla ascension, returning-player catch-up, prestige, offline goals & march, save backup/recovery, loot locks/compare, unique relics & gear sets, weekly challenge, multi-rival boards & history, house rivals & recap, rival codes, rival Jarl & chronicle, skins & titles, challenge isolation & offline region crossing, Odin's Favor purchase flow with a mock Google Play plugin)
#   • dom_smoke.js   — 133 full-runtime checks in a real DOM (jsdom) with mocked canvas/audio
#   • scripts/check-release.js — checks version 1.2.0 / build 3 / sw cache across package.json, package-lock.json, js/config.js, js/build-info.js, android/app/build.gradle, sw.js and LAUNCH_DEVICE_QA.md
npm run check:release  # release consistency check on its own (also runs at the end of npm test)
npm run browser:check  # optional: headless Chrome check that writes 37 screenshots (needs Chrome/Chromium; set CHROME_PATH if needed)
npm run build:web && node scripts/browser-check.js --root www  # run the same browser check on the built web copy
npm run balance        # optional balance report (bot plays to region 12 through prestige and Valhalla; add --strict to fail on stalls, walls, or easy early regions)
```

- **Browser check (`npm run browser:check`)** boots the real game in headless Chrome. It fails on any page error, console error, failed request or HTTP 4xx/5xx response (the optional `js/cloud-config.js` file is skipped when Cloud Save is not set up). It covers the Away Report, the Region 2–6 boss screens, Odin's Shrine, the Weekly Leaderboard (locked Saga card, house rivals, last week recap, named rival board, past weeks, all-time best, copy code, share card PNG, invite link, invite QR, Share QR PNG download, active run bar, add and remove), the weekly event boss card on the Saga Chart with reward preview and timer, event boss start / retreat / win flow and Hall trophy, an unlock tip that pauses the fight, the Saga Guide, the Valhalla READY box, the Icon Legend (52 rows, 6 groups, images loaded, contextual modifier row), Report a Problem, Escape and focus order, Summary and Saga Chart links, accessible names on icon buttons, large text at 320px, a 412px phone, invite link boot, and offline reload. It also runs the fake Google Play plugin checks for Odin's Shrine: Play price load with Retry and no fallback price; buy and buy again; Restore Purchase; automatic Restore at launch, on return from the background, and while active; blocked overlap (two Restore taps call Google Play once; Restore is disabled while a checkout runs; Buy is disabled while a Restore runs; the held action completes and grants once after the blocked taps); a duplicate purchase ID ignored before and after reload; purchase token and order ID fallbacks with repeats ignored; a purchase notice with no ID refused; checkout start failure; purchase error; cancel; pending; pending confirmed; pending returned by Restore at launch; Restore failure and Retry (including a second failed Retry); and Restore Retry that grants the waiting purchase.
- **Public web build:** `npm run build:web` writes `www`. The Sites site `Viking Raid` (ID in `sites.json`) serves `www` through `site-worker.js` using `deploy.json`. Production URL: `https://viking-raid-9aeiik.freebuff.site`. Redeploy the built `www` after each release change (preview first, then production). The privacy policy is a public page at `https://viking-raid-9aeiik.freebuff.site/privacy` (source `privacy.html`, copied into `www` by the build; the host serves it at `/privacy`). Settings → Help → Privacy Policy opens it.
- **Browser screenshots and CI:** the browser check runs 59 PASS checks and writes 37 screenshots, including `screenshots/icon_legend.png`, `icon_legend_world.png`, `weekly_leaderboard.png`, `weekly_leaderboard_history.png`, `weekly_leaderboard_qr.png`, `weekly_event_boss.png`, `weekly_event_boss_fight.png`, `saga_guide.png`, `valhalla_ready.png`, `shrine_play_buy_error.png`, `shrine_play_pending.png`, `shrine_play_buy_busy.png`, `shrine_play_restore_active_busy.png`, `shrine_play_restore_error.png`, `shrine_play_restore_retry.png`, and `shrine_play_duplicate_ignored.png`. CI runs `npm run build:web` and then the check with `--root www` for pushes to `main` and for pull requests.
- **Android unit tests** — `cd android && ./gradlew :app:testDebugUnitTest` runs 3 JUnit tests for `PlayBillingPlugin.purchaseIdOf`: order ID first, purchase token fallback, and empty when both are missing. It needs JDK 17 and the Android SDK.
- **Real Play sandbox on a device** — follow [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md).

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

Safety: **Link & Sync** reads the cloud copy first and asks before replacing local progress. A cloud download or import keeps the later Odin's Favor end time from either save; an upload reads the cloud copy first and keeps its later end time too. A new code asks before creating a cloud save. The device links a code only after a confirmed download or a successful upload. If a newer cloud save exists at launch, auto-upload pauses until you download it or upload on purpose. **Erase All Progress** unlinks this device but leaves the cloud copy. Remember to update the Play Store **Data safety** form if you enable this.

---

## 💳 In-app purchase setup (Odin's Favor)

The game includes one Google Play in-app product: `yields_x3` — a $0.99 **consumable** purchase that gives 24 hours of ×3 gold, XP and rune yields (not in the Weekly Challenge). Buying again adds 24 more hours. The native `PlayBilling` plugin uses Google Play Billing Library 7.1.1 and consumes each finished purchase so it can be bought again. Purchases only work in a build installed from Google Play with the same signing key. In Play Console, create it as a normal **In-app product** (consumables are not subscriptions; no extra setting is needed).

### Setup

1. Play Console → **Setup → Payments profile**: complete the merchant account.
2. Upload a signed AAB to **Internal testing**.
3. Play Console → **Monetize → Products → In-app products → Create product**. Product ID: `yields_x3` (must match `CONFIG.SHOP_YIELDS_X3_ID`). Name: "Odin's Favor — 24h ×3 Yields". Set the price ($0.99 USD; Google sets local prices). **Activate** the product.
4. **Setup → License testing**: add your Google account. Test purchases use a test card and cost nothing.
5. Install the build from the internal testing link. A sideloaded debug APK cannot sell: the ⚡ shrine page shows the Play-only note or "This item is not for sale yet" until the product is active for the installed build.

The price shown in the button comes from Google Play. If the price cannot load, the shrine shows no price and offers a **Retry** button. It tries again each time the shrine opens.

### Purchase safety in the app

- **Repeat purchases do not stack twice.** The bridge sends the Google Play order ID as the purchase ID, or the purchase token when the order ID is missing. The app saves every granted ID in the game save (`purchases.yieldsX3Redeemed`, newest 100 kept). A repeat `purchased` notice with the same ID is ignored: no second 24 hours, no error, no toast. Saved IDs survive reloads, save merges, save imports, cloud sync, and **Erase All Progress**, which keeps paid time and redeemed IDs on purpose.
- **No ID, no grant.** If a purchase notice has no purchase ID at all, the app cannot tell a repeat from a new purchase. It refuses the grant and shows "Purchase failed: Google Play did not return a purchase ID." This is a safety net: the native plugin normally sends one of the two IDs.
- **One Google Play action at a time.** Buy, Restore Purchase, and the automatic check block each other. While the Play sheet is open, the buy button shows `Opening Google Play…` and Restore Purchase is disabled. While a check runs, Restore Purchase shows `Checking Google Play…` and the buy button is disabled with `Checking Google Play…`, also while a blessing is active. A blocked tap does nothing. Two quick taps on Restore Purchase call Google Play once.
- **Restore Retry.** If the launch check or a foreground check fails while the blessing is off, the page shows "Could not check Google Play purchases: <reason> Tap Retry to try again." with a **Retry** button, and the buy button stays off. A successful price load does not hide this error. Tap **Retry** to run the check again and load the price if it is missing. A waiting purchase grants 24 hours; with no purchase, the error clears. A failed check never ends a running blessing: the 24 hours keep counting offline.
- **Automatic checks.** The app checks Google Play for unclaimed purchases at launch and when it returns to the foreground. It loads the Play price when the Shrine opens without one. Unclaimed purchases become 24 hours without a tap. The game never grants on a pending payment; pending is only a status until Google confirms it.

**Purchase outcomes**

| Google Play result | What the player sees |
|---|---|
| Purchase approved and consumed | Toast "⚡ Odin's Favor active — gold, XP and runes are ×3 for 24 hours!" ("extended" when already active); 24h added, ×3 badge, live timer |
| Repeat notice for a saved purchase ID | Nothing changes; the repeat is ignored |
| Purchase notice with no ID | Refused: toast "Purchase failed: Google Play did not return a purchase ID."; error status while the blessing is off (an active blessing stays on) |
| Sheet cancelled | No toast, no time added; buy button ready again |
| Payment pending | "Payment pending — Google will confirm it soon. The 24 hours start when it does."; buy button `Payment pending…` and disabled; no time until Google confirms. While a blessing is active, the status line stays active and only the buy button changes |
| Checkout fails to start | Toast "Purchase could not start: <reason>"; status "Google Play could not complete this: <reason>"; buy button enabled again |
| Purchase or consume error | Toast "Purchase failed: <reason>" (a consume error says "Tap Restore Purchase."); an error grants no time |
| Restore finds a purchase | Toast "⚡ Purchase restored — ×3 yields for 24 hours!" ("extended" when already active); 24h added |
| Restore finds nothing | Toast "No purchase found for this Google account." or "No new purchase found. Your boost has <time> left." |

### Manual Play sandbox test steps

Run this pass on a build installed from the Internal testing link with a license tester account. Test purchases use a test card and cost nothing. Start with the blessing off: if it is on, clear the app storage (Android Settings → Apps → Viking Raid → Storage → Clear storage). Erase All Progress keeps Odin's Favor time and redeemed IDs, so it is not a reset. The full checklist, expected text, run record, and the debugging test build for the repeat-callback and pending page checks are in [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md).

1. **Setup:** upload a signed AAB to **Internal testing**; keep `yields_x3` **Active**; add the tester account to **Setup → License testing** and the Internal testing tester list; install from the Play opt-in link; sign in to the Play Store app with that account. Open **Play Console → Order management** to record order IDs.
2. **Price:** open Odin's Shrine (⚡). The Play price shows, the buy button is enabled, Restore Purchase is visible, and Retry is hidden. If the price fails, the page shows "Could not load the Google Play price…", offers Retry, and shows no fallback price.
3. **Failed checkout start:** with the price loaded and the Shrine open, turn on Airplane Mode without leaving the app and tap Buy. The page shows the "Purchase could not start: <reason>" toast and error status, no sheet opens, and Buy is enabled again. Go online, tap Buy, and cancel the sheet.
4. **Restore Retry:** force-stop the app, turn on Airplane Mode, and open the app and Shrine. The page shows "Could not check Google Play purchases… Tap Retry to try again.", Retry is visible, and Buy is disabled. Go online and tap Retry: the check passes, the price loads, Buy is enabled, and Retry hides.
5. **Pending:** with the blessing off, use a delayed payment method if the test sheet offers one, or the page simulation on the debugging test build (plan T2b). The pending text shows, Buy reads `Payment pending…` and is disabled, and no ×3 badge shows. When Google confirms (or a tapped Restore finds it), 24h is granted once.
6. **Buy:** pay with the test card. Restore Purchase is disabled while the sheet is open. After approval: 24h timer, ×3 badge, and the "active" toast. Buy becomes `Add another 24h`.
7. **Buy again and cancel:** buy again → +24h. Open the sheet and press Back → no change and no error.
8. **Repeat callback:** order IDs cannot be sent twice by a test card. On the debugging test build (same save), send the same `purchaseUpdate` twice with the first order ID (plan T4): the time does not grow and no toast shows.
9. **Restore with nothing new:** tap Restore Purchase. While the check runs, Restore shows `Checking Google Play…` and Buy is disabled. When the check ends: "No new purchase found…" and no extra time.
10. **Reset:** clear the app storage so the blessing is off. Erase All Progress is not a reset.
11. **Restore an unconsumed purchase:** approve a test purchase and cut the network before the app consumes it (plan T3b). Back online, tap Restore Purchase → one 24h grant; tap again → no extra time.
12. **Record results** in the run record in [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md).

A purchase notice with no purchase ID cannot be forced with a test card. The logic test and the fake Play browser check cover it.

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

**Command-line build (no Android Studio):** with JDK 17 and Android SDK platform 34 + build-tools 34.0.0 installed and `ANDROID_HOME` set:

```bash
npm run build:web
npx cap sync android
cd android && ./gradlew assembleDebug bundleRelease
# → app/build/outputs/apk/debug/app-debug.apk        (debug-signed, sideload for device tests)
# → app/build/outputs/bundle/release/app-release.aab (unsigned: sign with your upload keystore)
```

The Android project is tracked in `android/`. After web changes, run `npx cap sync android`. `dist/` is a scratch drop for built artifacts and is not committed. Release bundles from Gradle are **unsigned** until you add your upload keystore (`jarsigner -verify` reports "jar is unsigned"); the debug APK is only for test phones and emulators.

> **Old WebView compatibility:** Android WebView older than Chromium 87 ignores the CSS `inset` shorthand and older than 84 ignores flexbox `gap`. Keep explicit `top/right/bottom/left` edges on full-screen layers (`#stage`, `#splash`, `.modal`), and add plain margins where spacing matters.

> **Local reminders:** `npm install` now includes `@capacitor/local-notifications`. `npx cap add android` / `npx cap sync android` registers it automatically. Reminders are local device notifications only — no Firebase Cloud Messaging or server is needed.

**Before release, update the Android identity in `capacitor.config.json`:**
- `appId` — `com.newerastudios.vikingraid` (reverse-DNS package name)
- `appName` — `Viking Raid`
- App version: set `versionName` (and bump `versionCode` for every upload) in `android/app/build.gradle`, and keep it in step with `package.json` → `version`. The native build does not read `package.json`.
- Sign the AAB with your upload keystore (keep `*.keystore` / `keystore.properties` out of git — they're in `.gitignore`).

> The Capacitor WebView serves the bundled `www/` files locally, so the app is **fully offline** with no service-worker dependency.

---

## 🗂️ Project structure

```
Viking-Raid/
├─ index.html               # App shell: splash, HUD, canvas, tabs, modals
├─ style.css                # Genesis-themed mobile UI (pixel fonts, Mega Drive palette, gold bevels)
├─ manifest.webmanifest     # PWA manifest (installable, offline)
├─ sw.js                    # Service worker (offline app shell)
├─ capacitor.config.json    # Android packaging config (Play Store)
├─ assets/                  # AI-generated art — runtime scenes (6 regions + boss lair,
│                           #   hero, logo, PWA icons) + packaging sources
│                           #   (icon-only/foreground/background, splash, splash-dark)
├─ assets/icons/            # Pixel UI icons: 5 ability, 3 unit, 3 route, 5 tab + 9 HUD glyphs
│                           #   (Genesis versions generated by scripts/genesis-art.py; run it last)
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
├─ assets/fonts/            # Local OFL pixel fonts: Pixelify Sans + Silkscreen (with licences)
├─ scripts/browser-check.js # Headless Chrome checks: Away Report, boss screens, Odin's Shrine web checks
├─ scripts/browser-check-ui.js      # Weekly Leaderboard, Icon Legend, Escape/focus, large text, 412px, offline checks
├─ scripts/browser-check-play.js    # Fake Google Play scenarios for Odin's Shrine (called by browser-check.js)
├─ scripts/browser-check-helpers.js # Shared helpers: save injection, page actions, page error watch, screenshots, rules check
├─ scripts/build-web.js     # Copies the game into ./www for Capacitor
├─ scripts/balance-sim.js   # Automated balance bot / wall detector
├─ scripts/genesis-art.py   # Genesis art pass: quantises runtime art (from git commit f888bd7) to the Mega Drive 9-bit palette + HUD pixel icons
├─ PLAY_BILLING_DEVICE_TEST.md # Manual Play sandbox purchase test plan and checklist
├─ LAUNCH_DEVICE_QA.md      # Real-device launch test checklist (non-billing)
├─ STORE_LISTING_PACK.md    # Play Store listing text drafts and asset checklist
├─ LOCALIZATION_PLAN.md     # Plan to move strings into locale files
├─ PLAY_GAMES_LEADERBOARD_PLAN.md # Optional Play Games global leaderboard plan
├─ test_logic.js            # Headless core-logic tests
└─ dom_smoke.js             # Full-runtime DOM smoke test (jsdom)
```

---

## ⚙️ Tuning the game

All balance lives in **`js/config.js`**. Key levers:

- `VILLAGE_BASE_HP` (280) and `VILLAGE_HP_REGION_GROWTH` (2.6) — starting village health and the rise between region tiers.
- `VILLAGE_FIRST_REGION_HP_MULT` (0.35) — makes the first shore shorter before the climb starts.
- `VILLAGE_EARLY_HP_MULT` (`[1, 1.7, 1.7, 2.25, 2.25, 2.25]`) — extra village health for Regions 2–3 (×1.7) and Regions 4–6 (×2.25) so the opening stays meaningful; Region 1 and Region 7+ are unchanged.
- `VILLAGE_HP_PER_INDEX` (0.2) — extra health for later villages in a region, including the boss.
- `BOSS_HP_MULT` (12) — boss health multiplier over a normal village.
- `BOSS_TELL_INTERVAL_S` (8), `BOSS_TELL_WARN_S` (1.6), `BOSS_BRACE_WINDOW_S` (0.5), `BOSS_HEAVY_DPS_MULT` (4) — boss heavy-strike timing, brace window, and unblocked hit size.
- `UNIQUE_DROP_CHANCE` (0.25), `GEAR_SET_CHANCE` (0.14) — unique relic and gear set drop rates. Unique relic affixes roll at Epic tier so the first relic does not flatten the early regions.
- `OFFLINE_MAX_VILLAGES_PER_8H` (60), `OFFLINE_BOSS_PREP_MULT` (2.0), `OFFLINE_DROP_CHANCE` (0.22) — offline march cap, how much boss HP the crew needs before it will attack a lair, and gear find rate while away.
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
- ✅ Weekly Leaderboard (Weekly Saga Challenge) in the Saga tab, Settings → Help, Summary and the Saga Chart: named board of up to 10 friend rivals, 3 weekly House rivals, last week recap, past weeks, all-time best, copy code, share card PNG, invite link and invite QR, live rival target during a run, locked-card hint, rival race flags on the Saga Chart (no server)
- ✅ Weekly event boss on the Saga Chart (4 rotating bosses, weekly rule, one reward per UTC week, retry after retreat, reward preview and week timer, Hall of Legends trophies) and cloud sync code QR
- ✅ Saga Guide, one-time unlock tips, always-visible Valhalla box (LOCKED / OPEN / READY), Region milestones every 5 regions, duel and event-boss daily quests, achievements and Saga Path chapters
- ✅ Invite polish: Paste friend-code button, Invite link QR / Score code QR labels, Share QR PNG; Report a Problem adds the last 5 script errors; haptics skip blocked browser calls
- ✅ Release check script (`npm run check:release`) for version, build number, service worker cache and docs
- ✅ Report a Problem (copies version, device and play details); weekly challenge local reminder
- ✅ Icon Legend in Settings → Help, Summary, Odin's Shrine and the Weekly Leaderboard (top bar, HUD, buttons, Saga Chart, modifiers, Rune Storms, routes, specialists, battle abilities) with row links from the storm banner, modifier badge and Saga Chart
- ✅ Guided first-week Saga Path with rewards and staged reveals
- ✅ Real offline raids: Away Goals (Gold/Depth/Loot), march with caches/lairs/loot, report timeline
- ✅ Unique relics (10 boss-drop trophies with special powers) + gear set bonuses (3 sets, 2- and 3-piece)
- ✅ Region oaths (5 rule twists per region) + recurring rival Jarl + Saga Chronicle
- ✅ Earned cosmetics: 5 ship skins and 6 titles (no purchases)
- ✅ WebP runtime art pass + automated balance bot
- ✅ Versioned saves with migrations + migration tests
- ✅ Rival Jarl ambush duels (once per region, one rule per rival)
- ✅ Brace-window cue (tick, vibration, white ring, BRACE hint) + reactive music tension
- ✅ Warband battle actions (berserker lunge, archer arrows, shieldmaiden guard)
- ✅ Text Size setting (Normal / Large) and native share for Weekly Saga scores

**Planned next:**
- Play Games Services global leaderboards & achievements (optional, needs Play Console setup; plan in [PLAY_GAMES_LEADERBOARD_PLAN.md](PLAY_GAMES_LEADERBOARD_PLAN.md); the in-game Weekly Leaderboard already ships without a server)
- Android App Links (`https://` invite links opening the app) after the public web URL and Android signing SHA-256 fingerprint are ready; the web invite link already opens the browser game with the rival code filled in
- Full localization (plan in [LOCALIZATION_PLAN.md](LOCALIZATION_PLAN.md); needs translators and native review)
- Event regions (the weekly event boss now ships on the Saga Chart)
- Localized strings (i18n)
- More one-time shop packs (cosmetic or supporter packs) beside Odin's Favor; earned cosmetics stay earnable

---

## 📜 Credits & license

- **Game design & code:** New Era Studios LLC
- **Art:** AI-generated Norse illustrations, restyled into 16-bit Sega Genesis pixel art
- **Fonts:** Pixelify Sans (© The Pixelify Sans Project Authors) and Silkscreen (© The Silkscreen Project Authors), SIL Open Font License 1.1 — licence texts in `assets/fonts/`
- Proprietary — **All rights reserved, © New Era Studios LLC.** Not for redistribution.
