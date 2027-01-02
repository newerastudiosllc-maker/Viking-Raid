package com.newerastudios.vikingraid;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallState;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;

/**
 * Google Play In-App Updates bridge for Viking Raid.
 *
 * The release build installed from Google Play checks Google Play for a newer
 * version and opens Google Play's update screen (immediate when allowed,
 * otherwise flexible or the Play Store page). The Play build never downloads
 * an APK itself.
 *
 * Debug APKs installed outside Google Play keep the GitHub updater
 * (ApkUpdater); getMode() tells the web layer which path to use.
 */
@CapacitorPlugin(name = "PlayUpdate")
public class PlayUpdatePlugin extends Plugin {
    private static final int UPDATE_REQUEST_CODE = 2401;
    private static final String PLAY_PACKAGE = "com.android.vending";

    private AppUpdateManager manager;
    private InstallStateUpdatedListener listener;

    private boolean isDebuggable() {
        try {
            return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isFromPlay() {
        try {
            String installer = getContext().getPackageManager()
                    .getInstallerPackageName(getContext().getPackageName());
            return PLAY_PACKAGE.equals(installer);
        } catch (Exception e) {
            return false;
        }
    }

    private AppUpdateManager getManager() {
        if (manager == null) {
            manager = AppUpdateManagerFactory.create(getContext());
        }
        return manager;
    }

    private void ensureListener() {
        if (listener != null) return;
        listener = new InstallStateUpdatedListener() {
            @Override
            public void onStateUpdate(InstallState state) {
                if (state == null) return;
                int status = state.installStatus();
                JSObject o = new JSObject();
                if (status == InstallStatus.DOWNLOADED) {
                    o.put("status", "downloaded");
                    notifyListeners("updateStatus", o);
                } else if (status == InstallStatus.FAILED) {
                    o.put("status", "failed");
                    o.put("message", "Google Play could not download the update.");
                    notifyListeners("updateStatus", o);
                }
            }
        };
        getManager().registerListener(listener);
    }

    @Override
    public void load() {
        super.load();
        try {
            ensureListener();
        } catch (Exception e) {
            // Play Core is unavailable (for example on a device without Play).
            // The JS layer still offers Open Google Play as a fallback.
        }
    }

    /**
     * Which update path the web layer should use:
     * { play: true } for release/Play installs, { play: false } for debug
     * sideload builds that use the GitHub ApkUpdater.
     */
    @PluginMethod
    public void getMode(PluginCall call) {
        JSObject o = new JSObject();
        boolean nativePlay = !isDebuggable() || isFromPlay();
        o.put("play", nativePlay);
        o.put("fromPlay", isFromPlay());
        o.put("debug", isDebuggable());
        call.resolve(o);
    }

    /** Ask Google Play whether a newer version of this install is available. */
    @PluginMethod
    public void check(final PluginCall call) {
        try {
            getManager().getAppUpdateInfo().addOnSuccessListener(new com.google.android.gms.tasks.OnSuccessListener<AppUpdateInfo>() {
                @Override
                public void onSuccess(AppUpdateInfo info) {
                    JSObject o = new JSObject();
                    boolean available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE;
                    boolean downloaded = info.installStatus() == InstallStatus.DOWNLOADED;
                    o.put("available", available || downloaded);
                    o.put("downloaded", downloaded);
                    o.put("installStatus", info.installStatus());
                    o.put("availableVersionCode", info.availableVersionCode());
                    o.put("immediateAllowed", info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE));
                    o.put("flexibleAllowed", info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE));
                    o.put("fromPlay", isFromPlay());
                    call.resolve(o);
                }
            }).addOnFailureListener(new com.google.android.gms.tasks.OnFailureListener() {
                @Override
                public void onFailure(Exception e) {
                    call.reject("Google Play update check failed", e);
                }
            });
        } catch (Exception e) {
            call.reject("Google Play update check failed", e);
        }
    }

    /** Start Google Play's update screen. Immediate when allowed, else flexible. */
    @PluginMethod
    public void startUpdate(final PluginCall call) {
        try {
            getManager().getAppUpdateInfo().addOnSuccessListener(new com.google.android.gms.tasks.OnSuccessListener<AppUpdateInfo>() {
                @Override
                public void onSuccess(AppUpdateInfo info) {
                    JSObject o = new JSObject();
                    if (info.installStatus() == InstallStatus.DOWNLOADED) {
                        getManager().completeUpdate();
                        o.put("started", true);
                        o.put("mode", "complete");
                        call.resolve(o);
                        return;
                    }
                    if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE) {
                        o.put("started", false);
                        o.put("reason", "no-update");
                        call.resolve(o);
                        return;
                    }
                    if (info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                        boolean started;
                        try {
                            started = getManager().startUpdateFlowForResult(
                                    info,
                                    getActivity(),
                                    AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build(),
                                    UPDATE_REQUEST_CODE);
                        } catch (android.content.IntentSender.SendIntentException e) {
                            call.reject("Google Play update could not start", e);
                            return;
                        }
                        o.put("started", started);
                        o.put("mode", "immediate");
                        call.resolve(o);
                        return;
                    }
                    if (info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                        ensureListener();
                        boolean started;
                        try {
                            started = getManager().startUpdateFlowForResult(
                                    info,
                                    getActivity(),
                                    AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(),
                                    UPDATE_REQUEST_CODE);
                        } catch (android.content.IntentSender.SendIntentException e) {
                            call.reject("Google Play update could not start", e);
                            return;
                        }
                        o.put("started", started);
                        o.put("mode", "flexible");
                        call.resolve(o);
                        return;
                    }
                    o.put("started", false);
                    o.put("reason", "not-allowed");
                    call.resolve(o);
                }
            }).addOnFailureListener(new com.google.android.gms.tasks.OnFailureListener() {
                @Override
                public void onFailure(Exception e) {
                    call.reject("Google Play update could not start", e);
                }
            });
        } catch (Exception e) {
            call.reject("Google Play update could not start", e);
        }
    }

    /** Finish a flexible update after Google Play downloaded it. */
    @PluginMethod
    public void completeUpdate(final PluginCall call) {
        try {
            getManager().completeUpdate();
            JSObject o = new JSObject();
            o.put("ok", true);
            call.resolve(o);
        } catch (Exception e) {
            call.reject("Google Play update could not finish", e);
        }
    }

    /** Open the Viking Raid store page (market:// with a browser fallback). */
    @PluginMethod
    public void openStore(final PluginCall call) {
        String pkg = getContext().getPackageName();
        Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg));
        market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(market);
        } catch (ActivityNotFoundException e) {
            Intent web = new Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                getContext().startActivity(web);
            } catch (Exception ex) {
                call.reject("Could not open Google Play", ex);
                return;
            }
        } catch (Exception e) {
            call.reject("Could not open Google Play", e);
            return;
        }
        JSObject o = new JSObject();
        o.put("ok", true);
        call.resolve(o);
    }

    @Override
    protected void handleOnDestroy() {
        if (manager != null && listener != null) {
            try {
                manager.unregisterListener(listener);
            } catch (Exception e) {}
        }
        super.handleOnDestroy();
    }
}
