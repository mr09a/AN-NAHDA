package com.annahda.googleauth;

import android.content.Context;
import android.content.Intent;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;

/**
 * Native Google sign-in for the An-Nahda APK.
 *
 * Firebase JS popup/redirect OAuth cannot run inside a Capacitor WebView,
 * so this plugin opens the real Android Google account picker and returns
 * the Google ID token to the web layer, which signs in to Firebase with
 * signInWithCredential. No native Firebase SDK and no google-services.json
 * are needed; the only one-time setup is registering this Android app
 * (package com.annahda.madrasa.portal + release SHA-1/SHA-256) in the
 * Firebase Console. Until then Google returns DEVELOPER_ERROR (status 10),
 * which is reported to JS as code "google/setup-pending".
 */
@CapacitorPlugin(name = "AnNahdaGoogleAuth")
public class AnNahdaGoogleAuthPlugin extends Plugin {

    private GoogleSignInClient buildClient() {
        String webClientId = getContext().getString(R.string.annahda_web_client_id);
        GoogleSignInOptions options = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(webClientId)
            .requestEmail()
            .build();
        return GoogleSignIn.getClient(getActivity(), options);
    }

    @PluginMethod
    public void signIn(PluginCall call) {
        // Sign out first so the account picker always appears and a stale
        // cached account is never silently reused for a different person.
        GoogleSignInClient client = buildClient();
        client.signOut().addOnCompleteListener(task -> {
            Intent intent = client.getSignInIntent();
            startActivityForResult(call, intent, "handleGoogleSignInResult");
        });
    }

    @ActivityCallback
    public void handleGoogleSignInResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(result.getData());
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String idToken = account.getIdToken();
            if (idToken == null || idToken.isEmpty()) {
                call.reject("Google sign-in returned no ID token.", "google/no-id-token");
                return;
            }
            JSObject ret = new JSObject();
            ret.put("idToken", idToken);
            ret.put("email", account.getEmail());
            ret.put("displayName", account.getDisplayName());
            call.resolve(ret);
        } catch (ApiException e) {
            int status = e.getStatusCode();
            if (status == 10) { // DEVELOPER_ERROR
                call.reject(
                    "Google sign-in is not configured for this Android app yet (DEVELOPER_ERROR).",
                    "google/setup-pending"
                );
            } else if (status == 12501) { // SIGN_IN_CANCELLED
                call.reject("Google sign-in was cancelled.", "google/cancelled");
            } else if (status == 7) { // NETWORK_ERROR
                call.reject("Network error during Google sign-in.", "google/network");
            } else {
                call.reject("Google sign-in failed (status " + status + ").", "google/failed");
            }
        }
    }

    /**
     * Opens the Android system print screen (printer / Save as PDF) for the
     * current WebView page. window.print() is a no-op inside Android
     * WebView, so the marksheet "প্রিন্ট / PDF" button calls this instead.
     * The page's print CSS isolates the marksheet, one student per A4 page.
     */
    @PluginMethod
    public void printPage(PluginCall call) {
        String title = call.getString("title", "An-Nahda-Marksheet");
        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager printManager =
                    (PrintManager) getContext().getSystemService(Context.PRINT_SERVICE);
                if (webView == null || printManager == null) {
                    call.reject("Print service is not available.", "print/unavailable");
                    return;
                }
                // ISO_A4 is portrait (210x297mm); 315 mils = 8mm margins,
                // matching the print CSS @page so the sheet fills the page
                // instead of shrinking into white space.
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setMinMargins(new PrintAttributes.Margins(315, 315, 315, 315))
                    .build();
                printManager.print(
                    title,
                    webView.createPrintDocumentAdapter(title),
                    attributes
                );
                call.resolve();
            } catch (Exception e) {
                call.reject("Could not open the print screen.", "print/failed", e);
            }
        });
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        buildClient().signOut().addOnCompleteListener(task -> call.resolve());
    }
}
