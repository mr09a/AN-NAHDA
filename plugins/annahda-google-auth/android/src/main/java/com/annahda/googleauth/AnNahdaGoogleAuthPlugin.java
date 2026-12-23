package com.annahda.googleauth;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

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

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Google sign-in, printing, and document download for the An-Nahda APK.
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

    private String pendingSaveContent = null;
    private String pendingSaveFilename = null;
    private WebView activePrintWebView = null;

    @Override
    public void load() {
        super.load();
        Activity activity = getActivity();
        if (activity == null) {
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                if (getBridge() == null) {
                    return;
                }
                WebView webView = getBridge().getWebView();
                if (webView == null) {
                    return;
                }
                webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
                    if (url == null) {
                        return;
                    }
                    String trimmed = url.trim();
                    if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
                        return;
                    }
                    launchExternalUri(trimmed);
                });
            } catch (Exception ignored) {
                // Best effort listener registration; JS layer also calls openExternalUrl directly.
            }
        });
    }

    private boolean launchExternalUri(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            String scheme = uri.getScheme();
            if (scheme == null || (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme))) {
                return false;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(intent);
            } else {
                getContext().startActivity(intent);
            }
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    /**
     * Opens an http/https URL (such as the official GitHub APK release download)
     * in the device's external browser so Android DownloadManager handles the file.
     */
    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String trimmed = rawUrl == null ? "" : rawUrl.trim();
        if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
            call.reject("Only http/https URLs can be opened externally.", "external/invalid-url");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            boolean ok = launchExternalUri(trimmed);
            if (ok) {
                JSObject ret = new JSObject();
                ret.put("opened", true);
                ret.put("url", trimmed);
                call.resolve(ret);
            } else {
                call.reject("Could not open external browser.", "external/no-handler");
            }
            return;
        }
        activity.runOnUiThread(() -> {
            if (launchExternalUri(trimmed)) {
                JSObject ret = new JSObject();
                ret.put("opened", true);
                ret.put("url", trimmed);
                call.resolve(ret);
            } else {
                call.reject("Could not open external browser.", "external/no-handler");
            }
        });
    }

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
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity is not available for printing.", "print/no-activity");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                PrintManager printManager =
                    (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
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

    /**
     * Renders standalone self-contained A4 HTML inside a clean offscreen WebView
     * and hands it to Android PrintManager so "Print / Save as PDF" never suffers
     * from modal scroll containers, dark-mode backgrounds, or viewport scaling.
     */
    @PluginMethod
    public void printHtml(PluginCall call) {
        String html = call.getString("html");
        if (html == null || html.isEmpty()) {
            call.reject("Printable HTML content is empty.", "print/empty");
            return;
        }
        String rawTitle = call.getString("title", "An-Nahda-Document");
        String title = (rawTitle == null || rawTitle.trim().isEmpty()) ? "An-Nahda-Document" : rawTitle.trim();
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity is not available for printing.", "print/no-activity");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                PrintManager printManager =
                    (PrintManager) activity.getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    call.reject("Print service is not available.", "print/unavailable");
                    return;
                }
                if (activePrintWebView != null) {
                    try {
                        activePrintWebView.destroy();
                    } catch (Exception ignored) {
                        // best effort cleanup of prior print WebView
                    }
                    activePrintWebView = null;
                }
                WebView printView = new WebView(activity);
                WebSettings settings = printView.getSettings();
                settings.setJavaScriptEnabled(false);
                settings.setLoadsImagesAutomatically(true);
                settings.setUseWideViewPort(true);
                settings.setLoadWithOverviewMode(true);

                AtomicBoolean started = new AtomicBoolean(false);
                // If the offscreen WebView never finishes loading (large
                // HTML/images), reject so the web layer can fall back to
                // live-page print / file save instead of a silent tap.
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    if (started.compareAndSet(false, true)) {
                        call.reject("Print preparation timed out.", "print/timeout");
                    }
                }, 10000);
                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onReceivedError(WebView view, android.webkit.WebResourceRequest request, android.webkit.WebResourceError error) {
                        if (request != null && request.isForMainFrame() && started.compareAndSet(false, true)) {
                            call.reject("Could not load print document.", "print/load-failed");
                        }
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (!started.compareAndSet(false, true)) {
                            return;
                        }
                        try {
                            PrintAttributes attributes = new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                .setMinMargins(new PrintAttributes.Margins(315, 315, 315, 315))
                                .build();
                            printManager.print(
                                title,
                                view.createPrintDocumentAdapter(title),
                                attributes
                            );
                            call.resolve();
                        } catch (Exception e) {
                            call.reject("Could not open the print screen.", "print/failed", e);
                        }
                    }
                });
                activePrintWebView = printView;
                printView.loadDataWithBaseURL("https://localhost/", html, "text/html", "UTF-8", null);
            } catch (Exception e) {
                call.reject("Could not prepare print document.", "print/failed", e);
            }
        });
    }

    private static String sanitizeSaveFilename(String rawName) {
        if (rawName == null) {
            return "An-Nahda-Document.html";
        }
        String cleaned = rawName
            .replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]+", "_")
            .replaceAll("^\\.+", "")
            .trim();
        if (cleaned.isEmpty()) {
            return "An-Nahda-Document.html";
        }
        if (cleaned.length() > 120) {
            int dotIdx = cleaned.lastIndexOf('.');
            if (dotIdx > 0 && dotIdx > cleaned.length() - 10) {
                String ext = cleaned.substring(dotIdx);
                cleaned = cleaned.substring(0, Math.max(1, 120 - ext.length())) + ext;
            } else {
                cleaned = cleaned.substring(0, 120);
            }
        }
        return cleaned;
    }

    /**
     * Saves printable HTML / CSV documents directly into Downloads/An-Nahda
     * on Android 10+ (MediaStore.Downloads, zero storage permission required),
     * or via the system "Save As" document picker on Android 8-9.
     */
    @PluginMethod
    public void saveDocument(PluginCall call) {
        String content = call.getString("content");
        if (content == null || content.isEmpty()) {
            call.reject("Document content is empty.", "save/empty");
            return;
        }
        String safeName = sanitizeSaveFilename(call.getString("filename", "An-Nahda-Document.html"));
        String mimeType = call.getString("mimeType", "text/html");
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = "text/html";
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContext().getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/An-Nahda");
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            Uri itemUri = null;
            try {
                itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (itemUri == null) {
                    call.reject("Could not allocate file in Downloads.", "save/insert-failed");
                    return;
                }
                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) {
                        throw new IllegalStateException("Null OutputStream");
                    }
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                    out.flush();
                }
                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(itemUri, doneValues, null, null);

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("filename", safeName);
                ret.put("folder", "Downloads/An-Nahda");
                ret.put("uri", itemUri.toString());
                call.resolve(ret);
            } catch (Exception e) {
                if (itemUri != null) {
                    try {
                        resolver.delete(itemUri, null, null);
                    } catch (Exception ignored) {
                        // best effort cleanup
                    }
                }
                call.reject("Could not save document to Downloads.", "save/failed", e);
            }
            return;
        }

        // Android 8-9 fallback via Storage Access Framework
        pendingSaveContent = content;
        pendingSaveFilename = safeName;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, safeName);
        startActivityForResult(call, intent, "handleSaveDocumentResult");
    }

    @ActivityCallback
    public void handleSaveDocumentResult(PluginCall call, ActivityResult result) {
        String content = pendingSaveContent;
        String safeName = pendingSaveFilename != null ? pendingSaveFilename : "An-Nahda-Document.html";
        pendingSaveContent = null;
        pendingSaveFilename = null;

        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Document save was cancelled.", "save/cancelled");
            return;
        }
        if (content == null) {
            call.reject("Document content expired.", "save/expired");
            return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
            if (out == null) {
                throw new IllegalStateException("Null OutputStream");
            }
            out.write(content.getBytes(StandardCharsets.UTF_8));
            out.flush();
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("filename", safeName);
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not write selected file.", "save/failed", e);
        }
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        buildClient().signOut().addOnCompleteListener(task -> call.resolve());
    }
}
