package br.com.gouveiafrontier.goplay;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.FrameLayout;

public final class MainActivity extends Activity {
    private static final String START_URL = "https://gouveiafrontier.com.br";
    private WebView webView;
    private ProgressBar progress;
    private volatile boolean resultPending;

    private final class GoPlayVolumeBridge {
        @JavascriptInterface
        public void setResultPending(boolean pending) {
            resultPending = pending;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(5, 8, 17));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.rgb(5, 8, 17));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(false);
        settings.setUseWideViewPort(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportZoom(false);
        settings.setUserAgentString(settings.getUserAgentString() + " GoPlayApp");
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        webView.addJavascriptInterface(new GoPlayVolumeBridge(), "GoPlayVolumeBridge");

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        progress.setIndeterminate(false);
        progress.setVisibility(View.VISIBLE);

        root.addView(webView, new FrameLayout.LayoutParams(-1, -1));
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(-1, 5);
        root.addView(progress, progressParams);
        setContentView(root);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
                    String host = uri.getHost();
                    if (host != null && (host.equalsIgnoreCase("gouveiafrontier.com.br")
                            || host.endsWith(".gouveiafrontier.com.br"))) {
                        return false;
                    }
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // Mantém a navegação interna se não houver navegador externo.
                    }
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(
                        "(function(){if(window.__goplayVolumeBridgeInstalled)return;"
                                + "window.__goplayVolumeBridgeInstalled=true;"
                                + "window.addEventListener('message',function(e){"
                                + "var f=document.querySelector('iframe.certeira-module-frame');"
                                + "if(e.origin!==location.origin||!f||e.source!==f.contentWindow||!e.data||e.data.type!=='goplay:volume-pending')return;"
                                + "window.GoPlayVolumeBridge.setResultPending(!!e.data.pending);});})();",
                        null);
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });

        if (savedInstanceState == null) {
            webView.loadUrl(START_URL);
        } else {
            webView.restoreState(savedInstanceState);
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (resultPending && (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            final String feedback = keyCode == KeyEvent.KEYCODE_VOLUME_UP ? "green" : "red";
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){var f=document.querySelector('iframe.certeira-module-frame');"
                                + "if(f&&f.contentWindow){f.contentWindow.postMessage({type:'goplay:volume-feedback',feedback:'"
                                + feedback + "'},location.origin);}})();",
                        null);
            }
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
