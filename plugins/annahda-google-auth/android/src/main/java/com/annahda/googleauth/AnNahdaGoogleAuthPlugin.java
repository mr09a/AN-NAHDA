package com.annahda.googleauth;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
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
import android.util.Base64;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationCompat;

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
 * Native Google sign-in, printing, and reliable file/PDF downloads for the
 * An-Nahda Android APK.
 *
 * - Direct http/https file downloads inside WebView go through Android's
 *   DownloadManager (saved to Downloads/ with completion notification).
 * - Client-generated PDFs, CSVs, backups, receipts, and reports pass bytes
 *   via saveDocument (base64 or UTF-8 text) directly into Downloads/An-Nahda
 *   using MediaStore.Downloads (Android 10+) or SAF (Android 8-9).
 * - Every saved file shows a "ডাউনলোড হয়েছে" toast + clickable system
 *   notification that opens the file via openDocument/ACTION_VIEW.
 */
@CapacitorPlugin(name = "AnNahdaGoogleAuth")
public class AnNahdaGoogleAuthPlugin extends Plugin {

    private static final String DOWNLOAD_CHANNEL_ID = "annahda_downloads";
    private byte[] pendingSaveBytes = null;
    private String pendingSaveFilename = null;
    private String pendingSaveMimeType = null;
    private WebView activePrintWebView = null;
    private long lastFallbackBackAtMs = 0L;
    private OnBackPressedCallback nativeBackCallback = null;

    @Override
    public void load() {
        super.load();
        ensureDownloadNotificationChannel();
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
                    if (!enqueueSystemDownload(trimmed, userAgent, contentDisposition, mimeType)) {
                        launchExternalUri(trimmed);
                    }
                });
                registerNativeBackGuard(activity, webView);
            } catch (Exception ignored) {
                // Best effort listener registration; JS layer also calls openExternalUrl / saveDocument directly.
            }
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (nativeBackCallback != null && !nativeBackCallback.isEnabled()) {
            nativeBackCallback.setEnabled(true);
        }
    }

    private void registerNativeBackGuard(Activity activity, WebView webView) {
        if (!(activity instanceof ComponentActivity) || nativeBackCallback != null) {
            return;
        }
        ComponentActivity componentActivity = (ComponentActivity) activity;
        nativeBackCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){try{if(typeof window.__annahdaHandleBack==='function'){return window.__annahdaHandleBack()?'handled':'exit';}return 'missing';}catch(e){return 'error';}})()",
                    value -> {
                        if ("\"handled\"".equals(value)) {
                            return;
                        }
                        if ("\"exit\"".equals(value)) {
                            try {
                                setEnabled(false);
                                componentActivity.getOnBackPressedDispatcher().onBackPressed();
                            } finally {
                                setEnabled(true);
                            }
                            return;
                        }
                        // Web app is still booting or returned an unexpected state: never exit on first press.
                        if (webView.canGoBack()) {
                            webView.goBack();
                            return;
                        }
                        long now = System.currentTimeMillis();
                        if (now - lastFallbackBackAtMs <= 2500L) {
                            try {
                                setEnabled(false);
                                componentActivity.getOnBackPressedDispatcher().onBackPressed();
                            } finally {
                                setEnabled(true);
                            }
                        } else {
                            lastFallbackBackAtMs = now;
                            showToast("অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন");
                        }
                    }
                );
            }
        };
        componentActivity.getOnBackPressedDispatcher().addCallback(componentActivity, nativeBackCallback);
    }

    private void ensureDownloadNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        try {
            NotificationManager manager =
                (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null || manager.getNotificationChannel(DOWNLOAD_CHANNEL_ID) != null) {
                return;
            }
            NotificationChannel channel = new NotificationChannel(
                DOWNLOAD_CHANNEL_ID,
                "An-Nahda Downloads",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            channel.setDescription("Notifications for downloaded PDFs, marksheets, receipts and reports.");
            manager.createNotificationChannel(channel);
        } catch (Exception ignored) {
            // best effort channel creation
        }
    }

    private boolean enqueueSystemDownload(
        String rawUrl,
        String userAgent,
        String contentDisposition,
        String mimeType
    ) {
        try {
            Context context = getContext();
            DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                return false;
            }
            Uri uri = Uri.parse(rawUrl);
            String guessedName = sanitizeSaveFilename(URLUtil.guessFileName(rawUrl, contentDisposition, mimeType));
            DownloadManager.Request req = new DownloadManager.Request(uri);
            if (mimeType != null && !mimeType.trim().isEmpty()) {
                req.setMimeType(mimeType);
            }
            if (userAgent != null && !userAgent.isEmpty()) {
                req.addRequestHeader("User-Agent", userAgent);
            }
            String cookie = CookieManager.getInstance().getCookie(rawUrl);
            if (cookie != null && !cookie.isEmpty()) {
                req.addRequestHeader("Cookie", cookie);
            }
            req.setTitle(guessedName);
            req.setDescription("আন-নাহদা মাদ্রাসা — ডাউনলোড হচ্ছে");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "An-Nahda/" + guessedName);
            dm.enqueue(req);
            showToast("ডাউনলোড শুরু হয়েছে: " + guessedName);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void showToast(String message) {
        Activity activity = getActivity();
        if (activity == null) {
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
            } catch (Exception ignored) {
                // ignore toast failures
            }
        });
    }

    private void postSavedNotification(Uri fileUri, String filename, String mimeType) {
        try {
            ensureDownloadNotificationChannel();
            Context context = getContext();
            NotificationManager manager =
                (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) {
                return;
            }
            Intent viewIntent = new Intent(Intent.ACTION_VIEW);
            viewIntent.setDataAndType(fileUri, mimeType);
            viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(
                context,
                (int) (System.currentTimeMillis() & 0x7FFFFFFF),
                viewIntent,
                pendingFlags
            );

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, DOWNLOAD_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("ডাউনলোড হয়েছে")
                .setContentText(filename + " — খুলতে ট্যাপ করুন")
                .setContentIntent(pendingIntent)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);

            manager.notify((int) (System.currentTimeMillis() & 0x7FFFFFFF), builder.build());
        } catch (Exception ignored) {
            // Notification permission may be denied on Android 13+; file is still saved in Downloads.
        }
    }

    private boolean openContentUri(Uri uri, String mimeType) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, (mimeType == null || mimeType.trim().isEmpty()) ? "*/*" : mimeType);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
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
     * in the device's external browser / DownloadManager.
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

    /**
     * Opens a previously downloaded file URI (returned by saveDocument) in the
     * user's PDF viewer or matching app.
     */
    @PluginMethod
    public void openDocument(PluginCall call) {
        String rawUri = call.getString("uri", "");
        String mimeType = call.getString("mimeType", "application/pdf");
        if (rawUri == null || rawUri.trim().isEmpty()) {
            call.reject("Missing document URI.", "open/missing-uri");
            return;
        }
        Uri uri = Uri.parse(rawUri.trim());
        Activity activity = getActivity();
        if (activity == null) {
            if (openContentUri(uri, mimeType)) {
                JSObject ret = new JSObject();
                ret.put("opened", true);
                call.resolve(ret);
            } else {
                call.reject("No app found to open this file.", "open/no-handler");
            }
            return;
        }
        activity.runOnUiThread(() -> {
            if (openContentUri(uri, mimeType)) {
                JSObject ret = new JSObject();
                ret.put("opened", true);
                call.resolve(ret);
            } else {
                call.reject("No app found to open this file.", "open/no-handler");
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
            if (status == 10) {
                call.reject(
                    "Google sign-in is not configured for this Android app yet (DEVELOPER_ERROR).",
                    "google/setup-pending"
                );
            } else if (status == 12501) {
                call.reject("Google sign-in was cancelled.", "google/cancelled");
            } else if (status == 7) {
                call.reject("Network error during Google sign-in.", "google/network");
            } else {
                call.reject("Google sign-in failed (status " + status + ").", "google/failed");
            }
        }
    }

    /** Opens the Android system print dialog (separate from direct PDF download). */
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

    /** Renders standalone A4 HTML in an offscreen WebView and opens Android PrintManager. */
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
                        // best effort cleanup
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
            return "An-Nahda-Document.pdf";
        }
        String cleaned = rawName
            .replaceAll("[\\\\/:*?\"<>|\\x00-\\x1F]+", "_")
            .replaceAll("^\\.+", "")
            .trim();
        if (cleaned.isEmpty()) {
            return "An-Nahda-Document.pdf";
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
     * Saves binary PDFs (via `contentBase64`) or text files (CSV, JSON backup,
     * HTML via `content`) directly into Downloads/An-Nahda on Android 10+
     * (MediaStore.Downloads), or via SAF on Android 8-9. Posts a clickable
     * "ডাউনলোড হয়েছে" notification and toast after saving.
     */
    @PluginMethod
    public void saveDocument(PluginCall call) {
        String contentBase64 = call.getString("contentBase64");
        String content = call.getString("content");
        byte[] bytes;
        if (contentBase64 != null && !contentBase64.isEmpty()) {
            try {
                bytes = Base64.decode(contentBase64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                call.reject("Invalid base64 document payload.", "save/invalid-base64", e);
                return;
            }
        } else if (content != null && !content.isEmpty()) {
            bytes = content.getBytes(StandardCharsets.UTF_8);
        } else {
            call.reject("Document content is empty.", "save/empty");
            return;
        }

        String safeName = sanitizeSaveFilename(call.getString("filename", "An-Nahda-Document.pdf"));
        String mimeType = call.getString("mimeType", "application/pdf");
        if (mimeType == null || mimeType.trim().isEmpty()) {
            mimeType = "application/octet-stream";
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
                    out.write(bytes);
                    out.flush();
                }
                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(itemUri, doneValues, null, null);

                postSavedNotification(itemUri, safeName, mimeType);
                showToast("ডাউনলোড হয়েছে: " + safeName + " (Downloads/An-Nahda)");

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("filename", safeName);
                ret.put("folder", "Downloads/An-Nahda");
                ret.put("uri", itemUri.toString());
                ret.put("mimeType", mimeType);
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
        pendingSaveBytes = bytes;
        pendingSaveFilename = safeName;
        pendingSaveMimeType = mimeType;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(mimeType);
        intent.putExtra(Intent.EXTRA_TITLE, safeName);
        startActivityForResult(call, intent, "handleSaveDocumentResult");
    }

    @ActivityCallback
    public void handleSaveDocumentResult(PluginCall call, ActivityResult result) {
        byte[] bytes = pendingSaveBytes;
        String safeName = pendingSaveFilename != null ? pendingSaveFilename : "An-Nahda-Document.pdf";
        String mimeType = pendingSaveMimeType != null ? pendingSaveMimeType : "application/pdf";
        pendingSaveBytes = null;
        pendingSaveFilename = null;
        pendingSaveMimeType = null;

        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.reject("Document save was cancelled.", "save/cancelled");
            return;
        }
        if (bytes == null) {
            call.reject("Document content expired.", "save/expired");
            return;
        }
        Uri uri = result.getData().getData();
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
            if (out == null) {
                throw new IllegalStateException("Null OutputStream");
            }
            out.write(bytes);
            out.flush();
            postSavedNotification(uri, safeName, mimeType);
            showToast("ডাউনলোড হয়েছে: " + safeName);
            JSObject ret = new JSObject();
            ret.put("saved", true);
            ret.put("filename", safeName);
            ret.put("uri", uri.toString());
            ret.put("mimeType", mimeType);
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
