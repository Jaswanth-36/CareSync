import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { isScheduledOn, localISO } from './dates';
import { ALARM } from './alarmEngine';

const isNative = Capacitor.isNativePlatform();
const DAYS_AHEAD = 7;
const MAX_ALARMS = 400;

   export async function initAlarms() {
     if (!isNative) return;
     const perm = await LocalNotifications.requestPermissions();
     if (perm.display !== 'granted') return;
     await LocalNotifications.deleteChannel({ id: 'medicine-alarm' }).catch(() => {});
     await LocalNotifications.createChannel({
       id: 'medicine-alarm-v2',
       name: 'Medicine Alarm',
       importance: 5,
       sound: 'alarm.mp3',
       vibration: true,
     });
   }
// Re-plans every upcoming dose on the phone. Runs whenever medicines change.
// Each dose gets the same 3 rings as the in-app alarm: at the dose time, +5 min and +10 min.
export async function syncNativeAlarms(medicines, doneToday = {}) {
  if (!isNative) return;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
    }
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
          const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0);
          at.setTime(at.getTime() + ring * ALARM.SNOOZE_MS);
          if (at <= now) continue;
          list.push({
            title: ring === 0 ? 'Time for your medicine' : `Reminder ${ring + 1} of ${ALARM.MAX_RINGS}`,
            body: `${med.name} - ${med.dosage}`,
            channelId: 'medicine-alarm-v2',
            schedule: { at, allowWhileIdle: true },
            extra: { medId: med._id },
            at,
          });
        }
      }
    }
    list.sort((a, b) => a.at - b.at);
    const notifications = list.slice(0, MAX_ALARMS).map(({ at, ...n }, i) => ({ ...n, id: i + 1 }));
    if (notifications.length) await LocalNotifications.schedule({ notifications });
  } catch (e) {
    console.error('Native alarm sync failed', e);
  }
}