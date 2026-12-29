package app.exampass.local;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.MatrixCursor;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.provider.MediaStore;
import java.util.UUID;
import android.database.Cursor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.util.ArrayList;
import java.util.HashSet;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.view.Display;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import org.json.JSONArray;

public final class MainActivity extends Activity {
    private static final String START = "https://exampass.invalid/index.html";
    private static final String DOWNLOAD = "https://orzzz.ltd/exampass/";
    private static boolean isInstaller(String url) {
        return url.startsWith(DOWNLOAD) && url.substring(DOWNLOAD.length())
            .matches("ExamPass-(?:0|[1-9][0-9]{0,5})(?:\\.(?:0|[1-9][0-9]{0,5})){2}-android\\.apk");
    }
    private static final String GITHUB_REPOSITORY = "https://github.com/j2814254039-beep/ExamPass";
    private static final String GITEE_REPOSITORY = "https://gitee.com/itMy_go/exam-pass";
    private static final String ENDPOINT = "https://api.deepseek.com/chat/completions";
    private final ExecutorService worker = Executors.newFixedThreadPool(4);
    private final ExecutorService cancelExecutor = Executors.newCachedThreadPool();
    private final ConcurrentHashMap<Integer, RequestHandle> activeRequests = new ConcurrentHashMap<>();

    private static final class RequestHandle {
        private volatile boolean cancelled;
        private Future<?> future;
        private HttpURLConnection connection;

        boolean isCancelled() { return cancelled; }

        synchronized void setFuture(Future<?> f) {
            if (cancelled) {
                if (f != null) f.cancel(true);
            } else {
                future = f;
            }
        }

        synchronized boolean attachConnection(HttpURLConnection conn) {
            if (cancelled) return false;
            connection = conn;
            return true;
        }

        synchronized void clearConnection(HttpURLConnection conn) {
            if (connection == conn) connection = null;
        }

        synchronized HttpURLConnection cancelAndTakeConnection() {
            cancelled = true;
            Future<?> f = future;
            future = null;
            if (f != null) f.cancel(true);
            HttpURLConnection conn = connection;
            connection = null;
            return conn;
        }
    }

    private void cancelHandle(RequestHandle handle) {
        if (handle == null) return;
        HttpURLConnection conn = handle.cancelAndTakeConnection();
        if (conn != null) {
            try {
                cancelExecutor.execute(() -> {
                    try { conn.disconnect(); } catch (Exception ignored) {}
                });
            } catch (Exception ignored) {
                try { conn.disconnect(); } catch (Exception ignored2) {}
            }
        }
    }

    private void cancelRequest(int id) {
        if (id <= 0) return;
        cancelHandle(activeRequests.remove(id));
    }

    private void cancelAllRequests() {
        for (Integer id : activeRequests.keySet()) {
            cancelHandle(activeRequests.remove(id));
        }
    }
    private WebView view;
    private ValueCallback<Uri[]> chooser;
    private Uri cameraUri;
    private static final int CAMERA_REQUEST=53;
    private static final String CAMERA_SUFFIX=".chatcamera";

    /** Only explicitly granted, randomly named temporary capture files can be opened. */
    public static final class CameraCaptureProvider extends ContentProvider {
        @Override public boolean onCreate(){return true;}
        private File file(Uri uri) {
            if(getContext()==null || !(getContext().getPackageName()+CAMERA_SUFFIX).equals(uri.getAuthority())
                    || uri.getPathSegments().size()!=1 || uri.getQuery()!=null || uri.getFragment()!=null)
                throw new IllegalArgumentException("Invalid capture URI");
            String name=uri.getLastPathSegment();
            if(name==null || !name.matches("[0-9a-f-]{36}\\.jpg"))throw new IllegalArgumentException("Invalid capture name");
            File target=new File(new File(getContext().getCacheDir(),"chat-camera"),name);
            if(!target.isFile())throw new IllegalArgumentException("Unknown capture");
            return target;
        }
        @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
            return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.parseMode(mode));
        }
        @Override public String getType(Uri uri){file(uri);return "image/jpeg";}
        @Override public Cursor query(Uri uri,String[] projection,String selection,String[] args,String order) {
            File f=file(uri);
            String[] columns=projection!=null?projection:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
            Object[] values=new Object[columns.length];
            for(int i=0;i<columns.length;i++){
                if(OpenableColumns.DISPLAY_NAME.equals(columns[i]))values[i]="camera.jpg";
                else if(OpenableColumns.SIZE.equals(columns[i]))values[i]=f.length();
            }
            MatrixCursor result=new MatrixCursor(columns,1);result.addRow(values);return result;
        }
        @Override public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
        @Override public int update(Uri u,ContentValues v,String w,String[] a){throw new UnsupportedOperationException();}
        @Override public int delete(Uri u,String w,String[] a){throw new UnsupportedOperationException();}
    }

    private boolean launchCamera() {
        File directory=new File(getCacheDir(),"chat-camera");
        if(!directory.isDirectory()&&!directory.mkdirs())return false;
        File[] old=directory.listFiles();
        if(old!=null)for(File f:old)if(System.currentTimeMillis()-f.lastModified()>86400000L)f.delete();
        File file=new File(directory,UUID.randomUUID().toString()+".jpg");
        try {
            if(!file.createNewFile())return false;
            cameraUri=new Uri.Builder().scheme("content").authority(getPackageName()+CAMERA_SUFFIX)
                .appendPath(file.getName()).build();
            Intent capture=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            capture.putExtra(MediaStore.EXTRA_OUTPUT,cameraUri);
            capture.setClipData(ClipData.newRawUri("ExamPass capture",cameraUri));
            capture.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(capture,CAMERA_REQUEST);
            return true;
        } catch(Exception e) {
            if(cameraUri!=null)revokeUriPermission(cameraUri,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            cameraUri=null;file.delete();return false;
        }
    }
    private static final int BACKUP_REQUEST=52;
    private static final class BackupExport {
        final int id;
        final String content;
        final String fileName;
        BackupExport(int id,String content,String fileName){this.id=id;this.content=content;this.fileName=fileName;}
    }
    // Accessed only on the Activity main thread.
    private BackupExport pendingBackup;
    private final Bridge bridge = new Bridge();
    private static final long INTERACTIVE_REFRESH_MS = 1500L;
    private final Handler refreshHandler = new Handler(Looper.getMainLooper());
    private final Runnable resetWindowRefresh = () -> setWindowRefreshRate(0f);

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        view = new WebView(this);
        root.addView(view);
        setContentView(root);
        // Android 15+ votes only while this view is drawing; static pages can idle.
        if (Build.VERSION.SDK_INT >= 35) {
            view.setRequestedFrameRate(View.REQUESTED_FRAME_RATE_CATEGORY_HIGH);
        }
        view.setOnScrollChangeListener((v, x, y, oldX, oldY) -> requestInteractiveRefresh());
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
                if (r.isForMainFrame() && r.hasGesture() && START.equals(v.getUrl())
                        && (DOWNLOAD.equals(r.getUrl().toString()) || isInstaller(r.getUrl().toString())
                            || GITHUB_REPOSITORY.equals(r.getUrl().toString()) || GITEE_REPOSITORY.equals(r.getUrl().toString())
                            || "https://www.deepseek.com/".equals(r.getUrl().toString()) || "https://platform.deepseek.com/api_keys".equals(r.getUrl().toString())
                            || "https://help.aliyun.com/zh/model-studio/embedding-interfaces-compatible-with-openai".equals(r.getUrl().toString())
                            || "https://help.aliyun.com/zh/model-studio/new-free-quota".equals(r.getUrl().toString()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); }
                    catch (android.content.ActivityNotFoundException ignored) {
                        android.widget.Toast.makeText(MainActivity.this, "请在浏览器打开 " + r.getUrl(),
                            android.widget.Toast.LENGTH_LONG).show();
                    }
                }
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
                String[] accepts=p.getAcceptTypes();
                boolean images=accepts!=null&&accepts.length>0;
                for(String type:accepts==null?new String[0]:accepts)if(type==null||!type.startsWith("image/"))images=false;
                if(images && p.isCaptureEnabled() && launchCamera())return true;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                i.setType(images?"image/*":"*/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                try { startActivityForResult(i, 50); }
                catch (android.content.ActivityNotFoundException e) { cb.onReceiveValue(null); chooser = null; }
                return true;
            }
        });
        view.addJavascriptInterface(bridge, "ExamPass");
        if (Build.VERSION.SDK_INT>=33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::onBackPressed);
        view.loadUrl(START);
    }

    // Give older and non-ARR displays a temporary window-level preference as well.
    // The system still decides the actual rate, including user and battery policies.
    private void requestInteractiveRefresh() {
        if (view == null || !view.hasWindowFocus()) return;
        if (getWindow().getAttributes().preferredRefreshRate > 60.5f) {
            deferRefreshReset();
            return;
        }
        PowerManager power = getSystemService(PowerManager.class);
        if (power != null && power.isPowerSaveMode()) {
            clearInteractiveRefresh();
            return;
        }
        Display display = view.getDisplay();
        if (display == null) return;
        Display.Mode current = display.getMode();
        float preferred = current.getRefreshRate();
        for (Display.Mode mode : display.getSupportedModes()) {
            if (mode.getPhysicalWidth() == current.getPhysicalWidth()
                    && mode.getPhysicalHeight() == current.getPhysicalHeight()) {
                preferred = Math.max(preferred, mode.getRefreshRate());
            }
        }
        if (preferred <= 60.5f) return;
        setWindowRefreshRate(preferred);
        deferRefreshReset();
    }

    private void deferRefreshReset() {
        refreshHandler.removeCallbacks(resetWindowRefresh);
        refreshHandler.postDelayed(resetWindowRefresh, INTERACTIVE_REFRESH_MS);
    }

    private void setWindowRefreshRate(float rate) {
        WindowManager.LayoutParams attrs = getWindow().getAttributes();
        if (attrs.preferredRefreshRate == rate) return;
        attrs.preferredRefreshRate = rate;
        getWindow().setAttributes(attrs);
    }

    private void clearInteractiveRefresh() {
        refreshHandler.removeCallbacks(resetWindowRefresh);
        setWindowRefreshRate(0f);
    }

    @Override public boolean dispatchTouchEvent(MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_MOVE
                || action == MotionEvent.ACTION_UP) requestInteractiveRefresh();
        return super.dispatchTouchEvent(event);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) requestInteractiveRefresh();
        else clearInteractiveRefresh();
    }

    @Override protected void onPause() {
        clearInteractiveRefresh();
        super.onPause();
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if(code==CAMERA_REQUEST) {
            Uri captured=cameraUri;cameraUri=null;
            boolean success=false;
            if(captured!=null) {
                revokeUriPermission(captured,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                File file=new File(new File(getCacheDir(),"chat-camera"),captured.getLastPathSegment());
                success=result==RESULT_OK&&file.isFile()&&file.length()>0;
                if(!success)file.delete();
            }
            if(chooser!=null){chooser.onReceiveValue(success?new Uri[]{captured}:null);chooser=null;}
            return;
        }
        if(code==BACKUP_REQUEST) {
            BackupExport export=pendingBackup;
            pendingBackup=null;
            if(export==null)return;
            if(uri==null || !"content".equals(uri.getScheme())){reply(export.id,499,"");return;}
            worker.execute(()->writeBackup(export,uri));
            return;
        }
        if (code==51) {
            if(uri==null)folderReply("null");
            else worker.execute(()->bridge.indexFolder(uri));
            return;
        }
        if (code != 50 || chooser == null) return;
        ArrayList<Uri> files=new ArrayList<>();
        ClipData clip=result==RESULT_OK && data!=null ? data.getClipData() : null;
        if(clip!=null) {
            for(int i=0;i<clip.getItemCount();i++) {
                Uri item=clip.getItemAt(i).getUri();
                if(item!=null && "content".equals(item.getScheme()))files.add(item);
            }
        }else if(uri!=null && "content".equals(uri.getScheme()))files.add(uri);
        chooser.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));
        chooser = null;
    }

    private void chooseBackupDestination(int id,String content,String fileName) {
        if(content.length()>32*1024*1024) {reply(id,413,"备份过大，无法保存。");return;}
        if(!fileName.matches("ExamPass-(?:backup|diagnostics)-[0-9]{8}-[0-9]{6}\\.json"))fileName="ExamPass-backup.json";
        final BackupExport export=new BackupExport(id,content,fileName);
        runOnUiThread(()->{
            if(isDestroyed() || !START.equals(view.getUrl()))return;
            if(pendingBackup!=null){reply(id,409,"请先完成上一次保存。");return;}
            pendingBackup=export;
            Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE,export.fileName);
            intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            try {startActivityForResult(intent,BACKUP_REQUEST);}
            catch(Exception e){pendingBackup=null;reply(id,500,"无法打开系统文件保存界面。");}
        });
    }
    private void writeBackup(BackupExport export,Uri uri) {
        try {
            try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")) {
                if(out==null)throw new IOException("No output stream");
                out.write(export.content.getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
            String name=export.fileName;
            try(Cursor c=getContentResolver().query(uri,new String[]{android.provider.OpenableColumns.DISPLAY_NAME},null,null,null)){
                if(c!=null && c.moveToFirst() && c.getString(0)!=null)name=c.getString(0);
            }catch(Exception ignored){}
            reply(export.id,200,name);
        }catch(Exception e){reply(export.id,500,"保存失败，请检查保存目录或可用空间后重试。");}
    }
    private void folderReply(String args) {
        runOnUiThread(()->{
            if(!isDestroyed() && START.equals(view.getUrl()))
                view.evaluateJavascript("window.folderPicked?.("+args+")",null);
        });
    }
    @Override public void onBackPressed() {
        view.evaluateJavascript("window.examBack?.()",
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
    private String credential(String value, String slot) throws Exception {
        SharedPreferences prefs = getSharedPreferences("vault",MODE_PRIVATE);
        String prefix = (slot == null || slot.isEmpty() || "default".equals(slot)) ? "" : ("slot_" + slot.replaceAll("[^a-zA-Z0-9_-]", "") + "_");
        String ivKey = prefix + "iv";
        String dataKey = prefix + "data";
        if (value != null && value.isEmpty()) {
            if (!prefs.edit().remove(ivKey).remove(dataKey).commit()) throw new IOException();
            return "";
        }
        Cipher aes = Cipher.getInstance("AES/GCM/NoPadding");
        if (value != null) {
            aes.init(Cipher.ENCRYPT_MODE,vaultKey());
            byte[] encrypted = aes.doFinal(value.getBytes(StandardCharsets.UTF_8));
            if (!prefs.edit().putString(ivKey,Base64.encodeToString(aes.getIV(),Base64.NO_WRAP))
                    .putString(dataKey,Base64.encodeToString(encrypted,Base64.NO_WRAP)).commit()) throw new IOException();
            return "";
        }
        if (!prefs.contains(dataKey)) return "";
        byte[] iv = Base64.decode(prefs.getString(ivKey,""),Base64.NO_WRAP);
        aes.init(Cipher.DECRYPT_MODE,vaultKey(),new GCMParameterSpec(128,iv));
        return new String(aes.doFinal(Base64.decode(prefs.getString(dataKey,""),Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
    private void reply(int id,int status,String text) {
        runOnUiThread(()->{
            if (isDestroyed() || !START.equals(view.getUrl())) return;
            view.evaluateJavascript("window.examReply("+id+","+status+","+JSONObject.quote(text)+")",null);
        });
    }
    private void checkVersion(int id) throws IOException {
        HttpsURLConnection connection = (HttpsURLConnection)new URL(DOWNLOAD + "version.json").openConnection();
        try {
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(7000);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Cache-Control", "no-cache");
            int status = connection.getResponseCode();
            if (status != 200) { reply(id, status, ""); return; }
            try (InputStream input = connection.getInputStream()) {
                byte[] bytes = new byte[1025];
                int count = 0;
                while (count < bytes.length) {
                    int n = input.read(bytes, count, bytes.length - count);
                    if (n == -1) break;
                    count += n;
                }
                if (count > 1024) throw new IOException();
                reply(id, status, new String(bytes, 0, count, StandardCharsets.UTF_8));
            }
        } finally { connection.disconnect(); }
    }
    private void request(int id,String json,String rawUrl,String slot,RequestHandle handle) throws Exception {
        if (handle.isCancelled()) return;
        String key = credential(null, slot);
        if (handle.isCancelled()) return;
        if (key.isEmpty()) { reply(id,401,""); return; }
        String target = (rawUrl != null && (rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) ? rawUrl : ENDPOINT;
        HttpURLConnection connection = (HttpURLConnection)new URL(target).openConnection();
        try {
            if (!handle.attachConnection(connection)) return;
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(105000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Authorization","Bearer "+key);
            connection.setRequestProperty("Content-Type","application/json");
            connection.setDoOutput(true);
            try(OutputStream out=connection.getOutputStream()) {
                if (handle.isCancelled()) return;
                out.write(json.getBytes(StandardCharsets.UTF_8));
            }
            if (handle.isCancelled()) return;
            int code = connection.getResponseCode();
            if (handle.isCancelled()) return;
            if (code != 200) {
                // Return a fixed diagnostic code only, never the provider's error message.
                String reason = "";
                if (code == 400 || code == 422) {
                    try (InputStream error = connection.getErrorStream()) {
                        if (error != null) {
                            byte[] buffer = new byte[4096];
                            int n = error.read(buffer);
                            String text = n > 0 ? new String(buffer,0,n,StandardCharsets.UTF_8).toLowerCase(java.util.Locale.ROOT) : "";
                            if (text.contains("context_length_exceeded") || text.contains("maximum context length")
                                    || text.contains("context window") || text.contains("上下文长度")) reason = "context_length_exceeded";
                        }
                    } catch (IOException ignored) {}
                }
                if (!handle.isCancelled()) reply(id,code,reason);
                return;
            }
            try(InputStream in = connection.getInputStream()){
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk=new byte[8192];
                for(int n;(n=in.read(chunk))!=-1;) {
                    if (handle.isCancelled()) return;
                    bytes.write(chunk,0,n);
                    if(bytes.size()>2097152)throw new IOException();
                }
                if (!handle.isCancelled()) reply(id,200,bytes.toString("UTF-8"));
            }
        } catch (java.net.SocketTimeoutException e) {
            if (!handle.isCancelled()) reply(id,0,"timeout");
        } catch (javax.net.ssl.SSLException e) {
            if (!handle.isCancelled()) reply(id,0,"tls");
        } catch (IOException e) {
            if (!handle.isCancelled()) reply(id,0,"network");
        } finally {
            handle.clearConnection(connection);
            connection.disconnect();
        }
    }
    private void models(int id,String rawUrl,String slot,RequestHandle handle) throws Exception {
        if (handle.isCancelled()) return;
        String key = credential(null, slot);
        if (handle.isCancelled()) return;
        if (key.isEmpty()) { reply(id,401,""); return; }
        String defaultModels = ENDPOINT.replace("/chat/completions","/models");
        String target = (rawUrl != null && (rawUrl.startsWith("https://") || rawUrl.startsWith("http://"))) ? rawUrl : defaultModels;
        HttpURLConnection connection = (HttpURLConnection)new URL(target).openConnection();
        try {
            if (!handle.attachConnection(connection)) return;
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(20000);
            connection.setRequestMethod("GET");
            connection.setRequestProperty("Authorization","Bearer "+key);
            int code = connection.getResponseCode();
            if (handle.isCancelled()) return;
            if (code != 200) { reply(id,code,""); return; }
            try(InputStream in = connection.getInputStream()){
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] chunk=new byte[8192];
                for(int n;(n=in.read(chunk))!=-1;) {
                    if (handle.isCancelled()) return;
                    bytes.write(chunk,0,n);
                    if(bytes.size()>2097152)throw new IOException();
                }
                if (!handle.isCancelled()) reply(id,200,bytes.toString("UTF-8"));
            }
        } catch (IOException e) {
            if (!handle.isCancelled()) throw e;
        } finally {
            handle.clearConnection(connection);
            connection.disconnect();
        }
    }
    public final class Bridge {
        private final ArrayList<Uri> folderFiles=new ArrayList<>();
        private InputStream stream;
        private int current=-1, consumed;
        @JavascriptInterface public void tap() {
            runOnUiThread(() -> {
                if (view != null && view.hasWindowFocus()) {
                    view.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY);
                }
            });
        }

        @JavascriptInterface public void chooseFolder(){
            runOnUiThread(()->{
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                        .putExtra(Intent.EXTRA_LOCAL_ONLY,true),51);
                } catch(android.content.ActivityNotFoundException e) {
                    folderReply("null,'此设备不支持选择文件夹，请改为多选文件。'");
                }
            });
        }
        private void walk(Uri tree,String id,String prefix,HashSet<String> seen,JSONArray names) throws Exception {
            if(!seen.add(id))return;
            Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,id);
            String[] cols={Document.COLUMN_DOCUMENT_ID,Document.COLUMN_DISPLAY_NAME,Document.COLUMN_MIME_TYPE};
            try(Cursor cursor=getContentResolver().query(children,cols,null,null,null)){
                if(cursor==null)throw new IOException();
                while(cursor.moveToNext()){
                    String child=cursor.getString(0), name=cursor.getString(1);
                    if(name==null||name.startsWith(".")||name.startsWith("~$"))continue;
                    if(Document.MIME_TYPE_DIR.equals(cursor.getString(2))) {
                        walk(tree,child,prefix+name+"/",seen,names);
                    } else if(name.matches("(?i).+\\.(ppt|pptx|docx|pdf|txt|md|png|jpe?g|webp|bmp)")){
                        folderFiles.add(DocumentsContract.buildDocumentUriUsingTree(tree,child));
                        names.put(prefix+name);
                    }
                }
            }
        }
        synchronized void indexFolder(Uri tree){
            releaseFolder();
            try {
                JSONArray names=new JSONArray();
                String id=DocumentsContract.getTreeDocumentId(tree);
                walk(tree,id,"",new HashSet<>(),names);
                if(names.length()==0)folderReply("null,'文件夹中未找到支持的资料。'");
                else folderReply(names.toString());
            }catch(Exception e){releaseFolder();folderReply("null,'无法读取文件夹，请检查权限或改用多选。'");}
        }
        private void endStream(){
            if(stream!=null)try{stream.close();}catch(IOException ignored){}
            stream=null;
            current=-1;
        }
        // Only the picker-selected tree can be read. The page never supplies an arbitrary URI.
        @JavascriptInterface public synchronized String nextBlock(int index){
            try{
                if(current!=index){
                    endStream();
                    stream=getContentResolver().openInputStream(folderFiles.get(index));
                    current=index;
                    consumed=0;
                }
                byte[] block=new byte[192*1024];
                int size=stream.read(block);
                if(size<0){endStream();return "";}
                consumed+=size;
                if(consumed>40*1024*1024)throw new IOException();
                return Base64.encodeToString(block,0,size,Base64.NO_WRAP);
            }catch(Exception e){endStream();return "!";}
        }
        @JavascriptInterface public synchronized void releaseFolder(){
            endStream();
            folderFiles.clear();
        }
        @JavascriptInterface public void send(String message) {
            final JSONObject m;
            final int id;
            final String action;
            try {
                m = new JSONObject(message);
                id = m.getInt("id");
                action = m.getString("action");
            } catch (Exception e) {
                reply(0, 500, "");
                return;
            }
            if ("cancel".equals(action)) {
                cancelRequest(id);
                return;
            }
            if (("request".equals(action) || "models".equals(action)) && id > 0) {
                final RequestHandle handle = new RequestHandle();
                RequestHandle previous = activeRequests.put(id, handle);
                if (previous != null) cancelHandle(previous);
                try {
                    Future<?> future = worker.submit(() -> {
                        try {
                            String slot = m.optString("slot", "");
                            if ("request".equals(action)) {
                                request(id, m.getString("value"), m.optString("url", ""), slot, handle);
                            } else {
                                models(id, m.optString("url", ""), slot, handle);
                            }
                        } catch (Exception e) {
                            if (!handle.isCancelled()) reply(id, 500, "");
                        } finally {
                            activeRequests.remove(id, handle);
                        }
                    });
                    handle.setFuture(future);
                } catch (Exception e) {
                    activeRequests.remove(id, handle);
                    if (!handle.isCancelled()) reply(id, 500, "");
                }
                return;
            }
            worker.execute(()->{
                try {
                    String slot=m.optString("slot","");
                    switch(action){
                        case "version": checkVersion(id); break;
                        case "has": reply(id,200,Boolean.toString(!credential(null,slot).isEmpty())); break;
                        case "save": reply(id,200,credential(m.getString("value"),slot)); break;
                        case "export_backup": chooseBackupDestination(id,m.getString("value"),m.optString("fileName","")); break;
                        default: reply(id,400,"");
                    }
                } catch(Exception e) { reply(id,500,""); }
            });
        }
    }
    @Override protected void onDestroy(){
        pendingBackup=null;
        clearInteractiveRefresh();
        cancelAllRequests();
        worker.shutdownNow();
        cancelExecutor.shutdown();
        bridge.releaseFolder();
        view.destroy();
        super.onDestroy();
    }
}
