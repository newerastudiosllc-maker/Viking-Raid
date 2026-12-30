# Play Games Leaderboards — optional plan

Viking Raid already has an in-game Weekly Leaderboard that needs no server.
It holds your best weekly run, a named board of up to 10 friend score codes,
past weeks and your all-time best. This plan is only for a public worldwide
board through Google Play Games Services. Do it only if you want public
rankings. Nothing here is required to publish.

## What is needed first

1. A Google Play Console app with Play Games Services turned on.
2. Two Play Games configuration items from the Console:
   - a leaderboard ID for **Deepest Region** (higher is better);
   - the Play Games app ID for the Android manifest and resources.
3. A device test account added as a license tester in Play Console.
4. A decision on score rules: submit the personal-best weekly depth and the
   main-saga deepest region. Weekly Challenge runs are deterministic, so the
   submitted score is `highestRegion * VILLAGES_PER_REGION + villageIndex + 1`.

## Build steps

1. Add the Play Games Services SDK to `android/app/build.gradle` and the Play
   Games app ID to `android/app/src/main/res/values/strings.xml`.
2. Add `android/app/src/main/java/com/newerastudios/vikingraid/PlayGamesPlugin.java`
   next to `PlayBillingPlugin.java`. Give it three methods:
   - `signIn()`: silent sign-in, then emit `{ ok, playerId }`;
   - `submitScore({ boardId, score })`: submit and emit `{ ok }`;
   - `showLeaderboard({ boardId })`: open the native Play Games leaderboard UI.
   Emit a clear error event when sign-in fails. Never block the game on it.
3. Register the plugin in `android/app/src/main/java/com/newerastudios/vikingraid/MainActivity.java`.
4. Add `js/leaderboards.js` (loaded only when `window.Capacitor` exists):
   - do nothing when no plugin or no configured board ID is present;
   - call `submitScore` when `State.recordChallengeBest` improves the weekly
     best and when a new deepest main-saga region is reached;
   - expose `Leaderboards.show()` for a new optional button in the Weekly
     Leaderboard window ("Play Games rankings").
   Keep the local board first. Show the Play button only when sign-in works.
5. Add browser-check fake plugin scenarios (like the fake Play Billing tests)
   for: no plugin (button hidden), sign-in failure (button hidden, local board
   unchanged), successful submit, and show leaderboard. Keep the source check
   and the `www` check green.
6. Add Java unit tests next to `PlayBillingPluginTest.java` for the plugin's
   score payload parsing.
7. Test on a real device with a license tester: sign in, submit a score,
   open the board, and check the score appears.
8. Update `README.md`, `LAUNCH_CHECKLIST.md` and the privacy policy (player ID
   and score are shared with Google Play Games).

## Risks and guards

- Sign-in can fail or be absent. The game must keep working offline and on web.
- Leaderboard scores are client-submitted. Play Games offers no server check
  here. Treat the public board as social, not competitive proof.
- Weekly Challenge is fair only when everyone has the same seed; submit the
  depth only after a run clears at least one village.
- Do not ship the Play Games app ID until Play Console has the matching app
  entry, or sign-in will fail on devices.
