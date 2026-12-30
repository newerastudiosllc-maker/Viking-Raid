# 🧪 Play Billing Device Test Plan — Odin's Favor (`yields_x3`)

> Use this plan to test the real `PlayBilling` bridge on an Android device in the
> Play sandbox. The pass proves that the app talks to Google Play, grants 24 hours
> one time for each real purchase, and recovers from the five main failure cases.

This plan covers:

| ID | Case | How it is tested |
|---|---|---|
| T0 | Shrine loads the Play price (pre-check) | Real Play sandbox |
| T1 | Buy, buy again, cancel | Real Play sandbox |
| T2 | Pending purchase | Real pending purchase (T2a), or page simulation on a test build (T2b) |
| T3 | Restore Purchase | Real Play sandbox |
| T4 | Duplicate `purchased` callback | Page simulation on a test build |
| T5 | Failed checkout start | Real Play sandbox |

The automatic checks in this repo use a fake Play bridge. They do not replace
this device pass.

**Words used in this plan**

- **Play sandbox** — a build installed from Google Play, a license tester account, and test purchases. Test purchases use a test card and cost nothing.
- **Consume** — mark a purchase as used in Google Play so the player can buy it again. The bridge consumes a purchase before it grants the 24 hours.
- **Order ID** — the Google Play order number, for example `GPA.1234-5678-9012-34567`. The bridge sends this ID to the page as the purchase ID.
- **Toast** — the short pop-up message at the bottom of the game screen.
- **HUD** — the top bar of the game screen. It holds the ×3 badge.
- **WebView** — the built-in browser view that shows the game inside the app.
- **AAB (Android App Bundle)** — the signed app package that you upload to Google Play.
- **versionCode** — the Android build number in `android/app/build.gradle`. Google Play needs a higher number for each new upload.

---

## What the sandbox can and cannot do

- Billing works only in a build that Google Play delivered, with the Play signing key. A sideloaded APK gives `BILLING_UNAVAILABLE` and proves nothing.
- Test cards normally approve or decline at once. If your purchase sheet offers a delayed test option, use it for T2a. If it does not, pending needs a real delayed payment method or T2b.
- The bridge consumes each approved purchase at once. Restore finds only purchases that Google Play still holds as **not consumed** (for example, the app was killed or the network was lost before the consume call).
- A consumed purchase does not come back after a reinstall or a local save wipe. The 24 hours live in the save's end time.
- The sandbox has no trigger for a second native `onPurchasesUpdated` callback. T4 sends the update to the page instead.

---

## Before you start

- [ ] Upload a **signed release AAB** with the Play upload key to **Testing → Internal testing**. The build must come from Google Play.
- [ ] Add the tester Google account to **Setup → License testing** and save it. Add the same account to the Internal testing tester list.
- [ ] On the device, accept the opt-in link, install the app from Google Play, and sign in to the Play Store app with the tester account.
- [ ] Create the in-app product `yields_x3` (**Monetize → Products → In-app products**), set the price, and set the product to **Active**. Complete the payments profile.
- [ ] Update the Google Play Store app. Use a physical Android device or an emulator with Google Play. Keep a stable network.
- [ ] Open **Play Console → Order management** in a browser. Test orders and order IDs appear there. Keep it open during the pass.
- [ ] Start with an **inactive blessing**. Wait for the timer to end, or clear the app storage (see "Reset the local state").
- [ ] Build the **debugging test build** for T2b and T4 (see the last section). You need it for a full pass.
- [ ] Record the tester name, date, device model, Android version, app version, and tester account in the run record.

**Recommended run order (license-tester pass)**

1. T0 — pre-check.
2. T5 — failed checkout start.
3. T3c — restore fails at launch, then Retry works.
4. T2b — pending page simulation on the debugging test build (the blessing is still inactive).
5. T1 — buy, buy again, cancel. Run T1 on the debugging test build if you did T2b. The build has the same native bridge as the normal build. It only turns WebView tools on.
6. T3a — restore with nothing new.
7. T4 — duplicate callback. Use the same build and the same save as T1.
8. Clear the local state. Run T3b — restore an unconsumed purchase.

**T2a — real pending purchase** is a separate optional pass. It needs an account that can pay real money, not a license tester. Do not mix it with the license-tester pass. If T2a confirms a payment, clear the local state before you start T1.

Use the checkboxes in each case while you test. Use the run record at the end for the result of each case.

---

## T0 — Pre-check: Shrine loads the Play price

**Start state:** Blessing inactive. Network on.

1. Open the app and tap the ⚡ button to open **Odin's Shrine**.
2. Check the page.

- [ ] Status line shows the Play price: `24 hours of ×3 gold, XP and runes for <price>. One-time purchase; buy again while active to add 24 more hours.`
- [ ] The price matches the price that Google Play sets for the tester's country (for example `$0.99` in the US). The page has no built-in fallback price.
- [ ] Buy button shows `Start 24h ×3 Blessing — <price>` and is enabled.
- [ ] `Restore Purchase` is visible and enabled.
- [ ] `Retry` is hidden. Badge shows `Shrine ready`. Time line shows `24 hours per offering`.

**If it fails:** the status starts with `Could not load the Google Play price:`. Check that `yields_x3` is Active, the account is a license tester, the app came from the internal testing link, and the Play Store app is signed in with the tester account. Tap `Retry` after each fix.

---

## T1 — Buy, buy again, and cancel

**Start state:** T0 passed. Blessing inactive.

1. Tap `Start 24h ×3 Blessing — <price>`.
2. Check the page while Google Play opens.
   - [ ] Buy button shows `Opening Google Play…` and is disabled.
   - [ ] `Restore Purchase` is disabled.
3. The Google Play purchase sheet opens with a test payment method (for example `Test card, always approves`). Confirm the purchase.
4. When the app returns, check the page.
   - [ ] Toast: `⚡ Odin's Favor active — gold, XP and runes are ×3 for 24 hours!`
   - [ ] Status: `Active — gold, XP and runes are ×3 for 24h 00m more.` It shows `23h 59m` after a second or two.
   - [ ] Badge: `Blessing active`. Time line: `24h 00m left` at first, then `23h 59m left`.
   - [ ] The HUD shows the ×3 badge.
   - [ ] Buy button: `Add another 24h — <price>` and is enabled.
   - [ ] `Restore Purchase` is enabled again.
5. Find the test order in **Play Console → Order management** and record its **order ID**. T4 uses it.
6. Force-stop the app and open it again. Open Odin's Shrine.
   - [ ] Time left continues from the same end time (about 24 hours, for example 23h 59m). It did not reset and it did not grow.
7. Turn on Airplane Mode. The HUD ×3 badge stays and the timer keeps counting down. Turn Airplane Mode off.
8. Tap `Add another 24h — <price>` and confirm the test purchase.
   - [ ] Toast: `⚡ Odin's Favor extended — <time> of ×3 yields left.` (about 47h 59m).
   - [ ] Time left is about 48 hours (for example 48h 00m right after the purchase, or 47h 59m if some seconds passed).
   - [ ] Play Console lists two test orders. The tester is not charged.
9. Tap `Add another 24h — <price>` again. When the sheet opens, press Back to cancel.
   - [ ] The sheet closes. No toast and no error.
   - [ ] Time left does not change. The status returns to the active text.
   - [ ] The buy button is enabled again.

---

## T2 — Pending purchase

**Start state:** Blessing inactive (the pending status line is hidden while the blessing is active). Price loaded.

- **T2a — Real pending purchase.** Use an account that can pay real money and a delayed payment method (for example, a cash payment method in a supported country). **It charges the real price.** Do it only if you accept that.
- **T2b — Page simulation on the debugging test build.** No real money. It proves the pending page and the page's pending handling on the device. It does not exercise the native pending branch.

### T2a — Real pending purchase

1. Tap the buy button. Confirm the purchase with a payment method that does not clear at once.
2. When the sheet closes, check the page.
   - [ ] Status: `Payment pending — Google will confirm it soon. The 24 hours start when it does.`
   - [ ] Buy button: `Payment pending…` and is disabled.
   - [ ] Toast: `Payment pending — your 24 hours of ×3 start when Google confirms it.`
   - [ ] No ×3 badge. Badge shows `Shrine ready`. No time is added.
3. Force-stop the app and open it again while the payment is still pending. Open Odin's Shrine.
   - [ ] The page still shows the pending status and keeps the buy button disabled. (The launch check found the pending purchase in Google Play.)
4. Wait for Google to confirm the payment. Open the app or tap `Restore Purchase`.
   - [ ] The purchase becomes `PURCHASED`. The bridge consumes it and the page adds 24 hours one time.
   - [ ] The ×3 badge shows and the time left is about 24 hours (`24h 00m` at first, then `23h 59m`).
5. If Google declines the payment or it expires: the next app open or `Restore Purchase` finds no pending purchase.
   - [ ] The status returns to the normal price text and the buy button is enabled again.

### T2b — Page simulation on the debugging test build

1. Open Odin's Shrine in the debugging test build with WebView tools open (see the last section).
2. In the WebView Console, send:
   ```js
   Shop.handleUpdate({ status: "pending", productId: "yields_x3" });
   ```
3. Check the page.
   - [ ] Same pending status, toast, disabled `Payment pending…` button, and no ×3 badge as T2a step 2.
   - [ ] No time is added.
4. Clear the simulated state:
   ```js
   Shop.handleUpdate({ status: "cancelled", productId: "yields_x3" });
   ```
   - [ ] The status returns to the normal price text. The buy button is enabled again.

---

## T3 — Restore Purchase

### T3a — Restore with nothing to restore

**Start state:** After T1. Blessing active. Both purchases are consumed.

1. Open Odin's Shrine and tap `Restore Purchase`.
2. Check the page while the check runs.
   - [ ] `Restore Purchase` shows `Checking Google Play…` and is disabled.
   - [ ] Buy button shows `Checking Google Play…` and is disabled.
3. When the check finishes, check the page.
   - [ ] Toast: `No new purchase found. Your boost has <time> left.`
   - [ ] Time left does not change. It is not extended by 24 hours.
   - [ ] Buy button and `Restore Purchase` are enabled again.

### T3b — Restore an unconsumed purchase

Restore only finds purchases that Google Play still holds as not consumed. To make
one, approve the purchase and cut the network before the bridge consumes it.

**Start state:** Blessing inactive. Price loaded. Network on.

1. Open Odin's Shrine.
2. Tap the buy button and confirm the test purchase.
3. As soon as the Play sheet starts to close, turn on Airplane Mode from Quick Settings. Turn Wi-Fi off too if it stays on. To react faster, use one of these:
   - From the computer: `adb shell cmd connectivity airplane-mode enable` (undo with `adb shell cmd connectivity airplane-mode disable`).
   - Force-stop the app at once with `adb shell am force-stop com.newerastudios.vikingraid`, keep the network off, and open the app again.
4. Back in the app, check one of these outcomes. All of them are correct:
   - [ ] Toast `Purchase failed: Google Play could not finish the purchase. Tap Restore Purchase.`, or
   - [ ] Status `Google Play could not complete this: …`, or
   - [ ] Status `Could not check Google Play purchases: … Tap Retry to try again.` with `Retry` visible and the buy button disabled, or
   - [ ] No message and no 24 hours yet (the result did not reach the app).
5. In all cases: no ×3 badge, no 24 hours added, and the order exists in Play Console → Order management.
6. Turn Airplane Mode off. Bring the app to the foreground, or tap `Restore Purchase` (tap `Retry` first if it shows).
   - [ ] Google Play consumes the purchase. The page adds 24 hours one time.
   - [ ] Toast `⚡ Purchase restored — ×3 yields for 24 hours!` when you tapped `Restore Purchase` or `Retry`. If the app ran the check on its own, the page updates without a toast.
   - [ ] Badge `Blessing active`. Time left about 24 hours (`24h 00m` at first, then `23h 59m`). The HUD ×3 badge shows.
   - [ ] Buy button shows `Add another 24h — <price>`.
7. Tap `Restore Purchase` again.
   - [ ] Toast `No new purchase found. Your boost has <time> left.`
   - [ ] Time left does not grow.

**If step 3 was too late:** the blessing turned active at once and the purchase was
consumed. This run did not test restore. Clear the app storage and repeat from step 1.

### T3c — Restore fails at launch, then Retry works

**Start state:** Blessing inactive. Price not required.

1. Force-stop the app. Turn on Airplane Mode (turn Wi-Fi off too if it stays on).
2. Open the app and open Odin's Shrine.
   - [ ] Status: `Could not check Google Play purchases: <reason> Tap Retry to try again.`
   - [ ] `Retry` is visible. The buy button is disabled.
3. Turn Airplane Mode off. Tap `Retry`.
   - [ ] Toast: `No purchase found for this Google account.`
   - [ ] The status changes to the normal price text. The buy button is enabled.
   - [ ] `Retry` is hidden. `Restore Purchase` is enabled.

---

## T4 — Duplicate `purchased` callback

This test sends the same purchase update that the native bridge sends, twice, to
the page on a real device. It uses a real order ID. It proves the duplicate guard
in `Shop`. The sandbox cannot send a second native callback.

**Needs:** the debugging test build and the order ID from T1. **Do not clear the app
storage before this case.** The T1 save holds the redeemed order ID. If T1 ran on
the debugging test build, keep that build installed.

1. Open the app and Odin's Shrine.
   - [ ] The T1 blessing is still active. `Shop.left()` returns a positive number.
2. Connect the device to the computer and open `chrome://inspect` in desktop Chrome. Find the Viking Raid WebView and select `inspect`. Open the **Console** tab.
3. Note the time left:
   ```js
   Shop.left()
   ```
4. Send the same purchase update twice with the order ID from T1:
   ```js
   var oid = "GPA.XXXX-XXXX-XXXX-XXXXX"; // put the T1 order ID here
   Shop.handleUpdate({ status: "purchased", productId: "yields_x3", purchaseId: oid });
   Shop.handleUpdate({ status: "purchased", productId: "yields_x3", purchaseId: oid });
   ```
5. Check the page and the console.
   - [ ] No toast and no error appear.
   - [ ] `Shop.left()` did not grow by 24 or 48 hours. It is still about the same value and counts down.
   - [ ] Status stays `Active — gold, XP and runes are ×3 for …`. Badge stays `Blessing active`.
   - [ ] This returns `1`:
     ```js
     G.state.purchases.yieldsX3Redeemed.filter(function (id) { return id === oid; }).length
     ```
6. Optional control: prove that a new ID grants once and repeats are ignored. Send this in the console:
   ```js
   Shop.handleUpdate({ status: "purchased", productId: "yields_x3", purchaseId: "TEST-DUP-1" });
   ```
   - [ ] The first send adds 24 hours and shows the extended toast.
   - [ ] Send the same line again. No toast and no extra time.
   - [ ] Clear the local state after this control (see "Reset the local state").

---

## T5 — Failed checkout start

**Start state:** Blessing inactive. Network on. Price loaded. Open Odin's Shrine.

### T5a — No connection

1. **Without leaving the app**, turn on Airplane Mode from Quick Settings. Turn Wi-Fi off too if it stays on.
2. Tap the buy button.
3. Check the page.
   - [ ] Buy button briefly shows `Opening Google Play…` and is disabled.
   - [ ] No Play purchase sheet opens.
   - [ ] Toast: `Purchase could not start: <reason>`.
   - [ ] Status: `Google Play could not complete this: <reason>`.
   - [ ] `<reason>` is usually one of: `No connection to Google Play. Check your internet and try again.`, `Google Play is not available right now. Try again in a moment.`, `Google Play is not connected. Try again.`, or `Google Play timed out. Try again.` Other codes show `Google Play error (<code>).`
   - [ ] The buy button is enabled again. `Restore Purchase` is enabled. `Retry` is hidden.
   - [ ] No ×3 badge. No 24 hours added. Play Console shows no new order.
4. Turn Airplane Mode off. Wait a moment. Tap the buy button again.
   - [ ] The Play purchase sheet opens. If the first tap names a connection error again, wait and tap once more.
   - [ ] Press Back to cancel the sheet. No toast. The status returns to the normal price text and no 24 hours are added.

**If you left the app to turn on Airplane Mode:** the page can show `Could not check Google Play purchases: …` with `Retry` visible and the buy button disabled. Turn the network back on, tap `Retry`, and repeat T5a without leaving the app.

### T5b — Product unavailable while the Shrine is open (alternate)

Use this case if T5a opens the sheet anyway.

1. Keep the network on. Open Odin's Shrine and wait for the price.
2. In Play Console, deactivate `yields_x3` (**Monetize → Products → In-app products → `yields_x3` → Deactivate**). Wait for the change to reach the device.
3. Tap the buy button.
   - [ ] No sheet opens. Toast: `Purchase could not start: This item is not for sale yet.`
   - [ ] Status: `Google Play could not complete this: This item is not for sale yet.`
   - [ ] The buy button is enabled again. No 24 hours added.
4. Reactivate the product in Play Console and wait. Open Odin's Shrine again.
   - [ ] The price stays loaded (the page keeps the Play price it already loaded) and the buy button is enabled.
   - [ ] Tap the buy button. The sheet opens. Press Back to cancel it. No 24 hours are added.
   - [ ] If the price was not loaded, force-stop the app and open it again with the network on. The price loads.
5. If the sheet still opens in step 3, the change has not reached the device yet. Cancel the sheet, wait, and try again.

---

## Debugging test build (for T2b and T4)

The Play build sets `android.webContentsDebuggingEnabled` to `false` in
`capacitor.config.json`. WebView tools stay off. For the page-simulation checks,
make a separate build with WebView tools on. Use it on Internal testing only.
**Never ship this build to Production.**

1. In `capacitor.config.json`, set `"webContentsDebuggingEnabled": true` under `"android"`.
2. Build and sync the web files:
   ```bash
   npm run build:web
   npx cap sync android
   ```
3. Raise `versionCode` in `android/app/build.gradle` by 1. Build a signed AAB with the Play upload key.
4. Upload the AAB to Internal testing. Install it from the Play link. The same package and signing key keep the app data, including the T1 save and order ID.
5. On the device, turn on USB debugging. Connect it to the computer. In desktop Chrome, open `chrome://inspect` and select `inspect` for the Viking Raid WebView. The app must be in the foreground.
6. Run T2b and T4 in the Console tab.
7. After the tests: set `"webContentsDebuggingEnabled"` back to `false`, raise `versionCode` again, and build and upload the normal release. **Do not commit the `true` value.**

---

## Reset the local state

Many cases need an inactive blessing. **Erase All Progress is not a reset for
Odin's Favor:** it keeps the remaining blessing time and the redeemed purchase IDs
on purpose.

- To start inactive, wait for the timer to end, or clear the app storage: **Android Settings → Apps → Viking Raid → Storage → Clear storage** (some devices say **Clear data**). This removes the local save and the redeemed IDs.
- Clearing storage does not refund or consume a Play purchase. A consumed purchase stays consumed. A purchase that Google Play still holds as not consumed is restored on the next app open.
- Do not clear storage before T4. T4 needs the T1 save with the redeemed order ID.

---

## Run record

Fill this in for each device pass.

| Item | Value |
|---|---|
| Tester | |
| Date | |
| Device model | |
| Android version | |
| Play Store version | |
| Normal build versionCode / versionName | |
| Debugging test build versionCode | |
| Tester account (license tester) | |
| Paying account (T2a only, optional) | |
| Order IDs used | |

| Case | Result | Notes and evidence |
|---|---|---|
| T0 — Play price loads | Pass / Fail | |
| T1 — Buy, buy again, cancel | Pass / Fail | |
| T2a — Real pending purchase (paying account) | Pass / Fail / Not run | |
| T2b — Pending page simulation (debugging test build) | Pass / Fail / Not run | |
| T3a — Restore, nothing to restore | Pass / Fail | |
| T3b — Restore unconsumed purchase | Pass / Fail | |
| T3c — Restore fails at launch, Retry works | Pass / Fail | |
| T4 — Duplicate `purchased` callback (debugging test build) | Pass / Fail | |
| T5 — Failed checkout start | Pass / Fail | |

**Pass conditions**

- [ ] Real Play bridge, Play-delivered build: T0, T1, T3a, T3b, T3c, and T5 pass.
- [ ] Pending: T2a passes (real pending purchase, paying account), or T2b passes (page simulation, debugging test build). Write which route you used.
- [ ] T4 passes on the debugging test build. A skipped case is not a pass.
- [ ] The final uploaded build has `webContentsDebuggingEnabled` set to `false`.
- [ ] On any failure, note the exact toast and status text, the order ID, the device, the Android version, and a screenshot.

Capture a screenshot on a failure with:

```bash
adb exec-out screencap -p > play_test_fail.png
```
