import { useMedicines } from '../context/MedicineContext';
import { localISO } from '../utils/dates';
import Icon from './Icon';

export default function AdherenceCard() {
  const { stats } = useMedicines();
  const r = 34;
  const c = 2 * Math.PI * r;
  const max = Math.max(1, ...stats.week.map((d) => d.taken + d.missed));
  const today = localISO();

  return (
    <div className="card adherence">
      <div className="adh-top">
        <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`Adherence ${stats.adherence}%`}>
          <circle cx="42" cy="42" r={r} className="ring-bg" />
          <circle cx="42" cy="42" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c - (c * stats.adherence) / 100} transform="rotate(-90 42 42)" />
          <text x="42" y="47" textAnchor="middle" className="ring-text">{stats.adherence}%</text>
        </svg>
        <div>
          <h4>30-day adherence</h4>
          <p className="streak"><Icon name="flame" size={18} fill /> {stats.streak}-day streak</p>
          <small className="muted">{stats.taken30} taken · {stats.missed30} skipped</small>
        </div>
      </div>
      <div className="week" aria-label="Last 7 days">
        {stats.week.map((d) => (
          <div key={d.date} className={`wk ${d.date === today ? 'today' : ''}`} title={`${d.date}: ${d.taken} taken, ${d.missed} skipped`}>
            <div className="bars">
              <i className="b-taken" style={{ height: `${(d.taken / max) * 100}%` }} />
              <i className="b-missed" style={{ height: `${(d.missed / max) * 100}%` }} />
            </div>
            <small>{new Date(`${d.date}T00:00:00`).toLocaleDateString([], { weekday: 'narrow' })}</small>
          </div>
        ))}
      </div>
    </div>
  );
}
