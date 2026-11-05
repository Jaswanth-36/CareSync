import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { Logo } from '../components/Layout';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import { timeAgo } from '../utils/dates';
import { ROLE_LABEL } from '../utils/labels';

const fmt = (v) => (v ? new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

/* ---------------------------- Shell ---------------------------- */
export function AdminShell() {
  const { user, logout } = useAuth();
  return (
    <div className="admin">
      <header className="admin-top">
        <Link to="/admin"><Logo size={30} /></Link>
        <span className="badge cat">Admin portal</span>
        <nav className="admin-tabs" aria-label="Admin">
          <NavLink to="/admin" end>Overview</NavLink>
          <NavLink to="/admin/users">Users</NavLink>
          <NavLink to="/admin/activity">Activity log</NavLink>
        </nav>
        <div className="grow" />
        <Link className="btn ghost sm" to="/">Open my CareSync</Link>
        <button className="icon-btn" onClick={logout} aria-label="Log out" title={`Log out (${user.username})`}><Icon name="logout" size={20} /></button>
      </header>
      <main className="admin-main"><Outlet /></main>
    </div>
  );
}

/* --------------------------- Overview --------------------------- */
function Bars({ rows, a, b, title, colorA = 'b-taken', colorB = 'b-missed' }) {
  const max = Math.max(1, ...rows.map((r) => r[a] + (b ? r[b] : 0)));
  return (
    <div className="card">
      <h4 className="mini-title">{title}</h4>
      <div className="week big wide">
        {rows.map((r) => (
          <div key={r.date} className="wk" title={`${r.date}: ${r[a]}${b ? ` / ${r[b]}` : ''}`}>
            <div className="bars">
              <i className={colorA} style={{ height: `${(r[a] / max) * 100}%` }} />
              {b && <i className={colorB} style={{ height: `${(r[b] / max) * 100}%` }} />}
            </div>
            <small>{new Date(`${r.date}T00:00:00`).getDate()}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminOverview() {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/stats').then((r) => setS(r.data)).catch((e) => setError(errMsg(e))); }, []);

  if (error) return <div className="card empty"><p>{error}</p></div>;
  if (!s) return <div className="card empty"><p>Loading...</p></div>;
  const u = s.users;

  return (
    <>
      <h2 className="page-title">Overview</h2>
      <div className="stat-row four">
        <div className="card stat"><b>{u.total}</b><span>Total accounts</span></div>
        <div className="card stat"><b>{u.active}</b><span>Active</span></div>
        <div className={`card stat ${u.suspended ? 'warn' : ''}`}><b>{u.suspended}</b><span>Suspended</span></div>
        <div className="card stat"><b>{u.newThisWeek}</b><span>New this week</span></div>
      </div>
      <div className="stat-row four">
        <div className="card stat"><b>{s.medicines}</b><span>Medicines</span></div>
        <div className="card stat"><b>{s.doses.last24h}</b><span>Doses (24h)</span></div>
        <div className="card stat"><b>{s.doses.adherence30d === null ? '-' : `${s.doses.adherence30d}%`}</b><span>Adherence (30d)</span></div>
        <div className="card stat"><b>{s.care.active}</b><span>Care connections</span></div>
      </div>

      <div className="grid2 admin-grid">
        <Bars rows={s.signupsByDay} a="count" title="New accounts - last 14 days" colorA="b-signup" />
        <Bars rows={s.dosesByDay} a="taken" b="missed" title="Doses taken (green) / missed (red) - last 14 days" />
      </div>

      <div className="card info-grid">
        <div><span className="muted">Patients</span><b>{u.roles.patient}</b></div>
        <div><span className="muted">Caregivers</span><b>{u.roles.caregiver}</b></div>
        <div><span className="muted">Clinicians</span><b>{u.roles.clinician}</b></div>
        <div><span className="muted">Administrators</span><b>{u.admins}</b></div>
        <div><span className="muted">Self-deactivated</span><b>{u.deactivated}</b></div>
        <div><span className="muted">Pending care invitations</span><b>{s.care.pending}</b></div>
      </div>
      <p className="muted small"><Icon name="lock" size={14} /> For privacy, this portal shows account information and usage counts only - never medicines, dose history or health profiles.</p>
    </>
  );
}

/* ----------------------------- Users ----------------------------- */
function StatusTag({ u }) {
  if (u.suspended) return <span className="tag Missed">Suspended</span>;
  if (!u.isActive) return <span className="tag Snoozed">Deactivated</span>;
  return <span className="tag Taken">Active</span>;
}

function UserModal({ id, me, onClose, onChanged }) {
  const { toast } = useUI();
  const [u, setU] = useState(null);
  const [busy, setBusy] = useState(false);
  const [devLink, setDevLink] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const self = id === me;

  const load = useCallback(() => api.get(`/admin/users/${id}`).then((r) => setU(r.data)).catch((e) => setError(errMsg(e))), [id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, ok) => {
    setBusy(true);
    setError('');
    try {
      const r = await fn();
      if (ok) toast(r?.data?.message || ok, 'success');
      if (r?.data?.devResetLink) setDevLink(r.data.devResetLink);
      await load();
      onChanged();
      return r;
    } catch (e) {
      setError(errMsg(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const patch = (body, ok) => run(() => api.patch(`/admin/users/${id}`, body), ok);

  const remove = async (e) => {
    e.preventDefault();
    const r = await run(() => api.delete(`/admin/users/${id}`, { data: { confirm: typed } }), 'Account deleted');
    if (r) { onChanged(); onClose(); }
  };

  return (
    <Modal title="Account" onClose={onClose} wide>
      {!u && !error && <p className="muted">Loading...</p>}
      {u && (
        <>
          <div className="row gap wrap pad-b">
            <h3 className="grow">{u.name} <small className="muted">@{u.username}</small></h3>
            <StatusTag u={u} />
            {u.isAdmin && <span className="badge cat">Admin</span>}
          </div>
          <div className="info-grid pad-b">
            <div><span className="muted">Email</span><b>{u.email}</b></div>
            <div><span className="muted">Uses CareSync as</span><b>{ROLE_LABEL[u.role]}{u.organization ? ` · ${u.organization}` : ''}</b></div>
            <div><span className="muted">Joined</span><b>{fmt(u.createdAt)}</b></div>
            <div><span className="muted">Last sign-in</span><b>{fmt(u.lastLoginAt)}</b></div>
            <div><span className="muted">Medicines / dose records</span><b>{u.counts.medicines} / {u.counts.doses}</b></div>
            <div><span className="muted">Care connections</span><b>{u.counts.peopleWhoSeeTheirData} see their data · cares for {u.counts.peopleTheyCareFor}</b></div>
          </div>

          <div className="row gap wrap">
            {!self && !u.isAdmin && (
              u.suspended
                ? <button className="btn success sm" disabled={busy} onClick={() => patch({ suspended: false }, 'Account restored')}>Restore account</button>
                : <button className="btn warn sm" disabled={busy} onClick={() => window.confirm(`Suspend ${u.name}? They will be signed out and cannot log in.`) && patch({ suspended: true }, 'Account suspended')}>Suspend</button>
            )}
            {!u.suspended && (
              <button className="btn ghost sm" disabled={busy} onClick={() => run(() => api.post(`/admin/users/${id}/reset-link`), 'Reset link sent')}>Send password reset link</button>
            )}
            {u.isAdmin
              ? <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(self ? 'Remove your own administrator rights?' : `Remove administrator rights from ${u.name}?`) && patch({ isAdmin: false }, 'Administrator rights removed')}>Remove admin</button>
              : !u.suspended && <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Make ${u.name} an administrator? They will be able to manage all accounts.`) && patch({ isAdmin: true }, 'Now an administrator')}>Make admin</button>}
            {!self && !u.isAdmin && <button className="btn danger sm" disabled={busy} onClick={() => setDeleting((d) => !d)}>Delete account…</button>}
          </div>
          {u.isAdmin && !self && <p className="muted small pad-t">To suspend or delete an administrator, remove their admin rights first.</p>}

          {devLink && (
            <div className="notice">
              <p><b>Development mode:</b> email is not configured, so the reset link is shown here.</p>
              <input className="input" readOnly value={devLink} onFocus={(e) => e.target.select()} />
            </div>
          )}

          {deleting && (
            <form className="notice form" onSubmit={remove}>
              <p>This permanently deletes the account, medicines, history and connections. Type <b>{u.username}</b> to confirm.</p>
              <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={u.username} autoFocus />
              <button className="btn danger" disabled={busy || typed.trim().toLowerCase() !== u.username}>Delete forever</button>
            </form>
          )}
        </>
      )}
      {error && <p className="error pad-t" role="alert">{error}</p>}
    </Modal>
  );
}

export function AdminUsers() {
  const { user: me } = useAuth();
  const [filters, setFilters] = useState({ q: '', status: 'all', role: 'all' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);

  const load = useCallback(() => {
    api.get('/admin/users', { params: { ...filters, page } }).then((r) => { setData(r.data); setError(''); }).catch((e) => setError(errMsg(e)));
  }, [filters, page]);

  useEffect(() => {
    const t = setTimeout(load, 250); // debounce typing in the search box
    return () => clearTimeout(t);
  }, [load]);

  const set = (k) => (e) => { setFilters((f) => ({ ...f, [k]: e.target.value })); setPage(1); };

  return (
    <>
      <h2 className="page-title">Users</h2>
      <div className="card admin-filters">
        <input className="input" placeholder="Search name, username or email" value={filters.q} onChange={set('q')} aria-label="Search users" />
        <select className="input" value={filters.status} onChange={set('status')} aria-label="Status">
          <option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="deactivated">Deactivated</option>
        </select>
        <select className="input" value={filters.role} onChange={set('role')} aria-label="Role">
          <option value="all">All roles</option><option value="patient">Patients</option><option value="caregiver">Caregivers</option><option value="clinician">Clinicians</option><option value="admin">Administrators</option>
        </select>
      </div>

      {error && <div className="card empty"><p>{error}</p></div>}
      {!data && !error && <div className="card empty"><p>Loading...</p></div>}
      {data && (
        <div className="card">
          <div className="table-wrap">
            <table className="table clickable">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Medicines</th><th>Joined</th><th>Last sign-in</th></tr></thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u._id} onClick={() => setOpenId(u._id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpenId(u._id)}>
                    <td><b>{u.name}</b> {u.isAdmin && <span className="badge cat">Admin</span>}<br /><small className="muted">@{u.username}</small></td>
                    <td>{u.email}</td>
                    <td>{ROLE_LABEL[u.role]}</td>
                    <td><StatusTag u={u} /></td>
                    <td>{u.medicines}</td>
                    <td>{new Date(u.createdAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                    <td>{u.lastLoginAt ? timeAgo(u.lastLoginAt) : '-'}</td>
                  </tr>
                ))}
                {data.users.length === 0 && <tr><td colSpan={7} className="muted center-text">No accounts match.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="row gap pager">
            <small className="muted grow">{data.total} account{data.total === 1 ? '' : 's'} · page {data.page} of {data.pages}</small>
            <button className="btn ghost sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <button className="btn ghost sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      )}
      {openId && <UserModal id={openId} me={me._id} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  );
}

/* ------------------------- Activity log ------------------------- */
const ACTION_TEXT = {
  suspend: 'suspended', restore: 'restored', make_admin: 'made administrator', remove_admin: 'removed administrator rights from',
  reset_link: 'sent a password reset link to', delete_user: 'deleted the account of',
};

export function AdminActivity() {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/logs').then((r) => setLogs(r.data)).catch((e) => setError(errMsg(e))); }, []);
  return (
    <>
      <h2 className="page-title">Activity log</h2>
      <p className="muted pad-b">The last 40 administrator actions on accounts.</p>
      {error && <div className="card empty"><p>{error}</p></div>}
      {!logs && !error && <div className="card empty"><p>Loading...</p></div>}
      {logs && logs.length === 0 && <div className="card empty"><p>No administrator actions yet.</p></div>}
      {logs && logs.length > 0 && (
        <div className="card list">
          {logs.map((l) => (
            <div key={l._id} className="hist-row static">
              <div className="hist-main"><strong>@{l.adminUsername}</strong><span className="muted">{ACTION_TEXT[l.action] || l.action} @{l.targetUsername}</span></div>
              <time>{fmt(l.createdAt)}</time>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
