# 🚀 Viking Raid — Google Play Launch Checklist

> Everything **you** need to do to ship *Viking Raid* to the Google Play Store under
> **New Era Studios LLC** — what to do, **where**, and **what** you need.
> The game code, Capacitor config, build script, icons, and PWA manifest are already done.

Legend: ✅ already done in this repo · 🔲 your action · 💰 may cost money · 🔐 keep secret

---

## Phase 0 — What's already done (no action needed)

| Item | Status |
|---|---|
| Complete offline game (raid loop, leveling, loot, runes, daily quests, prestige) | ✅ |
| PWA manifest + service worker (works offline in the WebView) | ✅ |
| `capacitor.config.json` (appId `com.newerastudios.vikingraid`) | ✅ |
| `scripts/build-web.js` (builds `./www` for Capacitor) | ✅ |
| App icon source `assets/icon-1024.png` (1024×1024 square) | ✅ |
| Adaptive icon layers `assets/icon-foreground.png` / `icon-background.png` (1024², safe-zone checked) | ✅ |
| Splash sources `assets/splash.png` / `splash-dark.png` (2732×2732) | ✅ |
| Feature graphic `screenshots/feature_graphic.png` (exact 1024×500 key art) | ✅ |
| Unique scene art for all 6 regions + boss lair backdrop | ✅ |
| Painted UI icon set (5 ability medallions + 5 tab glyphs, `assets/icons/`) | ✅ |
| Warband Specialists system (3 hireable unit types w/ portraits) | ✅ |
| Expedition Routes (risk-reward passage choice per region, 3 painted route icons) | ✅ |
| Saga Chart map (scouting fog, treasure caches, Jarl's Chest region reward) | ✅ |
| Plunder Frenzy momentum system + AAA feedback pass (shatter debris, drop banners, gold pop) | ✅ |
| Hall of Legends collection log (jarls, rarities, curses, Legend score) | ✅ |
| Rune Storms weekend events (5 rotating, deterministic, no backend) | ✅ |
| Valhalla Ascension meta-prestige (Marks + 5 permanent godly boons) | ✅ |
| Rolling save backup + recovery + export reminder | ✅ |
| Optional cloud save sync (sync codes; needs your Firebase project) | ✅ |
| Local reminders (daily quests, Rune Storm, Weekly reset, Away Report) via Capacitor Local Notifications | ✅ |
| Reminder note | ℹ️ Android repeats while the app is closed. Web reminders only fire while the page or installed app stays open. |
| Cloud safety note | ℹ️ Codes link only after a confirmed download or successful upload. Auto-upload pauses when a newer cloud save exists. Erase All Progress unlinks this device but keeps the cloud copy. |
| Accessibility: Reduce Motion, Battery Saver, haptics toggle, rarity glyphs | ✅ |
| Loot lock + stat comparison | ✅ |
| Next goal guide (closest unlock, boss, or upgrade with shortcut) | ✅ |
| Android Back button (closes overlays/tabs, returns to raid, asks before exit) | ✅ |
| "New version ready" reload notice when the offline cache updates | ✅ |
| Returning-player catch-up (welcome-back boost, Mimir's Vigil offline cap boon, weekly streak repair) | ✅ |
| Weekly Saga Challenge (deterministic seed, shareable score code) | ✅ |
| Weekly Challenge rival codes (paste a friend's code; race track + map flag; no server) | ✅ |
| Guided first-week Saga Path (8 chapters, rewards, staged reveals) | ✅ |
| Real offline raids + Away Goals (Gold/Depth/Loot) with report timeline | ✅ |
| Boss heavy-strike tell + tap-to-brace / Shield Wall block + stagger | ✅ |
| Unique relics (10), gear sets (3, 2- and 3-piece bonuses), region oaths (5) | ✅ |
| Recurring rival Jarl, Saga Chronicle, earned ship skins (5) and titles (6) | ✅ |
| Optimized WebP runtime art (~1.6 MB vs ~27 MB PNG) | ✅ |
| Automated balance bot (`npm run balance`) — plays to region 12 using abilities, enchanting, prestige, and Valhalla | ✅ |
| Tests (`npm test` → 848 checks: 726 logic + 122 DOM, 0 errors; `npm run test:firebase` → 140 emulator checks: 68 Firestore rules + 72 live calls covering friends, guild, invite claiming, cloud saves and multi-device sync, 0 errors) | ✅ |
| Weekly share reward (first share each week pays runes + gold), Hall of Champions, Play Games leaderboard bridge (weekly + all-time; hidden until set up) | ✅ |
| Weekly reset reminder (Monday 00:05 UTC), Google Play link in share text, ready-to-host landing + privacy pages (`docs/`), release build check (`assembleRelease`) in the debug APK workflow | ✅ |
| Rewarded video ad reward (up to 3 videos a day pay gems; gems buy stat points; AdMob) + native plugin with UMP consent (hidden until set up) | ✅ |
| Invite a Friend (personal invite code, both players get gold + runes, max 10 paid friends per code, off until Firebase is set up) | ✅ |
| Daily Raid Chest (3 villages a day, streak + gem every 7th day), Boss Bounty (first boss lair each UTC day pays ×2 runes), Hall collection rewards + titles, Weekly Challenge twist each week, boss kill share card | ✅ |
| Local wave 2: Rune Shop permanent perks (tap/gold/away cap), two gear loadouts (Raid Set, Gold Set), free 30-day Season Pass with 10 tiers and Season Champion title | ✅ |
| Social wave (needs Firebase + updated `/invites` rule and `/profiles` and `/guilds` rules): Friends list from invite codes with region/level, Guild Longship weekly crew goal (50 villages, max 12 members) and shared weekly chest | ✅ |
| Hardened `/invites` rules: each player adds only its own entry, owner set once, only owner marks friends paid; Cloud claim sets owner once when missing; emulator rules + live tests | ✅ |
| Level unlocks: Daily Raid Chest (Lv 2), Boss Bounty (Lv 3), Rune Shop (Lv 4), Friends List (Lv 5), Gear Loadouts (Lv 6), Season Pass (Lv 8), Guild Longship (Lv 10); best level kept through prestiges; Summary tab list | ✅ |
| Cloud document ID fix: invite codes and guild codes hash the full code (previously all codes shared one invite doc and guild docs shared by prefix) | ✅ |
| Balance gate in CI (`npm run balance -- --strict`) | ✅ |

---

## Phase 1 — Accounts & prerequisites

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 1.1 | 🔲 Create / use a **Google Play Developer account** registered to **New Era Studios LLC** | https://play.google.com/console/signup | A Google account + **$25 USD one-time fee** 💰 + business verification (EIN/LLC docs) | This is the account that owns the app. Use the LLC's Google Workspace account if you have one. |
| 1.2 | 🔲 Verify the developer account | Play Console → Setup → accounts | Legal entity docs for New Era Studios LLC | Required before you can publish. Can take a few days. |
| 1.3 | 🔲 Install build toolchain | Your computer | **Node.js 18+**, **Android Studio** (latest), **JDK 17** (bundled with Android Studio) | Android Studio installs the Android SDK automatically. |
| 1.4 | 🔲 Accept Android SDK licenses | Terminal | run `yes \| sdkmanager --licenses` (or via Android Studio SDK Manager) | Needed before first build. |

---

## Phase 2 — App identity & signing (do once, guard forever)

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 2.1 | 🔲 Generate a **release keystore** 🔐 | Terminal | Run once: <br>`keytool -genkeypair -v -keystore vikingraid.keystore -alias vikingraid -keyalg RSA -keysize 2048 -validity 10000` | Choose strong passwords. **This file IS your app's identity** — lose it and you can never update the app on Play. |
| 2.2 | 🔲 Store the keystore **securely + backed up** 🔐 | Password manager + encrypted cloud backup + offline USB | `vikingraid.keystore`, its alias (`vikingraid`), and both passwords | Google also offers **Play App Signing** (recommended) — you upload with this key, Google re-signs with their key. Enable it during first upload. |
| 2.3 | ✅ Confirm package id | `capacitor.config.json` | `appId: "com.newerastudios.vikingraid"` | Change here **before** first build if you want a different id. Can't change after publishing. |
| 2.4 | 🔲 Set version for first release | `package.json` → `"version"` | e.g. `"1.0.0"` | Bump for every update. Android also needs `versionCode` (integer) — set in `android/app/build.gradle` after `cap add`. |

---

## Phase 3 — Build the Android App Bundle (AAB)

Run these in the project root:

```bash
npm install                      # Capacitor + tooling
npm run build:web                # copies the game into ./www
npx capacitor-assets generate --android   # icons + splash — sources already in assets/: icon-only, icon-foreground, icon-background, splash, splash-dark (run: npm i -D @capacitor/assets first)
npx cap add android              # creates ./android  (first time only)
npx cap sync android             # copies ./www + plugins into the native project
npx cap open android             # opens the project in Android Studio
```

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 3.1 | 🔲 Run the commands above | Terminal → Android Studio | Phase 1 + Phase 2 done | `npx cap add android` is one-time; for later updates use `npm run build:web && npx cap sync`. |
| 3.2 | 🔲 Generate the signed **AAB** | Android Studio → **Build ▸ Generate Signed Bundle / APK ▸ Android App Bundle** | Your keystore (2.1) | Choose **release** variant. Output: `android/app/build/outputs/bundle/release/app-release.aab`. |
| 3.3 | 🔲 (Optional) Test the **APK** on a real phone first | Android Studio → Build APK, or `adb install` | USB cable + dev mode | Validate offline play, tap feel, save/load on a real device before submitting. |

---

## Phase 4 — Store listing assets

| # | Asset | Spec | Where to put it | How to make it |
|---|---|---|---|---|
| 4.1 | 🔲 App icon | 512×512 PNG, 32-bit, no alpha | Play Console → app → Main store listing | **Ready:** upload `assets/icon-512.png` (flatten alpha if Console complains). |
| 4.2 | 🔲 **Screenshots** (min 2, rec 3–8) | Phone: 16:9 or 9:16, min 320px, max 3840px JPEG/PNG | Play Console → Main store listing | **Starter set included:** `screenshots/01_splash.png … 11_valhalla.png` (true 1080×2340 renders, unique art per region + boss lair). Regenerate any time with `npm i @napi-rs/canvas && node scripts/screenshot.js`. For live captures, run on a real device and use `adb exec-out screencap -p > shot.png`. |
| 4.3 | 🔲 Feature graphic (optional but recommended) | 1024×500 PNG/JPEG | Play Console → Main store listing | **Ready:** upload `screenshots/feature_graphic.png` (longship key art + "Viking Raid" + tagline, exact 1024×500). |
| 4.4 | 🔲 Short description | ≤ 80 chars | Main store listing | e.g. *"Plunder, level & set sail. An epic Viking raiding RPG."* |
| 4.5 | 🔲 Full description | ≤ 4000 chars | Main store listing | Expand on features: loops, loot, runes, daily quests, prestige, offline play. |
| 4.6 | 🔲 App category / tags | Game ▸ Role Playing (or Strategy) | Main store listing | Tags: idle, rpg, viking, clicker, incremental. |

---

## Phase 5 — Play Console setup (per-app, one-time)

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 5.1 | 🔲 **Create app** | Play Console → "Create app" | App name "Viking Raid", paid/free (free), declarations | Free app with one in-app product (`yields_x3`, $0.99; see 5.9–5.11). |
| 5.2 | 🔲 Upload first **AAB** | Play Console → app → Production → Create release | The `.aab` from 3.2 + signing | Enable **Play App Signing** when prompted (recommended). |
| 5.3 | 🔲 **Content rating** questionnaire | Play Console → App content → Content rating | Answer ~10 questions (violence = cartoon/fantasy, no gambling/real money) | Yields an ESRB/PEGI/etc. rating. Required to publish. |
| 5.4 | 🔲 **Data safety** form | Play Console → App content → Data safety | Default setup (no cloud save, no leaderboards, no ads): **no data collected** (local saves). With the **Play Games leaderboards** (Phase 9) on, declare the data shared with Google Play Games: player ID and game scores/actions, used for gameplay features and not for ads. With **AdMob rewarded ads** (Phase 10) on, declare the data the ads SDK collects and shares (IP address / approximate location, device and advertising ID, app interactions, diagnostics) for advertising, analytics and fraud prevention. If you enable the optional cloud save (Firebase anonymous auth + Firestore), also declare the saved game data and anonymous ID (this also covers Invite a Friend claims, public friend profiles with region/level, and Guild Longship member records). | Update this form whenever you add a service. |
| 5.5 | 🔲 **Privacy Policy** URL 🔲 | Play Console → App content → Privacy Policy | A hosted privacy policy page (even a simple one) | Required. A ready draft is in `docs/privacy.html` (full policy) with `docs/index.html` (landing page). Replace `[LAST UPDATED DATE]`, `[STUDIO NAME]`, `[CONTACT EMAIL]` and `[YEAR]`, host the `docs/` folder (for example GitHub Pages → main branch → `/docs`), then paste the `privacy.html` URL here and in AdMob → Privacy & messaging (10.5). The policy already covers local saves, optional cloud save, Play Games leaderboards, reminders, sharing, and ads (including ⚡ → Privacy options). The ads section alone is in `PRIVACY_ADMOB_SECTION.md`. Sharing a score code sends only that code (plus the public Play Store link) to the app the player picks. |
| 5.6 | 🔲 Target audience & content | Play Console → App content | 13+ typically | Declared ads/no-ads, app category. |
| 5.7 | 🔲 Government / news app declarations | App content | "No" for both | Standard for a game. |
| 5.8 | 🔲 Select "Default app" for store | Store settings | Confirm | — |
| 5.9 | 💰 **Payments profile** | Play Console → Setup → Payments profile | Merchant + bank details for New Era Studios LLC | Needed before you can sell in-app products. |
| 5.10 | ⚡ **Create in-app product `yields_x3`** | Play Console → Monetize → Products → In-app products → Create product | Product ID `yields_x3` (exact), name "Odin's Favor — 24h ×3 Yields", short description ("24 hours of ×3 gold, XP and runes"), price $0.99 USD, then **Activate** | A normal in-app product (consumable: the app consumes each purchase so it can be bought again; each purchase adds 24 hours). The code reads `CONFIG.SHOP_YIELDS_X3_ID` (`yields_x3`). The product must be active, and the app installed from Play, for the purchase sheet to open. |
| 5.11 | 🧪 **Test the purchase** | Play Console → Setup → License testing + Internal testing | Add your Google account as a license tester; install from the internal testing link; tap ⚡ → Unlock 24h ×3 (test card, free); check the ×3 badge and the timer; buy a second time to confirm it adds another 24h; reinstall and tap Restore Purchase | A sideloaded debug APK cannot use Play Billing. Name the product "Odin's Favor"; the game shows the local price from Google Play. |

---

## Phase 6 — Release & review

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 6.1 | 🔲 Push to an **Internal testing** track first | Play Console → Testing → Internal testing | Up to 100 tester emails | Fastest way to sanity-check the live build. |
| 6.2 | 🔲 Then **Closed → Open testing** (optional) | Play Console → Testing | Tester lists / opt-in link | Gather feedback before wide release. |
| 6.3 | 🔲 Promote to **Production** | Play Console → Production → Review release | All App-content tasks (Phase 5) complete | New accounts: first review can take **3–7 days**. Subsequent updates are faster. |
| 6.4 | 🔲 Watch the **review status** | Play Console dashboard | — | Fix any policy rejections (common: data safety, icon, screenshots). |

---

## Phase 7 — Optional: Cloud save & leaderboards

> The game currently saves locally (localStorage) + manual export/import codes. Cloud sync and leaderboards require an external service you set up. None of this is required to publish.

| # | Feature | Where | What you need | Notes |
|---|---|---|---|---|
| 7.1 | ☁️ **Cloud save** | Firebase project → Firestore + Auth | A free **Firebase** project; copy `js/cloud-config.example.js` → `js/cloud-config.js` with your web config; enable Anonymous auth; add Firestore rules from README | **Code is already included** (`js/cloud.js`, Settings → Cloud Save, and Settings → Invite a Friend). Sync codes let two devices share a save without email. Invite a Friend, Friends and Guild Longship also need the `/invites`, `/invitePlayers`, `/profiles` and `/guilds` Firestore rules from the README. Update **Data safety** (5.4) if enabled. |
| 7.2 | 🏆 **Achievements & leaderboards** | Google Play Console → Grow users → Play Games Services → Setup and management | Follow the leaderboard setup in **Phase 9** below. | **Leaderboard code already ships** (`js/leaderboard.js` + `PlayGamesPlugin.java`, Play Games Services v2): a weekly challenge board and an all-time deepest-region board. In-game rival codes already ship without a backend. Play Games **achievements** still need the optional next step. |
| 7.3 | 🔔 **Remote push notifications** (optional) | Firebase Cloud Messaging | FCM setup + a Capacitor push plugin | **Not needed for reminders:** local daily-quest, Rune Storm, and Away Report reminders already ship via `@capacitor/local-notifications` (Android 13 asks for notification permission on first enable). Remote push is only for messages sent from a server. |

Cloud save code (`js/cloud.js` + Settings UI) and local reminders (`js/notify.js`) are already wired in. Play Games achievements (7.2) and remote push (7.3) still need their projects/plugins if you want them.

---

## Phase 9 — Play Games leaderboards (weekly + all-time)

> The game already has the leaderboard code. It stays hidden until you complete these steps.

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 9.1 | 🔲 Create or link the Play Games Services project | Play Console → Grow users → Play Games Services → Setup and management → Configuration | A Google Cloud project (you can reuse your Firebase project); enable the **Google Play Game Services API**; configure the OAuth consent screen and add Android OAuth clients for your **release** SHA-1 (Play App Signing) and your **upload/debug** SHA-1 | Mark the game as a game in Store settings first. PGS v1 is shut down for new apps; this build uses **v2** (`play-services-games-v2:22.1.0`). |
| 9.2 | 🔲 Copy the numeric project ID | Same screen | Digits at the start of the client ID (often 12+) | Paste it into `android/app/src/main/res/values/strings.xml` → `game_services_project_id` (replace `0`). The manifest already points at it. |
| 9.3 | 🔲 Create leaderboard 1: **Weekly Challenge depth** | Play Games Services → Setup and management → Leaderboards → Create leaderboard | Name, icon (512×512), order **larger is better**, formatting **Numeric** | Copy the generated ID (`CgkI…`) into `js/config.js` → `PGS_LEADERBOARD_WEEKLY_ID`. Play Games keeps daily, weekly and all-time versions of this board; the game opens it on the **weekly** tab. |
| 9.4 | 🔲 Create leaderboard 2: **Deepest region (all-time)** | Same page | Same as 9.3 | Copy the ID into `js/config.js` → `PGS_LEADERBOARD_ALLTIME_ID`. |
| 9.5 | 🔲 Publish game changes | Play Games Services → Setup and management → Configuration | — | Leaderboards stay in draft until the game changes are published. |
| 9.6 | 🔲 Add test accounts | Play Games Services → Testers | Your Google account | The Play Console publisher account is not a tester automatically. |
| 9.7 | 🔲 Test on a Play internal-testing build | Internal testing track | Signed AAB, test account | Finish a Weekly Challenge run → the weekly score posts. Reach a new region → the all-time score posts. Tap 🌍 Weekly / All-time leaderboard in the Weekly Challenge window. |

Notes:
- Scores use the same order as the score code: `regions × 1,000,000 + villages × 1,000 + level`. Tamper protection is on by default for new Play Games leaderboards.
- Play Games weekly boards reset at Sunday 00:00 Pacific Time (UTC-7), while the game's challenge week runs Monday–Sunday UTC. The last hours of the week may show the new Play Games week already.
- Leaderboard submission needs a Play Games sign-in. If the player is not signed in, scores are skipped quietly and the game keeps working.
- The web/PWA build has no leaderboards; it shows a short note instead.

## Phase 8 — Post-launch operations

| # | Task | Where | Notes |
|---|---|---|
| 8.1 | 🔲 Monitor crashes / ANRs | Play Console → Quality → Android vitals | Watch for WebView issues on specific Android versions. |
| 8.2 | 🔲 Read reviews & ratings | Play Console → Feedback | Reply to early reviews — boosts ranking. |
| 8.3 | 🔲 Release updates | bump `package.json` version + Android `versionCode` → rebuild AAB → new Production release | The `seenIntro`/save system is forward-compatible; `State.heal()` migrates old saves. |
| 8.4 | 🔲 Optional: Store Listing Experiments | Play Console → Grow | A/B test icons/descriptions. |

---

## Quick reference — the one-command update loop (after first setup)

```bash
# 1. bump version in package.json (e.g. 1.0.0 -> 1.0.1)
# 2. bump versionCode in android/app/build.gradle
npm run build:web && npx cap sync android && npx cap open android
# 3. in Android Studio: Build ▸ Generate Signed Bundle ▸ AAB (release)
# 4. upload the new .aab to Play Console ▸ Production ▸ Create release
```

## Phase 10 — Rewarded video ads (Google AdMob, optional)

> The game has the ad code (`js/ads.js` + `RewardedAdsPlugin.java`). The button stays off until you paste an ad unit ID. Ads run only in the Google Play app; the web build has none.

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 10.1 | 🔲 Create an AdMob account + app | https://apps.admob.com | Free AdMob account (same Google account is fine), app name and store link | After you add the app to AdMob, copy its **App ID** (`ca-app-pub-…~…`). |
| 10.2 | 🔲 Paste the AdMob App ID | `android/app/src/main/res/values/strings.xml` → `admob_app_id` | Your AdMob App ID | Replace Google's sample test ID (`ca-app-pub-3940256099942544~3347511713`). Never ship the sample ID in a live release. |
| 10.3 | 🔲 Create a **Rewarded** ad unit | AdMob → Apps → Ad units → Create ad unit → Rewarded | — | Copy the ad unit ID (`ca-app-pub-…/…`). |
| 10.4 | 🔲 Paste the rewarded ad unit ID | `js/config.js` → `AD_REWARDED_UNIT_ID` | Your rewarded ad unit ID | Google's sample test unit `ca-app-pub-3940256099942544/5224354917` shows test ads only — use it while testing, then replace. |
| 10.5 | 🔲 Create a consent message | AdMob → Privacy & messaging → EU regulations / US state regulations | — | Needed so the UMP consent form appears for EEA/UK and US-state users. Without a published message, `canRequestAds()` may hide ads or show non-personalised ads only. |
| 10.6 | 🔲 Set ad content rating | AdMob → Apps → App settings → Content rating | A rating that fits a 13+ fantasy game (e.g. Teen) | All ads shown must fit the game's Play rating. |
| 10.7 | 🔲 Update Data safety + Privacy Policy | Play Console → App content | See 5.4 and 5.5 | AdMob collects IP address, device/advertising ID, app interactions and diagnostics for ads, analytics, and fraud prevention. |
| 10.8 | 🔲 Test on an internal-testing build | Internal testing track | Signed AAB, test account | Tap ⚡ → Watch video → check that you get 1 💎 gem, that the button shows X of 3 videos left today, that the Chieftain tab shows your gems, and that a gem buys a stat point. Watch 3 videos and check that the button shows "Daily limit reached" until the next UTC day. Check that videos are off during a Weekly Challenge run. Tap ⚡ → Privacy options and check that Google's consent form opens again (use a test EEA location with a debug build). Do not tap live ads on your own device. |

Notes:
- Reward: 1 💎 gem per video (`AD_GEMS_REWARD`), up to 3 videos a day (`AD_DAILY_LIMIT`; counted per UTC day, resets at 00:00 UTC). Gems are spent in the Chieftain tab: 1 gem buys 1 stat point (`GEM_STAT_COST`), which the player assigns with + to Strength, Leadership, Vitality or Fortune. Ads pay gems only, so yields stay ×1. Gems survive prestige and ascension. A video closed early or that fails to load pays nothing and uses no daily video. Weekly Challenge runs stay ×1, and ad videos and gem spending are off there.
- The ads SDK raised the Android minimum to **minSdk 24 (Android 7.0+)** and needs **compileSdk 35** (`android/variables.gradle`). The project now uses **Android Gradle Plugin 8.7.3** and **Gradle 8.9** (`android/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties`), which support compileSdk 35. The CI workflow installs platform 35 and build-tools 35.0.0.
- This build uses the standard `play-services-ads:25.6.0` SDK (supported through mid-2027). Google's newer GMA Next-Gen SDK is the planned replacement later.
- The plugin asks for consent on each ad request (Google UMP), loads a rewarded ad, shows it, and pays the reward only when Google reports the reward was earned.
- The ⚡ sheet has a small **Privacy options** button. It shows on Android when the ad unit ID is set. It opens Google's UMP privacy options form so players in the EEA/UK can change or withdraw their ad consent. In other regions it says that no choice is needed. Without a published privacy options message in AdMob, the button reports that the form is unavailable.

## What only YOU can do (can't be done from code)

- 💰 Pay the $25 Play developer fee & verify New Era Studios LLC (1.1–1.2)
- 🔐 Create and safeguard the signing keystore (2.1–2.2)
- 📸 Capture real-device screenshots (4.2)
- 📄 Fill the placeholders in `docs/privacy.html` / `docs/index.html`, host the `docs/` folder and paste the URL in 5.5 (5.5, 10.5)
- ☁️ Create the Firebase / Play Games Services projects and paste their keys (Phase 7)
- 💳 Complete the payments profile and create the `yields_x3` in-app product (5.9–5.11)
- 🚀 Upload the AAB and submit for review (5.2, 6.3)

Everything else is already wired up in this repository.
