# Google Play Store Listing Pack — Viking Raid

Drafts and a checklist for the listing. Nothing here creates a Play Console
listing by itself. Check each item in Play Console before you publish.

Verified facts in this repo (check them again before upload):

- App name: **Viking Raid**
- Package: `com.newerastudios.vikingraid`
- Version: `1.2.0`, version code `3` (`package.json`, `js/config.js`,
  `js/build-info.js`, `android/app/build.gradle`)
- Price model: free app with one in-app product, `yields_x3` (Odin's Favor,
  24 hours of ×3 yields, $0.99). No ads. No subscription.
- Cloud save: optional and hidden unless `js/cloud-config.js` is set up
  (Firebase anonymous auth + Firestore).
- Leaderboards: local Weekly Leaderboard with friend score codes. No worldwide
  board and no game server. Play Games is a plan only, not shipped.
- Privacy policy: hosted at `https://viking-raid-9aeiik.freebuff.site/privacy`
  (source `privacy.html`; the host serves it at `/privacy`). The app links to
  it from Settings → Help → Privacy Policy. Paste this URL in Play Console →
  App content → Privacy policy.

## 1. Store listing text

### App name

`Viking Raid`

### Short description (max 80 characters)

Draft:

`Plunder villages, raise a warband, and sail endless Norse seas.`

Check the character count in Play Console. Alternates:

- `Idle Viking raid RPG: loot, forge, and sail to new shores.`
- `Raid, loot, and set sail for new lands in this Norse idle RPG.`

### Full description (max 4000 characters)

Draft:

```text
PLUNDER. LEVEL. SET SAIL FOR NEW LANDS.

Viking Raid is an idle raiding RPG with a 16-bit Sega Genesis look. Tap the
shore, plunder villages, sack boss lairs, and grow a warband that keeps
raiding while you are away.

A DEEP RAIDING LOOP
- Tap or let your crew fight. Each village drops gold and XP.
- Spend gold on Forge upgrades and level your Chieftain.
- Defeat the Jarl at the end of each region, then sail deeper.
- Every region is endless. There is always a harder shore.

LOOT, RUNES, AND BUILDS
- Six rarity tiers and four gear slots, with rolled powers.
- Three gear sets, ten unique boss relics, and rune enchanting.
- Lock good items, compare stat changes before you equip, and salvage in bulk.
- Hire Berserkers, Archers, and Shieldmaidens with rare rarity rolls.

BIGGER SYSTEMS
- Saga prestige: reset your run for permanent Saga Shards and boons.
- Valhalla Ascension: earn Marks of Valhalla for forever powers.
- Region oaths, rival Jarl duels, expedition routes, and a Saga Chronicle.
- Rune Storms, boss brace timing, and Plunder Frenzy.
- Daily quests with a streak, achievements, and a guided first-week Saga Path.
- Real offline raids with Gold, Depth, or Loot away goals.

WEEKLY SAGA CHALLENGE
- Each UTC week gives everyone the same start and seeded world.
- Race your best run against three weekly House rivals and friend score codes
  on a local leaderboard.
- See last week's rank, share a result card picture, and copy an invite link.
- No server and no worldwide board. Your board lives on your device.

PLAY AT YOUR PACE
- Works offline. Your save is local with a rolling backup.
- Optional cloud save sync code if the developer has enabled Firebase.
- Optional local reminders for daily quests, Rune Storms, weekly challenge
  final day, and away loot.
- Reduce Motion, Battery Saver, larger text, and color palettes.
- Settings → Help → Report a Problem copies build and play details for support.
- No ads and no account needed.

ODIN'S FAVOR
Odin's Shrine offers Odin's Favor for $0.99: 24 hours of triple gold, XP, and
runes from raids and offline hauls. It is a one-time consumable purchase and
does not apply to Weekly Challenge runs. No subscription.

New Era Studios LLC
```

Review the claims before publishing. In particular, keep the cloud save and
privacy wording in line with what is actually enabled in the release build.
Do not add "worldwide leaderboard" or "Play Games achievements" unless those
features ship later.

### Feature bullets (for your own copy or review)

- Tap and idle Viking raid RPG with a 16-bit Genesis look
- Endless regions, boss lairs, loot, gear sets, and unique relics
- Saga prestige plus Valhalla Ascension
- Real offline progress and Away Goals
- Weekly Challenge with weekly House rivals, friend codes, recap, share card, and invite links
- No ads, no account, fully playable offline
- Optional $0.99 Odin's Favor 24-hour boost

### Category and tags

- Category: **Game → Role Playing** (or Game → Strategy, if you prefer)
- Tags: idle, RPG, viking, clicker, incremental, fantasy
- Contact email: `newerastudiosllc@gmail.com` (New Era Studios LLC)
- Privacy policy URL: `https://viking-raid-9aeiik.freebuff.site/privacy`

## 2. Content rating and declarations

Answer the Play Console questionnaire truthfully for the shipped build:

- Cartoon or fantasy violence: yes (raiding, boss fights, cartoon hit effects).
  No realistic gore or blood that would raise the rating.
- Gambling, real-money betting, casino, or loot boxes: no paid loot boxes.
  Loot drops are earned by play. Odin's Favor is a direct 24-hour boost, not a
  random box.
- User-generated content or social features: no public chat, no public board.
  Friend codes are typed locally.
- Ads: no ads.
- In-app purchases: yes, `yields_x3` at $0.99.
- Data collection: see the Data safety draft below.
- App access: no login wall. Optional cloud sync is not required to play.
  Explain any test account only if testing requires one; normal play needs none.

Complete **App content** forms: privacy policy, ads declaration, app access,
content rating, target audience, Data safety, and any required warnings.

## 3. Data safety draft

Data safety answers depend on whether cloud save is enabled in this release.
Do not declare "no data collected" if Firebase cloud save is active.

**Case A — default build, cloud save not configured**

- No ads SDK, no analytics SDK, no crash reporting SDK in the app.
- Save data and settings stay on the device (except Android's own backup, if
  the device backup setting is on).
- Purchases are processed by Google Play. The app stores the redeemed purchase
  IDs and boost end time locally.
- Expected answer: no data collected or shared. Check this against the final
  dependency list before you submit.

**Case B — Firebase cloud save enabled**

- The player can link a 16-character sync code. Firebase Anonymous Auth creates
  an anonymous user ID. The save document (game progress, settings, purchase
  grant IDs, boost time) is stored in Firestore under a document keyed by the
  sync code. No email or real account is required.
- Collected: game save/progress and an anonymous identifier for app
  functionality. Not shared with third parties for ads. Encrypted in transit.
  Delete on request? **Not automatic today:** Erase All Progress unlinks the
  device but keeps the cloud copy. To delete a cloud copy, the player can email
  `newerastudiosllc@gmail.com` with the sync code (see the privacy policy).
- The sync code is the secret. Anyone with it can open that cloud save.

If Play Games is added later, update Data safety and the privacy policy for the
Play Games player ID and scores before release.

## 4. Required and recommended graphics

| Asset | Play requirement | What exists now | Action |
|---|---|---|---|
| App icon | 512×512 PNG, 32-bit | `assets/icon-512.png` exists (512×512 RGBA) | Upload. Flatten alpha if Play Console asks for no transparency. |
| Feature graphic | 1024×500 PNG/JPEG | `screenshots/feature_graphic.png` exists (1024×500 RGBA) | Upload after a visual check for current branding. |
| Phone screenshots | At least 2; 16:9 or 9:16; 320–3840 px | Starter set `screenshots/01_splash.png` through `11_valhalla.png` exists at 1080×2340 | Pick 4–8 and check they match the shipped build. |
| Weekly Leaderboard / Icon Legend screenshots | Same phone spec | Browser-check shots such as `weekly_leaderboard.png` and `icon_legend.png` are only 320×693 | Do not use these as store shots. Capture fresh 1080-wide ones on a phone or use the 1080×2340 script. |
| Tablet screenshots | Optional | None checked in | Add only if you support tablets and want them shown. |
| Promo video | Optional | None | Skip unless you make one. |

Note: the latest browser-check screenshots under `screenshots/` are untracked
working files. Confirm which shots you want before upload. The 1080×2340
starter set uses different scenes than the 320px live-capture shots.

## 5. Release notes for build 3 (version 1.2.0)

Draft (short enough for the "What's new" field):

```text
Saga Guide and unlock tips: learn each system as it opens, and tips pause the
fight while you read. The Valhalla box now stays on the Saga tab with LOCKED,
OPEN and READY states. Region milestones pay bonus gold, runes and gear every
fifth region, even from offline marches. The weekly event boss appears on the
Saga Chart with a reward preview and Hall trophy, plus rival hints and invite
polish. Settings → Help → Privacy Policy opens the policy page.
```

## 6. Pre-publish checklist

- [ ] Play Console app created under **New Era Studios LLC**.
- [ ] Store listing text pasted and character limits validated.
- [ ] App name, icon, feature graphic, and at least 2 fresh phone screenshots
      uploaded. No 320px browser-check shots used as store screenshots.
- [x] Privacy policy written and hosted at
      `https://viking-raid-9aeiik.freebuff.site/privacy`. It covers local
      saves, optional Firebase cloud sync, Google Play purchases, local
      reminders, no ads/analytics, children's privacy, and a contact method.
- [ ] Privacy policy URL pasted in Play Console → App content → Privacy policy.
- [ ] Data safety form matches the release build (Case A or Case B).
- [ ] Content rating questionnaire completed.
- [ ] Ads declaration: no ads.
- [ ] App access explanation: no login required; optional cloud code.
- [ ] Target audience and content settings completed.
- [ ] In-app product `yields_x3` created, priced, and **Active**.
- [ ] Signed AAB uploaded to Internal testing with `versionCode` 3 and
      `versionName` 1.2.0.
- [ ] Real-device QA checklist in [LAUNCH_DEVICE_QA.md](LAUNCH_DEVICE_QA.md)
      passed.
- [ ] Billing device test in [PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md)
      passed, if billing is included.
- [ ] Play Console pre-launch report reviewed with no open crash or ANR.
- [ ] Release notes entered for build 3.
- [ ] Closed/Open testing track checked, then Production rollout.
