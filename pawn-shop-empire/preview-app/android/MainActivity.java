package com.pawnshopempire.preview;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.pawnshopempire.reminders.Reminders;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** One full-screen WebView that reads the game from the app's own files. Any other address is refused. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/", TAG = "PawnShopPreview";
    private WebView view;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        open();
    }

    private void open() {
        WebView.setWebContentsDebuggingEnabled(true); // a test build; reachable over USB only
        view = new WebView(this);
        view.setBackgroundColor(Color.rgb(15, 29, 25));
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        view.addJavascriptInterface(new Shell(), "pseShell");
        view.setWebViewClient(new Files());
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, TAG, m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        setContentView(view);
        fullScreen();
        view.loadUrl(HOME + "index.html");
    }

    /** What the page may ask of the phone. Only the app's own page is ever loaded, so nobody else can call it. */
    private final class Shell {
        @JavascriptInterface public void ask() {
            runOnUiThread(() -> {
                if (Reminders.allowed(MainActivity.this)) answer(true);
                else if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
                else answer(false);
            });
        }

        @JavascriptInterface public void plan(String json) throws JSONException {
            Reminders.clear(MainActivity.this);
            JSONArray all = new JSONArray(json);
            Log.i(TAG, "reminders planned: " + all.length());
            for (int i = 0; i < all.length(); i++) {
                JSONObject r = all.getJSONObject(i);
                Reminders.add(MainActivity.this, r.getInt("id"), r.getLong("at") * 1000, r.getString("title"), r.getString("body"));
            }
        }
    }

    private void answer(boolean allowed) { view.evaluateJavascript("window.pseMayRemind && pseMayRemind(" + allowed + ")", null); }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) { answer(Reminders.allowed(this)); }

    private final class Files extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String url = r.getUrl().toString();
            if (url.startsWith("blob:") || url.startsWith("data:")) return null;
            if (url.startsWith(HOME)) {
                try {
                    String path = r.getUrl().getPath();
                    InputStream in = getAssets().open("web" + path);
                    return new WebResourceResponse(type(path), null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), in);
                } catch (IOException e) { Log.w(TAG, "not in the app: " + url); }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !r.getUrl().toString().startsWith(HOME); }

        /** Android may end the page's process when memory is short. The game is saved after every action, so it can simply start again. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            Log.e(TAG, "page process gone, crashed: " + d.didCrash());
            v.destroy();
            open();
            return true;
        }
    }

    private static String type(String path) {
        String end = path.substring(path.lastIndexOf('.') + 1);
        switch (end) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "wasm": return "application/wasm";
            case "jpg": return "image/jpeg";
            case "png": return "image/png";
            case "ogg": return "audio/ogg";
            case "otf": return "font/otf";
            default: return "application/octet-stream";
        }
    }

    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) fullScreen(); }
    /** The page saves, falls silent and plans its reminders. It must be told before the view goes to sleep. */
    @Override protected void onPause() { view.evaluateJavascript("window.pseLeave && pseLeave()", null); view.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); view.onResume(); view.evaluateJavascript("window.pseReturn && pseReturn()", null); }
    @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() { view.evaluateJavascript("window.pseBack ? pseBack() : false", open -> { if (!"true".equals(open)) moveTaskToBack(true); }); }
}
