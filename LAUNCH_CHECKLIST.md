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
| Tests (`npm test` → 858 checks: 735 logic + 123 DOM, 0 errors; `npm run test:firebase` → 140 emulator checks: 68 Firestore rules + 72 live calls covering friends, guild, invite claiming, cloud saves and multi-device sync, 0 errors) | ✅ |
| Weekly share reward (first share each week pays runes + gold), Hall of Champions, Play Games leaderboard bridge (weekly + all-time; hidden until set up) | ✅ |
| Weekly reset reminder (Monday 00:05 UTC), Google Play link in share text, ready-to-host landing + privacy pages (`docs/`), release build check (`assembleRelease`) in the debug APK workflow | ✅ |
| Gem reward loop (Daily Raid Chest every 7th day, Hall collection rewards and Season Pass tiers pay gems; gems buy stat points) | ✅ |
| AdMob stripped from the v1.13.0 release: no AdMob/UMP SDK, no sample App ID, no native `RewardedAds` plugin; ad box hidden and no advertising-ID permission | ✅ |
| Invite a Friend (personal invite code, both players get gold + runes, max 10 paid friends per code, off until Firebase is set up) | ✅ |
| Daily Raid Chest (3 villages a day, streak + gem every 7th day), Boss Bounty (first boss lair each UTC day pays ×2 runes), Hall collection rewards + titles, Weekly Challenge twist each week, boss kill share card | ✅ |
| Local wave 2: Rune Shop permanent perks (tap/gold/away cap), two gear loadouts (Raid Set, Gold Set), free 30-day Season Pass with 10 tiers and Season Champion title | ✅ |
| Social wave (needs Firebase + updated `/invites` rule and `/profiles` and `/guilds` rules): Friends list from invite codes with region/level, Guild Longship weekly crew goal (50 villages, max 12 members) and shared weekly chest | ✅ |
| Hardened `/invites` rules: each player adds only its own entry, owner set once, only owner marks friends paid; Cloud claim sets owner once when missing; emulator rules + live tests | ✅ |
| Level unlocks: Daily Raid Chest (Lv 2), Boss Bounty (Lv 3), Rune Shop (Lv 4), Friends List (Lv 5), Gear Loadouts (Lv 6), Season Pass (Lv 8), Guild Longship (Lv 10); best level kept through prestiges; Summary tab list | ✅ |
| Cloud document ID fix: invite codes and guild codes hash the full code (previously all codes shared one invite doc and guild docs shared by prefix) | ✅ |
| Balance gate in CI (`npm run balance -- --strict`) | ✅ |
| Google Play updates: release builds use Google Play In-App Updates (`PlayUpdatePlugin.java`, Play Core app-update 2.1.0); Settings → Check for Updates opens Google Play's update screen; Open Google Play is the fallback; Play build never downloads an APK | ✅ |
| Release manifest split: `REQUEST_INSTALL_PACKAGES` + APK updater plugin are debug-only; release AAB keeps only Google Play updates | ✅ |
| Signed Play AAB workflow (`.github/workflows/release-aab.yml`): tests, balance gate, version stamping, signed bundle, signature + permission checks, artifact download | ✅ |
| Upload keystore helper (`scripts/create-upload-keystore.sh`) + release signing config from `android/keystore.properties` or `ANDROID_KEYSTORE_*` env vars | ✅ |
| Store listing kit (`STORE_LISTING.md`): short/full description, category, data safety, content rating, product, asset paths | ✅ |
| Privacy policy + landing page (`docs/`) filled: New Era Studios LLC, January 2, 2027, 2027, newerastudiosllc@gmail.com | ✅ |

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
| 2.1 | 🔲 Generate the **upload keystore** 🔐 | Terminal (project root) | Run once: <br>`bash scripts/create-upload-keystore.sh` (needs JDK 17+) | Creates `android/vikingraid-upload.keystore` + `android/keystore.properties` (both gitignored). Use strong passwords. **This key IS your app's upload identity** — keep a backup. Google Play App Signing (recommended) lets Google help if an upload key is lost. |
| 2.2 | 🔲 Add **signing secrets to GitHub** 🔐 | GitHub repo → Settings → Secrets and variables → Actions | `ANDROID_KEYSTORE_BASE64` (output of `base64 -w0 android/vikingraid-upload.keystore`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (`vikingraid`), `ANDROID_KEY_PASSWORD` | The Release AAB workflow reads these. Back up the keystore + passwords in a password manager and offline. Never commit them. Enable **Play App Signing** during first upload. |
| 2.3 | ✅ Confirm package id | `capacitor.config.json` | `appId: "com.newerastudios.vikingraid"` | Change here **before** first build if you want a different id. Can't change after publishing. |
| 2.4 | ✅ Version scheme ready | `package.json` → "version" | `1.13.0` now | Bump `package.json` for each update. The Release AAB workflow stamps `versionName` from `package.json` and sets Play `versionCode = major*1000000 + minor*1000 + patch` (`1.13.0` → `1013000`). The Debug APK workflow uses `100 + run number` for sideload builds. |

---

## Phase 3 — Build the Android App Bundle (AAB)

The Android project is already in `android/`. The **Release AAB** workflow builds the signed Play upload file in the cloud.

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 3.1 | ✅ Build pipeline ready | `.github/workflows/release-aab.yml` | — | Runs tests + balance gate, stamps version, runs `npm run build:web`, `npx cap sync android`, `./gradlew bundleRelease`, checks the AAB is signed, has no `REQUEST_INSTALL_PACKAGES` and no AdMob/UMP SDK, then uploads the AAB artifact. |
| 3.2 | 🔲 Build the signed **AAB** | GitHub → Actions → **Release AAB** → Run workflow (or push a tag like `v1.13.0`) | Phase 2 secrets added (2.1–2.2) | Download `app-release.aab` from the run's **Artifacts** section. Without the secrets the workflow stops with a clear error. |
| 3.3 | 🔲 (Optional) Test the **APK** on a real phone first | Debug APK workflow → release `debug-latest` | Android phone with install-from-unknown-apps allowed | Sideload test only. It uses the GitHub updater. Uninstall it before installing the Play build (signatures differ). |
| 3.4 | 🔲 Local build (optional) | Terminal | JDK 17 + Android SDK 36 + `ANDROID_HOME` | `npm run build:web && npx cap sync android && cd android && ./gradlew bundleRelease --console=plain` → `android/app/build/outputs/bundle/release/app-release.aab`. Signed when `android/keystore.properties` exists. |

---

## Phase 4 — Store listing assets

| # | Asset | Spec | Where to put it | How to make it |
|---|---|---|---|---|
| 4.1 | 🔲 App icon | 512×512 PNG, 32-bit, no alpha | Play Console → app → Main store listing | **Ready:** upload `assets/icon-512.png` (flatten alpha if Console complains). |
| 4.2 | 🔲 **Screenshots** (min 2, rec 3–8) | Phone: 16:9 or 9:16, min 320px, max 3840px JPEG/PNG | Play Console → Main store listing | **Starter set included:** `screenshots/01_splash.png … 11_valhalla.png` (true 1080×2340 renders, unique art per region + boss lair). Pick the best 8 in the order listed in `STORE_LISTING.md`. Regenerate any time with `npm i @napi-rs/canvas && node scripts/screenshot.js`. For live captures, run on a real device and use `adb exec-out screencap -p > shot.png`. |
| 4.3 | 🔲 Feature graphic (optional but recommended) | 1024×500 PNG/JPEG | Play Console → Main store listing | **Ready:** upload `screenshots/feature_graphic.png` (longship key art + "Viking Raid" + tagline, exact 1024×500). |
| 4.4 | 🔲 Short description | ≤ 80 chars | Main store listing | **Ready in `STORE_LISTING.md`:** *"Plunder, level and set sail in this epic Viking idle RPG."* (57 chars) |
| 4.5 | 🔲 Full description | ≤ 4000 chars | Main store listing | **Ready in `STORE_LISTING.md`** — paste the full description. |
| 4.6 | 🔲 App category / tags | Game ▸ Role Playing (or Strategy) | Main store listing | **Ready in `STORE_LISTING.md`** — tags: idle, rpg, viking, clicker, incremental. |

---

## Phase 5 — Play Console setup (per-app, one-time)

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 5.1 | 🔲 **Create app** | Play Console → "Create app" | App name "Viking Raid", paid/free (free), declarations | Free app with one in-app product (`yields_x3`, $0.99; see 5.9–5.11). |
| 5.2 | 🔲 Upload first **AAB** | Play Console → app → Production → Create release | The signed `.aab` artifact from the Release AAB workflow (3.2) | Enable **Play App Signing** when prompted (recommended). Store copy + answers are in `STORE_LISTING.md`. |
| 5.3 | 🔲 **Content rating** questionnaire | Play Console → App content → Content rating | Answer ~10 questions (violence = cartoon/fantasy, no gambling/real money) | Yields an ESRB/PEGI/etc. rating. Required to publish. |
| 5.4 | 🔲 **Data safety** form | Play Console → App content → Data safety | Default setup (local saves only): **No data collected** and **No data shared** | The v1.13.0 release has no AdMob/UMP SDK, no Firebase config and Play Games leaderboards off, so do not select Ads = Yes. If a later update turns on Play Games leaderboards (Phase 9) or optional Firebase cloud save (Phase 7), declare player ID/scores or saved game data and anonymous ID as described in `STORE_LISTING.md`. Update this form whenever you add a service. |
| 5.5 | 🔲 **Privacy Policy** URL | Play Console → App content → Privacy Policy | A hosted privacy policy page | Required. Ready in `docs/privacy.html` (full policy) with `docs/index.html` (landing page); placeholders are filled (New Era Studios LLC, January 2, 2027, newerastudiosllc@gmail.com). Host the `docs/` folder (GitHub Pages → Deploy from a branch → `main` → `/docs`), then paste `https://newerastudiosllc-maker.github.io/Viking-Raid/privacy.html` here. The policy covers local saves, optional cloud save, Play Games leaderboards, reminders and sharing, and states that this release has no ads. `PRIVACY_ADMOB_SECTION.md` is optional text for a future update that adds ads. Sharing a score code sends only that code (plus the public Play Store link) to the app the player picks. |
| 5.6 | 🔲 Target audience & content | Play Console → App content | 13+ typically | Set Ads = No; choose the app category. |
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
| 8.3 | 🔲 Release updates | Bump `package.json` version + add `WHATS_NEW` → commit, tag `vX.Y.Z`, push tag → Release AAB workflow → download AAB → new Production release | The save system is forward-compatible; `State.heal()` migrates old saves. `versionCode` is computed automatically. Players on Play get the update through Google Play and Settings → Check for Updates. |
| 8.4 | 🔲 Optional: Store Listing Experiments | Play Console → Grow | A/B test icons/descriptions. |

---

## Quick reference — the update loop (after first setup)

```bash
# 1. Bump "version" in package.json (e.g. 1.13.0 -> 1.14.0) and add a WHATS_NEW entry in js/data.js
# 2. Commit and push, then tag and push the tag:
git tag v1.14.0
git push origin v1.14.0
# 3. GitHub Actions -> Release AAB runs tests, builds the signed AAB, checks it, and uploads the artifact
# 4. Download app-release.aab from the run's Artifacts and upload it in Play Console -> Production -> Create new release
# 5. Players update through Google Play (automatic updates) or in game: Settings -> Check for Updates
```

You can also start the workflow by hand: GitHub → Actions → **Release AAB** → **Run workflow**. Keep `versionCode` higher than the last Play release (the workflow computes it from the version).


## Phase 10 — Rewarded ads (not included in v1.13.0)

> **No action for this release.** v1.13.0 ships without the AdMob SDK, Google UMP and the native `RewardedAds` plugin. Do not create AdMob IDs for this upload. In Play Console, set **Ads** = No and **Data safety** = No data collected.

If you add rewarded ads in a later update:
1. Restore the native ads plugin and AdMob/UMP Gradle dependencies (removed in v1.13.0).
2. Add a real AdMob App ID and rewarded ad unit ID. Never ship Google's sample App ID.
3. Create an AdMob consent message in Privacy & messaging.
4. Update `docs/privacy.html` (use `PRIVACY_ADMOB_SECTION.md`), Play Console **Ads** = Yes, and the **Data safety** form with the AdMob data types.
5. Rebuild the signed AAB and test on an internal-testing build.

## What only YOU can do (can't be done from code)

- 💰 Pay the $25 Play developer fee & verify New Era Studios LLC (1.1–1.2)
- 🔐 Create and back up the upload keystore, and add the four signing secrets to GitHub (2.1–2.2)
- 🏗 Run the Release AAB workflow and download the signed AAB (3.2)
- 📸 Pick/upload store screenshots and paste the listing copy from `STORE_LISTING.md` (4.1–4.6)
- 📄 Host the `docs/` folder (GitHub Pages) and paste the privacy policy URL in 5.5
- ☁️ Create the Firebase / Play Games Services projects and paste their keys (Phase 7, 9)
- 💳 Complete the payments profile and create the `yields_x3` in-app product (5.9–5.11)
- 🚀 Upload the signed AAB and submit for review (5.2, 6.3)

Everything else is already wired up in this repository.
