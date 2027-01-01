package dev.kikios.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.file.Files;
import java.security.DigestInputStream;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import com.sun.jna.NativeLibrary;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

/**
 * Listens for "Hey" and the assistant's name, also while the screen is off. The listening happens on this phone: no sound is stored
 * or sent anywhere. Android shows a notice the whole time, and pressing Turn off there ends it.
 */
public class Wake extends Service {
    private static final String LISTENING = "listening";
    private static final String CALLING = "calling";
    private static final String OFF = "dev.kikios.app.WAKE_OFF";
    /** The words it can hear. Fetched once, only when the wake word is switched on, so the app itself stays small. */
    private static final String MODEL = "https://alphacephei.com/vosk/models/vosk-model-small-en-in-0.4.zip";
    private static final String MODEL_MD5 = "62fd085f33c8c5fc01a235030e2a1fe3";
    private static final long MODEL_SIZE = 37573330;
    private static final int RATE = 16000;
    private static final int FRAME = 1600; // a tenth of a second
    private static volatile Wake me;
    private volatile boolean running;
    private volatile long quietUntil; // the microphone is free for talking until this time
    private volatile String name = "";
    private static volatile java.util.List<String> orders; // what Play mode listens for, or null
    private static volatile java.util.Set<String> quick = new java.util.HashSet<>(); // orders that no longer order begins with
    private Thread worker;

    /** Null turns it off. The name is checked here as well as on the page. */
    static void set(Context c, String word) {
        SharedPreferences p = c.getSharedPreferences("wake", MODE_PRIVATE);
        if (word == null) {
            p.edit().remove("name").apply();
            if (orders == null) c.stopService(new Intent(c, Wake.class));
            return;
        }
        if (!word.matches("[\\p{L}\\p{N} ]{2,24}")) throw new IllegalArgumentException("Use letters and numbers only.");
        p.edit().putString("name", word).apply();
        c.startForegroundService(new Intent(c, Wake.class));
    }

    /** Play mode: listens for a fixed list of short orders, all on this phone. Null ends it and goes back to the name alone. */
    static void play(Context c, java.util.List<String> phrases, java.util.List<String> soon) {
        boolean was = orders != null;
        quick = soon == null ? new java.util.HashSet<>() : new java.util.HashSet<>(soon);
        orders = phrases == null || phrases.isEmpty() ? null : phrases;
        if (orders != null) c.startForegroundService(new Intent(c, Wake.class));
        else if (was && c.getSharedPreferences("wake", MODE_PRIVATE).getString("name", null) == null) c.stopService(new Intent(c, Wake.class));
        else if (was && me != null) c.startForegroundService(new Intent(c, Wake.class)); // the notification changes back
    }

    /** Hands the microphone over while the person is talking to the assistant. */
    static void rest(long ms) {
        Wake w = me;
        if (w != null) w.quietUntil = System.currentTimeMillis() + ms;
    }

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String saved = getSharedPreferences("wake", MODE_PRIVATE).getString("name", null);
        if (i != null && OFF.equals(i.getAction()) && orders != null) {
            orders = null;
            MainActivity.tell("play-off", "");
            if (saved == null) { stopSelf(); return START_NOT_STICKY; }
        } else if (i != null && OFF.equals(i.getAction())) {
            set(this, null);
            MainActivity.tell("wake-off", "");
            stopSelf();
            return START_NOT_STICKY;
        }
        if ((saved == null && orders == null) || checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { stopSelf(); return START_NOT_STICKY; }
        channels(this);
        PendingIntent off = PendingIntent.getService(this, 2, new Intent(this, Wake.class).setAction(OFF), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, LISTENING).setSmallIcon(R.drawable.ic_wake).setContentTitle(orders != null ? "Playing. Listening for your orders" : "Listening for \"Hey " + saved + "\"").setContentText("Nothing you say is stored or sent.").setContentIntent(open(this, false)).setOngoing(true)
                .addAction(new Notification.Action.Builder(null, "Turn off", off).build()).build();
        try {
            if (Build.VERSION.SDK_INT >= 30) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
            else startForeground(1, n);
        } catch (RuntimeException e) { // Android does not let a microphone service start from the background
            stopSelf();
            return START_NOT_STICKY;
        }
        me = this;
        name = saved == null ? "" : saved.toLowerCase(Locale.ROOT);
        if (worker == null) {
            running = true;
            worker = new Thread(this::listen, "wake");
            worker.start();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (me == this) me = null;
        if (orders != null) { orders = null; MainActivity.tell("play-off", ""); }
        super.onDestroy();
    }

    private void listen() {
        PowerManager.WakeLock awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "kiki:wake");
        awake.acquire();
        try (Model model = new Model(model().getPath())) {
            while (running) {
                while (running && System.currentTimeMillis() < quietUntil) Thread.sleep(200);
                if (running && orders != null) { playing(model); continue; }
                String who = name;
                if (who.isEmpty()) { Thread.sleep(200); continue; }
                String spoken = running ? spelling(model, who) : who;
                String strange = running ? unknownWord(model, spoken) : null;
                if (strange != null) {
                    set(this, null);
                    MainActivity.tell("wake-off", "This phone cannot recognise the name \"" + strange + "\" by ear. Choose an everyday word as the name in Settings, such as Friday, then switch the wake word on again.");
                    return;
                }
                if (running) hear(model, who, spoken);
            }
        } catch (IOException e) {
            stopped(e.getMessage() != null && e.getMessage().startsWith("The ") ? e.getMessage() : "The words it listens with could not be downloaded. Check your internet, then switch the wake word on again.");
        } catch (RuntimeException | JSONException | GeneralSecurityException | UnsatisfiedLinkError e) {
            Log.w("kiki", "wake", e);
            stopped("The wake word stopped working on this phone.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            awake.release();
            stopSelf();
        }
    }

    /** Never goes quiet without saying so. */
    private void stopped(String why) {
        if (orders != null) { orders = null; MainActivity.tell("play-off", why); }
        set(this, null);
        MainActivity.tell("wake-off", why);
    }

    /** The recogniser only knows the words in its own dictionary. Returns the first one it does not know, or null. */
    private static String unknownWord(Model model, String who) {
        for (String w : who.trim().split("\\s+")) if (NativeLibrary.getInstance("vosk").getFunction("vosk_model_find_word").invokeInt(new Object[] {model.getPointer(), w}) < 0) return w;
        return null;
    }

    /** "Kiki" may not be in the dictionary. Everyday words that sound the same are listened for instead. */
    private static String spelling(Model model, String who) {
        if (!who.trim().equalsIgnoreCase("kiki") || unknownWord(model, who) == null) return who;
        for (String s : new String[] {"kicky", "key key"}) if (unknownWord(model, s) == null) return s;
        return who;
    }

    /** Runs until the name is heard, the name changes, or the microphone is needed for something else. */
    @SuppressLint("MissingPermission")
    private void hear(Model model, String who, String spoken) throws IOException, JSONException, InterruptedException {
        JSONArray phrases = new JSONArray().put("hey " + spoken).put("okay " + spoken).put("hello " + spoken).put("[unk]");
        int size = Math.max(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), FRAME * 8);
        AudioRecord mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
        if (mic.getState() != AudioRecord.STATE_INITIALIZED) { mic.release(); Thread.sleep(3000); return; }
        boolean heard = false;
        try (Recognizer ear = new Recognizer(model, RATE, phrases.toString())) {
            mic.startRecording();
            Log.i("kiki", "listening");
            short[][] past = new short[4][FRAME]; // the moments before a sound, so its first letters are not lost
            int at = 0;
            int loud = 0;
            double floor = 200;
            while (running && !heard && who.equals(name) && orders == null && System.currentTimeMillis() >= quietUntil) {
                short[] now = past[at++ % past.length];
                int n = mic.read(now, 0, FRAME);
                if (n < 0) { Thread.sleep(3000); return; } // another app has the microphone
                double sum = 0;
                for (int k = 0; k < n; k++) sum += (double) now[k] * now[k];
                double level = Math.sqrt(sum / Math.max(1, n));
                floor = Math.min(4000, level < floor ? floor * 0.9 + level * 0.1 : floor * 1.003);
                boolean sound = level > Math.max(140, floor * 1.7);
                if (!sound && loud == 0) continue; // silence costs almost no battery
                if (sound && loud == 0) for (int k = 1; k < past.length; k++) ear.acceptWaveForm(past[(at - 1 + k) % past.length], FRAME);
                loud = sound ? 12 : loud - 1;
                boolean end = ear.acceptWaveForm(now, n) || loud == 0;
                if (end) {
                    heard = new JSONObject(loud == 0 ? ear.getFinalResult() : ear.getResult()).optString("text").matches(".*\\b(hey|okay|hello) " + java.util.regex.Pattern.quote(spoken) + "\\b.*");
                }
            }
        } finally {
            try { mic.stop(); } catch (IllegalStateException e) { /* it had not started */ }
            mic.release();
        }
        if (heard) called();
    }

    /** Hears orders in the middle of a sentence, a tenth of a second at a time, and passes each one on the moment it is certain. */
    @SuppressLint("MissingPermission")
    private void playing(Model model) throws IOException, JSONException, InterruptedException {
        java.util.List<String> mine = orders;
        if (mine == null) return;
        JSONArray known = new JSONArray();
        java.util.Set<String> all = new java.util.HashSet<>();
        StringBuilder strange = new StringBuilder();
        for (String s : mine) {
            if (unknownWord(model, s) == null) { known.put(s); all.add(s); } else strange.append(strange.length() == 0 ? "" : ", ").append(s);
        }
        String who = name;
        String spoken = who.isEmpty() ? "" : spelling(model, who);
        if (!spoken.isEmpty() && unknownWord(model, spoken) == null) known.put("hey " + spoken); else spoken = "";
        known.put("[unk]");
        if (strange.length() > 0) MainActivity.tell("play-deaf", strange.toString());
        int size = Math.max(AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), FRAME * 8);
        AudioRecord mic = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size);
        if (mic.getState() != AudioRecord.STATE_INITIALIZED) { mic.release(); Thread.sleep(1000); return; }
        boolean named = false;
        try (Recognizer ear = new Recognizer(model, RATE, known.toString())) {
            mic.startRecording();
            MainActivity.tell("play-ready", "");
            short[] now = new short[FRAME];
            String before = "";
            while (running && !named && orders == mine && System.currentTimeMillis() >= quietUntil) {
                int n = mic.read(now, 0, FRAME);
                if (n < 0) { Thread.sleep(1000); return; } // another app has the microphone
                boolean end = ear.acceptWaveForm(now, n);
                String text = new JSONObject(end ? ear.getResult() : ear.getPartialResult()).optString(end ? "text" : "partial").trim();
                if (end) before = "";
                if (!spoken.isEmpty() && text.equals("hey " + spoken)) { named = true; break; }
                // Heard the same way twice in a row, so it is not a guess that is still changing.
                if (all.contains(text) && (end || (quick.contains(text) && text.equals(before)))) {
                    MainActivity.tell("heard", text);
                    if (!end) ear.reset();
                    before = "";
                } else if (!end) before = text;
            }
        } finally {
            try { mic.stop(); } catch (IllegalStateException e) { /* it had not started */ }
            mic.release();
        }
        if (named) called();
    }

    private void called() {
        quietUntil = System.currentTimeMillis() + 12000;
        screenOn();
        boolean locked = getSystemService(KeyguardManager.class).isDeviceLocked();
        if (MainActivity.alive()) MainActivity.tell("wake", locked ? "locked" : MainActivity.showing() ? "here" : "away");
        else getSystemService(NotificationManager.class).notify(2, new Notification.Builder(this, CALLING).setSmallIcon(R.drawable.ic_wake).setContentTitle("I'm here").setContentText("Tap to talk.").setAutoCancel(true).setCategory(Notification.CATEGORY_CALL).setContentIntent(open(this, true)).setFullScreenIntent(open(this, true), true).build());
    }

    @SuppressWarnings("deprecation")
    private void screenOn() {
        try { getSystemService(PowerManager.class).newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "kiki:screen").acquire(8000); } catch (RuntimeException e) { /* the answer is still spoken */ }
    }

    private static PendingIntent open(Context c, boolean talk) {
        Intent i = new Intent(c, MainActivity.class).setAction(talk ? Intent.ACTION_ASSIST : Intent.ACTION_MAIN).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, talk ? 1 : 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void channels(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel(LISTENING, "Listening for its name", NotificationManager.IMPORTANCE_LOW));
        m.createNotificationChannel(new NotificationChannel(CALLING, "Answering you", NotificationManager.IMPORTANCE_HIGH));
    }

    /** The recogniser reads its files from disk. The download is checked in full before anything in it is used. */
    private File model() throws IOException, GeneralSecurityException {
        File home = getNoBackupFilesDir();
        File to = new File(home, "ear-" + MODEL_MD5);
        if (to.isDirectory()) return to;
        File[] old = home.listFiles((d, n) -> n.startsWith("ear"));
        if (old != null) for (File f : old) remove(f);
        File zip = new File(home, "ear.zip");
        File fresh = new File(home, "ear.new");
        try {
            download(zip);
            unzip(zip, fresh);
            if (!fresh.renameTo(to)) throw new IOException("The words it listens with could not be saved. Free some space, then try again.");
        } finally {
            remove(zip);
            remove(fresh);
        }
        return to;
    }

    private void download(File to) throws IOException, GeneralSecurityException {
        HttpURLConnection c = (HttpURLConnection) new URL(MODEL).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        MessageDigest sum = MessageDigest.getInstance("MD5");
        long got = 0;
        try (InputStream i = new DigestInputStream(c.getInputStream(), sum); OutputStream o = new FileOutputStream(to)) {
            byte[] b = new byte[65536];
            for (int n; (n = i.read(b)) > 0; ) {
                if (!running) throw new IOException("The download was stopped.");
                got += n;
                if (got > MODEL_SIZE) throw new IOException("The download was not the expected file, so it was not used.");
                o.write(b, 0, n);
            }
        } finally {
            c.disconnect();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : sum.digest()) hex.append(String.format(Locale.ROOT, "%02x", b));
        if (got != MODEL_SIZE || !MODEL_MD5.contentEquals(hex)) throw new IOException("The download was not the expected file, so it was not used.");
    }

    /** Leaves out the folder the files sit in, and refuses any name that points outside it. */
    private static void unzip(File zip, File to) throws IOException {
        String home = to.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(Files.newInputStream(zip.toPath()))) {
            byte[] b = new byte[65536];
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                String name = e.getName().substring(e.getName().indexOf('/') + 1);
                if (e.isDirectory() || name.isEmpty()) continue;
                File f = new File(to, name);
                if (!f.getCanonicalPath().startsWith(home)) throw new IOException("The download was not the expected file, so it was not used.");
                File dir = f.getParentFile();
                if (dir == null || !dir.isDirectory() && !dir.mkdirs()) throw new IOException("The words it listens with could not be saved. Free some space, then try again.");
                try (OutputStream o = new FileOutputStream(f)) { for (int n; (n = z.read(b)) > 0; ) o.write(b, 0, n); }
            }
        }
    }

    private static void remove(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) remove(x);
        f.delete();
    }

    /** After a restart Android will not let an app open the microphone by itself, so it asks for one tap. */
    public static class Boot extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            String who = c.getSharedPreferences("wake", MODE_PRIVATE).getString("name", null);
            if (who == null || !(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction()) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction()))) return;
            channels(c);
            c.getSystemService(NotificationManager.class).notify(3, new Notification.Builder(c, CALLING).setSmallIcon(R.drawable.ic_wake).setContentTitle("Tap to listen for \"Hey " + who + "\" again").setContentText("Android turns the microphone off after a restart.").setAutoCancel(true).setContentIntent(open(c, false)).build());
        }
    }
}
