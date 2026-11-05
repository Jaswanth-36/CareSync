import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMedicines } from '../context/MedicineContext';
import { useUI } from '../context/UIContext';
import { errMsg } from '../api/client';
import { addDaysISO, localISO, to12h } from '../utils/dates';
import { parsePrescription } from '../utils/parseRx';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import AdherenceCard from '../components/AdherenceCard';

const blank = () => ({ name: '', dosage: '', time: '', startDate: localISO(), endDate: addDaysISO(localISO(), 6), interval: 'Daily', stockCount: 30, notes: '' });

function NewReminder({ onClose }) {
  const { addMedicine, unlockSound } = useMedicines();
  const { toast } = useUI();
  const [form, setForm] = useState(blank);
  const [smart, setSmart] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const smartFill = () => {
    const p = parsePrescription(smart);
    if (!p) return toast('Type something like: Paracetamol 500mg daily at 9 am for 5 days');
    setForm((f) => ({ ...f, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) }));
    toast('Form filled - check the details', 'success');
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      unlockSound();
      await addMedicine({ ...form, stockCount: Number(form.stockCount) || 0 });
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
      toast(`Reminder set for ${to12h(form.time)}`, 'success');
      onClose();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add medicine" onClose={onClose}>
      <div className="smart">
        <Icon name="sparkles" size={18} />
        <input className="input" placeholder="Smart fill: Paracetamol 500mg daily at 9 am for 5 days" value={smart} onChange={(e) => setSmart(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), smartFill())} />
        <button type="button" className="btn soft sm" onClick={smartFill}>Fill</button>
      </div>
      <form className="form" onSubmit={submit}>
        <label>Medicine name<input className="input" value={form.name} onChange={set('name')} placeholder="e.g. Metformin" required maxLength={80} /></label>
        <div className="grid2">
          <label>Dosage<input className="input" value={form.dosage} onChange={set('dosage')} placeholder="e.g. 500 mg" required maxLength={40} /></label>
          <label>Time<input className="input" type="time" value={form.time} onChange={set('time')} required /></label>
        </div>
        <div className="grid2">
          <label>Start date<input className="input" type="date" value={form.startDate} onChange={set('startDate')} required /></label>
          <label>End date<input className="input" type="date" min={form.startDate} value={form.endDate} onChange={set('endDate')} required /></label>
        </div>
        <div className="grid2">
          <label>Repeat
            <select className="input" value={form.interval} onChange={set('interval')}><option>Daily</option><option>Weekly</option></select>
          </label>
          <label>Pills in stock<input className="input" type="number" min="0" value={form.stockCount} onChange={set('stockCount')} /></label>
        </div>
        <label>Instructions (optional)<input className="input" value={form.notes} onChange={set('notes')} placeholder="e.g. After food, with a full glass of water" maxLength={200} /></label>
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Saving...' : 'Save medicine'}</button>
      </form>
    </Modal>
  );
}

export default function Medicines() {
  const { medicines, stats, loading, removeMedicine, refill, logDose } = useMedicines();
  const { toast } = useUI();
  const [params, setParams] = useSearchParams();
  const [showNew, setShowNew] = useState(params.get('new') === '1');
  const [refillMed, setRefillMed] = useState(null);
  const [amount, setAmount] = useState(30);

  useEffect(() => {
    if (params.get('new') === '1') {
      setShowNew(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const low = medicines.filter((m) => m.stockCount <= m.lowStockThreshold).length;
  const today = localISO();

  const remove = async (m) => {
    if (!window.confirm(`Remove ${m.name}? Your dose history is kept.`)) return;
    try { await removeMedicine(m._id); } catch (e) { toast(errMsg(e), 'error'); }
  };

  const doRefill = async (e) => {
    e.preventDefault();
    try {
      await refill(refillMed._id, Number(amount));
      toast('Stock updated', 'success');
      setRefillMed(null);
    } catch (err) { toast(errMsg(err), 'error'); }
  };

  return (
    <>
      <div className="page-head">
        <h2 className="page-title">Medicines</h2>
        <button className="btn primary" onClick={() => setShowNew(true)}><Icon name="plus" size={18} /> Add medicine</button>
      </div>

      <div className="rail-inline"><AdherenceCard /></div>

      <div className="stat-row">
        <div className="card stat"><b>{medicines.length}</b><span>Active</span></div>
        <div className="card stat"><b>{stats.adherence}%</b><span>Adherence</span></div>
        <div className={`card stat ${low ? 'warn' : ''}`}><b>{low}</b><span>Low stock</span></div>
      </div>

      {loading && medicines.length === 0 && <div className="card empty"><p>Loading...</p></div>}
      {!loading && medicines.length === 0 && (
        <div className="card empty">
          <h3>No medicines yet</h3>
          <p>Add your first medicine and CareSync will ring an alarm at the right time - even offline.</p>
          <button className="btn primary" onClick={() => setShowNew(true)}>Add a medicine</button>
        </div>
      )}

      {medicines.map((m) => {
        const lowStock = m.stockCount <= m.lowStockThreshold;
        const pct = Math.min(100, Math.round((m.stockCount / Math.max(30, m.stockCount)) * 100));
        const state = stats.today?.[m._id];
        const expired = m.endDate < today;
        return (
          <div key={m._id} className={`card med ${lowStock ? 'low' : ''}`}>
            <div className="med-ico"><Icon name="pill" size={26} /></div>
            <div className="med-body">
              <h4>{m.name} <small>{m.dosage}</small></h4>
              {m.notes && <p className="muted note-line">{m.notes}</p>}
              <p className="muted"><Icon name="clock" size={14} /> {to12h(m.time)} · {m.interval} · until {new Date(`${m.endDate}T00:00:00`).toLocaleDateString([], { day: 'numeric', month: 'short' })}{expired && ' (finished)'}</p>
              <div className="stock">
                <span className={lowStock ? 'bad' : 'good'}>{m.stockCount} left{lowStock && ' - refill soon'}</span>
                <span className="bar"><i style={{ width: `${pct}%` }} /></span>
              </div>
              {state && <span className={`tag ${state}`}>{state === 'Taken' ? 'Taken today' : stats.todayAuto?.[m._id] ? 'No response today' : 'Skipped today'}</span>}
            </div>
            <div className="med-actions">
              {(!state || stats.todayAuto?.[m._id]) && !expired && <button className="btn success sm" onClick={() => logDose(m, 'Taken')}><Icon name="check" size={16} /> {state ? 'I took it' : 'Take'}</button>}
              <button className="btn soft sm" onClick={() => { setRefillMed(m); setAmount(30); }}><Icon name="box" size={16} /> Refill</button>
              <button className="icon-btn" onClick={() => remove(m)} aria-label={`Delete ${m.name}`}><Icon name="trash" size={18} /></button>
            </div>
          </div>
        );
      })}

      {showNew && <NewReminder onClose={() => setShowNew(false)} />}
      {refillMed && (
        <Modal title={`Refill ${refillMed.name}`} onClose={() => setRefillMed(null)}>
          <form className="form" onSubmit={doRefill}>
            <label>Pills to add<input className="input" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
            <button className="btn primary block">Confirm refill</button>
          </form>
        </Modal>
      )}
    </>
  );
}
