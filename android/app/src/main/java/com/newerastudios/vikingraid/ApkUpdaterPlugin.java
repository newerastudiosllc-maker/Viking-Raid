package com.newerastudios.vikingraid;

import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;

/**
 * In-app updater: downloads the newest debug APK with Android's DownloadManager
 * and opens the system installer. The player only taps once (plus the normal
 * Android "Install" confirmation). Falls back to the browser link in JS when
 * this plugin is not available.
 */
@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {
    private static final String APK_NAME = "viking-raid-update.apk";
    private static final String ALLOWED_PREFIX = "https://github.com/newerastudiosllc-maker/Viking-Raid/";

    private DownloadManager dm;
    private long downloadId = -1;
    private BroadcastReceiver receiver;
    private Handler handler;
    private Runnable poller;
    private PluginCall pendingCall;
    private int lastPercent = -1;

    private void emit(String phase, int percent, String message) {
        JSObject o = new JSObject();
        o.put("phase", phase);
        o.put("percent", percent);
        if (message != null) o.put("message", message);
        notifyListeners("status", o);
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith(ALLOWED_PREFIX)) {
            call.reject("Invalid update link");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
            pendingCall = call;
            emit("permission", 0, null);
            try {
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
            } catch (Exception e) {
                pendingCall = null;
                call.reject("Could not open the install permission setting");
                return;
            }
            call.resolve();
            return;
        }
        startDownload(url, call);
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        // The player may have just allowed installs from this app in settings.
        if (pendingCall != null) {
            PluginCall c = pendingCall;
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                    || getContext().getPackageManager().canRequestPackageInstalls()) {
                pendingCall = null;
                String url = c.getString("url", "");
                if (url != null && url.startsWith(ALLOWED_PREFIX)) startDownload(url, c);
            }
        }
    }

    private void startDownload(String url, PluginCall call) {
        try {
            Context ctx = getContext();
            File out = new File(ctx.getCacheDir(), APK_NAME);
            if (out.exists()) out.delete();
            dm = (DownloadManager) ctx.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                call.reject("Download service is not available");
                return;
            }
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle("Viking Raid update");
            req.setDescription("Downloading the new Viking Raid build");
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationUri(Uri.fromFile(out));
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);
            cancelReceiver();
            stopPolling();
            downloadId = dm.enqueue(req);
            lastPercent = -1;
            emit("downloading", 0, null);
            startPolling();
            receiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    long id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                    if (id == downloadId) finishDownload(out);
                }
            };
            IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= 33) {
                ctx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                ctx.registerReceiver(receiver, filter);
            }
            call.resolve();
        } catch (Exception e) {
            stopPolling();
            emit("error", 0, String.valueOf(e.getMessage()));
            call.reject("Download could not start");
        }
    }

    private void finishDownload(File out) {
        stopPolling();
        cancelReceiver();
        try {
            DownloadManager.Query q = new DownloadManager.Query().setFilterById(downloadId);
            Cursor c = dm.query(q);
            int status = -1;
            if (c != null) {
                if (c.moveToFirst()) status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                c.close();
            }
            if (status != DownloadManager.STATUS_SUCCESSFUL || !out.exists()) {
                emit("error", 0, "Download failed");
                return;
            }
            installApk(out);
            emit("installing", 100, null);
        } catch (Exception e) {
            emit("error", 0, String.valueOf(e.getMessage()));
        }
    }

    private void installApk(File file) {
        Context ctx = getContext();
        Intent i = new Intent(Intent.ACTION_VIEW);
        Uri uri;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", file);
        } else {
            uri = Uri.fromFile(file);
        }
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(i);
    }

    private void startPolling() {
        stopPolling();
        handler = new Handler(Looper.getMainLooper());
        poller = new Runnable() {
            @Override
            public void run() {
                if (downloadId < 0 || dm == null) return;
                try {
                    Cursor c = dm.query(new DownloadManager.Query().setFilterById(downloadId));
                    if (c != null) {
                        if (c.moveToFirst()) {
                            int st = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                            long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                            long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                            if (st == DownloadManager.STATUS_RUNNING && total > 0) {
                                int pct = (int) Math.min(100, (done * 100) / total);
                                if (pct != lastPercent) {
                                    lastPercent = pct;
                                    emit("downloading", pct, null);
                                }
                            } else if (st == DownloadManager.STATUS_FAILED) {
                                stopPolling();
                                emit("error", 0, "Download failed");
                                c.close();
                                return;
                            }
                        }
                        c.close();
                    }
                } catch (Exception e) {
                    // keep polling; a bad query must not crash the app
                }
                if (handler != null && poller != null) handler.postDelayed(poller, 500);
            }
        };
        handler.postDelayed(poller, 500);
    }

    private void stopPolling() {
        if (handler != null && poller != null) handler.removeCallbacks(poller);
        poller = null;
    }

    private void cancelReceiver() {
        if (receiver != null) {
            try {
                getContext().unregisterReceiver(receiver);
            } catch (Exception e) {
                // already unregistered
            }
            receiver = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelReceiver();
        stopPolling();
        super.handleOnDestroy();
    }
}
