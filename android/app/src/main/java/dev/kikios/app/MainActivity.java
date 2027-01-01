package dev.kikios.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.Settings;
import android.util.Base64;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Shows the web app and gives it a short, fixed list of phone features. Using other apps goes through Control and its own rules. */
public class MainActivity extends Activity {
    private static final String SITE = BuildConfig.SITE;
    private static final int ASK = 7;
    private static final int PICK = 8;
    private static volatile MainActivity page;
    /** Handed only to the main page, so sealed tools inside it cannot use the bridge. A new one is made for every page load. */
    private volatile String key = "";
    private ValueCallback<Uri[]> picking;
    private WebView web;
    private View offline;
    private SpeechRecognizer ears;
    private TextToSpeech mouth;
    private volatile boolean trusted = false;
    private boolean pageReady = false;
    private volatile boolean front = false;
    private final List<String[]> pending = new ArrayList<>();
    private volatile CountDownLatch permission;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        page = this;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(5, 5, 6));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(5, 5, 6));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        offline = offlineView();
        offline.setVisibility(View.GONE);
        root.addView(offline, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        fitScreen(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        WebView.setWebContentsDebuggingEnabled(false);
        web.addJavascriptInterface(new Bridge(), "KikiAndroid");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> back, FileChooserParams params) {
                if (picking != null) picking.onReceiveValue(null);
                picking = back;
                try { startActivityForResult(params.createIntent(), PICK); } catch (RuntimeException e) { picking = null; return false; }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (isSite(r.getUrl())) return false;
                if (r.isForMainFrame()) openLink(r.getUrl());
                return true;
            }
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                trusted = isSite(Uri.parse(url));
                key = newKey();
                Control c = Control.me;
                if (c != null) c.finish();
                pageReady = false;
            }
            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) offline.setVisibility(View.VISIBLE);
            }
        });
        mouth = new TextToSpeech(this, status -> { });
        web.loadUrl(SITE + "/app/");
        handle(getIntent());
    }

    private void fitScreen(View root) {
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
    }

    /** The same type as the rest of the app. A missing file must never stop the app from opening. */
    private android.graphics.Typeface face(String file) {
        try { return android.graphics.Typeface.createFromAsset(getAssets(), file); } catch (RuntimeException e) { return android.graphics.Typeface.DEFAULT; }
    }

    private View offlineView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.rgb(5, 5, 6));
        TextView t = new TextView(this);
        t.setText("No connection. Check your internet, then try again.");
        t.setTextSize(16);
        t.setTypeface(face("kiki-text.ttf"));
        t.setGravity(Gravity.CENTER);
        t.setPadding(48, 0, 48, 48);
        Button b = new Button(this);
        b.setText("Try again");
        b.setTypeface(face("kiki-key.ttf"));
        b.setOnClickListener(v -> { offline.setVisibility(View.GONE); web.loadUrl(SITE + "/app/"); });
        box.addView(t, new LinearLayout.LayoutParams(-2, -2));
        box.addView(b, new LinearLayout.LayoutParams(-2, -2));
        return box;
    }

    private static boolean isSite(Uri u) {
        Uri s = Uri.parse(SITE);
        return u != null && "https".equals(u.getScheme()) && s.getHost().equals(u.getHost()) && u.getPort() == -1;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handle(intent);
    }

    private void handle(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "kikios".equals(data.getScheme())) {
            String grant = data.getQueryParameter("grant");
            String why = data.getQueryParameter("error");
            if (grant != null && grant.matches("[\\w-]{20,8192}")) emit("grant", grant);
            else if (why != null && why.matches("[a-z-]{3,20}")) emit("grant-failed", why);
        } else if (Intent.ACTION_ASSIST.equals(intent.getAction())) {
            emit("wake", getSystemService(android.app.KeyguardManager.class).isDeviceLocked() ? "locked" : "here");
        }
    }

    /** Sends an event to the page, or keeps it until the page says it is ready. Values are quoted as JSON, never as code. */
    private void emit(String event, String value) {
        runOnUiThread(() -> {
            if (!pageReady) { pending.add(new String[] {event, value}); return; }
            if (trusted) web.evaluateJavascript("window.kikiNative&&window.kikiNative(" + JSONObject.quote(event) + "," + JSONObject.quote(value) + ")", null);
        });
    }

    private void openLink(Uri u) {
        if (u == null || !"https".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); } catch (RuntimeException e) { /* no browser installed */ }
    }

    /** Google's page opens in the browser's own sheet on top of this app, and the sheet closes when sign-in ends. Browsers without one open it as usual. */
    private void openSignIn(Uri u) {
        Bundle sheet = new Bundle();
        sheet.putBinder("android.support.customtabs.extra.SESSION", null);
        try { startActivity(new Intent(Intent.ACTION_VIEW, u).putExtras(sheet).putExtra("androidx.browser.customtabs.extra.COLOR_SCHEME", 2)); } catch (RuntimeException e) { openLink(u); }
    }

    private static String newKey() {
        byte[] b = new byte[32];
        new SecureRandom().nextBytes(b);
        return Base64.encodeToString(b, Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
    }

    static boolean alive() { return page != null; }

    static boolean showing() { MainActivity p = page; return p != null && p.front; }

    @Override
    protected void onResume() { super.onResume(); front = true; }

    @Override
    protected void onPause() { front = false; super.onPause(); }

    /** For the control and wake services, which live outside this screen. */
    static void tell(String event, String value) {
        MainActivity p = page;
        if (p != null) p.emit(event, value);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != PICK || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        picking = null;
    }

    private class Bridge {
        /** Anyone on the page may ask, but the answer is only ever delivered to the main page. */
        @JavascriptInterface
        public void hello() {
            runOnUiThread(() -> { if (trusted) web.evaluateJavascript("window.kikiNative&&window.kikiNative(\"key\"," + JSONObject.quote(key) + ")", null); });
        }

        @JavascriptInterface
        public String call(String given, String op, String json) {
            JSONObject out = new JSONObject();
            try {
                try {
                    if (!trusted || given == null || key.isEmpty() || !MessageDigest.isEqual(given.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8))) throw new IllegalStateException("Not allowed.");
                    if (json.length() > 20000) throw new IllegalArgumentException("Too long.");
                    out.put("result", run(op, new JSONObject(json))).put("ok", true);
                } catch (RuntimeException | JSONException | InterruptedException e) {
                    String m = e.getMessage();
                    out.put("ok", false).put("error", m == null ? "The phone could not do that." : m);
                }
            } catch (JSONException never) { return "{\"ok\":false}"; }
            return out.toString();
        }
    }

    private Object run(String op, JSONObject a) throws JSONException, InterruptedException {
        switch (op) {
            case "ready":
                runOnUiThread(() -> {
                    pageReady = true;
                    List<String[]> waiting = new ArrayList<>(pending);
                    pending.clear();
                    for (String[] e : waiting) emit(e[0], e[1]);
                });
                return "ok";
            case "signIn": {
                String c = a.getString("challenge");
                if (!c.matches("[\\w-]{43}")) throw new IllegalArgumentException("Bad sign-in request.");
                openSignIn(Uri.parse(SITE + "/api/auth/login?app=2&challenge=" + c + (a.optBoolean("gmail") ? "&gmail=1" : "")));
                return "ok";
            }
            case "openUrl": {
                Uri u = Uri.parse(a.getString("url"));
                if (!"https".equals(u.getScheme())) throw new IllegalArgumentException("Only https addresses can be opened.");
                openLink(u);
                return "Opened.";
            }
            case "openApp": {
                String done = openApp(a.getString("name"));
                Control c = Control.me;
                if (c != null) c.begin();
                return done;
            }
            case "control": return Control.me != null;
            case "controlSettings":
                start(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
                return "ok";
            case "wake": {
                String word = a.isNull("word") ? null : a.getString("word");
                if (word != null) {
                    if (!allowed(Manifest.permission.RECORD_AUDIO)) throw new IllegalStateException("Allow the microphone, then try again.");
                    if (Build.VERSION.SDK_INT >= 33) allowed(Manifest.permission.POST_NOTIFICATIONS);
                }
                Wake.set(getApplicationContext(), word);
                return "ok";
            }
            case "play": {
                if (a.isNull("phrases")) { Wake.play(getApplicationContext(), null, null); return "ok"; }
                Control c = Control.me;
                if (c == null) throw new IllegalStateException("Switch on phone control in Settings first.");
                if (!allowed(Manifest.permission.RECORD_AUDIO)) throw new IllegalStateException("Allow the microphone, then try again.");
                if (Build.VERSION.SDK_INT >= 33) allowed(Manifest.permission.POST_NOTIFICATIONS);
                Wake.play(getApplicationContext(), words(a.getJSONArray("phrases")), words(a.getJSONArray("quick")));
                c.begin();
                return "ok";
            }
            case "assistant":
                start(new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS));
                return "ok";
            case "cursor": Control.style(a.toString()); return "ok";
            case "status": {
                Control c = Control.me;
                if (c != null) c.status(a);
                return "ok";
            }
            case "act": {
                Control c = Control.me;
                if (c == null) throw new IllegalStateException("Switch on phone control in Settings first.");
                c.submit(a.getInt("i"), a.getString("op"), a.getJSONObject("args"), json -> emit("act-result", json));
                return "ok";
            }
            case "alarm":
                start(new Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, range(a.getInt("hour"), 0, 23)).putExtra(AlarmClock.EXTRA_MINUTES, range(a.getInt("minute"), 0, 59)).putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label")).putExtra(AlarmClock.EXTRA_SKIP_UI, true));
                return "Alarm set.";
            case "timer":
                start(new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, range(a.getInt("seconds"), 1, 86400)).putExtra(AlarmClock.EXTRA_MESSAGE, a.optString("label")).putExtra(AlarmClock.EXTRA_SKIP_UI, true));
                return "Timer set.";
            case "dial":
                start(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone(a.getString("number")), null)));
                return "The dialler is open. The user must press call.";
            case "sms":
                start(new Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", phone(a.getString("number")), null)).putExtra("sms_body", a.getString("text")));
                return "The message is ready. The user must press send.";
            case "contacts": return contacts(a.getString("name"));
            case "volume": {
                AudioManager m = getSystemService(AudioManager.class);
                String to = a.getString("to");
                int d = "up".equals(to) ? AudioManager.ADJUST_RAISE : "down".equals(to) ? AudioManager.ADJUST_LOWER : "mute".equals(to) ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE;
                m.adjustStreamVolume(AudioManager.STREAM_MUSIC, d, AudioManager.FLAG_SHOW_UI);
                return "Done.";
            }
            case "media": {
                AudioManager m = getSystemService(AudioManager.class);
                String to = a.getString("to");
                int k = "next".equals(to) ? KeyEvent.KEYCODE_MEDIA_NEXT : "previous".equals(to) ? KeyEvent.KEYCODE_MEDIA_PREVIOUS : KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
                m.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, k));
                m.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, k));
                return "Done.";
            }
            case "listen": {
                String lang = a.optString("lang");
                if (!allowed(Manifest.permission.RECORD_AUDIO)) throw new IllegalStateException("Allow the microphone, then try again.");
                Wake.rest(30000);
                ArrayList<String> names = a.has("names") ? words(a.getJSONArray("names")) : new ArrayList<>();
                runOnUiThread(() -> listen(lang, names));
                return "ok";
            }
            case "stopListening": runOnUiThread(() -> { if (ears != null) ears.stopListening(); }); return "ok";
            case "speak": {
                String text = a.getString("text");
                float pitch = range(a.optInt("pitch", 100), 50, 200) / 100f;
                float pace = range(a.optInt("pace", 100), 50, 200) / 100f;
                Wake.rest(2000 + (long) (text.length() * 75 / pace));
                mouth.setPitch(pitch);
                mouth.setSpeechRate(pace);
                mouth.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply");
                return "ok";
            }
            case "stopSpeaking": Wake.rest(500); mouth.stop(); return "ok";
            default: throw new IllegalArgumentException("Unknown action.");
        }
    }

    private void start(Intent i) {
        try { startActivity(i); } catch (android.content.ActivityNotFoundException e) { throw new IllegalStateException("No app on this phone can do that."); }
    }

    private static int range(int v, int min, int max) {
        if (v < min || v > max) throw new IllegalArgumentException("That number is out of range.");
        return v;
    }

    /** Plain numbers only, so special dialling codes cannot be slipped in. */
    private static String phone(String v) {
        String n = v.replaceAll("[ ()-]", "");
        if (!n.matches("\\+?\\d{3,15}")) throw new IllegalArgumentException("That is not a phone number.");
        return n;
    }

    private String openApp(String name) {
        PackageManager pm = getPackageManager();
        String want = name.trim().toLowerCase(Locale.ROOT);
        ResolveInfo best = null;
        int score = 0;
        for (ResolveInfo r : pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String label = r.loadLabel(pm).toString().toLowerCase(Locale.ROOT);
            int s = label.equals(want) ? 3 : label.startsWith(want) ? 2 : label.contains(want) ? 1 : 0;
            if (s > score) { score = s; best = r; }
        }
        if (best == null) throw new IllegalStateException("No installed app is called " + name + ".");
        Intent i = pm.getLaunchIntentForPackage(best.activityInfo.packageName);
        if (i == null) throw new IllegalStateException(name + " cannot be opened.");
        startActivity(i);
        return "Opened " + best.loadLabel(pm) + ".";
    }

    private JSONArray contacts(String name) throws JSONException, InterruptedException {
        JSONArray out = new JSONArray();
        if (name.trim().length() < 2) return out;
        if (!allowed(Manifest.permission.READ_CONTACTS)) throw new IllegalStateException("Contacts are not allowed. You can turn them on in the app's settings.");
        String safe = name.trim().replace("\\", "").replace("%", "").replace("_", "");
        List<String> seen = new ArrayList<>();
        try (Cursor c = getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                new String[] {ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ?", new String[] {"%" + safe + "%"}, null)) {
            while (c != null && c.moveToNext() && out.length() < 8) {
                String number = c.getString(1);
                if (number == null) continue;
                String key = c.getString(0) + number.replaceAll("\\D", "");
                if (seen.contains(key)) continue;
                seen.add(key);
                out.put(new JSONObject().put("name", c.getString(0)).put("phone", number));
            }
        }
        return out;
    }

    /** Asks for a permission and waits for the answer. Runs on the page's own thread, so the screen stays responsive. */
    private boolean allowed(String p) throws InterruptedException {
        if (checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED) return true;
        CountDownLatch latch = new CountDownLatch(1);
        permission = latch;
        runOnUiThread(() -> requestPermissions(new String[] {p}, ASK));
        latch.await(60, TimeUnit.SECONDS);
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        CountDownLatch latch = permission;
        if (code == ASK && latch != null) latch.countDown();
    }

    /** Short plain phrases only. Anything else is left out. */
    private static ArrayList<String> words(JSONArray from) {
        ArrayList<String> out = new ArrayList<>();
        for (int i = 0; i < from.length() && out.size() < 200; i++) {
            String s = from.optString(i);
            if (s.matches("[\\p{L}\\p{M}\\p{N}' ]{2,40}")) out.add(s);
        }
        return out;
    }

    private void listen(String lang, ArrayList<String> names) {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) { emit("speech-error", "This phone has no speech recognition. Install or update the Google app."); return; }
        if (ears != null) ears.destroy();
        ears = SpeechRecognizer.createSpeechRecognizer(this);
        ears.setRecognitionListener(new RecognitionListener() {
            private String first(Bundle b) {
                ArrayList<String> l = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                return l == null || l.isEmpty() ? "" : l.get(0);
            }
            @Override public void onReadyForSpeech(Bundle b) { }
            @Override public void onBeginningOfSpeech() { }
            @Override public void onRmsChanged(float db) { }
            @Override public void onBufferReceived(byte[] b) { }
            @Override public void onEndOfSpeech() { }
            @Override public void onEvent(int type, Bundle b) { }
            @Override public void onPartialResults(Bundle b) { emit("speech-partial", first(b)); }
            @Override public void onResults(Bundle b) { Wake.rest(4000); emit("speech-final", first(b)); }
            @Override public void onError(int e) {
                Wake.rest(1500);
                if (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) emit("speech-final", "");
                else emit("speech-error", "Speech could not be recognised. Try again or type instead.");
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        if (lang.matches("[A-Za-z]{2,3}(-[A-Za-z]{2,4})?")) i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
        if (Build.VERSION.SDK_INT >= 33 && !names.isEmpty()) i.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, names); // names it should expect, so it does not write a word that only sounds alike
        ears.startListening(i);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        if (page == this) page = null;
        if (ears != null) ears.destroy();
        mouth.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
