package com.newerastudios.vikingraid;

import android.content.pm.ApplicationInfo;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        // The direct APK updater is for debug/sideload builds only. Google Play
        // release builds update through Google Play In-App Updates instead.
        if (debuggable) registerPlugin(ApkUpdaterPlugin.class);
        registerPlugin(PlayUpdatePlugin.class);
        registerPlugin(PlayBillingPlugin.class);
        registerPlugin(PlayGamesPlugin.class);
        registerPlugin(RewardedAdsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
