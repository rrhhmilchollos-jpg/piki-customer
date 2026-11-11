package com.pikidelivery.customer;

import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import androidx.annotation.Nullable;
import com.getcapacitor.BridgeActivity;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

public class MainActivity extends BridgeActivity {
    private static final int APP_UPDATE_REQUEST_CODE = 17001;
    private AppUpdateManager appUpdateManager;

    @Override public void onCreate(@Nullable Bundle savedInstanceState) {
        // Debe registrarse antes de crear el bridge para que JS pueda hacer preflight sin tocar Firebase.
        registerPlugin(NativePushPreflightPlugin.class);
        super.onCreate(savedInstanceState);
        appUpdateManager = AppUpdateManagerFactory.create(this);
        checkForUpdate();
    }
    @Override public void onPause() {
        // Stop optional checkout media even when WebView visibility does not change.
        if (getBridge() != null) getBridge().triggerWindowJSEvent("piki:checkout-background");
        super.onPause();
    }
    @Override public void onResume() { super.onResume(); if (appUpdateManager == null) return; appUpdateManager.getAppUpdateInfo().addOnSuccessListener(info -> { if (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) startImmediateUpdate(info); }); }
    private void checkForUpdate() { appUpdateManager.getAppUpdateInfo().addOnSuccessListener(info -> {
        if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE) return;
        if (info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) startImmediateUpdate(info);
        else openPlayStore();
    }).addOnFailureListener(error -> { /* Play Store puede tardar en informar tras publicar una versión. */ }); }
    private void startImmediateUpdate(AppUpdateInfo info) { try {
        appUpdateManager.startUpdateFlowForResult(info, AppUpdateType.IMMEDIATE, this, APP_UPDATE_REQUEST_CODE);
    } catch (Exception ignored) { openPlayStore(); }
    }
    private void openPlayStore() {
        try {
            Intent market = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.pikidelivery.customer"));
            market.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(market);
        } catch (Exception ignored) {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.pikidelivery.customer")));
        }
    }
}
