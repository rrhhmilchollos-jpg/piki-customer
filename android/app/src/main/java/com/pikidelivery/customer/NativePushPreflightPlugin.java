package com.pikidelivery.customer;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.PluginMethod;

/**
 * Comprueba si el APK contiene los recursos que genera el plugin Google Services.
 * No inicializa Firebase ni devuelve valores de configuración al WebView.
 */
@CapacitorPlugin(name = "NativePushPreflight")
public class NativePushPreflightPlugin extends Plugin {
    private static final String[] REQUIRED_FIREBASE_RESOURCES = {
        "google_app_id",
        "gcm_defaultSenderId",
        "google_api_key",
        "project_id",
    };

    @PluginMethod
    public void checkConfiguration(PluginCall call) {
        JSObject result = new JSObject();
        try {
            for (String resourceName : REQUIRED_FIREBASE_RESOURCES) {
                if (!hasNonBlankStringResource(resourceName)) {
                    result.put("configured", false);
                    result.put("code", "FIREBASE_CONFIG_MISSING");
                    call.resolve(result);
                    return;
                }
            }
            result.put("configured", true);
            call.resolve(result);
        } catch (Exception ignored) {
            // El preflight debe fallar cerrado y de forma recuperable; no debe derribar el bridge.
            result.put("configured", false);
            result.put("code", "PREFLIGHT_UNAVAILABLE");
            call.resolve(result);
        }
    }

    private boolean hasNonBlankStringResource(String resourceName) {
        int resourceId = getContext().getResources().getIdentifier(
            resourceName,
            "string",
            getContext().getPackageName()
        );
        if (resourceId == 0) return false;
        String value = getContext().getString(resourceId);
        return value != null && !value.trim().isEmpty();
    }
}
