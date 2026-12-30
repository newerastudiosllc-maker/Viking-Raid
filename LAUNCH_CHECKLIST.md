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
| Local reminders (daily quests, Rune Storm, Weekly Challenge final day, Away Report) via Capacitor Local Notifications | ✅ |
| Reminder note | ℹ️ Android repeats while the app is closed. Web reminders only fire while the page or installed app stays open. |
| Cloud safety note | ℹ️ Codes link only after a confirmed download or successful upload. Auto-upload pauses when a newer cloud save exists. Erase All Progress unlinks this device but keeps the cloud copy. |
| Accessibility: Reduce Motion, Battery Saver, haptics toggle, rarity glyphs | ✅ |
| Loot lock + stat comparison | ✅ |
| Next goal guide (closest unlock, boss, or upgrade with shortcut) | ✅ |
| Android Back button (closes overlays/tabs, returns to raid, asks before exit) | ✅ |
| "New version ready" reload notice when the offline cache updates | ✅ |
| Returning-player catch-up (welcome-back boost, Mimir's Vigil offline cap boon, weekly streak repair) | ✅ |
| Weekly Saga Challenge (deterministic seed, shareable score code) | ✅ |
| Weekly Leaderboard (named board of up to 10 friend rivals, 3 weekly House rivals, last week recap, past weeks, all-time best, copy code, share card PNG, invite link and invite QR, live rival target, Summary/Saga Chart links, locked Saga card hint; no server; Android uses invite text and a score-code QR when `CONFIG.INVITE_BASE_URL` is empty) | ✅ |
| Weekly event boss (Saga Chart, Region 2+, 4 rotating bosses, weekly rule, boss mechanics, one reward per UTC week, retry after retreat) + QR invite and cloud sync code QR | ✅ |
| Report a Problem (copies version, device and play details from Settings → Help) | ✅ |
| Privacy Policy page hosted at `https://viking-raid-9aeiik.freebuff.site/privacy` and linked from Settings → Help → Privacy Policy | ✅ |
| Guided first-week Saga Path (10 chapters, rewards, staged reveals) | ✅ |
| Saga Guide, one-time unlock tips, Valhalla always visible (LOCKED / OPEN / READY), Region milestones every 5 regions | ✅ |
| Release consistency check (`npm run check:release`, also in `npm test`): version `1.2.0`, build `3`, sw cache `viking-raid-v37` | ✅ |
| Real offline raids + Away Goals (Gold/Depth/Loot) with report timeline | ✅ |
| Boss heavy-strike tell + tap-to-brace / Shield Wall block + stagger | ✅ |
| Unique relics (10), gear sets (3, 2- and 3-piece bonuses), region oaths (5) | ✅ |
| Recurring rival Jarl, Saga Chronicle, earned ship skins (5) and titles (6) | ✅ |
| Optimized WebP runtime art (~1.6 MB vs ~27 MB PNG) | ✅ |
| Automated balance bot (`npm run balance`) — plays to region 12 using abilities, enchanting, prestige, and Valhalla | ✅ |
| Odin's Shrine purchase safety (repeat purchase IDs ignored, missing ID refused, one Play action at a time, Restore Retry, Play price with Retry, automatic Restore) | ✅ |
| Tests (`npm test` → 747 checks: 614 logic + 133 DOM plus the release check, 0 errors) | ✅ |
| Browser check (`npm run browser:check`) — Weekly Leaderboard (house rivals, recap, share card, invite link, invite QR, Share QR PNG, live bar), weekly event boss card with reward preview and timer, event boss start / retreat / win flow, Hall trophy, Saga Guide, Valhalla READY box, unlock tip that pauses the fight, Icon Legend, Report a Problem, Privacy Policy row link and fit, Escape/focus, large text, 412px phone, offline reload, page error/console/404 watch, Odin's Shrine web checks and fake Google Play purchase outcomes; 59 PASS, 37 screenshots; CI builds `www` and runs it with `--root www` | ✅ |
| Launch docs: `LAUNCH_DEVICE_QA.md`, `STORE_LISTING_PACK.md`, `LOCALIZATION_PLAN.md`, `PLAY_GAMES_LEADERBOARD_PLAN.md` | ✅ |
| Android purchase ID unit tests (3 JUnit tests in `PlayBillingPluginTest`; see 5.11a) | ✅ |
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
| 2.4 | ✅ Set version for this release | `package.json` → `"version"`; `package-lock.json`; `js/config.js`; `js/build-info.js`; `android/app/build.gradle` | Current: version `1.2.0`, build (`versionCode`) `3` | `npm run check:release` keeps these in step with the `sw.js` cache and `LAUNCH_DEVICE_QA.md`. Bump `versionName` and `versionCode` for every update. |

---

## Phase 3 — Build the Android App Bundle (AAB)

Run these in the project root:

```bash
npm install                      # Capacitor + tooling
npm run build:web                # copies the game (including privacy.html) into ./www
npx cap sync android             # copies ./www + plugins into the existing ./android project
npx cap open android             # opens the project in Android Studio
```

`./android` is already in this repository, so do not run `npx cap add android`
again. Icons and splash screens are already generated in `android/app/src/main/res`;
run `npm i -D @capacitor/assets && npx capacitor-assets generate --android` only
after changing the source art in `assets/`.

| # | Task | Where | What you need | Notes |
|---|---|---|---|---|
| 3.1 | 🔲 Run the commands above | Terminal → Android Studio | Phase 1 + Phase 2 done | `./android` already exists. After each web change run `npm run build:web && npx cap sync android`. Run `npx cap add android` only if the `android` folder is missing. |
| 3.2 | 🔲 Generate the signed **AAB** | Android Studio → **Build ▸ Generate Signed Bundle / APK ▸ Android App Bundle** | Your keystore (2.1) | Choose **release** variant. This release is `versionName` 1.2.0, `versionCode` 3. Output: `android/app/build/outputs/bundle/release/app-release.aab`. |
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
| 5.4 | 🔲 **Data safety** form | Play Console → App content → Data safety | Default setup: **no data collected** (local saves; no ads SDK; no analytics). If you enable the optional cloud save (Firebase anonymous auth + Firestore), declare the saved game data and anonymous ID. | If you later add Firebase/analytics/ads, you MUST update this. |
| 5.5 | ✅ **Privacy Policy** hosted | Play Console → App content → Privacy Policy | Paste `https://viking-raid-9aeiik.freebuff.site/privacy` (source `privacy.html`; the host serves it at `/privacy`) | Required. The page covers local saves, optional cloud sync, no ads, no analytics, purchases, reminders, and contact. The app opens it from Settings → Help → Privacy Policy. Paste the URL in Play Console. |
| 5.6 | 🔲 Target audience & content | Play Console → App content | 13+ typically | Declared ads/no-ads, app category. |
| 5.7 | 🔲 Government / news app declarations | App content | "No" for both | Standard for a game. |
| 5.8 | 🔲 Select "Default app" for store | Store settings | Confirm | — |
| 5.9 | 💰 **Payments profile** | Play Console → Setup → Payments profile | Merchant + bank details for New Era Studios LLC | Needed before you can sell in-app products. |
| 5.10 | ⚡ **Create in-app product `yields_x3`** | Play Console → Monetize → Products → In-app products → Create product | Product ID `yields_x3` (exact), name "Odin's Favor — 24h ×3 Yields", short description ("24 hours of ×3 gold, XP and runes"), price $0.99 USD, then **Activate** | A normal in-app product (consumable: the app consumes each purchase so it can be bought again; each purchase adds 24 hours). The code reads `CONFIG.SHOP_YIELDS_X3_ID` (`yields_x3`). The product must be active, and the app installed from Play, for the purchase sheet to open. |
| 5.11 | 🧪 **Test the purchase** | Play Console → Setup → License testing + Internal testing | Add your Google account as a license tester; install from the internal testing link; tap ⚡ → Start 24h ×3 Blessing (test card, free); check the ×3 badge and the timer; buy a second time to confirm it adds another 24h; reinstall and tap Restore Purchase to claim a purchase that was not consumed yet | A sideloaded debug APK cannot use Play Billing. Name the product "Odin's Favor"; the game shows the local price from Google Play. If the price cannot load, the game shows Retry and tries again when Shrine opens. |

### 5.11a — Manual Play sandbox purchase test (device)

Run this pass on a build installed from the Internal testing link with a license tester account. Test purchases use a test card and cost nothing. The full checklist, expected text, run record, and the debugging test build for the repeat-callback and pending page checks are in [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md).

Before the device pass, run the local checks: `npm test`, `npm run browser:check`, `npm run build:web && node scripts/browser-check.js --root www`, and `cd android && ./gradlew :app:testDebugUnitTest` (JDK 17 + Android SDK).

**What the app does now** (message table and details: [README.md](README.md) → 💳 In-app purchase setup → Purchase safety in the app)

- **Repeat purchase safety:** granted purchase IDs are saved with the game (newest 100). A repeat `purchased` notice with the same ID is ignored. A notice with no ID is refused with "Purchase failed: Google Play did not return a purchase ID." The order ID, or the purchase token when the order ID is missing, is the purchase ID. Saved IDs survive reloads, save merges, cloud sync, and Erase All Progress.
- **Blocked overlap:** Buy, Restore Purchase, and the automatic check block each other. While the other action runs, buttons show `Opening Google Play…` or `Checking Google Play…` and are disabled.
- **Restore Retry:** a failed check while the blessing is off shows "Could not check Google Play purchases: … Tap Retry to try again.", Retry, and a disabled buy button. A failed check never ends a running blessing.
- **Browser and fake Play checks:** `npm run browser:check` covers the Weekly Leaderboard (including the invite QR), the weekly event boss card on the Saga Chart, Icon Legend, Escape/focus, large text, a 412px phone, offline reload, page errors and failed requests, plus Odin's Shrine with a fake Play plugin (Play price load and Retry, buy and buy again, Restore, repeat purchase IDs before and after reload, token and order ID fallbacks, missing ID refusal, checkout start failure, purchase error, cancel, pending, pending confirmation, Restore-returned pending, blocked overlap, automatic Restore, Restore failure and Retry, and price failure). It writes 37 screenshots. CI runs the same check on the built `www` copy.

**Setup**

- [ ] Signed release AAB uploaded to **Testing → Internal testing** and installed from the Play opt-in link. The build must come from Google Play, not a sideloaded APK.
- [ ] Payments profile complete. In-app product `yields_x3` is **Active** (5.9–5.10).
- [ ] Tester Google account added to **Setup → License testing** and to the Internal testing tester list. The Play Store app on the device uses that account.
- [ ] **Play Console → Order management** is open to record test order IDs.
- [ ] Start with the blessing **off**: the Shrine shows `Shrine ready` and `24 hours per offering`. To reset, clear the app storage (Android Settings → Apps → Viking Raid → Storage → Clear storage). Erase All Progress keeps Odin's Favor time and redeemed IDs, so it is not a reset.
- [ ] Optional for the repeat-callback and pending page steps: the debugging test build with WebView tools on (see [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md)). Use it on Internal testing only and never ship it.

**Checklist** (run in this order; each line starts from the state it names)

- [ ] **Price (blessing off):** open Odin's Shrine (⚡). The Play price shows, the buy button reads `Start 24h ×3 Blessing — <price>`, Restore Purchase is enabled, and Retry is hidden. If the price fails, the page shows "Could not load the Google Play price: … Tap Retry to try again." with Retry and no fallback price; Retry loads the price.
- [ ] **Failed checkout start (blessing off, price loaded):** turn on Airplane Mode without leaving the app and tap Buy → toast "Purchase could not start: <reason>", status "Google Play could not complete this: <reason>", no Play sheet, and the buy button is enabled again. Go online, tap Buy → the sheet opens; press Back to cancel it. (If you left the app to turn on Airplane Mode and the page shows "Could not check Google Play purchases…", turn the network on and tap Retry first.)
- [ ] **Restore Retry (blessing off):** force-stop the app, turn on Airplane Mode, and open the app and Odin's Shrine → "Could not check Google Play purchases: … Tap Retry to try again.", Retry visible, buy disabled. Go online and tap Retry → toast "No purchase found for this Google account.", the check passes, the price loads, buy is enabled, Retry hides.
- [ ] **Pending (blessing off, price loaded):** use a delayed payment method if the test sheet offers one, or the page simulation on the debugging test build (plan T2b). The page shows "Payment pending — Google will confirm it soon. The 24 hours start when it does.", the buy button reads `Payment pending…` and is disabled, and no ×3 badge shows. When Google confirms (or a tapped Restore finds it), 24h is granted once.
- [ ] **Buy (blessing off):** tap the buy button and pay with the test card. While the sheet is open, the buy button shows `Opening Google Play…` and Restore Purchase is disabled. After approval: 24h timer, ×3 badge, "⚡ Odin's Favor active…" toast, and the buy button becomes `Add another 24h — <price>`.
- [ ] **Buy again and cancel (blessing on):** buy a second time → +24h and the "extended" toast. Open the sheet again and press Back → no toast, no error, no time change.
- [ ] **Repeat callback (blessing on, same save):** a test card cannot send the same callback twice. On the debugging test build, send the same `purchaseUpdate` twice with the first order ID (plan T4) → the timer does not grow, status stays active, and no toast shows. Without the test build, rely on the fake Play browser check.
- [ ] **Restore with nothing new (blessing on, purchases consumed):** tap Restore Purchase. While the check runs, Restore shows `Checking Google Play…` and the buy button is disabled with `Checking Google Play…`. When it ends: "No new purchase found. Your boost has <time> left." and the timer does not grow.
- [ ] **Reset:** clear the app storage so the blessing is off. Erase All Progress is not a reset.
- [ ] **Restore an unconsumed purchase (blessing off):** approve a test purchase and cut the network before the app consumes it (plan T3b). Back online, tap Restore Purchase → "⚡ Purchase restored — ×3 yields for 24 hours!" once. Tap Restore again → no extra time.
- [ ] **Record the results** in the run record in [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md).

**Not testable with a test card on a device:** a purchase notice with no purchase ID (covered by the logic test "Shop: a purchased update without a purchase ID is refused" and the fake Play browser check) and a real pending purchase when the sheet has no delayed payment option (covered by plan T2a/T2b).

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

> The game currently saves locally (localStorage) + manual export/import codes. **There is no online or worldwide leaderboard in the game.** The in-game leaderboard is the Weekly Saga Challenge, labeled **Weekly Leaderboard** (Settings → Help → Weekly Leaderboard on any save, the Summary tab chip, the Saga Chart race button, or the Saga tab card — shown locked with an unlock hint until the Saga Path cache chapter): your best run for the week plus a named board of up to 10 friend score codes, past weeks and your all-time best, with no server. Cloud sync and Play Games global leaderboards require an external service you set up. None of this is required to publish.

| # | Feature | Where | What you need | Notes |
|---|---|---|---|---|
| 7.1 | ☁️ **Cloud save** | Firebase project → Firestore + Auth | A free **Firebase** project; copy `js/cloud-config.example.js` → `js/cloud-config.js` with your web config; enable Anonymous auth; add Firestore rules from README | **Code is already included** (`js/cloud.js`, Settings → Cloud Save). Sync codes let two devices share a save without email. Update **Data safety** (5.4) if enabled. |
| 7.2 | 🏆 **Achievements & leaderboards** | Google Play Console → Play Games Services → set up | Link your app; define achievements (e.g. "First Boss", "Reach Region 5", "Mythic drop") + a "Deepest Region" leaderboard | Integrates via the `@capacitor-community/gameservices`-style plugin or a Cordova bridge; call from `systems.js` event hooks (`clear`, `newRegion`, `prestige`, `drop`). **In-game Weekly Leaderboard already ships without a backend** (Settings → Help → Weekly Leaderboard, Summary chip, Saga Chart button, or the Saga tab card; paste friend `VRWC-…` codes there — named board of up to 10 rivals); Play Games global leaderboards are the optional next step. See [PLAY_GAMES_LEADERBOARD_PLAN.md](PLAY_GAMES_LEADERBOARD_PLAN.md). |
| 7.3 | 🔔 **Remote push notifications** (optional) | Firebase Cloud Messaging | FCM setup + a Capacitor push plugin | **Not needed for reminders:** local daily-quest, Rune Storm, and Away Report reminders already ship via `@capacitor/local-notifications` (Android 13 asks for notification permission on first enable). Remote push is only for messages sent from a server. |

Cloud save code (`js/cloud.js` + Settings UI) and local reminders (`js/notify.js`) are already wired in. Play Games achievements (7.2) and remote push (7.3) still need their projects/plugins if you want them.

---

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
# 1. bump version in package.json, package-lock.json, js/config.js, js/build-info.js and LAUNCH_DEVICE_QA.md
# 2. bump versionCode in js/build-info.js and android/app/build.gradle; bump CACHE in sw.js
npm test
npm run build:web && npx cap sync android && npx cap open android
# 3. in Android Studio: Build ▸ Generate Signed Bundle ▸ AAB (release)
# 4. upload the new .aab to Play Console ▸ Production ▸ Create release
```

## What only YOU can do (can't be done from code)

- 💰 Pay the $25 Play developer fee & verify New Era Studios LLC (1.1–1.2)
- 🔐 Create and safeguard the signing keystore (2.1–2.2)
- 📸 Capture real-device screenshots (4.2)
- 📄 Paste the hosted Privacy Policy URL in Play Console (5.5)
- ☁️ Create the Firebase / Play Games Services projects and paste their keys (Phase 7)
- 💳 Complete the payments profile and create the `yields_x3` in-app product (5.9–5.10)
- 🧪 Run the manual Play sandbox purchase test on a device (5.11a)
- 🚀 Upload the AAB and submit for review (5.2, 6.3)

Everything else is already wired up in this repository.
