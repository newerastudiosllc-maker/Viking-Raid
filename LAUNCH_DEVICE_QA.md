# Real-Device QA Checklist — Viking Raid

Use this pass before you upload a build to Production on Google Play.
It covers the app on real Android phones. Odin's Favor billing tests are in
[PLAY_BILLING_DEVICE_TEST.md](PLAY_BILLING_DEVICE_TEST.md); run both.

Facts for this pass:

- App package: `com.newerastudios.vikingraid`
- App version: `1.2.0`, build (`versionCode`) `3`
- Install source: **Testing → Internal testing** opt-in link
- Billing needs a build delivered by Google Play. Side-loaded builds cannot sell
  Odin's Favor. They are still useful for non-billing checks.

## Record the run

Write these down for every device you use:

| Field | Value |
|---|---|
| Date and tester | |
| Device model | |
| Android version | |
| WebView version (if you can see it) | |
| App version and build | `1.2.0` / `3` |
| Install source | Internal testing link |
| Network for each part | Online / Airplane mode / Wi-Fi / Mobile data |

Use `adb logcat` while you test if you have a USB cable and developer mode.
Save any crash text or screenshot with the bug.

## Before you test

- [ ] Upload the signed release AAB to **Internal testing**.
- [ ] Add the tester account to the Internal testing list.
- [ ] Install the app from the Play opt-in link. Do not use a side-loaded APK
      for the billing pass.
- [ ] Run **Play Console → Testing → Pre-launch report** after the build is on
      the track. Read the crash, ANR, performance, accessibility, and screenshot
      results. Fix any real failure before release.
- [ ] Keep one phone on a recent Android version and, if possible, one older
      Android phone (Android 10–12) and one small screen (about 320–360 dp wide).
- [ ] Start with both a fresh install (clear app storage) and a device with an
      existing save.

## 1. Install and first launch

- [ ] Install from the Internal testing link. The icon and name show as
      **Viking Raid** and the studio name is correct.
- [ ] Open the app from the app drawer, not only from the Play Store.
- [ ] The splash screen shows, then the title screen loads within a few seconds.
- [ ] Tap Start. The 6-step onboarding coach appears and can be finished.
- [ ] The first raid works: tap the target, drain a village, see plunder, open
      the Forge, and save.
- [ ] Close the app from Recents. Open it again. Progress and settings are kept.
- [ ] Clear app storage and open again. A clean new save starts with no errors.

## 2. Update path and build changes

- [ ] Install a newer build over an older one from the same track. The save is
      kept and the game opens without a crash.
- [ ] On a returning save, the What's New window appears once for the new build.
- [ ] The Settings footer shows the right version (`1.2.0`).
- [ ] **Web/PWA only:** load the game in Chrome, let a new service worker
      install, and check the "New version ready — Reload" bar. Tap Reload. The
      save is kept and the page reloads once.
- [ ] Native Android updates come from the Play Store. The web reload bar is not
      expected in the Android app.

## 3. Offline play and network changes

- [ ] Start a raid. Turn on Airplane Mode. The game keeps running and saves.
- [ ] Close the app for more than 2 minutes while offline. Reopen it. An Away
      Report appears when expected, or the game opens normally.
- [ ] Play offline for several minutes. No crash, no stuck loading screen, and
      no blocking network error.
- [ ] Turn the network back on. Cloud save, if set up, can reconnect when you
      open Settings or the app returns to the foreground.
- [ ] Lose the network in the middle of a run. The game stays playable and the
      save is kept.
- [ ] **Web/PWA only:** put the installed app or tab offline, reload, and check
      that the game still opens from the offline cache.

## 4. Android Back button and gestures

Test the system Back button or Back gesture on each screen:

- [ ] During onboarding, Back advances or closes the coach without a crash.
- [ ] Open Settings, Saga Chart, Weekly Leaderboard, Icon Legend, Daily Quests,
      Achievements, Hall of Legends, Odin's Shrine, and a route or prestige
      prompt. Back closes the top window only.
- [ ] With a window open over another window, Back closes one layer at a time.
- [ ] On the Forge, Hero, Loot, Saga, or Summary tab, Back returns to Raid.
- [ ] On the Raid screen, Back asks before leaving the app. Cancel stays in the
      game. Confirm leaves and saves progress.
- [ ] Repeat with the edge-swipe Back gesture on a phone that uses gestures.

## 5. Local reminders

Enable **Settings → Reminders** and allow notifications. On Android 13 and
newer, the system permission prompt must appear. On older Android, check that
the channel exists in system settings.

- [ ] Daily quests reminder fires after the 00:01 UTC reset.
- [ ] Rune Storm reminder fires at the Friday 00:05 UTC start.
- [ ] Weekly challenge reminder fires on Sunday at 00:05 UTC, about 24 hours
      before the week ends.
- [ ] The 2-hour Away Report reminder appears after the app goes to the
      background, when not in a Weekly Challenge run.
- [ ] Reminders still fire while the app is closed or swiped away. Native
      Android schedules them ahead of time.
- [ ] Starting a Weekly Challenge run does not schedule the Away Report
      reminder. Leaving the run lets normal reminders return.
- [ ] Turn Reminders off. Scheduled reminders are canceled and none fire.
- [ ] Reboot the phone. Check that scheduled reminders still fire when the app
      has been opened once after the reboot.
- [ ] If reminders do not fire, check battery optimization and the app's
      notification settings. Record the device and Android version.

## 6. Weekly Leaderboard and Weekly Challenge

- [ ] Open the Weekly Leaderboard from Settings → Help, the Summary chip, and
      the Saga Chart race block. Each opens the same window.
- [ ] The locked Saga card shows its unlock hint on a fresh save.
- [ ] With no friend codes, the board shows three House rivals with a House
      rival label and no remove button. Each has a valid score code.
- [ ] Save a run in one week, then open the board the next week. The Last week
      recap shows your rank, passed rivals, and a tie note if scores match.
- [ ] Copy your score code. The toast says the code was copied.
- [ ] Share Score Code opens the Android share sheet. Cancel it: nothing changes
      and no error shows.
- [ ] Tap Share card. If the phone share sheet accepts files, it shares a PNG.
      Otherwise the app shares or copies the score code and says so. Never show
      a false "saved as PNG" message in the Android app.
- [ ] Tap Copy invite link. The app uses `CONFIG.INVITE_BASE_URL`
      (`https://viking-raid-9aeiik.freebuff.site` in this build). Open the link
      on a device with the app or in a browser. The game opens the leaderboard
      with the rival code filled in, and the address has no `rival=` part left.
      Check the same with onboarding still open. If the base URL is empty, the
      button reads Copy invite text and copies your score code with a short
      invite message; paste that code into another device to check it.
- [ ] Tap QR. An offline QR code shows on a white card with an Invite link QR
      caption (or Score code QR when no base URL is set) and fits the screen.
      Scan it from another phone: it opens the invite link with the rival code
      filled in. With no base URL set, the QR holds your score code; scan it to
      copy the code, then paste the code in the Weekly Leaderboard. Tap Share QR
      PNG: a picture saves on web, or the invite message copies on a phone.
      Tap QR again: the code closes.
- [ ] In the friend code row, tap 📋 Paste. Allow clipboard access: the box fills
      with the copied code. Tap Add to race them.
- [ ] Open Settings → Help → Saga Guide. The guide shows all topics and the live
      Valhalla status. Close it; Settings stays underneath and Escape or Close
      returns to it.
- [ ] Open Settings → Help → Report a Problem. The toast says it copied, and
      the pasted text has the version, build, platform, region, village, level,
      and the What happened and Steps lines.
- [ ] Add a friend code with a name. It appears on the board and can be removed
      with the × button. Invalid and old-week codes show clear errors.
- [ ] Start the Weekly Challenge. The HUD shows the live run and the top rival
      target (a House rival when no friend is higher). The bar fits on a small
      screen.
- [ ] Exit the challenge. The main save returns and the best run is saved.
- [ ] Rotate or resize the screen if the app allows it. No window is cut off.

## 6b. Weekly event boss

- [ ] Reach Region 2. Open the Saga Chart. A Weekly event boss button shows
      this week's boss name and rule.
- [ ] Tap it and confirm. The boss appears with its name, rule, health bar,
      and heavy-strike warnings.
- [ ] Retreat on purpose. You return to the same village, and the event boss is
      still open for a retry.
- [ ] Beat the boss. You get bonus gold, runes, and a rare item. The button
      then says defeated for this week. The village and region do not advance.
- [ ] Close and reopen the app. The weekly defeat is kept. After the UTC week
      changes, a new boss can be fought.
- [ ] Start a Weekly Challenge run. No event boss button shows during the run.

## 7. Cloud Save (only if Firebase is set up)

If `js/cloud-config.js` is not configured, the Cloud Save section stays hidden.
That is expected.

- [ ] Cloud Save appears in Settings. Tap **New Code**, then **Upload**. A sync
      code is shown and the status changes to linked.
- [ ] Tap Show Sync QR. A QR code shows with the sync code below it. Scan it
      with another phone to read the code. Tap Show Sync QR again to close it.
- [ ] On a second device, enter the same code and tap **Link & Sync**. The cloud
      save downloads after the replace prompt.
- [ ] Make progress on device A and wait for auto-upload. Download on device B.
      Progress matches.
- [ ] Make a newer cloud save on device A. Open device B. Auto-upload pauses and
      says a newer cloud save is ready. Download or upload on purpose.
- [ ] If two saves both have Odin's Favor time, the later end time is kept after
      download, upload, and import.
- [ ] Erase All Progress unlinks this device but leaves the cloud copy.
- [ ] Turn off the network. Cloud actions show a clear error and the game still
      works offline.

## 8. Save export and import

- [ ] Settings → **Copy Save** copies a `VR1-...` code. Import it on the same or
      another device and confirm progress returns.
- [ ] **Export Save** downloads or shares `viking-raid-save.json`. Import the
      file with **Import Save**. Progress returns and paid Odin's Favor time is
      kept if it is later than the current time.
- [ ] Import a bad or empty file. The game refuses it with a message and keeps
      the current save.
- [ ] Damage the main save in a test build and reopen. The backup restore notice
      shows and progress is recovered.

## 9. Comfort, sound, and accessibility

- [ ] **Text Size: Large.** Check the HUD, Settings, Weekly Leaderboard, Icon
      Legend, Saga Chart, and Odin's Shrine. Text does not overlap or clip.
- [ ] **Reduce Motion.** Screen shake, particles, flashes, and ambient motion
      stop or become quiet. The game stays playable.
- [ ] **Battery Saver.** The game runs at a lower frame rate and stays
      responsive.
- [ ] **Haptics** off stops vibration on taps, bosses, and drops.
- [ ] Sound and Music toggles work and stay off after a restart.
- [ ] Change the Profile Color palette. Colors apply across the game and stay
      after a restart.
- [ ] Turn on TalkBack and swipe through the top bar, tabs, and key icon
      buttons. Each has a spoken name. Open and close a window with TalkBack.

## 10. Screen sizes, keyboard, and layout

- [ ] Small phone (about 320–360 dp wide): HUD, tabs, buttons, modals, and the
      Weekly Leaderboard fit without sideways scrolling.
- [ ] Tall phone with a notch or punch hole: no content sits under the cutout.
- [ ] The on-screen keyboard opens for the rival name, rival code, and cloud
      code fields. The input and Add button stay reachable.
- [ ] Rotate the phone if rotation is allowed. Windows still scroll and Close
      is reachable. If the app is portrait-only, record that.
- [ ] Odd display sizes and font scaling set in Android system settings: check
      that text does not break the HUD. Record any problems.

## 11. Performance and stability

- [ ] Cold start time is reasonable (a few seconds at most).
- [ ] Tapping the raid target feels responsive. Combo and boss brace timing work.
- [ ] Play for 10–15 minutes with enemies, drops, and ability effects. No crash,
      no freeze, and the phone does not overheat.
- [ ] Background the app, use other apps for a while, and return. The game
      resumes and catches up correctly.
- [ ] Check memory or battery use in Android developer options if you see
      slowdown. Note the device and settings.
- [ ] Let the screen time out during play. Unlock and confirm the game resumes.

## 12. In-app update check (if included in this build)

- [ ] Settings → Check for Updates shows the current version when no update
      exists.
- [ ] When a newer build is published, the update button appears and opens the
      right download or Play Store page. Do not test this with a fake link on a
      real user device.

## Bug record

Copy this for each failure:

```text
ID / title:
Device model:
Android version:
App version and build:
Steps:
Expected:
Actual:
Screenshot or logcat:
Blocks release? Yes / No
```

## Sign-off

- [ ] All blocking checks pass on at least one clean device.
- [ ] Any failed check has a bug ID and a fix or a release decision.
- [ ] Pre-launch report has no open crash or ANR issues.
- [ ] Tester name and date:
