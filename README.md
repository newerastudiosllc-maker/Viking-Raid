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
- **☁ Optional cloud save** — link a 16-character sync code across two devices (Firebase anonymous auth + Firestore, no account or email). Nothing loads until you link a code. After linking, the game checks for a newer cloud save at boot, and auto-upload pauses while a newer cloud copy is waiting. Erase All Progress disconnects the local link; the cloud copy stays. Full setup is below.
- **🔔 Local reminders** — optional reminders for daily quest resets, the Friday Rune Storm, the Monday Weekly Challenge reset (Monday 00:05 UTC), and the Away Report after 2 hours away. Uses Capacitor Local Notifications on Android and the browser Notification API on web. No server or push service. On Android, schedules repeat even while the app is closed (14 days of daily reminders, 8 weeks of storm reminders and 4 weekly reset reminders are laid out each time the app opens, and refreshed on each open). On the web, reminders fire only while the page or installed app stays open, and are rebuilt on each open.
- **Accessibility & comfort** — **Reduce Motion** turns off screen shake, burst particles, flashes, and ambient CSS animation; **Battery Saver** caps visual rendering at 30fps (on any screen refresh rate), lowers pixel density, and thins weather; **Haptics** can be turned off; every rarity has a distinct glyph (● ◆ ▲ ★ ✦ ✹) so rarity never depends on color alone; **Text Size** (Normal / Large) scales panel and modal text.
- **Next goal guide** — a small card on the raid screen points to the closest ability, unit, or Set Sail unlock, region boss, or upgrade. Its button jumps straight to the right tab or opens the Saga Chart.
- **Returning-player catch-up** — a break of 24h or more grants a 30-minute **Welcome-back boost** (+50% gold and XP from raids); its timer starts when you begin play. **Mimir's Vigil** (Valhalla boon) adds +8h to the offline progress cap per rank, up to 32h, and raises offline rewards in step. You can also choose an **Away Goal** in Settings (Gold, Depth, or Loot) to steer what the crew does while you are gone. A broken daily streak can be repaired once per UTC week in the Daily Quests window; the offer stays open through that week until used, and the repair restores the streak you had before the break.
- **Android Back button** — Back closes the onboarding coach, the top open window (Settings, Saga Chart, Daily Quests, and other modals), or a non-Raid tab. On the Raid screen, Back asks before leaving the app, then saves your progress. Uses `@capacitor/app` on Android.
- **New version ready notice** — the game checks for a new offline cache at launch and whenever the app returns to the foreground. When one finishes installing, a "New version ready — Reload" bar stays in the HUD until you reload. Reload saves your progress, waits for the new service worker to take control, then reloads once. First installs show no notice. This notice is for the web/PWA build; native Android updates come from the Play Store.
- **App updates** — Android builds installed from Google Play check Google Play for a newer version (Settings → Check for Updates, plus a silent check on launch and when you return to the app). Update via Google Play opens Google Play's update screen (immediate when allowed, otherwise flexible); Open Google Play opens the store page as a fallback. Google Play also updates the app automatically when the phone has automatic updates on. The Play build never downloads an update file itself and does not ask for the install-packages permission. Debug APK builds installed outside Google Play keep the GitHub updater: they check the newest debug release, download the APK in the app and open the phone installer. The browser/PWA version uses the service-worker reload notice above.
- **Loot lock & comparison** — lock items so bulk salvage and auto-salvage skip them. Selecting an item shows the real change to Tap Damage, Crew DPS, Longship HP, Crit, Gold, Regen, and Damage Reduction before you equip it.
- **⚔ Weekly Saga Challenge + rivals** — a fresh deterministic run each UTC week with the same starting gold and seeded world for everyone. No offline progress and no prestige: the score is how deep you raid. Best runs are kept per week and produce a shareable code such as `VRWC-261221-R4-V7-L18`. Paste a friend's code (current week only) to race their run on a two-lane track in the challenge window and the Saga Chart; a red rival flag shows their depth beside your faint personal-best flag. Share Score Code opens the device share sheet with your best result and code (it copies the code instead if the device has no share sheet). No server is needed. A run is a closed economy: Saga Path rewards and offline progress are off during the challenge, and only a run with at least one cleared village counts toward titles, achievements, and the Saga Path.
- **📤 Weekly share reward** — the first share of a week pays a small reward in the main saga (4 runes plus gold equal to 3 villages at your region). Share the Weekly Challenge score code or the saga summary from the Summary tab; both work, and the reward can only be claimed once per UTC week. Weekly Challenge runs pay nothing, so every run stays fair. `CHALLENGE_SHARE_RUNES` and `CHALLENGE_SHARE_GOLD_FACTOR` in `config.js` set the amounts. Shared score codes and saga summaries also carry a link to the game on Google Play (`SHARE_URL` in `config.js`; set it to `""` to share text only).
- **🏆 Hall of Champions** — the Weekly Challenge window lists your past weekly bests, newest first (up to 8 weeks), with week label, deepest region, village, level and score code. The current week is marked with ⚔.
- **🌍 Play Games leaderboards (optional)** — in the Google Play app, your Weekly Challenge best posts to a **weekly** Play Games leaderboard and your deepest main-saga region posts to an **all-time** leaderboard. Open them with the Weekly Challenge window buttons. Scores are stored by Google Play Games; the game runs no server, and the web build hides the boards with a short note. Leaderboards need the Play Games Services v2 SDK, a Play Games project ID and two leaderboard IDs (see `LAUNCH_CHECKLIST.md`); until those are set the buttons stay hidden and every call fails soft.
- **🛤 Saga Path** — the guided first week. Eight chapters unlock in order (first raid, Forge, first Jarl, first route, cache, warband, Set Sail, Weekly Saga), each with a goal, a progress bar, and a reward in gold, runes, or shards. Chapters reveal systems as they become relevant: Rune Storms after the route chapter, the Weekly Challenge after the cache chapter, Valhalla after the first prestige. The 🛤 HUD button opens the chapter list.
- **🤝 Region oaths** — at every route choice (new region, from region 2) swear an optional oath that twists the rules for that region: Open Hand seals Shield Wall for +2 boss runes and +30% chest gold; Red Mist seals Ragnarök for 25% shorter cooldowns; Ironbound bosses skip stagger and enrage at 50% (boss loot +1 rarity); Fair Wind seals auto-heal for +25% drops and +15% gold. Oaths end when the region's boss falls or on prestige.
- **🏴 Rival Jarl & Saga Chronicle** — every save has a recurring rival Jarl (Hrafn, Sigrun, or Bjarke) who taunts you at boss lairs and returns with a new line every time you slay him. From region 2, the Saga Chart also offers an optional **duel** with him once per region: each rival brings one rule (Hrafn's Unbroken: no crits unless Valkyrie's Wrath is active; Sigrun's Wolf Pack: the rival hits 30% harder; Bjarke's Iron Wall: the rival has 50% more health). A win pays runes, plunder and a Saga Chronicle line; a retreat spends the ambush for that region and writes a line too. Boss kills (in play or sacked by the crew while away) and finished Weekly runs write lines into the Saga Chronicle in the Hall of Legends. Unique relics are locked trophies: they cannot be sold or salvaged.
- **🎨 Earned ship skins & titles** — five longship accent skins (Storm-Grey, Frostwolf, Ember-Tide, Goldenthane, Runebound) and six titles unlock from deeds (bosses, caches, prestige, unique relics, challenge runs, level 50). Equip them in the Hall; the skin accent recolours combat effects too. No purchases.
- **⚡ Odin's Favor (24-hour in-app purchase)** — $0.99 through Google Play buys **24 hours** of ×3 gold, XP and rune yields from villages, boss lairs, treasure caches, the Jarl's Chest, rival duels and offline hauls. Tap the ⚡ button in the top bar; the HUD shows a ×3 badge and the sheet shows the time left. Buy again while active to add 24 more hours. The end time is saved so the timer runs offline, and Google Play restores unclaimed purchases on launch or with Restore Purchase. Cloud download, save import and upload keep the later end time, so time bought on one device is not lost when two saves meet. Weekly Challenge runs stay ×1 so every score is fair; Saga Shards and Marks of Valhalla are not multiplied. Product ID: `yields_x3`, a **consumable** in-app product (Google Play Billing 7.1.1 through the native `PlayBilling` plugin, which consumes each purchase so it can be bought again). The web build has no billing and shows the sheet as Play-only.
- **🎬 Rewarded video ads (optional, Google AdMob)** — in the Google Play app, the ⚡ sheet offers a free option: watch a short video and get **1 💎 gem**, up to **3 videos a day** (`AD_DAILY_LIMIT`; the count resets at 00:00 UTC). Spend gems in the Chieftain tab to buy stat points for Strength, Leadership, Vitality or Fortune (`GEM_STAT_COST`). Ads pay gems only; gold and XP yields stay ×1. A video closed early or that fails to load pays nothing and does not use a daily video. Ad videos are off during Weekly Challenge runs (every score stays fair). Google's consent form (UMP) is shown when required, and players can change or withdraw ad consent in the game (⚡ → Privacy options). The web build hides the option with a short note, and every call fails soft. Product setup: see `LAUNCH_CHECKLIST.md` Phase 10. The Android build now needs minSdk 24 (Android 7.0+), compileSdk 35, Android Gradle Plugin 8.7.3 and Gradle 8.9 for the ads SDK.
- **🤝 Invite a Friend (optional, uses the Firebase cloud setup)** — Settings → Invite a Friend gives each player a personal invite code. A friend enters it once per device. Both players get gold (equal to 10 villages at their own region) and 5 runes (`INVITE_REWARD_GOLD_FACTOR`, `INVITE_REWARD_RUNES`). One code per save, and one code per device (wiping the save does not reset it); up to 10 friends paid per invite code (`INVITE_MAX_REWARDS`). The inviter's payout is one Firestore transaction, so two linked devices cannot both get paid for the same friend. Invites are off during Weekly Challenge runs. The invite code is separate from the cloud sync code, so sharing it does not share your save. The section shows a note and stays off until Firebase is set up.
- **🔓 Level unlocks** — optional features open in a gradual order of level: Daily Raid Chest (Lv 2), Boss Bounty (Lv 3), Rune Shop (Lv 4), Friends List (Lv 5), Gear Loadouts (Lv 6), Season Pass (Lv 8) and Guild Longship (Lv 10). A locked feature shows a short note with its level. The Summary tab lists every step. Unlocks use the best level ever reached, so Set Sail and Valhalla never lock a feature again. The Weekly Challenge runs at level 1, so all stay off there.
- **🪙 Daily Raid Chest** — clear 3 villages in a UTC day (`DAILY_CHEST_GOAL`) to fill the chest, then claim it in Daily Quests for gold and runes. Claim on back-to-back days to grow the chest streak; every 7th day also pays a gem.
- **🎯 Boss Bounty of the Day** — the first boss lair you sack each UTC day pays double runes (`BOUNTY_RUNE_MULT`). The Daily Quests window shows if it is ready or claimed.
- **🎁 Collection Rewards** — the Hall of Legends pays one-time rewards for milestones: 3 unique relics, all 10 relics, 5 different Jarls, all 6 rarities, and every village curse. Some also unlock a title.
- **🌪️ Weekly Challenge mutators** — each weekly run has one twist (Blood Tide, Swift Winds, Old Gods' Silence, Golden Hoard, Long Saga), picked from the UTC week key so every player gets the same one. Twists only apply in the challenge.
- **🏆 Boss kill battle card** — after a boss lair clear, the Summary tab can share a short card with its name, region, your level and clear time.
- **🔮 Rune Shop** — the Hoard tab sells permanent perks for runes: Rune Edge (tap damage), Rune Greed (gold) and Rune Rest (away cap). Each level costs more runes and stops at its cap. Perks apply in the main saga only, not in Weekly Challenge runs.
- **🎒 Gear Loadouts** — save your equipped items as Raid Set and Gold Set in the Hoard tab, then tap Equip to swap every slot at once. Switching keeps every item. Off in Weekly Challenge runs.
- **🏅 Season Pass** — a free 30-day track in the Saga tab. Claim daily quests (+2), the Daily Raid Chest (+3) and the first Weekly Challenge result each week (+10) to earn points. Claim rewards as you reach 10 tiers; the last tier unlocks the Season Champion title. A new season resets points and claims but keeps the title.
- **🛡 Friends list (needs Firebase)** — Settings shows your friends with their deepest region and level. Friends are the players who entered your invite code and the owner of the code you entered. Tap Refresh Friends to update. Off in Weekly Challenge runs.
- **⛵ Guild Longship (needs Firebase)** — Start a Longship or join one with a code (up to 12 raiders). The crew shares a weekly goal of 50 villages cleared; when the crew fills it, each member can claim a shared chest once per UTC week (gold and runes). Only active village clears count toward the week. Off in Weekly Challenge runs.
- **🎒 Away goals & real offline raids** — pick how the crew raids while you are gone in Settings: Gold (+30% gold, slower march), Depth (+50% march pace), or Loot (+60% gear drops, −10% gold). The crew now really marches: it clears villages, opens caches, sacks boss lairs, collects runes and gear until the time budget or a boss wall stops it (it never auto-fights a boss it cannot finish). If the crew crosses into a new region it ends your old oath, returns to the calm route, and offers a fresh route choice when you return. The Away Report lists the goal, cleared villages, caches, lairs, runes, loot brought home, your new position, the boss holding you back, and a timestamped timeline.
- **Sega Genesis (16-bit) pixel-art look** — the whole game is styled as a Mega Drive cartridge. Scenes and the Saga map are 160×287 pixel art, the logo 144×78, the old hero portrait 72×128, ability/unit icons 32×32, route icons 56×56, tab icons 24×24 and HUD icons 12×12, all quantised to the Mega Drive 9-bit palette (512 colours, 3 bits per channel, ordered dithering) and shipped as small lossless WebP files (the painted sources stay in git history; `scripts/genesis-art.py` re-quantises each image in its `JOBS` list from the pre-Genesis originals and rewrites it in `assets/` in place, so run it after any art change). The canvas draws hand-made shaded sprites — a 32×32 horned chieftain (fur mantle, round shield, bearded axe), a 32×32 iron raider, a 36×36 boss warlord with a great double axe, plus the longship bar, skull/crossed-axes emblems and stepped pixel rings — with nearest-neighbour scaling. On the raid screen the village name and HP bar sit in a plate under the HUD; the hero and foe fight in front of the open scene, above a quiet dark deck strip at the bottom. The tap sigil and the longship bar sit in that strip, just above the Next Goal card, so the thumb that taps there stays below the fighters and the scene. Damage numbers pop on the raider, and the boss banner, boss state pill, combo meter and Plunder Frenzy stack under the plate. Combat and emblem effects use flat Mega Drive colours (only the short full-screen frenzy/flash/region-wipe overlays still fade). The UI uses local `Pixelify Sans` + `Silkscreen` pixel fonts (SIL OFL, in `assets/fonts/`), square corners, deep-blue panels with gold bevels, chunky drop shadows and Mega Drive colours, with no web fonts fetched. Fully offline: only the optional cloud save and the optional Play Games leaderboards use the network.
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
npm install            # pulls jsdom for the DOM test and the Firebase test tools
npm test               # runs both suites
#   • test_logic.js  — 735 core-simulation assertions (combat, leveling, upgrades, loot, runes, daily quests, combo, achievements, modifiers, Ragnarök, boss mechanics, boss tells/brace, warband units, expedition routes, region oaths, saga chart map, plunder frenzy, hall of legends, rune storms, valhalla ascension, returning-player catch-up, prestige, offline goals & march, save backup/recovery, loot locks/compare, unique relics & gear sets, weekly challenge, rival codes, rival Jarl & chronicle, skins & titles, challenge isolation & offline region crossing, weekly share reward, challenge history, Play Games leaderboard bridge, rewarded video gems & daily limit, gem stat points, invite a friend, daily chest, boss bounty, collection rewards, challenge twists, boss card, rune shop, gear loadouts, season pass, friends list, guild longship, cloud doc ids, level unlocks, ad privacy options, Google Play update flow)
#   • dom_smoke.js   — 123 full-runtime checks in a real DOM (jsdom) with mocked canvas/audio
npm run test:firebase  # Firestore rules + live friends/guild calls against the Firebase emulators (needs Java 11+ on PATH; the script checks Java, then .tools/)
#   • test_firestore_rules.js — 68 Firestore rules checks (saves, invites, invitePlayers, profiles, guilds)
#   • test_cloud_live.js      — 72 live checks driving js/cloud.js and State/Sys helpers for several players: friends list, Guild Longship, invite claiming, cloud save upload/download and multi-device sync
npm run balance        # optional balance report (bot plays to region 12 through prestige and Valhalla; add --strict to fail on stalls, walls, or easy early regions)
```

The Firebase tests start and stop the Firestore emulator on port 8080 and the Auth emulator on port 9099 (`firebase.json`), load `firestore.rules`, and run with a demo project ID, so they need no real Firebase project or keys. `js/cloud.js` supports an `emulator: { host, firestorePort, authPort }` block in the cloud config and an injected SDK (`window.VR_CLOUD_SDK`), which the live test uses to run the real cloud calls. The live suite covers friends profiles and the invite owner link, Guild Longship create/find/sync and the weekly chest, invite claiming (skip list, reward cap across devices, an atomic claim race between two devices, local reward only after a server claim, one invite per device/user), cloud save upload/download, later paid boost time and higher gems kept, and multi-device merge of invite claims, friends, collection rewards, Rune Shop perks, Season points, guild clears and best level. Document IDs for cloud saves, invite codes and guild codes hash the full namespaced code, so different codes never share a Firestore document.

---

## ☁ Optional cloud save setup

Cloud save is off by default. The game is fully playable offline without it.

1. Create a free **Firebase** project and a **Firestore Database**.
2. In Firebase Authentication → Sign-in method, enable **Anonymous**.
3. In Firebase Project settings → Your apps → Web app, copy the config.
4. Copy `js/cloud-config.example.js` to `js/cloud-config.js` and paste the config values. That file is gitignored.
5. Set Firestore rules so signed-in players can read/write their own save documents (the same rules live in `firestore.rules`):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /saves/{docId} {
      allow read, write: if request.auth != null;
    }
    match /invites/{docId} {
      allow read: if request.auth != null;
      // First write: a player adds only its own entry, or the inviter
      // creates the document as its owner.
      allow create: if request.auth != null && (
        (request.resource.data.keys().hasOnly(['entries'])
          && request.resource.data.entries.size() == 1
          && request.resource.data.entries.keys().hasOnly([request.auth.uid]))
        || (request.resource.data.keys().hasOnly(['owner'])
          && request.resource.data.owner == request.auth.uid)
      );
      allow update: if request.auth != null
        // Only entries, owner and claimed may change.
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['entries', 'owner', 'claimed'])
        // Any signed-in player may add or change only its own entry.
        && request.resource.data.get('entries', {}).diff(resource.data.get('entries', {})).affectedKeys().hasOnly([request.auth.uid])
        // Owner is set once and never changed or removed.
        && (
          request.resource.data.get('owner', '') == resource.data.get('owner', '')
          || (resource.data.get('owner', '') == '' && request.resource.data.get('owner', '') == request.auth.uid)
        )
        // Only the owner can mark friends paid (change claimed).
        && (
          request.resource.data.get('claimed', {}).diff(resource.data.get('claimed', {})).affectedKeys().size() == 0
          || request.resource.data.get('owner', '') == request.auth.uid
        );
    }
    match /invitePlayers/{uid} {
      allow read, create: if request.auth != null && request.auth.uid == uid;
    }
    match /profiles/{uid} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
    match /guilds/{docId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.owner == request.auth.uid
        && request.resource.data.members.size() <= 12;
      allow update: if request.auth != null
        && request.resource.data.owner == resource.data.owner
        && request.resource.data.members.size() <= 12
        && request.resource.data.members.diff(resource.data.members).affectedKeys().hasOnly([request.auth.uid])
        && request.resource.data.get('claims', {}).diff(resource.data.get('claims', {})).affectedKeys().hasOnly([request.auth.uid]);
    }
  }
}
```

In the game: **Settings → Cloud Save → New Code**, then **Upload**. Enter the same code on another device and tap **Link & Sync** (or **Download**). The sync code is the secret; anyone who has it can access that cloud save, so treat it like a password. Saves auto-upload at most once per minute while linked and online.

Safety: **Link & Sync** reads the cloud copy first and asks before replacing local progress. A cloud download or import keeps the later Odin's Favor end time from either save; an upload reads the cloud copy first and keeps its later end time too. A new code asks before creating a cloud save. The device links a code only after a confirmed download or a successful upload. If a newer cloud save exists at launch, auto-upload pauses until you download it or upload on purpose. **Erase All Progress** unlinks this device but leaves the cloud copy. Remember to update the Play Store **Data safety** form if you enable this (and also declare the Play Games leaderboard data described in `LAUNCH_CHECKLIST.md`).

Invite a Friend uses the same Firebase setup. The invitee writes its anonymous Firebase ID under the friend's invite code in `/invites` and once under `/invitePlayers/{uid}`. The friend's device claims new entries in one Firestore transaction (mark paid, then pay locally), so two linked devices cannot both be paid for the same friend. A device that already entered a code is blocked by a local flag outside the save (so wiping the save does not reset it) and by the `/invitePlayers` record. The invite code is a separate random code (not the cloud sync code). If Firebase is not set up, the Invite a Friend section shows a note and its buttons stay off. Existing Firebase setups must replace the `/invites` rule and add the `/invitePlayers`, `/profiles` and `/guilds` rules to their Firestore rules. In `/invites`, a signed-in player can add only its own entry, the owner is set once, and only the owner can mark friends paid.

Friends and Guild Longship use the same Firebase setup. Friends come from invite codes: when you tap Refresh Friends, the game writes a small public profile at `/profiles/{uid}` (generated raider name, deepest region, level — no email or real name) and marks its invite code document with `owner`. Your friends list shows the players who entered your invite code and the owner of the friend code you entered. A Guild Longship is a shared `/guilds/{docId}` record keyed by a Longship code. Each member writes only its own entry, and the shared chest claim is one Firestore transaction so a member is paid at most once per UTC week. The crew goal is 50 villages per UTC week, with up to 12 members. Friends and guilds are off in the Weekly Challenge. If Firebase is not set up, both sections show a note and their buttons stay off.

---

## 💳 In-app purchase setup (Odin's Favor)

The game includes one Google Play in-app product: `yields_x3` — a $0.99 **consumable** purchase that gives 24 hours of ×3 gold, XP and rune yields (not in the Weekly Challenge). Buying again adds 24 more hours. The native `PlayBilling` plugin uses Google Play Billing Library 7.1.1 and consumes each finished purchase so it can be bought again. Purchases only work in a build installed from Google Play with the same signing key. In Play Console, create it as a normal **In-app product** (consumables are not subscriptions; no extra setting is needed).

1. Play Console → **Setup → Payments profile**: complete the merchant account.
2. Upload a signed AAB to **Internal testing**.
3. Play Console → **Monetize → Products → In-app products → Create product**. Product ID: `yields_x3` (must match `CONFIG.SHOP_YIELDS_X3_ID`). Name: "Odin's Favor — 24h ×3 Yields". Set the price ($0.99 USD; Google sets local prices). **Activate** the product.
4. **Setup → License testing**: add your Google account. Test purchases use a test card and cost nothing.
5. Install from the internal testing link, tap ⚡, buy, check the ×3 badge and the 24h timer. Buy again to confirm a second purchase adds another 24 hours. Reinstall and tap **Restore Purchase** to claim any purchase that was not consumed yet.

A sideloaded debug APK cannot sell: the ⚡ sheet shows the Play-only note or "This item is not for sale yet" until the product is active for the installed build. The price shown in the button comes from Google Play; `$0.99` is only the fallback.

## 🎬 Rewarded video ads setup (optional, Google AdMob)

The game ships one rewarded ad slot: watch a short video for 1 💎 gem, up to 3 videos a day (resets at 00:00 UTC). Gems buy stat points in the Chieftain tab. It needs Google AdMob and the Google Play app. Full steps are in `LAUNCH_CHECKLIST.md` **Phase 10**. The short version:

1. Create an AdMob account and app (`ca-app-pub-…~…` app ID) and one **Rewarded** ad unit (`ca-app-pub-…/…`).
2. Paste the app ID into `android/app/src/main/res/values/strings.xml` → `admob_app_id` (replace Google's sample test ID).
3. Paste the rewarded ad unit ID into `js/config.js` → `AD_REWARDED_UNIT_ID`.
4. In AdMob → **Privacy & messaging**, create a consent message (needed for EEA users). The app shows Google's UMP consent form automatically when required.
5. Update the Play Console **Data safety** form and your privacy policy for ads (see Phase 10).

Until the unit ID is set, the ad button stays hidden/disabled with a short note. The test unit ID `ca-app-pub-3940256099942544/5224354917` shows test ads only and pays nothing.

## 📦 Build for the Google Play Store (Android AAB)

The Android project is in `android/` (Capacitor + the native plugins). The release build is a **signed Android App Bundle** built by `.github/workflows/release-aab.yml`. Upload the AAB in **Google Play Console → Production → Create new release** under **New Era Studios LLC**. Store copy and Play Console answers are in [`STORE_LISTING.md`](STORE_LISTING.md).

### One-time signing setup (do once, keep forever)

1. Run `bash scripts/create-upload-keystore.sh` on your computer (needs JDK 17+). It creates `android/vikingraid-upload.keystore` and `android/keystore.properties` (both gitignored). Keep a secure backup: this key identifies your app. Turn on **Play App Signing** on the first upload so Google can help if the upload key is lost.
2. Add four repository secrets in GitHub → **Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64` — output of `base64 -w0 android/vikingraid-upload.keystore`
   - `ANDROID_KEYSTORE_PASSWORD` — the keystore password
   - `ANDROID_KEY_ALIAS` — `vikingraid`
   - `ANDROID_KEY_PASSWORD` — the key password (same as the keystore password by default)

The Play release build does **not** include `REQUEST_INSTALL_PACKAGES` or the APK updater; it updates through Google Play In-App Updates (`PlayUpdatePlugin.java`, `com.google.android.play:app-update:2.1.0`). The debug APK keeps the direct GitHub updater and is only for sideload testing.

### Release an update

1. Bump `"version"` in `package.json` (for example `1.13.0` → `1.14.0`) and add a `WHATS_NEW` entry in `js/data.js`.
2. Commit and push. Then tag and push the tag:
   ```bash
   git tag v1.14.0
   git push origin v1.14.0
   ```
3. The **Release AAB** workflow runs tests + balance gate, stamps the version, builds the web bundle, builds the signed AAB and checks that it is signed and has no install-packages permission.
4. Download `app-release.aab` from the workflow run's **Artifacts** section and upload it in Play Console → Production → Create new release. You can also start the workflow by hand from **Actions → Release AAB → Run workflow**.

`versionName` comes from `package.json`. The Play `versionCode` is computed as `major*1000000 + minor*1000 + patch` (`1.13.0` → `1013000`), so every version bump gives a higher code. The Debug APK workflow uses its own build numbers (`100 + run number`); uninstall a debug APK before installing the Play build because the signatures differ.

### Local build (optional)

With JDK 17 and Android SDK platform 35 + build-tools 35.0.0 installed and `ANDROID_HOME` set:

```bash
npm run build:web
npx cap sync android
cd android && ./gradlew bundleRelease --console=plain
# → app/build/outputs/bundle/release/app-release.aab
#   Signed when android/keystore.properties (or ANDROID_KEYSTORE_* env vars) is present; unsigned otherwise.
```

The debug APK workflow checks `assembleRelease` (unsigned) for minify/R8 errors and publishes `app-debug.apk` to the `debug-latest` GitHub release for sideload testers. It is not the Play upload file.

> **Old WebView compatibility:** Android WebView older than Chromium 87 ignores the CSS `inset` shorthand and older than 84 ignores flexbox `gap`. Keep explicit `top/right/bottom/left` edges on full-screen layers (`#stage`, `#splash`, `.modal`), and add plain margins where spacing matters.

> **Local reminders:** `npm install` includes `@capacitor/local-notifications`, registered by `npx cap sync android`. Reminders are local device notifications only — no Firebase Cloud Messaging or server is needed.

**Android identity (`capacitor.config.json`):** `appId` `com.newerastudios.vikingraid`, `appName` `Viking Raid`.

> The Capacitor WebView serves the bundled `www/` files locally, so the app is **fully offline** with no service-worker dependency.

---

## 🌐 Landing page and privacy policy (ready to host)

`docs/` holds two plain HTML pages with no build step:

- `docs/index.html` — landing page with the Google Play button and a link to the policy.
- `docs/privacy.html` — full privacy policy (local saves, optional cloud save, Play Games leaderboards, reminders, sharing, and ads with the consent choices).

The placeholders are filled in: **New Era Studios LLC**, **January 2, 2027**, **2027**, contact **newerastudiosllc@gmail.com**. Turn on GitHub Pages for the `main` branch `/docs` folder (Settings → Pages → Deploy from a branch → `main` → `/docs`), then paste `https://newerastudiosllc-maker.github.io/Viking-Raid/privacy.html` into Play Console (5.5) and AdMob → Privacy & messaging (10.5). The ads wording alone stays in `PRIVACY_ADMOB_SECTION.md`.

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
├─ STORE_LISTING.md          # Ready-to-paste Play Store copy, data safety and content rating answers
├─ js/
│  ├─ config.js             # ⚙️ All balance constants & formula helpers (TUNE HERE)
│  ├─ data.js               # Static defs: stats, upgrades, saga, regions, names
│  ├─ state.js              # Save/load, offline detection, export/import codes
│  ├─ systems.js            # The simulation: combat, leveling, prestige, offline, loot, weekly challenge RNG
│  ├─ render.js             # Canvas renderer + G.fx particle/shake API (Reduce Motion / Battery Saver aware)
│  ├─ audio.js              # Procedural WebAudio SFX (no asset files)
│  ├─ notify.js             # Local reminders (Capacitor Local Notifications / Web Notifications)
│  ├─ cloud.js              # Optional Firebase cloud save sync + invite-a-friend claims
│  ├─ leaderboard.js        # Optional Play Games leaderboards (weekly + all-time) bridge
│  ├─ ads.js                # Optional rewarded video ads (gems + daily limit) bridge
│  ├─ app-update.js         # Update check: Google Play (release), GitHub APK (debug sideload), web
│  ├─ cloud-config.example.js # Copy to js/cloud-config.js (gitignored) to enable cloud save
│  ├─ ui.js                 # DOM UI controller (HUD, panels, modals, Back handling)
│  ├─ back.js               # Android Back button (Capacitor App plugin)
│  ├─ update.js             # Service-worker update notice + safe reload
│  └─ main.js               # Bootstrap, fixed-timestep loop, event wiring
├─ assets/fonts/            # Local OFL pixel fonts: Pixelify Sans + Silkscreen (with licences)
├─ docs/                    # Ready-to-host landing page (index.html) + privacy policy (privacy.html) for GitHub Pages
├─ android/                 # Capacitor Android project, native plugins and release manifest
├─ scripts/build-web.js     # Copies the game into ./www for Capacitor
├─ scripts/create-upload-keystore.sh # Creates the Play upload key + gitignored keystore.properties
├─ scripts/balance-sim.js   # Automated balance bot / wall detector
├─ .github/workflows/debug-apk.yml  # Sideload debug APK on every push
├─ .github/workflows/release-aab.yml # Signed Play AAB on v* tags or manual run
├─ scripts/genesis-art.py   # Genesis art pass: quantises runtime art (from git commit f888bd7) to the Mega Drive 9-bit palette + HUD pixel icons
├─ firebase.json            # Firebase emulator ports (Firestore 8080, Auth 9099) + rules file
├─ firestore.rules          # Firestore security rules (same block as the README setup)
├─ test_logic.js            # Headless core-logic tests
├─ test_firestore_rules.js  # Firestore rules tests against the emulator
├─ test_cloud_live.js       # Live friends + guild calls against the emulators
├─ test_cloud_live_worker.js # One emulator player for the live cloud test
├─ scripts/test-firebase.js # Starts the emulators and runs both Firebase test files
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
- ✅ Local reminders for daily quests, Rune Storms, Weekly reset, and Away Report
- ✅ Accessibility/comfort: Reduce Motion, Battery Saver, haptics toggle, rarity glyphs
- ✅ Android Back handling and "New version ready" reload notice
- ✅ Returning-player catch-up: welcome-back boost, Mimir's Vigil boon, weekly streak repair
- ✅ Loot lock + real stat comparison
- ✅ Weekly Saga Challenge with deterministic seed and shareable score code
- ✅ Weekly Challenge rival codes (race a friend's run, no server) + personal-best flag on the Saga Chart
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
- ✅ Weekly share reward, Hall of Champions, Play Games leaderboards (weekly + all-time), rewarded video ads (×2 yields for 2h) + v1.3.0 / build 4
- ✅ Weekly reset reminder, Google Play link in shares, ready-to-host landing + privacy pages (`docs/`), release build check in the debug APK workflow + v1.4.0 / build 5
- ✅ Rewarded video ads reworked: up to 3 videos a day pay gems, and gems buy stat points + v1.5.0 / build 6
- ✅ Invite a Friend: share a personal invite code, both players get gold and runes + v1.6.0 / build 7
- ✅ Daily Raid Chest, Boss Bounty, Hall collection rewards, Weekly Challenge twists, boss kill battle card + v1.7.0 / build 8
- ✅ Rune Shop perks, Raid/Gold gear loadouts, free 30-day Season Pass with Season Champion title + v1.8.0 / build 9
- ✅ Firebase friends list + Guild Longship weekly crew goal and shared chest + v1.9.0 / build 10
- ✅ Level unlock track (Lv 2 Daily Raid Chest to Lv 10 Guild Longship), best-level memory through Set Sail and Valhalla, party chest week-boundary fix, invite owner fix for two devices + v1.10.0 / build 11
- ✅ Firestore rules + live emulator tests (friends, guild, invite claiming, cloud saves, multi-device sync); fixed invite and guild document ID collisions (all codes hashed to one doc) + v1.11.0 / build 12
- ✅ Tighter /invites rules: own entry only, owner set once, owner-only paid claims; claim transaction sets owner once + emulator tests + v1.12.0 / build 13
- ✅ Google Play updates: Play In-App Updates in release builds, Open Google Play fallback, Play release manifest drops install-packages permission, signed AAB workflow + v1.13.0 (Play code 1013000)

**Planned next:**
- Play Games Services achievements (leaderboards now ship; see the Play Console setup in `LAUNCH_CHECKLIST.md`)
- Event regions & limited-time bosses
- Localized strings (i18n)
- More one-time shop packs (cosmetic or supporter packs) beside Odin's Favor; earned cosmetics stay earnable

---

## 📜 Credits & license

- **Game design & code:** New Era Studios LLC
- **Art:** AI-generated Norse illustrations, restyled into 16-bit Sega Genesis pixel art
- **Fonts:** Pixelify Sans (© The Pixelify Sans Project Authors) and Silkscreen (© The Silkscreen Project Authors), SIL Open Font License 1.1 — licence texts in `assets/fonts/`
- Proprietary — **All rights reserved, © New Era Studios LLC.** Not for redistribution.
