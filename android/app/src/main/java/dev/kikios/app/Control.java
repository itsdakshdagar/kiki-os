package dev.kikios.app;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.ContextThemeWrapper;
import android.view.Gravity;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lets the assistant use other apps while the person watches. It works only after the person switches it on in Android's
 * Accessibility settings and allows it once more here. It shows its own cursor and a notch with a Stop button the whole time.
 */
public class Control extends AccessibilityService {
    static volatile Control me;
    private static volatile String look = "{}";

    interface Reply { void send(String json); }

    private static final class Stopped extends RuntimeException {
        Stopped(String m) { super(m); }
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private final List<AccessibilityNodeInfo> nodes = new ArrayList<>();
    private volatile boolean allowed = false;
    private volatile boolean stopped = false;
    private volatile CountDownLatch arrived;
    private WebView cursor;
    private WebView notch;
    private WindowManager.LayoutParams notchAt;
    private boolean showing = false;

    @Override
    protected void onServiceConnected() {
        me = this;
        MainActivity.tell("control", "yes");
    }

    @Override
    public boolean onUnbind(Intent intent) {
        gone();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        gone();
        work.shutdownNow();
        super.onDestroy();
    }

    private void gone() {
        if (me == this) me = null;
        stopped = true;
        hide();
        MainActivity.tell("control", "no");
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent event) { }

    @Override public void onInterrupt() { }

    /* What the page can ask for */

    void submit(int i, String op, JSONObject args, Reply reply) {
        if (op.equals("end")) { finish(); answer(reply, i, "ok", null, false); return; }
        work.execute(() -> {
            try {
                answer(reply, i, act(op, args), null, false);
            } catch (Stopped e) {
                answer(reply, i, null, e.getMessage(), true);
            } catch (InterruptedException e) {
                answer(reply, i, null, "Stopped.", true);
            } catch (RuntimeException e) {
                answer(reply, i, null, e.getMessage() == null ? "The phone could not do that." : e.getMessage(), false);
            }
        });
    }

    private static void answer(Reply reply, int i, String result, String error, boolean stop) {
        try {
            JSONObject o = new JSONObject().put("i", i).put("ok", error == null).put("stopped", stop);
            if (error == null) o.put("result", result); else o.put("error", error);
            reply.send(o.toString());
        } catch (JSONException never) { /* plain text values cannot fail */ }
    }

    static void style(String json) {
        look = json;
        Control c = me;
        if (c != null) c.toCursor("{\"set\":" + json + "}");
    }

    void status(JSONObject o) { if (!stopped) toNotch("work", o); }

    /** Shows the notch and the cursor over other apps. */
    void begin() { if (!stopped) main.post(this::show); }

    /** The work is over: the cursor goes, and the notch offers the way back to the answer. */
    void finish() {
        boolean was = stopped;
        stopped = false;
        main.post(() -> {
            if (!showing) return;
            toCursor("{\"hide\":true}");
            toNotchNow("{\"state\":\"idle\",\"agents\":[],\"text\":\"" + (was ? "Stopped" : "Finished. Tap to read") + "\"}");
            main.removeCallbacks(closing);
            main.postDelayed(closing, 6000);
        });
    }

    private final Runnable closing = this::hideNow;

    private void stop() {
        stopped = true;
        toCursor("{\"hide\":true}");
        toNotchNow("{\"state\":\"idle\",\"agents\":[],\"text\":\"Stopped\"}");
        MainActivity.tell("stop", "");
    }

    /* Doing things */

    private String act(String op, JSONObject a) throws InterruptedException {
        if (stopped) throw new Stopped("Stopped.");
        begin();
        if (!allowed) {
            if (!ask("Let your assistant use this phone?", "It can read the app in front, tap and type until you close Kiki. It asks again before anything is sent, paid for or deleted.\n\nStop it at any time from the notch at the top.", "Allow")) throw new Stopped("Not allowed.");
            allowed = true;
        }
        switch (op) {
            case "look": return see();
            case "click": return click(a.optInt("id", 0), cut(a.optString("what"), 120));
            case "type": return type(a.optString("text"));
            case "scroll": return scroll("up".equals(a.optString("direction")));
            case "swipe": return flick(a.optString("direction"));
            case "tap": return tap(a.optBoolean("double"));
            case "button": return button(a.optString("button"));
            default: throw new IllegalArgumentException("Unknown action.");
        }
    }

    private AccessibilityNodeInfo root() {
        AccessibilityNodeInfo r = getRootInActiveWindow();
        if (r == null) throw new IllegalStateException("This screen cannot be read. Try again in a moment.");
        return r;
    }

    private String appName(String pkg) {
        PackageManager pm = getPackageManager();
        try { return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return pkg; }
    }

    private static String title(AccessibilityNodeInfo r) {
        AccessibilityWindowInfo w = r.getWindow();
        return w == null || w.getTitle() == null ? "" : cut(w.getTitle().toString(), 120);
    }

    private Risk.Verdict judge(String op, AccessibilityNodeInfo r, String name, boolean password, String what, String text) {
        String pkg = String.valueOf(r.getPackageName());
        return Risk.assess(op, getPackageName(), appName(pkg), pkg, title(r), name, password, what, text);
    }

    /** Refuses, asks the person, or lets it through. */
    private void clear(Risk.Verdict v, String what, AccessibilityNodeInfo r) throws InterruptedException {
        if (v.level == Risk.BLOCK) throw new IllegalStateException(v.why);
        if (v.level == Risk.ASK && !ask("Allow this?", what + "\n\n" + v.why + " In: " + appName(String.valueOf(r.getPackageName())) + ".", "Allow once")) throw new IllegalStateException("The user said no. Do not do this, and do not try another way to do it.");
        if (stopped) throw new Stopped("Stopped.");
    }

    private String see() throws InterruptedException {
        AccessibilityNodeInfo r = root();
        clear(judge("look", r, "", false, "", ""), "", r);
        nodes.clear();
        StringBuilder out = new StringBuilder("App: ").append(appName(String.valueOf(r.getPackageName()))).append('\n');
        if (!title(r).isEmpty()) out.append("Window: ").append(title(r)).append('\n');
        walk(r, out, 0, false, new int[] {0});
        if (nodes.isEmpty()) out.append("This screen does not describe its contents.");
        return out.toString();
    }

    private void walk(AccessibilityNodeInfo n, StringBuilder out, int depth, boolean named, int[] seen) {
        if (n == null || depth > 40 || nodes.size() >= 140 || ++seen[0] > 4000 || !n.isVisibleToUser()) return;
        boolean tap = n.isClickable() || n.isCheckable();
        String name = n.isPassword() ? "" : tap && !n.isEditable() ? label(n) : own(n);
        if (n.isEditable() || n.isPassword() || tap || (!named && !name.isEmpty())) {
            nodes.add(n);
            out.append('[').append(nodes.size()).append("] ").append(n.isPassword() || n.isEditable() ? "Field" : tap ? "Button" : "Text").append(" \"").append(cut(name, tap ? 160 : 1500)).append('"');
            if (n.isPassword()) out.append(" password field, contents hidden");
            if (n.isFocused()) out.append(" focused");
            if (n.isCheckable()) out.append(n.isChecked() ? " on" : " off");
            if (!n.isEnabled()) out.append(" disabled");
            out.append('\n');
        }
        for (int i = 0; i < n.getChildCount(); i++) walk(n.getChild(i), out, depth + 1, named || (tap && !name.isEmpty()), seen);
    }

    private static String own(AccessibilityNodeInfo n) {
        CharSequence t = n.getContentDescription();
        if (t == null || t.length() == 0) t = n.getText();
        if ((t == null || t.length() == 0) && Build.VERSION.SDK_INT >= 26) t = n.getHintText();
        return t == null ? "" : cut(t.toString().replaceAll("\\s+", " ").trim(), 1500);
    }

    /** A button's name, or the words inside it when it has none. */
    private static String label(AccessibilityNodeInfo n) {
        String t = cut(own(n), 200);
        if (!t.isEmpty()) return t;
        StringBuilder b = new StringBuilder();
        inside(n, b, 0);
        return cut(b.toString().trim(), 200);
    }

    private static void inside(AccessibilityNodeInfo n, StringBuilder b, int depth) {
        if (depth > 6 || b.length() > 200) return;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo c = n.getChild(i);
            if (c == null || c.isPassword()) continue;
            String t = own(c);
            if (!t.isEmpty()) b.append(t).append(' '); else inside(c, b, depth + 1);
        }
    }

    private String click(int id, String what) throws InterruptedException {
        if (id < 1 || id > nodes.size()) throw new IllegalArgumentException("Use an id from look.");
        AccessibilityNodeInfo n = nodes.get(id - 1);
        for (AccessibilityNodeInfo up = n; up != null; up = up.getParent()) {
            if (up.isClickable() || up.isCheckable() || up.isEditable()) { n = up; break; }
        }
        if (!n.refresh()) throw new IllegalStateException("The screen changed. Look again.");
        AccessibilityNodeInfo r = root();
        String name = n.isPassword() ? "Password field" : label(n);
        if (!String.valueOf(r.getPackageName()).equals(String.valueOf(n.getPackageName()))) throw new IllegalStateException("The screen changed. Look again.");
        clear(judge("click", r, name, n.isPassword(), what, ""), "Press \"" + (name.isEmpty() ? what : name) + "\"" + (what.isEmpty() ? "" : "\nYour assistant calls it: " + what), r);
        if (!n.refresh() || (!n.isPassword() && !label(n).equals(name))) throw new IllegalStateException("The screen changed. Look again.");
        Rect b = new Rect();
        n.getBoundsInScreen(b);
        glide(b.exactCenterX(), b.exactCenterY(), what);
        if (stopped) throw new Stopped("Stopped.");
        boolean done = n.performAction(AccessibilityNodeInfo.ACTION_CLICK) || (n.isEditable() && n.performAction(AccessibilityNodeInfo.ACTION_FOCUS));
        if (!done) done = swipe(b.exactCenterX(), b.exactCenterY(), b.exactCenterX(), b.exactCenterY(), 60);
        if (!done) throw new IllegalStateException("That could not be pressed.");
        Thread.sleep(450);
        return "Pressed.";
    }

    private String type(String text) throws InterruptedException {
        if (text.isEmpty() || text.length() > 5000) throw new IllegalArgumentException("Bad text.");
        AccessibilityNodeInfo r = root();
        AccessibilityNodeInfo f = r.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        if (f == null) throw new IllegalStateException("No field is ready for typing. Press one first.");
        String before = f.getText() == null || f.isShowingHintText() ? "" : f.getText().toString();
        clear(judge("type", r, own(f), f.isPassword(), before + text, text), "Type: " + text, r);
        if (!f.refresh()) throw new IllegalStateException("The screen changed. Look again.");
        toCursor("{\"kind\":\"text\",\"say\":\"Typing\"}");
        String now = f.getText() == null || f.isShowingHintText() ? "" : f.getText().toString();
        if (!now.equals(before)) throw new IllegalStateException("The field changed. Look again.");
        Bundle b = new Bundle();
        b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, before + text);
        if (!f.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b)) throw new IllegalStateException("This field does not accept typing from another app.");
        Thread.sleep(200);
        return "Typed.";
    }

    private String scroll(boolean up) throws InterruptedException {
        AccessibilityNodeInfo r = root();
        clear(judge("scroll", r, "", false, "", ""), "", r);
        toCursor("{\"scroll\":\"" + (up ? "up" : "down") + "\",\"say\":\"Scrolling " + (up ? "up" : "down") + "\"}");
        AccessibilityNodeInfo s = widest(r, null, 0);
        boolean done = s != null && s.performAction(up ? AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD : AccessibilityNodeInfo.ACTION_SCROLL_FORWARD);
        if (!done) {
            Rect b = new Rect();
            r.getBoundsInScreen(b);
            float a = b.top + b.height() * (up ? 0.35f : 0.7f);
            float z = b.top + b.height() * (up ? 0.7f : 0.35f);
            done = swipe(b.exactCenterX(), a, b.exactCenterX(), z, 280);
        }
        Thread.sleep(350);
        return done ? "Scrolled." : "Nothing more to scroll.";
    }

    /** One quick flick across the screen, as a thumb would do it. It does not wait afterwards, so the next order can follow at once. */
    private String flick(String to) throws InterruptedException {
        boolean side = to.equals("left") || to.equals("right");
        if (!side && !to.equals("up") && !to.equals("down")) throw new IllegalArgumentException("Unknown direction.");
        AccessibilityNodeInfo r = root();
        clear(judge("swipe", r, "", false, to, ""), "Swipe " + to, r);
        Rect b = new Rect();
        r.getBoundsInScreen(b);
        boolean first = to.equals("up") || to.equals("left");
        float from = first ? 0.74f : 0.28f;
        float until = first ? 0.28f : 0.74f;
        float x = b.exactCenterX();
        float y = b.exactCenterY();
        toCursor("{\"say\":\"Swiping " + to + "\"}");
        if (!(side ? swipe(b.left + b.width() * from, y, b.left + b.width() * until, y, 140) : swipe(x, b.top + b.height() * from, x, b.top + b.height() * until, 140))) throw new IllegalStateException("The phone did not accept that swipe.");
        return "Swiped.";
    }

    /** Taps the middle of the screen: once to pause a video, twice to like it. Whatever button sits there is checked first. */
    private String tap(boolean twice) throws InterruptedException {
        AccessibilityNodeInfo r = root();
        Rect b = new Rect();
        r.getBoundsInScreen(b);
        int x = Math.round(b.exactCenterX());
        int y = Math.round(b.exactCenterY());
        AccessibilityNodeInfo at = under(r, x, y, null, 0);
        String name = at == null || at.isPassword() ? "" : label(at);
        clear(judge("tap", r, name, false, "", ""), "Tap the middle of the screen" + (name.isEmpty() ? "" : ", on \"" + name + "\""), r);
        boolean done = swipe(x, y, x, y, 40);
        if (done && twice) { Thread.sleep(70); done = swipe(x, y, x, y, 40); }
        if (!done) throw new IllegalStateException("The phone did not accept that tap.");
        return "Tapped.";
    }

    /** The innermost thing at this point that reacts to a tap. */
    private static AccessibilityNodeInfo under(AccessibilityNodeInfo n, int x, int y, AccessibilityNodeInfo best, int depth) {
        if (n == null || depth > 40 || !n.isVisibleToUser()) return best;
        Rect b = new Rect();
        n.getBoundsInScreen(b);
        if (!b.contains(x, y)) return best;
        if (n.isClickable()) best = n;
        for (int i = 0; i < n.getChildCount(); i++) best = under(n.getChild(i), x, y, best, depth + 1);
        return best;
    }

    private static AccessibilityNodeInfo widest(AccessibilityNodeInfo n, AccessibilityNodeInfo best, int depth) {
        if (n == null || depth > 30 || !n.isVisibleToUser()) return best;
        if (n.isScrollable() && (best == null || area(n) > area(best))) best = n;
        for (int i = 0; i < n.getChildCount(); i++) best = widest(n.getChild(i), best, depth + 1);
        return best;
    }

    private static long area(AccessibilityNodeInfo n) {
        Rect b = new Rect();
        n.getBoundsInScreen(b);
        return (long) b.width() * b.height();
    }

    private String button(String which) throws InterruptedException {
        int k = "back".equals(which) ? GLOBAL_ACTION_BACK : "home".equals(which) ? GLOBAL_ACTION_HOME : "recents".equals(which) ? GLOBAL_ACTION_RECENTS : 0;
        if (k == 0 || !performGlobalAction(k)) throw new IllegalStateException("That button did not work.");
        Thread.sleep(450);
        return "Pressed.";
    }

    private boolean swipe(float x1, float y1, float x2, float y2, long ms) throws InterruptedException {
        Path p = new Path();
        p.moveTo(Math.max(0, x1), Math.max(0, y1));
        p.lineTo(Math.max(0, x2), Math.max(0, y2));
        CountDownLatch end = new CountDownLatch(1);
        AtomicBoolean ok = new AtomicBoolean(false);
        boolean sent = dispatchGesture(new GestureDescription.Builder().addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build(), new GestureResultCallback() {
            @Override public void onCompleted(GestureDescription g) { ok.set(true); end.countDown(); }
            @Override public void onCancelled(GestureDescription g) { end.countDown(); }
        }, main);
        return sent && end.await(3, TimeUnit.SECONDS) && ok.get();
    }

    /** A question from this app itself, not from the web page. No answer within a minute means no. */
    private boolean ask(String title, String body, String yes) throws InterruptedException {
        CountDownLatch end = new CountDownLatch(1);
        AtomicBoolean ok = new AtomicBoolean(false);
        AlertDialog[] box = new AlertDialog[1];
        main.post(() -> {
            toNotchNow("{\"state\":\"ask\",\"text\":\"Needs your answer\"}");
            AlertDialog d = new AlertDialog.Builder(new ContextThemeWrapper(this, R.style.Ask)).setTitle(title).setMessage(body)
                    .setPositiveButton(yes, (x, w) -> { ok.set(true); end.countDown(); })
                    .setNegativeButton("Cancel", (x, w) -> end.countDown())
                    .setOnDismissListener(x -> end.countDown()).create();
            if (d.getWindow() != null) d.getWindow().setType(WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY);
            box[0] = d;
            d.show();
        });
        boolean answered = end.await(60, TimeUnit.SECONDS);
        main.post(() -> { if (box[0] != null && box[0].isShowing()) box[0].dismiss(); toNotchNow("{\"state\":\"work\"}"); });
        Thread.sleep(300);
        return answered && ok.get();
    }

    /* The cursor and the notch, drawn by the same files as everywhere else */

    private void glide(float x, float y, String what) throws InterruptedException {
        float d = getResources().getDisplayMetrics().density;
        CountDownLatch there = new CountDownLatch(1);
        arrived = there;
        toCursor("{\"to\":[" + Math.round(x / d) + "," + Math.round(y / d) + "],\"kind\":\"hand\",\"say\":" + JSONObject.quote(cut(what, 60)) + "}");
        there.await(1300, TimeUnit.MILLISECONDS);
        toCursor("{\"press\":true}");
    }

    private void toCursor(String json) { main.post(() -> { if (cursor != null) cursor.evaluateJavascript("window.tell&&tell(" + json + ")", null); }); }

    private void toNotch(String state, JSONObject o) {
        try { toNotchNow(new JSONObject(o.toString()).put("state", state).toString()); } catch (JSONException e) { /* leave the notch as it is */ }
    }

    private void toNotchNow(String json) { main.post(() -> { if (notch != null) notch.evaluateJavascript("window.tell&&tell(" + json + ")", null); }); }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView page(String file, Object bridge) {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.TRANSPARENT);
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setBlockNetworkLoads(true);
        w.setVerticalScrollBarEnabled(false);
        w.addJavascriptInterface(bridge, "Shell");
        w.loadUrl("file:///android_asset/" + file);
        return w;
    }

    private static WindowManager.LayoutParams layer(int w, int h, int flags) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(w, h, WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY, flags | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.LEFT;
        if (Build.VERSION.SDK_INT >= 30) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        else if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        return p;
    }

    private int px(float dp) { return Math.round(dp * getResources().getDisplayMetrics().density); }

    private void show() {
        main.removeCallbacks(closing);
        if (showing) return;
        WindowManager wm = getSystemService(WindowManager.class);
        cursor = page("cursor.html", new CursorShell());
        notch = page("notch.html", new NotchShell());
        wm.addView(cursor, layer(-1, -1, WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE));
        notchAt = layer(px(304), px(60), WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
        notchAt.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        wm.addView(notch, notchAt);
        showing = true;
    }

    private void hide() { main.post(this::hideNow); }

    private void hideNow() {
        if (!showing) return;
        showing = false;
        WindowManager wm = getSystemService(WindowManager.class);
        for (WebView w : new WebView[] {cursor, notch}) {
            try { wm.removeView(w); } catch (RuntimeException e) { /* already gone */ }
            w.destroy();
        }
        cursor = null;
        notch = null;
    }

    private class CursorShell {
        @JavascriptInterface public String look() { return look; }
        @JavascriptInterface public void there() { CountDownLatch c = arrived; if (c != null) c.countDown(); }
    }

    private class NotchShell {
        /** Height of the status bar, so the words sit below the camera. */
        @JavascriptInterface
        public int top() {
            int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
            return Math.round((id > 0 ? getResources().getDimensionPixelSize(id) : px(24)) / getResources().getDisplayMetrics().density);
        }
        @JavascriptInterface public void stop() { Control.this.stop(); }
        @JavascriptInterface public void back() { main.post(() -> startActivity(new Intent(Control.this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT))); }
        @JavascriptInterface
        public void size(int height) {
            main.post(() -> {
                if (!showing || notch == null) return;
                notchAt.height = px(Math.max(24, Math.min(420, height)));
                getSystemService(WindowManager.class).updateViewLayout(notch, notchAt);
            });
        }
    }

    private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
}
