package com.newerastudios.vikingraid;

import android.content.Intent;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.games.AuthenticationResult;
import com.google.android.gms.games.GamesSignInClient;
import com.google.android.gms.games.LeaderboardsClient;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.leaderboard.LeaderboardVariant;
import com.google.android.gms.tasks.OnCompleteListener;
import com.google.android.gms.tasks.OnFailureListener;
import com.google.android.gms.tasks.OnSuccessListener;
import com.google.android.gms.tasks.Task;

/**
 * Google Play Games Services v2 bridge for Viking Raid.
 *
 * Used for the two global leaderboards (weekly challenge depth and deepest
 * region in the main saga). Scores live in Google's Play Games service; the
 * game never runs its own server. Every call answers with { ok: false } when
 * Play Games is not set up, so the game keeps working without it.
 */
@CapacitorPlugin(name = "PlayGames")
public class PlayGamesPlugin extends Plugin {

    private static JSObject error(String message, String reason) {
        JSObject o = new JSObject();
        o.put("ok", false);
        if (reason != null) o.put("reason", reason);
        if (message != null) o.put("message", message);
        return o;
    }

    private boolean looksLikeSignIn(String message) {
        if (message == null) return false;
        String m = message.toLowerCase();
        return m.contains("sign in") || m.contains("sign-in") || m.contains("signin")
                || m.contains("not signed") || m.contains("authenticat");
    }

    @PluginMethod
    public void status(final PluginCall call) {
        try {
            GamesSignInClient client = PlayGames.getGamesSignInClient(getActivity());
            client.isAuthenticated().addOnCompleteListener(new OnCompleteListener<AuthenticationResult>() {
                @Override
                public void onComplete(Task<AuthenticationResult> task) {
                    boolean signed = task.isSuccessful() && task.getResult() != null && task.getResult().isAuthenticated();
                    JSObject o = new JSObject();
                    o.put("ok", true);
                    o.put("authenticated", signed);
                    if (!signed) o.put("reason", "sign-in-required");
                    call.resolve(o);
                }
            });
        } catch (Exception e) {
            call.resolve(error("Play Games is not available on this device.", "unavailable"));
        }
    }

    @PluginMethod
    public void signIn(final PluginCall call) {
        try {
            GamesSignInClient client = PlayGames.getGamesSignInClient(getActivity());
            client.signIn().addOnCompleteListener(new OnCompleteListener<AuthenticationResult>() {
                @Override
                public void onComplete(Task<AuthenticationResult> task) {
                    boolean signed = task.isSuccessful() && task.getResult() != null && task.getResult().isAuthenticated();
                    JSObject o = new JSObject();
                    o.put("ok", true);
                    o.put("authenticated", signed);
                    if (!signed) o.put("reason", "sign-in-required");
                    call.resolve(o);
                }
            });
        } catch (Exception e) {
            call.resolve(error("Play Games sign-in is not available on this device.", "unavailable"));
        }
    }

    @PluginMethod
    public void submitScore(final PluginCall call) {
        final String leaderboardId = call.getString("leaderboardId");
        final Long score = call.getLong("score");
        if (leaderboardId == null || leaderboardId.isEmpty()) {
            call.resolve(error("Missing leaderboardId.", "not-configured"));
            return;
        }
        if (score == null || score < 0) {
            call.resolve(error("Missing score.", "no-score"));
            return;
        }
        try {
            GamesSignInClient signInClient = PlayGames.getGamesSignInClient(getActivity());
            signInClient.isAuthenticated().addOnCompleteListener(new OnCompleteListener<AuthenticationResult>() {
                @Override
                public void onComplete(Task<AuthenticationResult> task) {
                    boolean signed = task.isSuccessful() && task.getResult() != null && task.getResult().isAuthenticated();
                    if (!signed) {
                        call.resolve(error("Sign in to Play Games to post a score.", "sign-in-required"));
                        return;
                    }
                    try {
                        // Fire-and-forget: Play Games stores the best score for
                        // the daily, weekly and all-time boards on its own.
                        PlayGames.getLeaderboardsClient(getActivity()).submitScore(leaderboardId, score);
                        JSObject o = new JSObject();
                        o.put("ok", true);
                        o.put("score", score);
                        call.resolve(o);
                    } catch (Exception e) {
                        call.resolve(error("Play Games is not available on this device.", "unavailable"));
                    }
                }
            });
        } catch (Exception e) {
            call.resolve(error("Play Games is not available on this device.", "unavailable"));
        }
    }

    @PluginMethod
    public void showLeaderboard(final PluginCall call) {
        final String leaderboardId = call.getString("leaderboardId");
        final String board = call.getString("board");
        if (leaderboardId == null || leaderboardId.isEmpty()) {
            call.resolve(error("Missing leaderboardId.", "not-configured"));
            return;
        }
        // The weekly board opens on Play Games' weekly tab; the all-time board
        // opens on all-time. Play Games keeps daily, weekly and all-time
        // versions of every leaderboard automatically.
        final int timeSpan = "weekly".equals(board)
                ? LeaderboardVariant.TIME_SPAN_WEEKLY
                : LeaderboardVariant.TIME_SPAN_ALL_TIME;
        try {
            LeaderboardsClient client = PlayGames.getLeaderboardsClient(getActivity());
            client.getLeaderboardIntent(leaderboardId, timeSpan)
                    .addOnSuccessListener(new OnSuccessListener<Intent>() {
                        @Override
                        public void onSuccess(Intent intent) {
                            startActivityForResult(call, intent, "leaderboardResult");
                        }
                    })
                    .addOnFailureListener(new OnFailureListener() {
                        @Override
                        public void onFailure(Exception e) {
                            String msg = (e != null && e.getMessage() != null) ? e.getMessage() : "Could not open the leaderboard.";
                            call.resolve(error(msg, looksLikeSignIn(msg) ? "sign-in-required" : "error"));
                        }
                    });
        } catch (Exception e) {
            call.resolve(error("Play Games is not available on this device.", "unavailable"));
        }
    }

    @ActivityCallback
    private void leaderboardResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject o = new JSObject();
        o.put("ok", true);
        call.resolve(o);
    }
}
