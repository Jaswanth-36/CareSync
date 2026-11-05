import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useUI } from '../context/UIContext';
import { localISO, to12h } from '../utils/dates';
import { PERMISSIONS, RELATION_LABEL, ROLE_LABEL } from '../utils/labels';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

const Locked = ({ what }) => (
  <div className="card locked"><Icon name="lock" size={18} /><span>{what} is not shared with you.</span></div>
);

export default function PatientView() {
  const { id } = useParams();
  const nav = useNavigate();
  const { toast } = useUI();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [nudging, setNudging] = useState(false);

  // A gentle "please take your medicine" message to the patient (limited to one every 15 minutes).
  const nudge = async (medicineId) => {
    setNudging(true);
    try {
      await api.post(`/care/patients/${id}/nudge`, medicineId ? { medicineId } : {});
      toast('Reminder sent', 'success');
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setNudging(false);
    }
  };

  useEffect(() => {
    setD(null);
    api
      .get(`/care/patients/${id}`, { params: { tz: new Date().getTimezoneOffset() } })
      .then((r) => setD(r.data))
      .catch((e) => setError(e.response?.status === 404 ? 'You do not have access to this person.' : errMsg(e, 'Could not load (offline?)')));
  }, [id]);

  if (error) return <div className="card empty"><h3>{error}</h3><Link className="btn primary" to="/care">Back to Care Circle</Link></div>;
  if (!d) return <div className="card empty"><p>Loading...</p></div>;

  const p = d.permissions;
  const s = d.stats;
  const today = localISO();
  const max = s ? Math.max(1, ...s.week.map((x) => x.taken + x.missed)) : 1;
  const sharedLabels = PERMISSIONS.filter(([k]) => p[k]).map(([, l]) => l);
  const first = d.patient.name.split(' ')[0];

  // What deserves attention right now (only from data this person is allowed to see).
  const attention = [];
  if (s && s.adherence < 80) attention.push(`${first}'s 30-day adherence is ${s.adherence}%.`);
  const noReply = (d.medicines || []).filter((m) => d.todayAuto?.[m._id]);
  const skipped = (d.medicines || []).filter((m) => d.today?.[m._id] === 'Missed' && !d.todayAuto?.[m._id]);
  noReply.forEach((m) => attention.push(`${first} did not respond to the ${m.name} alarm today.`));
  skipped.forEach((m) => attention.push(`${first} skipped ${m.name} today.`));
  (d.medicines || []).filter((m) => m.stockCount <= m.lowStockThreshold).forEach((m) => attention.push(`${m.name} is running low (${m.stockCount} left).`));
  const phone = d.healthProfile?.phone || '';

  return (
    <>
      <button className="btn ghost sm back" onClick={() => nav('/care')}>← Care Circle</button>

      <div className="card patient-head">
        <Avatar user={d.patient} size={72} />
        <div className="grow">
          <h2>{d.patient.name}</h2>
          <p className="muted">{ROLE_LABEL[d.patient.role]} · You are their {RELATION_LABEL[d.relation].toLowerCase()}</p>
          <p className="muted small">Shared with you: {sharedLabels.length ? sharedLabels.join(', ') : 'nothing yet'}</p>
          <div className="row gap wrap pt">
            <button className="btn soft sm" onClick={() => nudge()} disabled={nudging}><Icon name="bell" size={16} /> Send a reminder</button>
            {phone && <a className="btn ghost sm" href={`tel:${phone}`}><Icon name="phone" size={16} /> Call {first}</a>}
          </div>
        </div>
      </div>

      {attention.length > 0 && (
        <div className="card attention">
          <h3><Icon name="alert" size={18} /> Needs attention</h3>
          <ul>{attention.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </div>
      )}

      {s ? (
        <>
          <div className="stat-row four">
            <div className={`card stat ${s.adherence < 80 ? 'warn' : ''}`}><b>{s.adherence}%</b><span>30-day adherence</span></div>
            <div className="card stat"><b>{s.streak}</b><span>Day streak</span></div>
            <div className="card stat"><b>{s.taken30}</b><span>Taken</span></div>
            <div className={`card stat ${s.missed30 ? 'warn' : ''}`}><b>{s.missed30}</b><span>Skipped</span></div>
          </div>
          <div className="card">
            <h4 className="mini-title">Last 7 days</h4>
            <div className="week big">
              {s.week.map((x) => (
                <div key={x.date} className={`wk ${x.date === today ? 'today' : ''}`} title={`${x.date}: ${x.taken} taken, ${x.missed} skipped`}>
                  <div className="bars"><i className="b-taken" style={{ height: `${(x.taken / max) * 100}%` }} /><i className="b-missed" style={{ height: `${(x.missed / max) * 100}%` }} /></div>
                  <small>{new Date(`${x.date}T00:00:00`).toLocaleDateString([], { weekday: 'short' })}</small>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : <Locked what="Adherence" />}

      {d.medicines ? (
        <>
          <h3 className="section-title">Medicines</h3>
          {d.medicines.length === 0 ? <div className="card empty"><p>No medicines listed.</p></div> : (
            <div className="card list">
              {d.medicines.map((m) => {
                const st = d.today?.[m._id];
                const low = m.stockCount <= m.lowStockThreshold;
                return (
                  <div key={m._id} className="hist-row static">
                    <div className="hist-main">
                      <strong>{m.name} <small className="muted">{m.dosage}</small></strong>
                      <span className="muted">{to12h(m.time)} · {m.interval}{m.notes ? ` · ${m.notes}` : ''}</span>
                    </div>
                    {low && <span className="tag Snoozed">{m.stockCount} left</span>}
                    {st ? <span className={`tag ${st}`}>{st === 'Taken' ? 'Taken today' : d.todayAuto?.[m._id] ? 'No response' : 'Skipped today'}</span> : (
                      <>
                        <span className="tag neutral">Pending</span>
                        <button className="btn ghost sm" onClick={() => nudge(m._id)} disabled={nudging} title={`Remind ${first} about ${m.name}`}>Remind</button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : <Locked what="The medicine list" />}

      {d.recent && d.recent.length > 0 && (
        <>
          <h3 className="section-title">Recent activity</h3>
          <div className="card list">
            {d.recent.map((l, i) => (
              <div key={i} className="hist-row static">
                <div className="hist-main"><strong>{l.medicineName}</strong><span className="muted">{l.dosage}</span></div>
                <span className={`tag ${l.action}`}>{l.action === 'Missed' ? (l.auto ? 'No response' : 'Skipped') : l.action}</span>
                <time>{new Date(l.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time>
              </div>
            ))}
          </div>
        </>
      )}

      {d.healthProfile ? (
        <>
          <h3 className="section-title">Health profile</h3>
          <div className="card info-grid">
            <div><span className="muted">Blood group</span><b>{d.healthProfile.bloodGroup || 'Not provided'}</b></div>
            <div><span className="muted">Phone</span><b>{d.healthProfile.phone || 'Not provided'}</b></div>
            <div><span className="muted">Allergies</span><b>{d.healthProfile.allergies || 'Not provided'}</b></div>
            <div><span className="muted">Conditions</span><b>{d.healthProfile.conditions || 'Not provided'}</b></div>
            {d.healthProfile.notes && <div className="span-all"><span className="muted">Other important information</span><b>{d.healthProfile.notes}</b></div>}
            <div className="span-all">
              <span className="muted">Emergency contact</span>
              <b>{d.healthProfile.emergencyName ? `${d.healthProfile.emergencyName}${d.healthProfile.emergencyRelation ? ` (${d.healthProfile.emergencyRelation})` : ''}` : 'Not provided'}</b>
              {d.healthProfile.emergencyPhone && <a href={`tel:${d.healthProfile.emergencyPhone}`}><Icon name="phone" size={14} /> {d.healthProfile.emergencyPhone}</a>}
            </div>
          </div>
          {d.healthProfile.updatedAt && <p className="muted small">Last updated by {first} on {new Date(d.healthProfile.updatedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</p>}
        </>
      ) : <Locked what="The health profile" />}

      <p className="muted small center-text">Access is controlled by {d.patient.name.split(' ')[0]} and can be changed or removed by them at any time.</p>
    </>
  );
}
