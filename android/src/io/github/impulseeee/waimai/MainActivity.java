package io.github.impulseeee.waimai;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
    private static final int CHOOSE_SCREENSHOT = 1;
    private WebView web;
    private ValueCallback<Uri[]> chooser;

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        if (Build.VERSION.SDK_INT >= 30) fitInsets(root);
        setContentView(root);

        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new LocalClient());
        web.setWebChromeClient(new ImagePicker());
        if (Build.VERSION.SDK_INT >= 33) registerBack();
        web.loadUrl(LocalContent.START);
    }

    @android.annotation.TargetApi(30)
    private void fitInsets(FrameLayout root) {
        getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
                | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            return WindowInsets.CONSUMED;
        });
    }

    private void notifyUser(int text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private final class LocalClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            return LocalContent.open(getAssets(), req);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri uri = req.getUrl();
            if (!req.isForMainFrame()) return true;
            if (LocalContent.isLocal(uri)) return !LocalContent.START.equals(uri.toString());
            String target = uri.toString();
            if (req.hasGesture() && ("https://h5.waimai.meituan.com/".equals(target)
                || "https://m.jd.com/".equals(target)
                || "https://taobaoshangou.ele.me/".equals(target))) {
                Intent open = new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE);
                try {
                    startActivity(open);
                } catch (ActivityNotFoundException | SecurityException unavailable) {
                    notifyUser(R.string.no_browser);
                }
            }
            return true;
        }

        @Override public void onPageFinished(WebView view, String url) {
            if (LocalContent.START.equals(url)) {
                // Keep links with target=_blank in the same navigation callback.
                view.evaluateJavascript("document.addEventListener('click', function(e) {"
                    + "var a=e.target.closest('a[target=_blank]'); if(a)a.target='_self';"
                    + "}, true)", null);
            }
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) notifyUser(R.string.load_error);
        }
    }

    private final class ImagePicker extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> result,
                                                    FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = result;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
            try {
                startActivityForResult(intent, CHOOSE_SCREENSHOT);
            } catch (ActivityNotFoundException | SecurityException unavailable) {
                chooser = null;
                result.onReceiveValue(null);
                notifyUser(R.string.no_picker);
            }
            return true;
        }
    }

    @Override protected void onActivityResult(int request, int status, Intent result) {
        super.onActivityResult(request, status, result);
        if (request != CHOOSE_SCREENSHOT || chooser == null) return;
        ValueCallback<Uri[]> callback = chooser;
        chooser = null;
        if (status != RESULT_OK || result == null) {
            callback.onReceiveValue(null);
            return;
        }
        ClipData clip = result.getClipData();
        int count = clip != null ? clip.getItemCount() : 1;
        if (count < 1 || count > 3) {
            notifyUser(R.string.max_images);
            callback.onReceiveValue(null);
            return;
        }
        Uri[] selected = new Uri[count];
        for (int i = 0; i < count; ++i) {
            Uri uri = clip != null ? clip.getItemAt(i).getUri() : result.getData();
            if (!isImage(uri)) {
                notifyUser(R.string.not_image);
                callback.onReceiveValue(null);
                return;
            }
            selected[i] = uri;
        }
        callback.onReceiveValue(selected);
    }

    private boolean isImage(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme())) return false;
        try {
            String type = getContentResolver().getType(uri);
            return type != null && type.startsWith("image/");
        } catch (SecurityException unavailable) {
            return false;
        }
    }

    @android.annotation.TargetApi(33)
    private void registerBack() {
        getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
            OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
    }

    @Override public void onBackPressed() { navigateBack(); }

    private void navigateBack() {
        web.evaluateJavascript("(function(){"
            + "var close=document.querySelector('dialog[open] .modal-header button');"
            + "if(close){close.click();return true;}"
            + "var home=document.querySelector('header nav button');"
            + "if(home && !home.hasAttribute('aria-current')){home.click();return true;}"
            + "return false;})()", handled -> {
            if (!isFinishing() && !isDestroyed() && !"true".equals(handled)) {
                if (web.canGoBack()) web.goBack();
                else finish();
            }
        });
    }

    @Override protected void onDestroy() {
        if (chooser != null) {
            chooser.onReceiveValue(null);
            chooser = null;
        }
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
