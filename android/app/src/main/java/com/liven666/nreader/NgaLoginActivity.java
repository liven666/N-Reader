package com.liven666.nreader;

import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class NgaLoginActivity extends ComponentActivity {
    private LinearLayout root;
    private TextView label, host;
    private int noticeText;
    private final List<ImageButton> controls = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final List<WebView> popups = new ArrayList<>();
    private WebView webView;
    private TextView notice;
    private AlertDialog activeDialog;
    private boolean returning;
    private final Runnable cookiePoll = new Runnable() {
        @Override public void run() {
            captureCredentials(false);
            if (!returning && !isFinishing()) handler.postDelayed(this, 1000);
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setResult(RESULT_CANCELED);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.addView(icon(android.R.drawable.ic_menu_revert, R.string.nga_login_back, this::goBack));
        LinearLayout title = new LinearLayout(this);
        title.setOrientation(LinearLayout.VERTICAL);
        label = new TextView(this);
        label.setTextSize(16);
        label.setSingleLine(true);
        label.setEllipsize(TextUtils.TruncateAt.END);
        host = new TextView(this);
        host.setText("bbs.nga.cn");
        host.setTextSize(11);
        host.setSingleLine(true);
        host.setEllipsize(TextUtils.TruncateAt.END);
        title.addView(label);
        title.addView(host);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        toolbar.addView(icon(android.R.drawable.ic_menu_rotate, R.string.nga_login_refresh, () -> webView.reload()));
        toolbar.addView(icon(android.R.drawable.checkbox_on_background, R.string.nga_login_done, () -> captureCredentials(true)));
        toolbar.addView(icon(android.R.drawable.ic_menu_close_clear_cancel, R.string.nga_login_close, this::finish));
        root.addView(toolbar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(56)));
        ProgressBar progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)));
        notice = new TextView(this);
        notice.setTextSize(13);
        notice.setPadding(dp(12), dp(8), dp(12), dp(8));
        notice.setVisibility(View.GONE);
        root.addView(notice);

        webView = new WebView(this);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        // This WebView deliberately has no Capacitor or JavaScript-to-native bridge.
        webView.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame() && !NgaLoginPolicy.isTrustedLoginUrl(request.getUrl().toString())) {
                    runOnUiThread(() -> showNotice(R.string.nga_login_unsupported));
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                return blockUntrustedUrl(request.getUrl().toString());
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (NgaLoginPolicy.isTrustedLoginUrl(url)) host.setText(Uri.parse(url).getHost());
                captureCredentials(false);
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showNotice(R.string.nga_login_network_error);
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
                progress.setVisibility(value == 100 ? View.INVISIBLE : View.VISIBLE);
            }

            @Override public boolean onConsoleMessage(ConsoleMessage message) { return true; }

            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                return showJsDialog(url, message, result, false);
            }

            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                return showJsDialog(url, message, result, true);
            }

            @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message result) {
                if (!userGesture) return false;
                WebView popup = new WebView(view.getContext());
                popups.add(popup);
                popup.setWebViewClient(new WebViewClient() {
                    @Override public boolean shouldOverrideUrlLoading(WebView child, WebResourceRequest request) {
                        String url = request.getUrl().toString();
                        if (!blockUntrustedUrl(url)) webView.loadUrl(url);
                        return true;
                    }
                });
                ((WebView.WebViewTransport) result.obj).setWebView(popup);
                result.sendToTarget();
                return true;
            }
        });
        root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        updateToolbar();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { goBack(); }
        });
        webView.loadUrl(NgaLoginPolicy.LOGIN_URL);
    }

    private boolean blockUntrustedUrl(String url) {
        if (NgaLoginPolicy.isTrustedLoginUrl(url)) return false;
        showNotice(R.string.nga_login_unsupported);
        return true;
    }

    private boolean showJsDialog(String url, String message, JsResult result, boolean confirm) {
        if (!NgaLoginPolicy.isTrustedLoginUrl(url) || isFinishing()) { result.cancel(); return true; }
        Context ui = ReaderPreferencesPlugin.ui(this);
        int style = ReaderPreferencesPlugin.isDark(ui.getResources().getConfiguration())
            ? android.R.style.Theme_Material_Dialog_Alert : android.R.style.Theme_Material_Light_Dialog_Alert;
        AlertDialog.Builder dialog = new AlertDialog.Builder(this, style).setTitle(ui.getString(R.string.nga_login_title))
            .setMessage(message).setPositiveButton(ui.getString(android.R.string.ok), (ignored, which) -> result.confirm())
            .setOnCancelListener(ignored -> result.cancel());
        if (confirm) dialog.setNegativeButton(ui.getString(android.R.string.cancel), (ignored, which) -> result.cancel());
        activeDialog = dialog.show();
        return true;
    }

    private void captureCredentials(boolean manual) {
        if (returning || webView == null || isFinishing() || !NgaLoginPolicy.isTrustedLoginUrl(webView.getUrl())) return;
        if (!manual && activeDialog != null && activeDialog.isShowing()) return;
        for (String origin : NgaLoginPolicy.FORUM_ORIGINS) {
            Map<String, String> cookies = NgaLoginPolicy.parseCookies(CookieManager.getInstance().getCookie(origin + "/nuke.php"));
            String uid = cookies.get("ngaPassportUid");
            String cid = cookies.get("ngaPassportCid");
            if (!NgaLoginPolicy.isValidCredentials(uid, cid)) continue;
            returning = true;
            CookieManager.getInstance().flush();
            Intent result = new Intent();
            result.putExtra("uid", uid);
            result.putExtra("cid", cid);
            result.putExtra("requestId", getIntent().getStringExtra("requestId"));
            setResult(RESULT_OK, result);
            finish();
            return;
        }
        if (manual) showNotice(R.string.nga_login_incomplete);
    }

    private void showNotice(int text) {
        noticeText = text;
        notice.setText(ReaderPreferencesPlugin.ui(this).getString(text));
        notice.setVisibility(View.VISIBLE);
    }

    @Override public void onConfigurationChanged(Configuration config) {
        super.onConfigurationChanged(config);
        updateToolbar();
    }

    private void updateToolbar() {
        Context ui = ReaderPreferencesPlugin.applyBars(this, root);
        label.setText(ui.getString(R.string.nga_login_title));
        label.setTextColor(ui.getColor(R.color.reader_text));
        host.setTextColor(ui.getColor(R.color.reader_text));
        notice.setTextColor(ui.getColor(R.color.reader_error));
        if (noticeText != 0) notice.setText(ui.getString(noticeText));
        for (ImageButton button : controls) {
            button.setColorFilter(ui.getColor(R.color.reader_accent));
            String description = ui.getString((int) button.getTag());
            button.setContentDescription(description);
            if (android.os.Build.VERSION.SDK_INT >= 26) button.setTooltipText(description);
        }
    }

    private void goBack() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else finish();
    }

    private ImageButton icon(int image, int description, Runnable action) {
        ImageButton button = new ImageButton(this);
        button.setImageResource(image);
        button.setBackgroundColor(Color.TRANSPARENT);
        button.setTag(description);
        controls.add(button);
        button.setLayoutParams(new LinearLayout.LayoutParams(dp(44), dp(48)));
        button.setOnClickListener(ignored -> action.run());
        return button;
    }

    @Override protected void onResume() {
        super.onResume();
        handler.post(cookiePoll);
    }

    @Override protected void onPause() {
        handler.removeCallbacks(cookiePoll);
        super.onPause();
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (activeDialog != null) activeDialog.dismiss();
        if (webView != null) { webView.destroy(); webView = null; }
        for (WebView popup : popups) popup.destroy();
        super.onDestroy();
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
