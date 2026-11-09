package com.caresync.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import java.util.ArrayList;

public class AlarmService extends Service {

    public static final String ACTION_RING = "com.caresync.app.RING";
    public static final String ACTION_TAKEN = "com.caresync.app.TAKEN";
    public static final String ACTION_SNOOZE = "com.caresync.app.SNOOZE";
    public static final String ACTION_SKIP = "com.caresync.app.SKIP";
    public static final String BROADCAST_STATE = "com.caresync.app.ALARM_STATE";

    private static final String CHANNEL_ID = "caresync_native_alarm";
    private static final int NOTIF_ID = 4242;
    private static final long RING_MS = 60 * 1000; // one ring lasts one minute, like the in-app alarm

    // What the alarm screen shows
    public static volatile boolean ringing = false;
    public static volatile boolean canSnooze = false;
    public static volatile String currentStep = "";
    public static volatile String currentName = "";
    public static volatile String currentSub = "";

    static class Dose {
        String medId = "";
        String name = "";
        String dosage = "";
        String doseKey = "";
        int ring = 1;
        int rings = 3;
    }

    private final ArrayList<Dose> doses = new ArrayList<>();
    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;

    private final Runnable timeout = new Runnable() {
        @Override
        public void run() {
            // Nobody answered the last ring: record "No response", same as the in-app alarm.
            for (Dose d : doses) {
                if (d.ring >= d.rings) AlarmScheduler.addResponse(AlarmService.this, d.medId, "Missed", true);
            }
            stopAlarm();
        }
    };

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopAlarm();
            return START_NOT_STICKY;
        }
        String action = intent.getAction();

        if (ACTION_TAKEN.equals(action) || ACTION_SKIP.equals(action) || ACTION_SNOOZE.equals(action)) {
            handleResponse(action);
            return START_NOT_STICKY;
        }

        // A new ring
        Dose d = new Dose();
        String medId = intent.getStringExtra("medId");
        d.medId = medId == null ? "" : medId;
        String name = intent.getStringExtra("name");
        d.name = name == null ? "Medicine" : name;
        String dosage = intent.getStringExtra("dosage");
        d.dosage = dosage == null ? "" : dosage;
        String key = intent.getStringExtra("doseKey");
        d.doseKey = key == null ? "" : key;
        d.ring = intent.getIntExtra("ring", 1);
        d.rings = intent.getIntExtra("rings", 3);

        // Same medicine again: replace it. Different medicine at the same time: ring them together.
        for (int i = 0; i < doses.size(); i++) {
            if (doses.get(i).medId.equals(d.medId)) {
                doses.remove(i);
                break;
            }
        }
        doses.add(d);

        updateState();
        createChannel();
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, n);
        }

        startSound();
        handler.removeCallbacks(timeout);
        handler.postDelayed(timeout, RING_MS);
        sendBroadcast(new Intent(BROADCAST_STATE).setPackage(getPackageName()));
        return START_NOT_STICKY;
    }

    private void handleResponse(String action) {
        for (Dose d : doses) {
            if (ACTION_TAKEN.equals(action)) {
                AlarmScheduler.addResponse(this, d.medId, "Taken", false);
                AlarmScheduler.cancelDose(this, d.doseKey);
            } else if (ACTION_SKIP.equals(action)) {
                AlarmScheduler.addResponse(this, d.medId, "Missed", false);
                AlarmScheduler.cancelDose(this, d.doseKey);
            }
            // Snooze: nothing to do, the next ring is already planned 5 minutes later.
        }
        stopAlarm();
    }

    private void updateState() {
        StringBuilder names = new StringBuilder();
        boolean snooze = false;
        for (Dose d : doses) {
            if (names.length() > 0) names.append(", ");
            names.append(d.name);
            if (d.ring < d.rings) snooze = true;
        }
        Dose first = doses.get(0);
        currentName = names.toString();
        currentSub = doses.size() == 1 ? first.dosage : doses.size() + " medicines";
        currentStep = first.ring >= first.rings ? "Last reminder" : "Reminder " + first.ring + " of " + first.rings;
        canSnooze = snooze;
        ringing = true;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Medicine alarm", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself, on loop
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }

    private PendingIntent servicePi(String action, int code) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, AlarmActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        String body = currentSub.isEmpty() ? currentName : currentName + " - " + currentSub;

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Time for your medicine")
                .setContentText(body)
                .setSubText(currentStep)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(openPi)
                .setFullScreenIntent(openPi, true)
                .addAction(0, "Taken", servicePi(ACTION_TAKEN, 2));
        if (canSnooze) b.addAction(0, "Snooze 5 min", servicePi(ACTION_SNOOZE, 3));
        b.addAction(0, "Skip", servicePi(ACTION_SKIP, 4));
        return b.build();
    }

    private void startSound() {
        if (player == null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            player = MediaPlayer.create(this, R.raw.alarm, attrs, AudioManager.AUDIO_SESSION_ID_GENERATE);
            if (player != null) {
                player.setLooping(true);
                player.start();
            }
        }
        if (vibrator == null) {
            vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (vibrator != null) {
                long[] pattern = {0, 800, 600};
                if (Build.VERSION.SDK_INT >= 26) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        }
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "caresync:alarm");
                wakeLock.acquire(RING_MS + 10000);
            }
        }
    }

    private void stopAlarm() {
        handler.removeCallbacks(timeout);
        releaseResources();
        doses.clear();
        ringing = false;
        canSnooze = false;
        sendBroadcast(new Intent(BROADCAST_STATE).setPackage(getPackageName()));
        if (Build.VERSION.SDK_INT >= 24) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void releaseResources() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception e) {
                // ignore
            }
            player.release();
            player = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
        if (wakeLock != null) {
            if (wakeLock.isHeld()) wakeLock.release();
            wakeLock = null;
        }
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(timeout);
        releaseResources();
        ringing = false;
        super.onDestroy();
    }
}