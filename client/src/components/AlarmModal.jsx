import { useEffect, useState } from 'react';
import { useMedicines } from '../context/MedicineContext';
import { to12h } from '../utils/dates';
import Icon from './Icon';

// Full-screen ringing alarm. It rings for one minute, then pauses and tries again (up to 3 times in total).
export default function AlarmModal() {
  const { alarm, resolveAlarm, ALARM } = useMedicines();
  const active = alarm.active;
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!active) return undefined;
    const update = () => setLeft(Math.max(0, Math.ceil((active.endsAt - Date.now()) / 1000)));
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [active]);

  if (!active) return null;
  const { med, attempt, isLast } = active;

  return (
    <div className="alarm-overlay" role="alertdialog" aria-live="assertive" aria-label="Medicine alarm">
      <div className="alarm">
        <div className="alarm-pulse"><Icon name="pill" size={44} /></div>
        <p className="alarm-step">{isLast ? 'Last reminder' : `Reminder ${attempt} of ${ALARM.MAX_RINGS}`}</p>
        <h2>Time for your medicine</h2>
        <p className="alarm-name">{med.name}</p>
        <p className="alarm-dose">{med.dosage} · {to12h(med.time)}</p>
        {med.notes && <p className="alarm-dose">{med.notes}</p>}
        <button className="btn success lg block" onClick={() => resolveAlarm('Taken')}><Icon name="check" size={20} /> I took it</button>
        <div className="row gap">
          {!isLast && <button className="btn light grow" onClick={() => resolveAlarm('Snoozed')}><Icon name="clock" size={18} /> Snooze {ALARM.SNOOZE_MS / 60000} min</button>}
          <button className="btn light grow" onClick={() => resolveAlarm('Missed')}>Skip</button>
        </div>
        <p className="alarm-foot">
          {isLast
            ? `Stops in ${left}s. If there is no answer this dose is recorded as "No response" and your care circle is told.`
            : `The sound stops in ${left}s and I will remind you again in ${ALARM.SNOOZE_MS / 60000} minutes.`}
          {alarm.waiting > 0 && <><br />{alarm.waiting} more {alarm.waiting === 1 ? 'medicine is' : 'medicines are'} waiting.</>}
        </p>
      </div>
    </div>
  );
}
