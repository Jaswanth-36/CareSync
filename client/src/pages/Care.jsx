import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg, isCached } from '../api/client';
import { useUI } from '../context/UIContext';
import { useRealtime } from '../context/RealtimeContext';
import { PERMISSIONS, RELATION_LABEL, ROLE_LABEL } from '../utils/labels';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PermissionToggles from '../components/PermissionToggles';

const DEFAULT_PERMS = { viewAdherence: true, viewMedicines: false, viewProfile: false, receiveAlerts: true };

function InviteModal({ onClose, onDone }) {
  const { toast } = useUI();
  const [mode, setMode] = useState('share'); // share = invite someone to see MY data; request = ask to help someone else
  const [identifier, setIdentifier] = useState('');
  const [found, setFound] = useState(null);
  const [relation, setRelation] = useState('family');
  const [perms, setPerms] = useState(DEFAULT_PERMS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const clean = (v) => v.normalize('NFKC').trim().replace(/^@+/, '').replace(/\s+/g, '');

  const find = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setFound(null);
    try {
      const { data, cached } = await api.get('/care/lookup', { params: { identifier: clean(identifier) } });
      if (cached) throw new Error('offline');
      setFound(data);
    } catch (err) {
      setError(err.message === 'offline' ? 'You are offline. Connect to the internet to find and invite someone.' : errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/care/invite', { identifier: found.username, relation, mode, permissions: perms });
      toast('Invitation sent', 'success');
      onDone();
      onClose();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Add to Care Circle" onClose={onClose} wide>
      <div className="seg" role="tablist">
        <button role="tab" aria-selected={mode === 'share'} className={mode === 'share' ? 'on' : ''} onClick={() => setMode('share')}>Share my data with someone</button>
        <button role="tab" aria-selected={mode === 'request'} className={mode === 'request' ? 'on' : ''} onClick={() => setMode('request')}>I look after someone</button>
      </div>
      <p className="muted pad-b">
        {mode === 'share'
          ? 'Invite a family member, caregiver or doctor. They only see what you allow, and only after they accept.'
          : 'Ask to support another CareSync user. They must accept and choose what you can see.'}
      </p>

      <form className="form" onSubmit={find}>
        <label>Their exact username or email
          <div className="row gap">
            <input className="input" value={identifier} onChange={(e) => { setIdentifier(e.target.value); setFound(null); }} placeholder="e.g. priya or priya@example.com" required autoFocus />
            <button className="btn soft" disabled={busy || clean(identifier).length < 3}>{busy ? 'Finding...' : 'Find'}</button>
          </div>
        </label>
        <small className="muted">For privacy, people can only be found by their exact username or email - there is no public directory.</small>
      </form>

      {found && (
        <div className="found">
          <div className="person-row">
            <Avatar user={found} size={44} />
            <div className="grow"><strong>{found.name}</strong><span className="muted">@{found.username} · {ROLE_LABEL[found.role]}{found.organization ? ` · ${found.organization}` : ''}</span></div>
          </div>
          <label className="form-label">{mode === 'share' ? `${found.name.split(' ')[0]} is my...` : 'I am their...'}
            <select className="input" value={relation} onChange={(e) => setRelation(e.target.value)}>
              {Object.entries(RELATION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {mode === 'share' ? (
            <>
              <h4 className="mini-title">What they can see</h4>
              <PermissionToggles value={perms} onChange={setPerms} />
            </>
          ) : (
            <p className="muted">They will choose what you can see when they accept.</p>
          )}
          <button className="btn primary block" onClick={send} disabled={busy}>{busy ? 'Sending...' : 'Send invitation'}</button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </Modal>
  );
}

function AcceptModal({ link, onClose, onDone }) {
  const { toast } = useUI();
  const [perms, setPerms] = useState(link.permissions);
  const [busy, setBusy] = useState(false);

  const accept = async () => {
    setBusy(true);
    try {
      await api.post(`/care/${link._id}/respond`, { accept: true, permissions: perms });
      toast('Added to your Care Circle', 'success');
      onDone();
      onClose();
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Allow ${link.member.name}?`} onClose={onClose} wide>
      <p className="muted pad-b">{link.member.name} ({RELATION_LABEL[link.relation]}) wants to support you. Choose what they can see - you can change this any time.</p>
      <PermissionToggles value={perms} onChange={setPerms} />
      <button className="btn primary block" onClick={accept} disabled={busy}>Accept and share selected</button>
    </Modal>
  );
}

function CircleMember({ link, onChanged }) {
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
  const [perms, setPerms] = useState(link.permissions);

  const change = async (next) => {
    const prev = perms;
    setPerms(next);
    try {
      await api.patch(`/care/${link._id}/permissions`, { permissions: next });
    } catch (err) {
      setPerms(prev);
      toast(errMsg(err), 'error');
    }
  };

  const remove = async () => {
    if (!window.confirm(`Stop sharing your health data with ${link.member.name}?`)) return;
    try {
      await api.delete(`/care/${link._id}`);
      onChanged();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const shared = PERMISSIONS.filter(([k]) => perms[k]).length;
  return (
    <div className="member">
      <div className="person-row">
        <Avatar user={link.member} size={42} />
        <div className="grow">
          <strong>{link.member.name}</strong>
          <span className="muted">{RELATION_LABEL[link.relation]}{link.member.organization ? ` · ${link.member.organization}` : ''} · {shared}/4 shared · since {new Date(link.createdAt).toLocaleDateString([], { month: 'short', year: 'numeric' })}</span>
        </div>
        <button className="btn ghost sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? 'Hide' : 'Permissions'}</button>
        <button className="icon-btn" onClick={remove} aria-label={`Remove ${link.member.name}`} title="Remove access"><Icon name="trash" size={18} /></button>
      </div>
      {open && <PermissionToggles value={perms} onChange={change} />}
    </div>
  );
}

export default function Care() {
  const { toast } = useUI();
  const { online } = useRealtime();
  const [data, setData] = useState(null);
  const [savedCopy, setSavedCopy] = useState(false);
  const [error, setError] = useState('');
  const [invite, setInvite] = useState(false);
  const [accepting, setAccepting] = useState(null);

  const load = useCallback(() => {
    api
      .get('/care')
      .then((r) => { setData(r.data); setSavedCopy(isCached(r)); setError(''); })
      .catch(() => setError('Could not load your Care Circle. Check your connection and try again.'));
  }, []);

  useEffect(() => { load(); }, [load]);

  // Stay up to date without a manual refresh: when the other person accepts / declines / removes you the
  // server pings us (and the notification handler fires this event); also re-check on a timer and when the
  // tab or connection comes back, in case the live connection was blocked.
  useEffect(() => {
    const again = () => load();
    window.addEventListener('cs:care-changed', again);
    window.addEventListener('online', again);
    const t = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) load(); }, 20000);
    return () => {
      window.removeEventListener('cs:care-changed', again);
      window.removeEventListener('online', again);
      clearInterval(t);
    };
  }, [load]);

  const needOnline = (fn) => (...args) => {
    if (!online) return toast('You are offline - Care Circle changes need an internet connection', 'warn');
    return fn(...args);
  };

  const act = async (fn, okMsg) => {
    if (!online) return toast('You are offline - Care Circle changes need an internet connection', 'warn');
    try {
      await fn();
      if (okMsg) toast(okMsg, 'success');
      load();
    } catch (err) {
      toast(errMsg(err), 'error');
    }
  };

  const decline = (l) => act(() => api.post(`/care/${l._id}/respond`, { accept: false }));
  const acceptDirect = (l) => act(() => api.post(`/care/${l._id}/respond`, { accept: true }), 'Connected');
  const cancel = (l) => act(() => api.delete(`/care/${l._id}`));
  const leave = (l) => {
    if (window.confirm(`Stop caring for ${l.patient.name}? You will lose access to their data.`)) act(() => api.delete(`/care/${l._id}`));
  };

  return (
    <>
      <div className="page-head">
        <h2 className="page-title">Care Circle</h2>
        <button className="btn primary" onClick={needOnline(() => setInvite(true))}><Icon name="userplus" size={18} /> Add person</button>
      </div>

      {data && (
        <div className="stat-row">
          <div className="card stat"><b>{data.caring.length}</b><span>You care for</span></div>
          <div className="card stat"><b>{data.circle.length}</b><span>Can see your data</span></div>
          <div className={`card stat ${data.incoming.length ? 'warn' : ''}`}><b>{data.incoming.length}</b><span>Requests for you</span></div>
        </div>
      )}

      <div className="card promo soft-promo">
        <Icon name="lock" size={22} />
        <p>Your Care Circle is private and consent-based. Nobody can follow you or browse your health data. Every connection is accepted by both sides, and you can remove access at any time.</p>
      </div>

      {savedCopy && <div className="card empty"><p>Showing your last saved Care Circle - it will update when you are back online.</p></div>}
      {error && !data && <div className="card empty"><p>{error}</p><button className="btn soft" onClick={load}>Try again</button></div>}
      {!data && !error && <div className="card empty"><p>Loading...</p></div>}

      {data && (
        <>
          {data.incoming.length > 0 && (
            <>
              <h3 className="section-title">Requests for you</h3>
              <div className="card list">
                {data.incoming.map((l) => {
                  const other = l.iAmPatient ? l.member : l.patient;
                  return (
                    <div key={l._id} className="person-row pad">
                      <Avatar user={other} size={42} />
                      <div className="grow">
                        <strong>{other.name}</strong>
                        <span className="muted">
                          {l.iAmPatient ? `Wants to be your ${RELATION_LABEL[l.relation].toLowerCase()}` : `Invited you as their ${RELATION_LABEL[l.relation].toLowerCase()}`}
                        </span>
                      </div>
                      <button className="btn primary sm" onClick={() => (l.iAmPatient ? setAccepting(l) : acceptDirect(l))}>Accept</button>
                      <button className="btn ghost sm" onClick={() => decline(l)}>Decline</button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <h3 className="section-title">People you care for</h3>
          {data.caring.length === 0 ? (
            <div className="card empty"><p>You are not looking after anyone yet. Use <b>Add person → I look after someone</b>.</p></div>
          ) : (
            <div className="card list">
              {data.caring.map((l) => (
                <div key={l._id} className="person-row pad">
                  <Link to={`/care/patient/${l.patient._id}`} className="person-link grow">
                    <Avatar user={l.patient} size={44} />
                    <div className="grow">
                      <strong>{l.patient.name}</strong>
                      <span className="muted">You are their {RELATION_LABEL[l.relation].toLowerCase()}</span>
                    </div>
                    {l.adherence !== undefined && l.adherence !== null && <span className={`tag ${l.adherence >= 80 ? 'Taken' : 'Missed'}`}>{l.adherence}% adherence</span>}
                    <Icon name="chevron" size={18} />
                  </Link>
                  <button className="btn ghost sm" onClick={() => leave(l)}>Leave</button>
                </div>
              ))}
            </div>
          )}

          <h3 className="section-title">People who can see your data</h3>
          {data.circle.length === 0 ? (
            <div className="card empty">
              <p>Nobody can see your health data. Invite someone you trust.</p>
              <button className="btn soft" onClick={needOnline(() => setInvite(true))}>Invite someone</button>
            </div>
          ) : (
            <div className="card list">{data.circle.map((l) => <CircleMember key={l._id} link={l} onChanged={load} />)}</div>
          )}

          {data.sent.length > 0 && (
            <>
              <h3 className="section-title">Waiting for a reply</h3>
              <div className="card list">
                {data.sent.map((l) => {
                  const other = l.iAmPatient ? l.member : l.patient;
                  return (
                    <div key={l._id} className="person-row pad">
                      <Avatar user={other} size={40} />
                      <div className="grow"><strong>{other.name}</strong><span className="muted">Invitation pending</span></div>
                      <button className="btn ghost sm" onClick={() => cancel(l)}>Cancel</button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {invite && <InviteModal onClose={() => setInvite(false)} onDone={load} />}
      {accepting && <AcceptModal link={accepting} onClose={() => setAccepting(null)} onDone={load} />}
    </>
  );
}
