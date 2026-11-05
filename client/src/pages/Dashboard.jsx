import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useMedicines } from '../context/MedicineContext';
import { greeting, hhmm, to12h } from '../utils/dates';
import { RELATION_LABEL } from '../utils/labels';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

function DoseRow({ med, state, noReply, overdue, onAct }) {
  return (
    <div className={`dose ${state ? state.toLowerCase() : overdue ? 'overdue' : ''}`}>
      <div className="dose-time">{to12h(med.time)}</div>
      <div className="dose-main">
        <strong>{med.name} <small>{med.dosage}</small></strong>
        {med.notes && <span className="muted">{med.notes}</span>}
        {overdue && <span className="tag Snoozed">Overdue</span>}
        {state && <span className={`tag ${state}`}>{state === 'Taken' ? 'Taken' : noReply ? 'No response' : 'Skipped'}</span>}
      </div>
      {noReply && (
        <div className="dose-actions">
          <button className="btn success sm" onClick={() => onAct(med, 'Taken')}><Icon name="check" size={16} /> I took it</button>
        </div>
      )}
      {!state && (
        <div className="dose-actions">
          <button className="btn success sm" onClick={() => onAct(med, 'Taken')}><Icon name="check" size={16} /> Take</button>
          <button className="btn ghost sm" onClick={() => onAct(med, 'Missed')}>Skip</button>
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { todayList, stats, medicines, loading, logDose } = useMedicines();
  const [care, setCare] = useState(null);

  useEffect(() => {
    api.get('/care').then((r) => setCare(r.data)).catch(() => {});
  }, []);

  const now = hhmm();
  const pending = todayList.filter((m) => !stats.today?.[m._id]);
  const overdue = pending.filter((m) => m.time < now);
  const upcoming = pending.filter((m) => m.time >= now);
  const done = todayList.filter((m) => stats.today?.[m._id]);
  const lowStock = medicines.filter((m) => m.stockCount <= m.lowStockThreshold);
  const concern = (care?.caring || []).filter((c) => c.adherence !== undefined && c.adherence !== null && c.adherence < 80);
  const invites = care?.incoming?.length || 0;
  const attention = overdue.length + lowStock.length + concern.length + invites;

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">{greeting()}, {user.name.split(' ')[0]}</h2>
          <p className="muted">{new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <Link className="btn primary" to="/medicines?new=1"><Icon name="plus" size={18} /> Add medicine</Link>
      </div>

      <div className="stat-row">
        <div className="card stat"><b>{done.length}/{todayList.length}</b><span>Doses done today</span></div>
        <div className="card stat"><b>{stats.adherence}%</b><span>30-day adherence</span></div>
        <div className={`card stat ${lowStock.length ? 'warn' : ''}`}><b>{lowStock.length}</b><span>Low stock</span></div>
      </div>

      {attention > 0 && (
        <div className="card attention">
          <h3><Icon name="alert" size={18} /> Needs your attention</h3>
          <ul>
            {overdue.length > 0 && <li><b>{overdue.length}</b> overdue {overdue.length === 1 ? 'dose' : 'doses'} - take or skip below.</li>}
            {lowStock.map((m) => <li key={m._id}><b>{m.name}</b> has {m.stockCount} left. <Link to="/medicines">Refill</Link></li>)}
            {invites > 0 && <li><b>{invites}</b> care circle {invites === 1 ? 'request' : 'requests'} waiting. <Link to="/care">Review</Link></li>}
            {concern.map((c) => <li key={c._id}><b>{c.patient.name}</b> has {c.adherence}% adherence this month. <Link to={`/care/patient/${c.patient._id}`}>View</Link></li>)}
          </ul>
        </div>
      )}

      <h3 className="section-title">Today&apos;s schedule</h3>
      {loading && todayList.length === 0 && <div className="card empty"><p>Loading...</p></div>}
      {!loading && todayList.length === 0 && (
        <div className="card empty">
          <h3>No doses scheduled today</h3>
          <p>Add a medicine to start getting reminders and tracking adherence.</p>
          <Link className="btn primary" to="/medicines?new=1">Add medicine</Link>
        </div>
      )}
      {todayList.length > 0 && (
        <div className="card list schedule">
          {[...overdue.map((m) => [m, true]), ...upcoming.map((m) => [m, false]), ...done.map((m) => [m, false])].map(([m, od]) => (
            <DoseRow key={m._id} med={m} overdue={od} state={stats.today?.[m._id]} noReply={!!stats.todayAuto?.[m._id]} onAct={logDose} />
          ))}
        </div>
      )}

      {care && (care.circle.length > 0 || care.caring.length > 0) && (
        <>
          <div className="section-row">
            <h3 className="section-title">Care Circle</h3>
            <Link to="/care" className="link-small">Manage</Link>
          </div>
          <div className="card list">
            {care.caring.map((c) => (
              <Link key={c._id} to={`/care/patient/${c.patient._id}`} className="person-row">
                <Avatar user={c.patient} size={40} />
                <div className="grow"><strong>{c.patient.name}</strong><span className="muted">You care for them · {RELATION_LABEL[c.relation]}</span></div>
                {c.adherence !== undefined && c.adherence !== null && <span className={`tag ${c.adherence >= 80 ? 'Taken' : 'Missed'}`}>{c.adherence}%</span>}
                <Icon name="chevron" size={18} />
              </Link>
            ))}
            {care.circle.map((c) => (
              <div key={c._id} className="person-row">
                <Avatar user={c.member} size={40} />
                <div className="grow"><strong>{c.member.name}</strong><span className="muted">Can see your data · {RELATION_LABEL[c.relation]}</span></div>
              </div>
            ))}
          </div>
        </>
      )}
      {care && care.circle.length === 0 && care.caring.length === 0 && (
        <div className="card promo">
          <Icon name="users" size={26} />
          <div className="grow">
            <h4>Add your Care Circle</h4>
            <p className="muted">Invite a family member, caregiver or doctor so they can support you - you choose exactly what they see.</p>
          </div>
          <Link className="btn soft" to="/care">Set up</Link>
        </div>
      )}
    </>
  );
}
