import { useCallback, useEffect, useMemo, useState } from 'react';
import api, { errMsg, isCached } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useMedicines } from '../context/MedicineContext';
import { useUI } from '../context/UIContext';
import { localISO, readJSON } from '../utils/dates';
import { downloadFile, downloadPdf } from '../utils/download';
import { buildHistoryPdf } from '../utils/pdfReports';
import Icon from '../components/Icon';

const FILTERS = { All: 'All', Taken: 'Taken', Snoozed: 'Snoozed', Skipped: 'Skipped', NoResponse: 'No response' };
const matchesStatus = (l, status) =>
  status === 'All' ||
  (status === 'Taken' && l.action === 'Taken') ||
  (status === 'Snoozed' && l.action === 'Snoozed') ||
  (status === 'Skipped' && l.action === 'Missed' && !l.auto) ||
  (status === 'NoResponse' && l.action === 'Missed' && l.auto);
const label = (l) => (l.action === 'Missed' ? (l.auto ? 'No response' : 'Skipped') : l.action);

export default function History() {
  const { user } = useAuth();
  const { refresh, medicines, pendingCount } = useMedicines();
  const { toast } = useUI();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const [selected, setSelected] = useState([]);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/medicines/history');
      setLogs(res.data);
      setSaved(isCached(res));
    } catch {
      toast('No saved history on this device yet - open this page once while online', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);
  // When the saved changes finally sync, show the real records.
  useEffect(() => { if (pendingCount === 0) load(); }, [pendingCount, load]);

  // Doses taken / skipped offline are not on the server yet - list them too, so nothing seems to be missing.
  const waiting = useMemo(() => {
    const q = readJSON(`cs_pending_${user._id}`, []).filter((x) => !x.type || x.type === 'dose');
    return q.filter((x) => x.action !== 'Snoozed').map((x) => {
      const m = medicines.find((md) => md._id === x.medicineId);
      return { _id: `pending-${x.medicineId}-${x.timestamp}`, medicineName: m?.name || 'Medicine', dosage: m?.dosage || '', action: x.action, auto: !!x.auto, timestamp: x.timestamp, pending: true };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCount, medicines, user._id]);
  const allLogs = useMemo(() => [...waiting, ...logs].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)), [waiting, logs]);

  const shown = useMemo(
    () => allLogs.filter((l) => matchesStatus(l, status) && l.medicineName.toLowerCase().includes(q.toLowerCase())),
    [allLogs, q, status]
  );

  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const allSelected = shown.length > 0 && shown.every((l) => selected.includes(l._id));

  const remove = async () => {
    if (!navigator.onLine) return toast('Deleting records needs an internet connection', 'warn');
    if (selected.some((id) => String(id).startsWith('pending-'))) return toast('Wait until the offline records have synced before deleting them', 'warn');
    if (!selected.length || !window.confirm(`Delete ${selected.length} record(s)?`)) return;
    try {
      await api.delete('/medicines/history', { data: { ids: selected } });
      setLogs((l) => l.filter((x) => !selected.includes(x._id)));
      setSelected([]);
      refresh();
    } catch (e) { toast(errMsg(e), 'error'); }
  };

  // Selected rows win; otherwise everything that matches the current search / status filter.
  const exportRows = selected.length ? allLogs.filter((l) => selected.includes(l._id)) : shown;

  const exportPDF = () => {
    try {
      const filters = selected.length
        ? `${selected.length} selected record(s)`
        : `Status: ${FILTERS[status]}${q.trim() ? ` - Search: "${q.trim()}"` : ''}`;
      const bytes = buildHistoryPdf({ user, logs: exportRows, filters, truncated: logs.length >= 500 });
      downloadPdf(bytes, `caresync-dose-history-${localISO()}.pdf`);
      toast('PDF downloaded', 'success');
    } catch (e) {
      console.error(e);
      toast('Could not create the PDF', 'error');
    }
  };

  const exportCSV = () => {
    const rows = [['Medicine', 'Dosage', 'Status', 'Date & time']].concat(
      exportRows.map((l) => [l.medicineName, l.dosage || '', label(l), new Date(l.timestamp).toLocaleString()])
    );
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadFile('\ufeff' + csv, 'caresync-history.csv', 'text/csv;charset=utf-8');
  };

  return (
    <>
      <div className="page-head">
        <h2 className="page-title">Dose log</h2>
        <div className="row gap wrap">
          <button className="btn primary" onClick={exportPDF} disabled={!exportRows.length}><Icon name="download" size={18} /> Download PDF{selected.length ? ` (${selected.length})` : ''}</button>
          <button className="btn ghost" onClick={exportCSV} disabled={!exportRows.length} title="Spreadsheet format">CSV</button>
        </div>
      </div>

      <div className="card filters">
        <input className="input" placeholder="Search medicine..." value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
          {Object.entries(FILTERS).map(([k, v]) => <option key={k} value={k}>{k === 'All' ? 'All statuses' : v}</option>)}
        </select>
        <button className="btn danger" onClick={remove} disabled={!selected.length}><Icon name="trash" size={16} /> Delete ({selected.length})</button>
      </div>

      {saved && <div className="card empty"><p>Showing the history saved on this device - it will refresh when you are back online.</p></div>}
      {loading && <div className="card empty"><p>Loading...</p></div>}
      {!loading && shown.length === 0 && <div className="card empty"><p>No history yet. Mark a dose as taken and it will show up here.</p></div>}

      {shown.length > 0 && (
        <div className="card list">
          <label className="check-all"><input type="checkbox" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...shown.map((l) => l._id)])] : selected.filter((id) => !shown.some((l) => l._id === id)))} /> Select all</label>
          {shown.map((l) => (
            <label key={l._id} className="hist-row">
              <input type="checkbox" checked={selected.includes(l._id)} onChange={() => toggle(l._id)} />
              <div className="hist-main"><strong>{l.medicineName}</strong><span className="muted">{l.dosage || 'Standard dose'}</span></div>
              <span className={`tag ${l.action}`}>{label(l)}{l.pending ? ' · waiting to sync' : ''}</span>
              <time>{new Date(l.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time>
            </label>
          ))}
        </div>
      )}
    </>
  );
}
