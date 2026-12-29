package br.com.gouveiafrontier.goplay;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.FrameLayout;
import java.util.ArrayDeque;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String START_URL = "https://gouveiafrontier.com.br";
    private WebView webView;
    private ProgressBar progress;
    private TextToSpeech nativeTts;
    private final ArrayDeque<String> pendingVoice = new ArrayDeque<>();
    private volatile boolean nativeVoiceReady;
    private volatile boolean nativeVoiceFailed;
    private long utteranceSequence;

    private void initializeNativeVoice() {
        nativeTts = new TextToSpeech(getApplicationContext(), status -> runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            if (status != TextToSpeech.SUCCESS || nativeTts == null) {
                nativeVoiceFailed = true;
                pendingVoice.clear();
                return;
            }
            int languageStatus = nativeTts.setLanguage(Locale.forLanguageTag("pt-BR"));
            if (languageStatus < TextToSpeech.LANG_AVAILABLE) {
                languageStatus = nativeTts.setLanguage(Locale.getDefault());
            }
            if (languageStatus < TextToSpeech.LANG_AVAILABLE) {
                nativeVoiceFailed = true;
                pendingVoice.clear();
                return;
            }
            nativeVoiceReady = true;
            nativeVoiceFailed = false;
            while (!pendingVoice.isEmpty()) speakNative(pendingVoice.removeFirst());
        }));
    }

    private void speakNative(String text) {
        if (!nativeVoiceReady || nativeTts == null) return;
        int status = nativeTts.speak(text, TextToSpeech.QUEUE_ADD, null, "goplay-" + (++utteranceSequence));
        if (status == TextToSpeech.ERROR) {
            nativeVoiceReady = false;
            nativeVoiceFailed = true;
            pendingVoice.clear();
        }
    }

    private final class NativeVoiceBridge {
        @JavascriptInterface
        public boolean speak(String message) {
            if (message == null || nativeVoiceFailed) return false;
            String text = message.trim();
            if (text.isEmpty()) return false;
            if (text.length() > 480) text = text.substring(0, 480);
            final String safeText = text;
            runOnUiThread(() -> {
                if (nativeVoiceFailed || isFinishing() || isDestroyed()) return;
                if (nativeVoiceReady) {
                    speakNative(safeText);
                } else {
                    while (pendingVoice.size() >= 4) pendingVoice.removeFirst();
                    pendingVoice.addLast(safeText);
                }
            });
            return true;
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                pendingVoice.clear();
                if (nativeTts != null) nativeTts.stop();
            });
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
        initializeNativeVoice();
        webView.addJavascriptInterface(new NativeVoiceBridge(), "GoPlayNativeVoice");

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
        nativeVoiceReady = false;
        pendingVoice.clear();
        if (nativeTts != null) {
            nativeTts.stop();
            nativeTts.shutdown();
            nativeTts = null;
        }
        if (webView != null) {
            webView.removeJavascriptInterface("GoPlayNativeVoice");
            webView.destroy();
        }
        super.onDestroy();
    }
}
