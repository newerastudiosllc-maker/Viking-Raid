# 🏪 Viking Raid — Google Play store listing kit

Ready-to-paste copy and answers for Google Play Console. All assets are in the repo.

## App identity
- **App name:** Viking Raid
- **Package:** `com.newerastudios.vikingraid`
- **Developer:** New Era Studios LLC
- **Contact email:** newerastudiosllc@gmail.com
- **Category:** Games → Role Playing (secondary: Strategy / Casual)
- **Tags:** idle, incremental, RPG, Viking, clicker
- **Price:** Free, with one optional in-app product (`yields_x3`, $0.99). This release has no ads.
- **Privacy Policy URL (after GitHub Pages is on):** `https://newerastudiosllc-maker.github.io/Viking-Raid/privacy.html`
- **Landing page:** `https://newerastudiosllc-maker.github.io/Viking-Raid/`

## Store listing copy

**Short description (≤80 characters):**
> Plunder, level and set sail in this epic Viking idle RPG.

(57 characters.)

**Full description (≤4000 characters):**
> Sail the northern seas as a Viking chieftain. Tap to raid, grow your warband, forge better gear and set sail for new lands. Viking Raid is a deep idle RPG that plays offline, in short bursts or while your crew raids without you.
>
> ⚔️ RAID AND GROW
> Tap the shore to strike, and let your warband fight on its own. Clear coastal villages, defeat regional Jarls and push into harder shores with new weather, enemies and bosses.
>
> 🎒 LOOT AND RUNES
> Find gear in six rarity tiers with rolled magical affixes. Equip weapons, helms, armor and relics, complete gear sets, hunt ten unique relics, then salvage spare loot into runes and enchant your best pieces.
>
> 🔨 FORGE AND HERO
> Spend gold on compounding forge upgrades and assign stat points to Strength, Leadership, Vitality and Fortune. Unlock and fire four battle abilities, including Ragnarök and Shield Wall.
>
> 🌀 SAGA AND VALHALLA
> Reach a new land to Set Sail (prestige) and earn Saga Shards for permanent bonuses. Ascend to Valhalla for Marks and godly boons that never reset. Each run climbs faster and deeper.
>
> 🌙 PLAYS WHILE YOU ARE AWAY
> Your crew keeps raiding while you are gone. Choose an Away Goal (Gold, Depth or Loot), then read the Away Report when you return.
>
> 🏆 WEEKLY SAGA CHALLENGE
> Every week brings a fresh seeded run with one shared twist. Race a friend's score code, climb your personal history and share your result. No account needed.
>
> 🏛️ HALL OF LEGENDS
> Record every Jarl slain, every rarity found and every curse faced. Earn titles, ship skins, collection rewards and a Saga Chronicle of your deeds.
>
> 🪙 DAILY REASONS TO RETURN
> Daily Saga Quests, a Daily Raid Chest, a Boss Bounty of the Day, Rune Storm weekends, local reminders and a free 30-day Season Pass.
>
> 📴 OFFLINE FIRST
> No account or sign-in needed. Your save stays on your phone, with a rolling backup and export codes you control.
>
> ⚡ ODIN'S FAVOR
> Optional one-time $0.99 purchase gives 24 hours of ×3 gold, XP and rune yields. Buy again to add more time.
>
> Viking Raid is free to play. It has one optional in-app purchase.

Before publishing:
- This copy matches the v1.13.0 release: no AdMob/UMP SDK, ads off, Firebase off, Play Games leaderboards off. In Play Console, set **Ads** = No and **Data safety** = No data collected.
- If you later add AdMob, Firebase or Play Games, update the copy, the Ads answer and the Data safety form before you release that update.

## Graphics to upload

| Asset | File | Notes |
|---|---|---|
| App icon | `assets/icon-512.png` | 512×512 PNG (alpha is fully opaque) |
| Feature graphic | `screenshots/feature_graphic.png` | 1024×500 PNG |
| Phone screenshots | `screenshots/01_splash.png` … `11_valhalla.png` | 1080×2340 PNG, 11 shots (upload at least 4; Play accepts 2–8 per device type, so pick your best 8) |
| 512×512 Play icon | `assets/icon-512.png` | Same file |

Recommended screenshot order: `02_raid.png`, `03_boss.png`, `04_forest.png`, `09_map.png`, `07_warband.png`, `06_modifier.png`, `08_routes.png`, `11_valhalla.png`.

## Play Console setup answers

**App access:** All functionality is available without special access. No login is required.

**Ads:** Select **No**. This release does not include the AdMob SDK and shows no ads. If you add ads in a later update, select **Yes**, restore the AdMob plugin and SDKs, and update the Data safety form and privacy policy first.

**Content rating questionnaire (typical answers):**
- Category: Game
- Violence: Cartoon or fantasy violence (stylized Viking raids, no blood/gore)
- Sexuality, nudity: No
- Language: No
- Controlled substances: No
- Gambling, real-money contests: No (the optional purchase is a fixed-time in-game boost, not a randomized item or wager)
- User interaction / sharing: Users can share scores and boss cards through the device share sheet; no uncensored user-generated content
- Location sharing: No
- Digital purchases: Yes (in-app purchase `yields_x3`)

Expected rating: Teen / PEGI 12 / USK 12 (fantasy violence), not designed for children under 13.

**Target audience:** 13+ (not primarily child-directed). Do not opt in to Families.

**Data safety (v1.13.0 release: no AdMob/UMP SDK, Firebase off, Play Games leaderboards off):**
- Data collected: **No**
- Data shared: **No**
- Data processed ephemerally: No
- Security: No account; local save stays on device.
- The release AAB contains no AdMob or User Messaging Platform SDK and does not declare the advertising-ID permission.
- If you add optional services in a later update, update this form first:
  - **AdMob (only if added later):** device or other IDs (advertising ID, app set ID), approximate location (IP), app interactions, diagnostics/crash logs; collected and shared for advertising, analytics and fraud prevention; encrypted in transit.
  - **Firebase cloud save / Invite a Friend / Friends / Guild Longship (Phase 7):** game save data and anonymous Firebase ID; collected for app functionality; not used for ads; encrypted in transit; user can disconnect in Settings.
  - **Google Play Games leaderboards (Phase 9):** player ID and scores/actions; collected/shared through Google Play Games for app functionality.

**Government apps:** No. **Financial features:** No. **Health:** No.

**In-app products:**
- Product ID: `yields_x3`
- Name: Odin's Favor — 24h ×3 Yields
- Description: 24 hours of ×3 gold, XP and runes
- Price: $0.99 USD (set local prices in Console)
- Type: In-app product (normal consumable-style product; the app consumes each purchase so it can be bought again)

**App updates:** Release builds use Google Play In-App Updates and the Play Store page. Do not ship the debug APK to Play.

## Release notes (What's New in Play Console)
```
v1.13.0
- Google Play update check: Settings → Check for Updates opens Google Play's update screen
- Daily Raid Chest, Boss Bounty, Rune Shop, Gear Loadouts and free Season Pass
- Weekly Saga Challenge, Hall collection rewards and level unlocks
- Level unlocks, Hall collection rewards and tighter invite rules
- Save and progress stay safe through updates
```
