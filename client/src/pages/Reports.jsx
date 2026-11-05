import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { isCached } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { useMedicines } from '../context/MedicineContext';
import { localISO, to12h } from '../utils/dates';
import { downloadPdf } from '../utils/download';
import { buildReportPdf } from '../utils/pdfReports';
import Icon from '../components/Icon';

export default function Reports() {
  const { user } = useAuth();
  const { toast } = useUI();
  const [days, setDays] = useState(30);
  const [r, setR] = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const { medicines } = useMedicines();

  // Offline and no saved report for this period: build one from the dose log + medicines kept on the device.
  const buildLocal = async () => {
    const { data: logs } = await api.get('/medicines/history');
    const since = Date.now() - days * 86400000;
    const rows = {};
    logs.filter((l) => new Date(l.timestamp).getTime() >= since).forEach((l) => {
      const k = `${l.medicineName}|${l.dosage || ''}`;
      rows[k] = rows[k] || { medicine: l.medicineName, dosage: l.dosage || '', taken: 0, missed: 0, snoozed: 0 };
      if (l.action === 'Taken') rows[k].taken += 1;
      if (l.action === 'Missed') rows[k].missed += 1;
      if (l.action === 'Snoozed') rows[k].snoozed += 1;
    });
    const items = Object.values(rows)
      .map((x) => ({ ...x, adherence: x.taken + x.missed ? Math.round((x.taken / (x.taken + x.missed)) * 100) : null }))
      .sort((a, b) => a.medicine.localeCompare(b.medicine));
    const taken = items.reduce((n, x) => n + x.taken, 0);
    const missed = items.reduce((n, x) => n + x.missed, 0);
    return { days, generatedAt: new Date().toISOString(), overall: { taken, missed, adherence: taken + missed ? Math.round((taken / (taken + missed)) * 100) : null }, items, medicines };
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNote('');
    api.get('/medicines/report', { params: { days } })
      .then((res) => {
        if (!alive) return;
        setR(res.data);
        if (isCached(res)) setNote('You are offline - showing the report saved on this device.');
      })
      .catch(async () => {
        try {
          const local = await buildLocal();
          if (alive) { setR(local); setNote('You are offline - this report was built from the data saved on this device.'); }
        } catch {
          if (alive) toast('Open Reports once while online so it can be used offline', 'error');
        }
      })
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, toast]);

  const hp = user.healthProfile || {};

  const savePdf = () => {
    try {
      downloadPdf(buildReportPdf({ user, report: r }), `caresync-adherence-report-${localISO()}.pdf`);
      toast('PDF downloaded', 'success');
    } catch (e) {
      console.error(e);
      toast('Could not create the PDF', 'error');
    }
  };

  return (
    <>
      <div className="page-head no-print">
        <h2 className="page-title">Adherence report</h2>
        <div className="row gap">
          <select className="input" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Report period">
            <option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={180}>Last 6 months</option>
          </select>
          <button className="btn primary" onClick={savePdf} disabled={!r}><Icon name="download" size={18} /> Download PDF</button>
          <button className="btn ghost" onClick={() => window.print()} disabled={!r}><Icon name="print" size={18} /> Print</button>
        </div>
      </div>
      <p className="muted pad-b no-print">A summary you can hand to your doctor or pharmacist. Download it as a PDF or print it.</p>

      {note && <div className="card empty no-print"><p>{note}</p></div>}
      {loading && !r && <div className="card empty"><p>Loading...</p></div>}
      {r && (
        <article className="card report">
          <header className="report-head">
            <div>
              <h3>CareSync medication adherence report</h3>
              <p className="muted">Generated {new Date(r.generatedAt).toLocaleString([], { dateStyle: 'long', timeStyle: 'short' })} · Period: last {r.days} days</p>
            </div>
          </header>

          <section className="info-grid">
            <div><span className="muted">Patient</span><b>{user.name}</b></div>
            <div><span className="muted">Phone</span><b>{user.phone || '-'}</b></div>
            <div><span className="muted">Allergies</span><b>{hp.allergies || 'None recorded'}</b></div>
            <div><span className="muted">Conditions</span><b>{hp.conditions || 'None recorded'}</b></div>
            <div><span className="muted">Blood group</span><b>{hp.bloodGroup || 'Not recorded'}</b></div>
            <div><span className="muted">Emergency contact</span><b>{hp.emergencyName ? `${hp.emergencyName}${hp.emergencyRelation ? ` (${hp.emergencyRelation})` : ''} ${hp.emergencyPhone || ''}` : '-'}</b></div>
            {hp.notes && <div className="span-all"><span className="muted">Other important information</span><b>{hp.notes}</b></div>}
            <div><span className="muted">Overall adherence</span><b>{r.overall.adherence === null ? 'No data' : `${r.overall.adherence}%`}</b></div>
          </section>

          <h4 className="mini-title">Current medicines</h4>
          {r.medicines.length === 0 ? <p className="muted">No active medicines.</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Medicine</th><th>Dose</th><th>Time</th><th>Repeat</th><th>Instructions</th><th>Course ends</th></tr></thead>
                <tbody>
                  {r.medicines.map((m) => (
                    <tr key={m._id}><td>{m.name}</td><td>{m.dosage}</td><td>{to12h(m.time)}</td><td>{m.interval}</td><td>{m.notes || '-'}</td><td>{m.endDate}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h4 className="mini-title">Adherence by medicine</h4>
          {r.items.length === 0 ? <p className="muted">No doses were logged in this period.</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Medicine</th><th>Dose</th><th>Taken</th><th>Skipped</th><th>Snoozed</th><th>Adherence</th></tr></thead>
                <tbody>
                  {r.items.map((x) => (
                    <tr key={`${x.medicine}|${x.dosage}`}>
                      <td>{x.medicine}</td><td>{x.dosage}</td><td>{x.taken}</td><td>{x.missed}</td><td>{x.snoozed}</td>
                      <td>{x.adherence === null ? '-' : <span className="meter"><span className="track"><i style={{ width: `${x.adherence}%` }} className={x.adherence >= 80 ? 'ok' : 'low'} /></span><b>{x.adherence}%</b></span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer className="report-foot">
            Adherence = doses marked Taken ÷ (Taken + Skipped). It is based on what the patient recorded in CareSync and is an aid for discussion, not a clinical measurement. Not medical advice.
          </footer>
        </article>
      )}
      <p className="muted no-print"><Link to="/history">View the full dose log →</Link></p>
    </>
  );
}
