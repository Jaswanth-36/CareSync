package com.caresync.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class AlarmScheduler {

    static final String PREFS = "caresync_alarms";
    static final String KEY_ALARMS = "alarms";
    static final String KEY_RESPONSES = "responses";

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONArray readAlarms(Context c) {
        try {
            return new JSONArray(prefs(c).getString(KEY_ALARMS, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static PendingIntent buildPending(Context c, int id, JSONObject a) {
        Intent i = new Intent(c, AlarmReceiver.class);
        if (a != null) {
            i.putExtra("medId", a.optString("medId"));
            i.putExtra("name", a.optString("name"));
            i.putExtra("dosage", a.optString("dosage"));
            i.putExtra("ring", a.optInt("ring", 1));
            i.putExtra("rings", a.optInt("rings", 3));
            i.putExtra("doseKey", a.optString("doseKey"));
        }
        return PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // Cancels everything planned before, saves the new list and plans it.
    static void saveAndSchedule(Context c, JSONArray arr) {
        cancelAll(c);
        prefs(c).edit().putString(KEY_ALARMS, arr.toString()).apply();
        scheduleStored(c);
    }

    // Plans every saved alarm that is still in the future (also used after the phone restarts).
    static void scheduleStored(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            JSONArray arr = readAlarms(c);
            long now = System.currentTimeMillis();

            PendingIntent showPi = null;
            Intent launch = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (launch != null) {
                showPi = PendingIntent.getActivity(c, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            }

            for (int i = 0; i < arr.length(); i++) {
                JSONObject a = arr.optJSONObject(i);
                if (a == null) continue;
                long at = a.optLong("at");
                int id = a.optInt("id");
                if (at <= now) continue;
                // setAlarmClock fires on time even in battery saver / Doze, and needs no special permission.
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi), buildPending(c, id, a));
            }
        } catch (Exception e) {
            // ignore: alarms will be planned again the next time the app opens
        }
    }

    static void cancelAll(Context c) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            JSONArray arr = readAlarms(c);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject a = arr.optJSONObject(i);
                if (a == null) continue;
                am.cancel(buildPending(c, a.optInt("id"), null));
            }
        } catch (Exception e) {
            // ignore
        }
        prefs(c).edit().remove(KEY_ALARMS).apply();
    }

    // The dose was taken or skipped: cancel its remaining rings.
    static void cancelDose(Context c, String doseKey) {
        if (doseKey == null || doseKey.isEmpty()) return;
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            JSONArray arr = readAlarms(c);
            JSONArray keep = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject a = arr.optJSONObject(i);
                if (a == null) continue;
                if (doseKey.equals(a.optString("doseKey"))) {
                    am.cancel(buildPending(c, a.optInt("id"), null));
                } else {
                    keep.put(a);
                }
            }
            prefs(c).edit().putString(KEY_ALARMS, keep.toString()).apply();
        } catch (Exception e) {
            // ignore
        }
    }

    // Saves an answer given on the native alarm screen; the React app collects it when it opens.
    static synchronized void addResponse(Context c, String medId, String action, boolean auto) {
        try {
            JSONArray arr = new JSONArray(prefs(c).getString(KEY_RESPONSES, "[]"));
            JSONObject r = new JSONObject();
            r.put("medId", medId);
            r.put("action", action);
            r.put("auto", auto);
            r.put("at", System.currentTimeMillis());
            arr.put(r);
            prefs(c).edit().putString(KEY_RESPONSES, arr.toString()).apply();
        } catch (Exception e) {
            // ignore
        }
    }

    static synchronized String takeResponses(Context c) {
        String s = prefs(c).getString(KEY_RESPONSES, "[]");
        prefs(c).edit().remove(KEY_RESPONSES).apply();
        return s;
    }
}