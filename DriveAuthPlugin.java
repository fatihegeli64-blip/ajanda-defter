package com.efnotes.app;

import android.app.Activity;
import android.app.PendingIntent;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;

/*
 * Google Drive izni (yalnızca drive.file: uygulamanın kendi oluşturduğu dosyalar).
 * Google'ın Android izin sistemi (AuthorizationClient) kullanılır: hesap seçimi ve onay ekranını Google gösterir,
 * uygulamaya yalnızca kısa ömürlü bir erişim anahtarı döner. Şifre uygulamaya hiç gelmez.
 */
@CapacitorPlugin(name = "DriveAuth")
public class DriveAuthPlugin extends Plugin {
    private static final String SCOPE = "https://www.googleapis.com/auth/drive.file";
    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pending;

    @Override
    public void load() {
        launcher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::onConsentResult
        );
    }

    // interactive=true: gerekirse hesap seçme / onay ekranı açılır. false: ekran açılmaz, izin yoksa NEEDS_CONSENT döner.
    @PluginMethod
    public void authorize(final PluginCall call) {
        final boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", Boolean.TRUE));
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(SCOPE)))
            .build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(request)
            .addOnSuccessListener(result -> {
                if (result.hasResolution()) {
                    if (!interactive) {
                        call.reject("Google izni gerekiyor", "NEEDS_CONSENT");
                        return;
                    }
                    PendingIntent pi = result.getPendingIntent();
                    if (pi == null) {
                        call.reject("Google onay ekranı açılamadı", "NO_INTENT");
                        return;
                    }
                    if (pending != null) pending.reject("Yeni giriş başlatıldı", "CANCELED");
                    pending = call;
                    try {
                        launcher.launch(new IntentSenderRequest.Builder(pi.getIntentSender()).build());
                    } catch (Exception e) {
                        pending = null;
                        call.reject("Google onay ekranı açılamadı", "NO_INTENT");
                    }
                } else {
                    resolveToken(call, result);
                }
            })
            .addOnFailureListener(e -> call.reject(String.valueOf(e.getMessage()), codeOf(e)));
    }

    private void onConsentResult(ActivityResult r) {
        PluginCall call = pending;
        pending = null;
        if (call == null) return;
        if (r.getResultCode() != Activity.RESULT_OK || r.getData() == null) {
            call.reject("Giriş iptal edildi", "CANCELED");
            return;
        }
        try {
            AuthorizationResult result = Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(r.getData());
            resolveToken(call, result);
        } catch (ApiException e) {
            call.reject(String.valueOf(e.getMessage()), String.valueOf(e.getStatusCode()));
        }
    }

    private void resolveToken(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null || token.isEmpty()) {
            call.reject("Google erişim anahtarı alınamadı", "NO_TOKEN");
            return;
        }
        JSObject o = new JSObject();
        o.put("accessToken", token);
        call.resolve(o);
    }

    private static String codeOf(Exception e) {
        if (e instanceof ApiException) return String.valueOf(((ApiException) e).getStatusCode());
        return "ERROR";
    }
}
