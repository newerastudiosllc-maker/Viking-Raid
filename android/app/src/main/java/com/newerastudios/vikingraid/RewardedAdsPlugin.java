package com.newerastudios.vikingraid;

import android.app.Activity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.OnUserEarnedRewardListener;
import com.google.android.gms.ads.initialization.InitializationStatus;
import com.google.android.gms.ads.initialization.OnInitializationCompleteListener;
import com.google.android.gms.ads.rewarded.RewardItem;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentForm;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.FormError;
import com.google.android.ump.UserMessagingPlatform;

/**
 * Google AdMob rewarded video bridge for Viking Raid.
 *
 * One method: showRewarded({ adUnitId }) -> { ok, shown, rewarded, reason }.
 * It asks for consent with Google's User Messaging Platform (needed in the
 * EEA), loads a rewarded ad, shows it, and resolves when the ad is dismissed.
 * rewarded is true only when Google reports the reward was earned. Every
 * failure resolves with rewarded=false so the game keeps working without ads.
 *
 * The Google Mobile Ads SDK (legacy play-services-ads) requires calls on the
 * main thread, so the work is posted to the activity's UI thread.
 */
@CapacitorPlugin(name = "RewardedAds")
public class RewardedAdsPlugin extends Plugin {
    private boolean initialized = false;

    private static JSObject result(boolean shown, boolean rewarded, String reason, String message) {
        JSObject o = new JSObject();
        o.put("ok", true);
        o.put("shown", shown);
        o.put("rewarded", rewarded);
        if (reason != null) o.put("reason", reason);
        if (message != null) o.put("message", message);
        return o;
    }

    @PluginMethod
    public void showRewarded(final PluginCall call) {
        final String adUnitId = call.getString("adUnitId");
        if (adUnitId == null || adUnitId.isEmpty()) {
            call.resolve(result(false, false, "not-configured", "Missing ad unit ID."));
            return;
        }
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve(result(false, false, "unavailable", "No active screen."));
            return;
        }
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                requestConsentThenShow(activity, adUnitId, call);
            }
        });
    }

    // Let a player change or withdraw ad consent later. Google's privacy
    // options form opens only where Google says it is required (for example
    // the EEA and the UK). Elsewhere the call says no choice is needed.
    private static JSObject privacyResult(boolean shown, boolean notRequired, String reason, String message) {
        JSObject o = new JSObject();
        o.put("ok", reason == null);
        o.put("shown", shown);
        o.put("notRequired", notRequired);
        if (reason != null) o.put("reason", reason);
        if (message != null) o.put("message", message);
        return o;
    }

    @PluginMethod
    public void showPrivacyOptions(final PluginCall call) {
        final Activity activity = getActivity();
        if (activity == null) {
            call.resolve(privacyResult(false, false, "unavailable", "No active screen."));
            return;
        }
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                requestPrivacyOptions(activity, call);
            }
        });
    }

    private void requestPrivacyOptions(final Activity activity, final PluginCall call) {
        try {
            final ConsentInformation consent = UserMessagingPlatform.getConsentInformation(getContext());
            ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
            consent.requestConsentInfoUpdate(
                    activity,
                    params,
                    new ConsentInformation.OnConsentInfoUpdateSuccessListener() {
                        @Override
                        public void onConsentInfoUpdateSuccess() {
                            showPrivacyForm(activity, consent, call);
                        }
                    },
                    new ConsentInformation.OnConsentInfoUpdateFailureListener() {
                        @Override
                        public void onConsentInfoUpdateFailure(FormError error) {
                            // Consent info may still be known from an earlier
                            // ad request, so try the form when it is required.
                            if (consent.getPrivacyOptionsRequirementStatus()
                                    == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) {
                                showPrivacyForm(activity, consent, call);
                            } else {
                                call.resolve(privacyResult(false, false, "unavailable",
                                        error != null ? error.getMessage() : null));
                            }
                        }
                    });
        } catch (Exception e) {
            call.resolve(privacyResult(false, false, "unavailable", "Ads are not available on this device."));
        }
    }

    private void showPrivacyForm(final Activity activity, final ConsentInformation consent, final PluginCall call) {
        if (consent.getPrivacyOptionsRequirementStatus()
                != ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED) {
            call.resolve(privacyResult(false, true, null, null));
            return;
        }
        UserMessagingPlatform.showPrivacyOptionsForm(activity, new ConsentForm.OnConsentFormDismissedListener() {
            @Override
            public void onConsentFormDismissed(FormError error) {
                if (error != null) {
                    call.resolve(privacyResult(false, false, "unavailable", error.getMessage()));
                    return;
                }
                call.resolve(privacyResult(true, false, null, null));
            }
        });
    }

    // Ask for consent info on every request, show the consent form if Google
    // says one is required, then load the ad only when ads may be requested.
    private void requestConsentThenShow(final Activity activity, final String adUnitId, final PluginCall call) {
        try {
            final ConsentInformation consent = UserMessagingPlatform.getConsentInformation(getContext());
            ConsentRequestParameters params = new ConsentRequestParameters.Builder().build();
            consent.requestConsentInfoUpdate(
                    activity,
                    params,
                    new ConsentInformation.OnConsentInfoUpdateSuccessListener() {
                        @Override
                        public void onConsentInfoUpdateSuccess() {
                            UserMessagingPlatform.loadAndShowConsentFormIfRequired(
                                    activity,
                                    new ConsentForm.OnConsentFormDismissedListener() {
                                        @Override
                                        public void onConsentFormDismissed(FormError error) {
                                            if (consent.canRequestAds()) loadAndShow(activity, adUnitId, call);
                                            else call.resolve(result(false, false, "consent", "Ads need a consent choice first."));
                                        }
                                    });
                        }
                    },
                    new ConsentInformation.OnConsentInfoUpdateFailureListener() {
                        @Override
                        public void onConsentInfoUpdateFailure(FormError error) {
                            if (consent.canRequestAds()) loadAndShow(activity, adUnitId, call);
                            else call.resolve(result(false, false, "consent", "Ads need a consent choice first."));
                        }
                    });
        } catch (Exception e) {
            call.resolve(result(false, false, "unavailable", "Ads are not available on this device."));
        }
    }

    private void initSdk() {
        if (initialized) return;
        initialized = true;
        MobileAds.initialize(getContext(), new OnInitializationCompleteListener() {
            @Override
            public void onInitializationComplete(InitializationStatus initializationStatus) {
                // Ads load on demand from the button, so nothing to do here.
            }
        });
    }

    private void loadAndShow(final Activity activity, final String adUnitId, final PluginCall call) {
        try {
            initSdk();
            RewardedAd.load(activity, adUnitId, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(RewardedAd ad) {
                    if (ad == null) {
                        call.resolve(result(false, false, "load-failed", "No video is ready."));
                        return;
                    }
                    final boolean[] rewarded = new boolean[] { false };
                    final boolean[] finished = new boolean[] { false };
                    ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                        @Override
                        public void onAdDismissedFullScreenContent() {
                            if (finished[0]) return;
                            finished[0] = true;
                            call.resolve(result(true, rewarded[0], rewarded[0] ? null : "not-rewarded", null));
                        }

                        @Override
                        public void onAdFailedToShowFullScreenContent(AdError adError) {
                            if (finished[0]) return;
                            finished[0] = true;
                            call.resolve(result(false, false, "show-failed", adError != null ? adError.getMessage() : null));
                        }
                    });
                    try {
                        ad.show(activity, new OnUserEarnedRewardListener() {
                            @Override
                            public void onUserEarnedReward(RewardItem rewardItem) {
                                rewarded[0] = true;
                            }
                        });
                    } catch (Exception e) {
                        if (!finished[0]) {
                            finished[0] = true;
                            call.resolve(result(false, false, "show-failed", "Could not start the video."));
                        }
                    }
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    call.resolve(result(false, false, "load-failed", error != null ? error.getMessage() : null));
                }
            });
        } catch (Exception e) {
            call.resolve(result(false, false, "unavailable", "Ads are not available on this device."));
        }
    }
}
