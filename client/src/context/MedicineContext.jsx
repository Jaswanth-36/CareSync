import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import api, { errMsg, isUnreachable } from '../api/client';
import { useAuth } from './AuthContext';
import { useUI } from './UIContext';
import useAlarmSound from '../hooks/useAlarmSound';
import { ALARM, createAlarmEngine } from '../utils/alarmEngine';
import { hhmm, isScheduledOn, localISO, readJSON } from '../utils/dates';
import { syncNativeAlarms, takeNativeResponses } from '../utils/alarms';

const MedicineContext = createContext(null);
export const useMedicines = () => useContext(MedicineContext);

const EMPTY_STATS = { adherence: 100, streak: 0, taken30: 0, missed30: 0, week: [], today: {}, todayAuto: {} };

// Cached stats from an earlier day must not claim that today's doses are already done.
const loadStats = (uid) => {
  const c = readJSON(`cs_stats_${uid}`, null);
  if (!c) return EMPTY_STATS;
  return c._day === localISO() ? c : { ...c, today: {}, todayAuto: {}, _day: localISO() };
};

// Keep the numbers on screen believable while offline; the server's exact figures replace them on the next sync.
const bumpStats = (st, medId, action, auto) => {
  const today = localISO();
  const prev = st.today?.[medId]; // what was recorded for this dose before (e.g. an automatic "No response")
  let taken = st.taken30 || 0;
  let missed = st.missed30 || 0;
  const week = (st.week || []).map((d) => ({ ...d }));
  const day = week.find((d) => d.date === today);
  const adjust = (kind, n) => {
    if (kind === 'Taken') { taken = Math.max(0, taken + n); if (day) day.taken = Math.max(0, day.taken + n); }
    if (kind === 'Missed') { missed = Math.max(0, missed + n); if (day) day.missed = Math.max(0, day.missed + n); }
  };
  if (prev) adjust(prev, -1);
  adjust(action, 1);
  const total = taken + missed;
  return {
    ...st,
    taken30: taken,
    missed30: missed,
    week,
    adherence: total ? Math.round((taken / total) * 100) : 100,
    today: { ...st.today, [medId]: action },
    todayAuto: { ...(st.todayAuto || {}), [medId]: action === 'Missed' && auto },
  };
};

export function MedicineProvider({ children }) {
  const { user } = useAuth();
  const { soundEnabled, toast } = useUI();
  const uid = user?._id;

  const [medicines, setMedicines] = useState(() => readJSON(`cs_meds_${uid}`, []));
  const [stats, setStats] = useState(() => loadStats(uid));
  const [loading, setLoading] = useState(true);
  const [alarm, setAlarm] = useState({ active: null, waiting: 0 });

  const medsRef = useRef(medicines);
  const statsRef = useRef(stats);
  const firedRef = useRef(new Set());
  const dayRef = useRef(localISO());
  const engineRef = useRef(null);
  const lastRefresh = useRef(0);
  const sound = useAlarmSound(soundEnabled);

  useEffect(() => {
    medsRef.current = medicines;
    if (uid) localStorage.setItem(`cs_meds_${uid}`, JSON.stringify(medicines));
  }, [medicines, uid]);

  useEffect(() => {
    statsRef.current = stats;
    if (uid) localStorage.setItem(`cs_stats_${uid}`, JSON.stringify(stats));
  }, [stats, uid]);

  // Keep the phone's own alarms in step with the medicine list (Android app only; does nothing on the web)
  useEffect(() => {
    syncNativeAlarms(uid ? medicines : [], stats.today);
  }, [medicines, stats.today, uid]);

  /* ---------- offline outbox ----------
   * Everything done without a connection (dose taken / skipped, medicine added / removed / refilled) is applied
   * on screen straight away and saved here, then replayed in order when the connection returns. Entries:
   *   { type: 'dose', medicineId, action, timestamp, auto }   (older saved entries have no type = dose)
   *   { type: 'add', tempId, body }      { type: 'remove', medicineId }      { type: 'refill', medicineId, amount }
   * A medicine added offline gets a temporary id ("tmp_...") that is swapped for the real one when it syncs. */
  const queueKey = `cs_pending_${uid}`;
  const [pendingCount, setPendingCount] = useState(() => readJSON(`cs_pending_${uid}`, []).length);
  const flushing = useRef(false);

  const readQueue = useCallback(() => readJSON(queueKey, []), [queueKey]);
  const writeQueue = useCallback(
    (q) => {
      try { localStorage.setItem(queueKey, JSON.stringify(q)); } catch { /* storage full */ }
      setPendingCount(q.length);
    },
    [queueKey]
  );
  const enqueue = useCallback((entry) => writeQueue([...readQueue(), entry]), [readQueue, writeQueue]);

  const refresh = useCallback(async () => {
    if (!uid) return;
    try {
      const [m, s] = await Promise.all([
        api.get('/medicines'),
        api.get('/medicines/stats', { params: { tz: new Date().getTimezoneOffset() } }),
      ]);
      // A saved copy, or changes still waiting to sync, must never overwrite what is on screen.
      if (m.cached || s.cached || readQueue().length) return;
      lastRefresh.current = Date.now();
      setMedicines(m.data);
      setStats({ ...s.data, _day: localISO() });
    } catch {
      /* offline - keep what we have on the device */
    } finally {
      setLoading(false);
    }
  }, [uid, readQueue]);

  const flushQueue = useCallback(async () => {
    if (flushing.current || !navigator.onLine) return;
    const queue = readQueue();
    if (!queue.length) return;
    flushing.current = true;
    const idMap = {}; // temporary id -> real id
    const real = (id) => idMap[id] || id;
    let remaining = [];
    try {
      for (let i = 0; i < queue.length; i += 1) {
        const q = queue[i];
        try {
          if (q.type === 'add') {
            const { data } = await api.post('/medicines', { ...q.body, clientId: q.tempId });
            idMap[q.tempId] = data._id;
          } else if (q.type === 'remove') {
            if (!String(real(q.medicineId)).startsWith('tmp_')) await api.delete(`/medicines/${real(q.medicineId)}`);
          } else if (q.type === 'refill') {
            await api.patch(`/medicines/${real(q.medicineId)}/refill`, { amount: q.amount });
          } else {
            await api.post(`/medicines/${real(q.medicineId)}/dose`, { action: q.action, timestamp: q.timestamp, auto: !!q.auto });
          }
        } catch (e) {
          if (isUnreachable(e)) {
            remaining = queue.slice(i); // still offline - keep this one and everything after it
            break;
          }
          // 4xx (e.g. the medicine was deleted elsewhere): drop just this item
        }
      }
      // Anything still waiting must point at the real ids of medicines that did sync.
      remaining = remaining.map((q) => (q.medicineId && idMap[q.medicineId] ? { ...q, medicineId: idMap[q.medicineId] } : q));
      writeQueue(remaining);
    } finally {
      flushing.current = false;
    }
    refresh();
  }, [readQueue, writeQueue, refresh]);

  useEffect(() => {
    if (!uid) return undefined;
    setMedicines(readJSON(`cs_meds_${uid}`, []));
    setStats(loadStats(uid));
    flushQueue().then(refresh);
    window.addEventListener('online', flushQueue);
    const retry = setInterval(() => { if (readQueue().length) flushQueue(); }, 30000);
    return () => {
      window.removeEventListener('online', flushQueue);
      clearInterval(retry);
    };
  }, [uid, flushQueue, refresh, readQueue]);

  /* ---------- keep the service worker in sync (background reminders) ---------- */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const payload = (uid ? medicines : []).map(({ _id, name, dosage, time, startDate, endDate, interval }) => ({
      _id, name, dosage, time, startDate, endDate, interval,
    }));
    navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage({ type: 'SET_MEDICINES', medicines: payload })).catch(() => {});
  }, [medicines, uid]);

  /* ---------- dose actions ---------- */
  // opts.auto = the alarm rang repeatedly and nobody answered ("No response").
  const logDose = useCallback(
    async (med, action, opts = {}) => {
      const auto = !!opts.auto;
      if (action !== 'Snoozed') engineRef.current?.cancel(med._id); // stop any pending alarm for this dose
      if (action === 'Taken') {
        setMedicines((prev) => prev.map((m) => (m._id === med._id ? { ...m, stockCount: Math.max(0, m.stockCount - 1) } : m)));
      }
      if (action !== 'Snoozed') setStats((st) => bumpStats(st, med._id, action, auto));
            const timestamp = opts.at || new Date().toISOString();
      try {
        if (readQueue().length || String(med._id).startsWith('tmp_')) throw Object.assign(new Error('queued'), { queued: true });
        await api.post(`/medicines/${med._id}/dose`, { action, timestamp, auto });
        refresh();
      } catch (e) {
        if (e.queued || isUnreachable(e)) {
          enqueue({ type: 'dose', medicineId: med._id, action, timestamp, auto });
          toast('Saved on this device - it will sync when you are back online');
          if (e.queued && navigator.onLine) flushQueue(); // earlier changes are waiting: send them first, in order
        } else {
          toast(errMsg(e), 'error');
          refresh();
        }
      }
    },
    [enqueue, readQueue, flushQueue, refresh, toast]
  );

  /* ---------- alarm engine ---------- */
  // Callbacks read the latest functions through this ref, so the engine itself is created only once per user.
  const handlers = useRef({});
  handlers.current = { logDose, toast, sound };

  // Android app: pick up answers given on the phone's alarm screen while the app was closed
  useEffect(() => {
    if (!uid) return undefined;
    const collect = async () => {
      const list = await takeNativeResponses();
      list.forEach((r) => {
        const med = medsRef.current.find((m) => m._id === r.medId);
        if (med) handlers.current.logDose(med, r.action, { auto: !!r.auto, at: new Date(r.at).toISOString() });
      });
    };
    collect();
    const onVisible = () => { if (document.visibilityState === 'visible') collect(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [uid]);
  const closeNotification = (medId) => {
    navigator.serviceWorker?.ready
      .then((reg) => reg.getNotifications())
      .then((list) => list.filter((n) => (n.tag || '').includes(medId)).forEach((n) => n.close()))
      .catch(() => {});
  };

  const showNotification = (med) => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const title = 'Time for your medicine';
    const options = { body: `${med.name} - ${med.dosage}`, icon: '/icon-192.png', requireInteraction: true, tag: `ring-${med._id}`, renotify: true };
    navigator.serviceWorker?.ready
      .then((reg) => reg.showNotification(title, { ...options, data: { url: '/' } }))
      .catch(() => {
        try { new Notification(title, options); } catch { /* ignore */ }
      });
  };

  useEffect(() => {
    if (!uid) return undefined;
    const ringKey = `cs_ring_${uid}`;
    const h = () => handlers.current;
    const engine = createAlarmEngine({
      load: () => readJSON(ringKey, {}),
      save: (obj) => localStorage.setItem(ringKey, JSON.stringify(obj)),
      isHandled: (id) => !!statsRef.current.today?.[id],
      on: {
        change: (st) => setAlarm(st),
        ring: ({ med }) => { h().sound.start(); showNotification(med); },
        idle: () => h().sound.stop(),
        resolved: (med, action) => {
          closeNotification(med._id);
          h().logDose(med, action);
          if (action === 'Snoozed') h().toast(`Snoozed ${med.name} for ${ALARM.SNOOZE_MS / 60000} minutes`);
        },
        timeout: (med, attempt, at) => {
          closeNotification(med._id);
          const when = new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
          h().toast(`No response for ${med.name} - will remind you again at ${when}`, 'warn');
        },
        giveUp: (med) => {
          closeNotification(med._id);
          h().logDose(med, 'Missed', { auto: true });
          h().toast(`${med.name} was not confirmed - recorded as "No response"`, 'warn');
        },
        dropped: (med) => closeNotification(med._id),
      },
    });
    engineRef.current = engine;

    // Android app: tapping the phone's alarm notification opens the same ringing screen
    let tapListener;
    if (Capacitor.isNativePlatform()) {
      LocalNotifications.addListener('localNotificationActionPerformed', (e) => {
        const med = medsRef.current.find((m) => m._id === e.notification?.extra?.medId);
        if (med && !statsRef.current.today?.[med._id]) engine.trigger(med, 1);
      }).then((l) => { tapListener = l; });
    }

    const checkSchedule = () => {
      const now = new Date();
      const today = localISO(now);
      const time = hhmm(now);
      for (const med of medsRef.current) {
        if (med.time !== time || !isScheduledOn(med, today)) continue;
        if (statsRef.current.today?.[med._id]) continue; // already handled today
        const key = `${med._id}|${today}|${time}`;
        if (firedRef.current.has(key)) continue;
        firedRef.current.add(key);
        engine.trigger(med, 1); // several doses at the same time simply queue up
      }
    };

    const tick = () => {
      // New day while the app stayed open: yesterday's "done" marks must not carry over.
      if (localISO() !== dayRef.current) {
        dayRef.current = localISO();
        firedRef.current.clear();
        setStats((s) => ({ ...s, today: {}, todayAuto: {}, _day: dayRef.current }));
        refresh();
      }
      engine.tick();
      checkSchedule();
    };
    tick();
    const id = setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      tick();
      if (Date.now() - lastRefresh.current > 60000) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      tapListener?.remove();
      h().sound.stop();
      engineRef.current = null;
    };
  }, [uid, refresh]);

  const resolveAlarm = useCallback((action) => {
    engineRef.current?.respond(action);
  }, []);

  /* ---------- CRUD (works offline) ---------- */
  const addMedicine = async (form) => {
    const clientId = `tmp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const sortAdd = (prev, m) => [...prev, m].sort((a, b) => a.time.localeCompare(b.time));
    try {
      if (readQueue().length) throw Object.assign(new Error('queued'), { queued: true });
      const { data } = await api.post('/medicines', { ...form, clientId });
      setMedicines((prev) => sortAdd(prev, data));
      return data;
    } catch (e) {
      if (!e.queued && !isUnreachable(e)) throw e;
      const med = {
        ...form,
        _id: clientId,
        interval: form.interval === 'Weekly' ? 'Weekly' : 'Daily',
        stockCount: Math.max(0, Number(form.stockCount) || 0),
        lowStockThreshold: 5,
        notes: String(form.notes || '').slice(0, 200),
        pendingSync: true,
      };
      enqueue({ type: 'add', tempId: clientId, body: form });
      setMedicines((prev) => sortAdd(prev, med));
      toast('Saved on this device - the reminder works now and will sync when you are online');
      if (e.queued && navigator.onLine) flushQueue();
      return med;
    }
  };

  const removeMedicine = async (id) => {
    const finish = () => {
      engineRef.current?.cancel(id);
      setMedicines((prev) => prev.filter((m) => m._id !== id));
    };
    // Added offline and never synced: simply forget it (and any doses saved for it).
    if (String(id).startsWith('tmp_')) {
      writeQueue(readQueue().filter((q) => q.tempId !== id && q.medicineId !== id));
      return finish();
    }
    try {
      if (readQueue().length) throw Object.assign(new Error('queued'), { queued: true });
      await api.delete(`/medicines/${id}`);
    } catch (e) {
      if (!e.queued && !isUnreachable(e)) throw e;
      enqueue({ type: 'remove', medicineId: id });
      toast('Removed on this device - will sync when you are back online');
      if (e.queued && navigator.onLine) flushQueue();
    }
    return finish();
  };

  const refill = async (id, amount) => {
    const bump = (m) => ({ ...m, stockCount: m.stockCount + Math.floor(amount) });
    try {
      if (readQueue().length || String(id).startsWith('tmp_')) throw Object.assign(new Error('queued'), { queued: true });
      const { data } = await api.patch(`/medicines/${id}/refill`, { amount });
      setMedicines((prev) => prev.map((m) => (m._id === id ? data : m)));
    } catch (e) {
      if (!e.queued && !isUnreachable(e)) throw e;
      enqueue({ type: 'refill', medicineId: id, amount });
      setMedicines((prev) => prev.map((m) => (m._id === id ? bump(m) : m)));
      toast('Stock updated on this device - will sync when you are back online');
      if (e.queued && navigator.onLine) flushQueue();
    }
  };

  const todayList = useMemo(() => {
    const today = localISO();
    return medicines.filter((m) => isScheduledOn(m, today)).sort((a, b) => a.time.localeCompare(b.time));
  }, [medicines]);

  return (
    <MedicineContext.Provider
      value={{ medicines, todayList, stats, loading, alarm, ALARM, pendingCount, refresh, logDose, resolveAlarm, addMedicine, removeMedicine, refill, unlockSound: sound.unlock }}
    >
      {children}
    </MedicineContext.Provider>
  );
}
