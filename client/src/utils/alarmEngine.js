/* The medicine alarm state machine (no React, no browser APIs - so it can be tested on its own).
 *
 * What happens when a dose is due and nobody answers:
 *
 *   ring #1 (RING_MS)  ->  quiet for SNOOZE_MS  ->  ring #2  ->  quiet  ->  ring #3  ->  give up
 *
 * "Give up" means the dose is recorded as "No response" and the person's care circle is told.
 * Nothing rings forever, and a ringing alarm never blocks other medicines: if several are due at once
 * they wait in a queue and ring one after another.
 *
 * Safety rule: we only record "no response" when the app was awake and ran the timer on time.
 * If the phone was asleep and the timer fires very late, the alarm is dropped silently instead -
 * the dose simply stays "overdue" on the dashboard so the person can still confirm it.
 */

export const ALARM = {
  RING_MS: 60 * 1000, // how long one ring lasts
  SNOOZE_MS: 5 * 60 * 1000, // quiet time between rings (also the manual snooze length)
  MAX_RINGS: 3, // rings before giving up
  STALE_RING_MS: 2 * 60 * 1000, // ring window ended this long ago before we noticed -> drop silently
  STALE_RETRY_MS: 30 * 60 * 1000, // a saved retry older than this is ignored
};

const slim = (m) => ({ _id: m._id, name: m.name, dosage: m.dosage, time: m.time, notes: m.notes || '' });

/* Options
 *   now()        clock (milliseconds)
 *   load()       returns the saved retries object ({} if none)
 *   save(obj)    persists retries
 *   isHandled(id) true when that medicine was already taken / skipped today
 *   on           callbacks: ring(active) idle() change({active, waiting}) resolved(med, action)
 *                timeout(med, attempt, retryAt) giveUp(med) dropped(med)
 */
export function createAlarmEngine({ now = Date.now, load = () => ({}), save = () => {}, isHandled = () => false, on = {}, config = ALARM } = {}) {
  let active = null; // { med, attempt, endsAt }
  let queue = []; // [{ med, attempt }]
  let retries = load() || {}; // medicineId -> { med, attempt, at }

  const emit = () => on.change && on.change({ active, waiting: queue.length });
  const persist = () => save(retries);
  const known = (id) => (active && active.med._id === id) || queue.some((q) => q.med._id === id) || !!retries[id];

  function start(med, attempt) {
    active = { med, attempt, endsAt: now() + config.RING_MS, isLast: attempt >= config.MAX_RINGS };
    if (on.ring) on.ring(active);
    emit();
  }

  function advance() {
    active = null;
    if (queue.length) {
      const next = queue.shift();
      start(next.med, next.attempt);
    } else {
      if (on.idle) on.idle();
      emit();
    }
  }

  // A dose became due. Ignored if that medicine is already ringing, queued or waiting for a retry.
  function trigger(med, attempt = 1) {
    if (known(med._id)) return false;
    const m = slim(med);
    if (active) {
      queue.push({ med: m, attempt });
      emit();
    } else {
      start(m, attempt);
    }
    return true;
  }

  // The person pressed a button on the alarm screen.
  function respond(action) {
    if (!active) return false;
    const { med, attempt } = active;
    if (action === 'Snoozed' && attempt >= config.MAX_RINGS) return false; // last reminder: Take or Skip only
    // Clear `active` BEFORE calling out: a callback may call cancel() for this same medicine (e.g. when logging
    // the dose) and must not advance the queue a second time.
    active = null;
    if (action === 'Snoozed') {
      retries[med._id] = { med, attempt: attempt + 1, at: now() + config.SNOOZE_MS };
      persist();
    }
    if (on.resolved) on.resolved(med, action);
    advance();
    return true;
  }

  // The ring window ran out without an answer.
  function expire() {
    if (!active) return;
    const { med, attempt, endsAt } = active;
    active = null; // see respond(): callbacks may call cancel()
    if (now() - endsAt > config.STALE_RING_MS) {
      if (on.dropped) on.dropped(med);
    } else if (attempt < config.MAX_RINGS) {
      const at = now() + config.SNOOZE_MS;
      retries[med._id] = { med, attempt: attempt + 1, at };
      persist();
      if (on.timeout) on.timeout(med, attempt, at);
    } else if (on.giveUp) {
      on.giveUp(med);
    }
    advance();
  }

  // Call about once a second (and when the tab becomes visible again).
  function tick() {
    if (active && now() >= active.endsAt) expire();

    let changed = false;
    Object.keys(retries).forEach((id) => {
      const r = retries[id];
      if (r.at > now()) return;
      delete retries[id];
      changed = true;
      if (now() - r.at > config.STALE_RETRY_MS) return;
      if (isHandled(id)) return;
      trigger(r.med, r.attempt);
    });
    if (changed) persist();
  }

  // The dose was handled elsewhere (dashboard button, medicine deleted...): stop everything for it.
  function cancel(id) {
    const before = queue.length;
    queue = queue.filter((q) => q.med._id !== id);
    let changed = queue.length !== before;
    if (retries[id]) {
      delete retries[id];
      persist();
      changed = true;
    }
    if (active && active.med._id === id) advance();
    else if (changed) emit();
  }

  function reset() {
    active = null;
    queue = [];
    retries = {};
    persist();
    if (on.idle) on.idle();
    emit();
  }

  return { trigger, respond, tick, cancel, reset, has: known, getState: () => ({ active, waiting: queue.length, retries: { ...retries } }) };
}
