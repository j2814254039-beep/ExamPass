package app.exampass.local;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String START = "https://exampass.invalid/index.html";
    private static final String ENDPOINT = "https://api.deepseek.com/chat/completions";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView view;
    private ValueCallback<Uri[]> chooser;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        view = new WebView(this);
        root.addView(view);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, w) -> {
                android.graphics.Insets pad = w.getInsets(WindowInsets.Type.systemBars() |
                    WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left, pad.top, pad.right, pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        root.setBackgroundColor(0xffffffff);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
            View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        view.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (r.isForMainFrame() && START.equals(r.getUrl().toString())) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("index.html"));
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, null);
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.setType("*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                try { startActivityForResult(i, 50); }
                catch (android.content.ActivityNotFoundException e) { cb.onReceiveValue(null); chooser = null; }
                return true;
            }
        });
        view.addJavascriptInterface(new Bridge(), "ExamPass");
        view.loadUrl(START);
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if (code != 50 || chooser == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        chooser.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        chooser = null;
    }

    @Override public void onBackPressed() {
        view.evaluateJavascript("(function(){if(document.querySelector('dialog[open]')){document.querySelector('dialog header button').click();return true}return false})()",
            handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }

    private SecretKey vaultKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias("deepseek")) return (SecretKey)store.getKey("deepseek",null);
        KeyGenerator gen = KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder("deepseek",KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return gen.generateKey();
    }
    private String credential(String value) throws Exception {
        SharedPreferences prefs = getSharedPreferences("vault",MODE_PRIVATE);
        if (value != null && value.isEmpty()) {
            if (!prefs.edit().clear().commit()) throw new IOException();
            return "";
        }
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        if (value != null) {
            aes.init(Cipher.ENCRYPT_MODE,vaultKey());
            byte[] encrypted = aes.doFinal(value.getBytes(StandardCharsets.UTF_8));
            if (!prefs.edit().putString("iv",Base64.encodeToString(aes.getIV(),Base64.NO_WRAP))
                    .putString("data",Base64.encodeToString(encrypted,Base64.NO_WRAP)).commit()) throw new IOException();
            return "";
        }
        if (!prefs.contains("data")) return "";
        byte[] iv = Base64.decode(prefs.getString("iv",""),Base64.NO_WRAP);
        aes.init(Cipher.DECRYPT_MODE,vaultKey(),new GCMParameterSpec(128,iv));
        return new String(aes.doFinal(Base64.decode(prefs.getString("data",""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
    private void reply(int id,int status,String text) {
        runOnUiThread(()->{
            if (isDestroyed() || !START.equals(view.getUrl())) return;
            view.evaluateJavascript("window.examReply("+id+","+status+","+JSONObject.quote(text)+")",null);
        });
    }
    private void request(int id,String json) throws Exception {
        String key = credential(null);
        if (key.isEmpty()) { reply(id,401,""); return; }
        HttpsURLConnection connection = (HttpsURLConnection)new URL(ENDPOINT).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(105000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization","Bearer "+key);
            connection.setRequestProperty("Content-Type","application/json");
            connection.setDoOutput(true);
            try(OutputStream out=connection.getOutputStream()) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
            }
            int code = connection.getResponseCode();
            if (code != 200) { reply(id,code,""); return; }
            try(InputStream in = connection.getInputStream()){
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk=new byte[8192];
                for(int n;(n=in.read(chunk))!=-1;) {
                    bytes.write(chunk,0,n);
                    if(bytes.size()>2097152)throw new IOException();
                }
                reply(id,200,bytes.toString("UTF-8"));
            }
        } finally { connection.disconnect(); }
    }
    public final class Bridge {
        @JavascriptInterface public void send(String message) {
            worker.execute(()->{
                int id=0;
                try {
                    JSONObject m=new JSONObject(message);
                    id=m.getInt("id");
                    switch(m.getString("action")){
                        case "has": reply(id,200,Boolean.toString(!credential(null).isEmpty())); break;
                        case "save": reply(id,200,credential(m.getString("value"))); break;
                        case "request": request(id,m.getString("value")); break;
                        default: reply(id,400,"");
                    }
                } catch(Exception e) { reply(id,500,""); }
            });
        }
    }
    @Override protected void onDestroy(){
        worker.shutdownNow();
        view.destroy();
        super.onDestroy();
    }
}
