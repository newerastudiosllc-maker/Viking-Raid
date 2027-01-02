package com.newerastudios.vikingraid;

import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private Insets lastInsets = Insets.NONE;
    private String lastInjected = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        // The direct APK updater is for debug/sideload builds only. Google Play
        // release builds update through Google Play In-App Updates instead.
        if (debuggable) registerPlugin(ApkUpdaterPlugin.class);
        registerPlugin(PlayUpdatePlugin.class);
        registerPlugin(PlayBillingPlugin.class);
        registerPlugin(PlayGamesPlugin.class);
        super.onCreate(savedInstanceState);

        // Keep light status/navigation icons on the always-dark game, including
        // the 3-button navigation bar on Android 15/16.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // The page paints its own navigation-bar padding, so skip the system
            // contrast scrim and keep the 3-button bar clear.
            getWindow().setNavigationBarContrastEnforced(false);
        }
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (bars != null) {
            bars.setAppearanceLightStatusBars(false);
            bars.setAppearanceLightNavigationBars(false);
        }

        // Android 15+ draws the WebView behind the status and navigation bars.
        // Capacitor 6 has no safe-area bridge, and older WebViews report zero
        // env(safe-area-inset-*). Pass the real insets to the page as CSS variables.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM && getBridge() != null) {
            final WebView webView = getBridge().getWebView();
            if (webView == null) return;

            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageLoaded(WebView view) {
                    lastInjected = "";
                    applySafeAreaInsets(view, lastInsets, true);
                }
            });

            final View decor = getWindow().getDecorView();
            ViewCompat.setOnApplyWindowInsetsListener(decor, (view, windowInsets) -> {
                lastInsets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                applySafeAreaInsets(webView, lastInsets, false);
                return windowInsets;
            });
            ViewCompat.requestApplyInsets(decor);
        }
    }

    private void applySafeAreaInsets(WebView webView, Insets insets, boolean force) {
        float density = getResources().getDisplayMetrics().density;
        if (density <= 0) return;
        int top = cssPixels(insets.top, density);
        int right = cssPixels(insets.right, density);
        int bottom = cssPixels(insets.bottom, density);
        int left = cssPixels(insets.left, density);
        String js = String.format(
            Locale.US,
            "if(document.documentElement){var s=document.documentElement.style;" +
                "s.setProperty('--safe-area-inset-top','%dpx');" +
                "s.setProperty('--safe-area-inset-right','%dpx');" +
                "s.setProperty('--safe-area-inset-bottom','%dpx');" +
                "s.setProperty('--safe-area-inset-left','%dpx');}",
            top, right, bottom, left
        );
        if (!force && js.equals(lastInjected)) return;
        lastInjected = js;
        webView.evaluateJavascript(js, null);
    }

    private static int cssPixels(int pixels, float density) {
        return (int) Math.ceil(pixels / density);
    }
}
