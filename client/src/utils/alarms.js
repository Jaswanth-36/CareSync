import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isScheduledOn, localISO } from './dates';
import { ALARM } from './alarmEngine';

const isNative = Capacitor.isNativePlatform();
const NativeAlarm = registerPlugin('NativeAlarm'); // written in Java: android/app/src/main/java/com/caresync/app

const DAYS_AHEAD = 7;
const MAX_ALARMS = 300;

// Android app: ask for notification permission (needed for the alarm screen on Android 13+).
export async function initAlarms() {
  if (!isNative) return;
  try {
    await LocalNotifications.requestPermissions();
    // Remove notifications planned by older versions of the app, so nothing rings twice.
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
    }
  } catch (e) {
    console.error('Alarm setup failed', e);
  }
}

// Re-plans every upcoming dose as a real phone alarm. Runs whenever medicines change.
// Each dose gets the same 3 rings as the in-app alarm: at the dose time, +5 min and +10 min.
// Taking or skipping a dose changes `doneToday`, which re-plans and removes that dose's remaining rings.
export async function syncNativeAlarms(medicines, doneToday = {}) {
  if (!isNative) return;
  try {
    const now = new Date();
    const list = [];
    for (let d = 0; d < DAYS_AHEAD; d += 1) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
      const iso = localISO(day);
      for (const med of medicines) {
        if (!isScheduledOn(med, iso)) continue;
        if (d === 0 && doneToday[med._id]) continue;
        const [h, m] = String(med.time).split(':').map(Number);
        for (let ring = 0; ring < ALARM.MAX_RINGS; ring += 1) {
          const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0).getTime() + ring * ALARM.SNOOZE_MS;
          if (at <= now.getTime()) continue;
          list.push({
            at,
            medId: String(med._id),
            name: med.name,
            dosage: med.dosage || '',
            ring: ring + 1,
            rings: ALARM.MAX_RINGS,
            doseKey: `${med._id}|${iso}`,
          });
        }
      }
    }
    list.sort((a, b) => a.at - b.at);
    const alarms = list.slice(0, MAX_ALARMS).map((a, i) => ({ ...a, id: i + 1 }));
    await NativeAlarm.setAlarms({ alarms });
  } catch (e) {
    console.error('Native alarm sync failed', e);
  }
}

// Answers (Taken / Skip / No response) given on the phone's alarm screen while the app was closed.
export async function takeNativeResponses() {
  if (!isNative) return [];
  try {
    const res = await NativeAlarm.getResponses();
    return res?.responses || [];
  } catch (e) {
    return [];
  }
}