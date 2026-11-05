import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PasswordInput from '../components/PasswordInput';
import { ROLE_LABEL } from '../utils/labels';
import PhotoCropper from '../components/PhotoCropper';
import { nameError, passwordError, phoneError, usernameError } from '../utils/validators';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const MAX_PHOTO = 5 * 1024 * 1024;

const healthFrom = (u) => {
  const h = u.healthProfile || {};
  return {
    bloodGroup: h.bloodGroup || '', allergies: h.allergies || '', conditions: h.conditions || '', notes: h.notes || '',
    emergencyName: h.emergencyName || '', emergencyRelation: h.emergencyRelation || '', emergencyPhone: h.emergencyPhone || '',
  };
};

const Counter = ({ value, max }) => <small className="counter">{value.length}/{max}</small>;

/* ---------------------------- Profile ---------------------------- */
function ProfileCard() {
  const { user, updateUser } = useAuth();
  const { toast } = useUI();
  const [form, setForm] = useState({ name: user.name, username: user.username, role: user.role || 'patient', phone: user.phone || '', organization: user.organization || '' });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [removePhoto, setRemovePhoto] = useState(false);
  const [cropSrc, setCropSrc] = useState(null); // the picked image, waiting to be positioned
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Only validate the username when it was changed (older accounts may have a shorter one).
  // Name and username are only validated when changed (older accounts may have a shorter one).
  const nErr = form.name.trim() !== user.name ? nameError(form.name) : '';
  const uErr = form.username !== user.username ? usernameError(form.username) : '';
  const pErr = phoneError(form.phone);
  const dirty =
    !!file || removePhoto || form.name !== user.name || form.username !== user.username || form.role !== (user.role || 'patient') ||
    form.phone !== (user.phone || '') || form.organization !== (user.organization || '');

  const pickPhoto = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) return toast('Please choose an image file', 'error');
    if (f.size > MAX_PHOTO) return toast('Image must be 5MB or smaller', 'error');
    setCropSrc(URL.createObjectURL(f)); // opens the crop dialog; the photo is only kept after "Use photo"
  };

  const closeCrop = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(null);
  };

  const cropped = (blob) => {
    setFile(new File([blob], 'avatar.jpg', { type: 'image/jpeg' }));
    setRemovePhoto(false);
    setPreview(URL.createObjectURL(blob));
    closeCrop();
  };

  const save = async (e) => {
    e.preventDefault();
    if (nErr || uErr || pErr) return toast(nErr || uErr || pErr, 'error');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('name', form.name.trim());
      fd.append('username', form.username.trim());
      fd.append('role', form.role);
      fd.append('phone', form.phone.trim());
      fd.append('organization', form.role === 'clinician' ? form.organization.trim() : '');
      if (file) fd.append('avatar', file);
      else if (removePhoto) fd.append('removeAvatar', 'true');
      const { data } = await api.patch('/users/me', fd);
      updateUser(data.user);
      setForm((f) => ({ ...f, name: data.user.name, username: data.user.username, phone: data.user.phone, organization: data.user.organization || '' }));
      setFile(null);
      setPreview('');
      setRemovePhoto(false);
      toast('Profile saved', 'success');
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const shownUser = removePhoto ? { ...user, avatar: '' } : preview ? { ...user, avatar: preview } : user;

  return (
    <>
    <form className="card form" onSubmit={save} noValidate>
      <h3>Profile</h3>
      <div className="avatar-edit">
        <Avatar user={shownUser} size={72} />
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pickPhoto} />
        <div className="row gap wrap">
          <button type="button" className="btn soft sm" onClick={() => fileRef.current?.click()}>{user.avatar || preview ? 'Change photo' : 'Add photo'}</button>
          {(user.avatar || preview) && !removePhoto && (
            <button type="button" className="btn ghost sm" onClick={() => { setFile(null); setPreview(''); setRemovePhoto(!!user.avatar); }}>Remove</button>
          )}
        </div>
        <small className="muted">JPG, PNG, WEBP or GIF, up to 5MB. You can zoom and move the photo before saving.</small>
      </div>

      <label>Full name
        <input className={`input ${nErr ? 'invalid' : ''}`} value={form.name} maxLength={60} onChange={set('name')} aria-invalid={!!nErr} required />
        <small className={nErr ? 'error' : 'muted'}>{nErr || 'At least 3 letters.'}</small>
      </label>
      <div className="grid2">
        <label>Username
          <input className={`input ${uErr ? 'invalid' : ''}`} value={form.username} maxLength={25} onChange={set('username')} aria-invalid={!!uErr} required />
          <small className={uErr ? 'error' : 'muted'}>{uErr || 'More than 3 characters. Used to find you in a Care Circle.'}</small>
        </label>
        <label>Email
          <input className="input" value={user.email} readOnly disabled />
          <small className="muted">Your login email cannot be changed here.</small>
        </label>
      </div>
      <div className="grid2">
        <label>I use CareSync as a...
          <select className="input" value={form.role} onChange={set('role')}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label>Phone
          <input className={`input ${pErr ? 'invalid' : ''}`} value={form.phone} maxLength={20} inputMode="tel" onChange={set('phone')} placeholder="+91 ..." />
          {pErr && <small className="error">{pErr}</small>}
        </label>
      </div>
      {form.role === 'clinician' && <label>Clinic / organisation<input className="input" value={form.organization} maxLength={80} onChange={set('organization')} /></label>}
      <div className="row gap">
        <button className="btn primary" disabled={busy || !dirty}>{busy ? 'Saving...' : 'Save profile'}</button>
        {!dirty && <small className="muted"><Icon name="check" size={14} /> Up to date</small>}
      </div>
    </form>
    {cropSrc && <PhotoCropper src={cropSrc} onCancel={closeCrop} onDone={cropped} />}
    </>
  );
}

/* ------------------------- Health profile ------------------------- */
function HealthCard() {
  const { user, updateUser } = useAuth();
  const { toast } = useUI();
  const saved = useMemo(() => healthFrom(user), [user]);
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [sharedWith, setSharedWith] = useState(null);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    api.get('/care').then((r) => setSharedWith(r.data.circle.filter((l) => l.permissions.viewProfile).map((l) => l.member.name))).catch(() => {});
  }, []);

  const dirty = Object.keys(form).some((k) => form[k] !== saved[k]);
  const phoneErr = phoneError(form.emergencyPhone);
  const needsName = form.emergencyPhone.trim() && !form.emergencyName.trim();
  const updatedAt = user.healthProfile?.updatedAt;

  const save = async (e) => {
    e.preventDefault();
    if (phoneErr) return toast(phoneErr, 'error');
    if (needsName) return toast('Add the name of your emergency contact too', 'error');
    setBusy(true);
    try {
      const { data } = await api.patch('/users/me/health', form);
      updateUser(data.user);
      setForm(healthFrom(data.user));
      toast('Health profile saved', 'success');
    } catch (err) {
      toast(errMsg(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={save} noValidate>
      <h3>Health profile</h3>
      <p className="muted">
        Helps your doctor and the people who look after you in an emergency. It appears on your adherence report, and is shown to Care Circle members <b>only</b> if you allow &quot;Health profile&quot; for them.
      </p>
      <div className="sharebox" role="status">
        <Icon name={sharedWith && sharedWith.length ? 'users' : 'lock'} size={18} />
        <span>
          {sharedWith === null ? 'Checking who can see this...'
            : sharedWith.length === 0 ? 'Nobody in your Care Circle can see this right now.'
            : `Visible to ${sharedWith.join(', ')}.`}{' '}
          <Link to="/care">Change who can see it</Link>
        </span>
      </div>

      <h4 className="mini-title">Medical information</h4>
      <label>Blood group
        <select className="input" value={form.bloodGroup} onChange={set('bloodGroup')}>
          <option value="">Not set</option>
          {BLOOD_GROUPS.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </label>
      <label>Allergies
        <textarea className="input" rows={2} maxLength={300} value={form.allergies} onChange={set('allergies')} placeholder="e.g. Penicillin, peanuts. Write &quot;None known&quot; if you have none." />
        <Counter value={form.allergies} max={300} />
      </label>
      <label>Medical conditions
        <textarea className="input" rows={2} maxLength={300} value={form.conditions} onChange={set('conditions')} placeholder="e.g. Type 2 diabetes, high blood pressure" />
        <Counter value={form.conditions} max={300} />
      </label>
      <label>Other important information
        <textarea className="input" rows={2} maxLength={400} value={form.notes} onChange={set('notes')} placeholder="e.g. Has a pacemaker, wears hearing aids, carries an inhaler" />
        <Counter value={form.notes} max={400} />
      </label>

      <h4 className="mini-title">Emergency contact</h4>
      <div className="grid2">
        <label>Name<input className="input" maxLength={60} value={form.emergencyName} onChange={set('emergencyName')} placeholder="Who should be called?" /></label>
        <label>Relationship<input className="input" maxLength={40} value={form.emergencyRelation} onChange={set('emergencyRelation')} placeholder="e.g. Sister, Spouse" /></label>
      </div>
      <label>Phone
        <input className={`input ${phoneErr || needsName ? 'invalid' : ''}`} inputMode="tel" maxLength={20} value={form.emergencyPhone} onChange={set('emergencyPhone')} placeholder="+91 ..." />
        {(phoneErr || needsName) && <small className="error">{phoneErr || 'Add the name of this contact too'}</small>}
      </label>

      <div className="row gap wrap">
        <button className="btn primary" disabled={busy || !dirty}>{busy ? 'Saving...' : 'Save health profile'}</button>
        <small className="muted">
          {dirty ? 'You have unsaved changes.' : updatedAt ? `Last updated ${new Date(updatedAt).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Not filled in yet.'}
        </small>
      </div>
      <p className="muted small">This is information you enter yourself. CareSync does not verify it and it is not medical advice.</p>
    </form>
  );
}

/* ------------------------- Change password ------------------------- */
function PasswordCard() {
  const { toast } = useUI();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const pErr = passwordError(form.newPassword);
    if (pErr) return setError(pErr);
    if (form.newPassword !== form.confirm) return setError('The new passwords do not match');
    setBusy(true);
    setError('');
    try {
      await api.patch('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast('Password changed', 'success');
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card form" onSubmit={submit}>
      <h3>Change password</h3>
      <label>Current password<PasswordInput autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} required /></label>
      <label>New password<PasswordInput autoComplete="new-password" placeholder="At least 6 characters" value={form.newPassword} onChange={set('newPassword')} required /></label>
      <label>Confirm new password<PasswordInput autoComplete="new-password" value={form.confirm} onChange={set('confirm')} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div><button className="btn primary" disabled={busy}>{busy ? 'Updating...' : 'Update password'}</button></div>
    </form>
  );
}

/* ------------------------------ Page ------------------------------ */
export default function Settings() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, soundEnabled, setSoundEnabled, toast } = useUI();
  const nav = useNavigate();
  const [shared, setShared] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'deactivate' | 'delete'
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [perm, setPerm] = useState('Notification' in window ? Notification.permission : 'unsupported');

  useEffect(() => { api.get('/care').then((r) => setShared(r.data.circle.length)).catch(() => {}); }, []);

  const checklist = useMemo(() => {
    const h = user.healthProfile || {};
    return [
      ['Profile photo', !!user.avatar],
      ['Phone number', !!user.phone],
      ['Allergies', !!h.allergies],
      ['Medical conditions', !!h.conditions],
      ['Emergency contact', !!(h.emergencyName && h.emergencyPhone)],
    ];
  }, [user]);
  const done = checklist.filter(([, ok]) => ok).length;
  const pct = Math.round((done / checklist.length) * 100);

  const exportData = async () => {
    try {
      const { data } = await api.get('/auth/export');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.download = 'caresync-export.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) { toast(errMsg(err), 'error'); }
  };

  const enableNotifications = async () => setPerm(await Notification.requestPermission());

  const runDanger = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (confirm === 'deactivate') await api.patch('/auth/deactivate', { password });
      else await api.delete('/auth/account', { data: { password } });
      logout();
      nav('/login', { replace: true });
    } catch (err) { setError(errMsg(err)); }
  };

  return (
    <>
      <h2 className="page-title">Settings</h2>

      <div className="card completeness">
        <div className="row gap">
          <Avatar user={user} size={48} />
          <div className="grow">
            <strong>{user.name}</strong>
            <span className="muted"> · {ROLE_LABEL[user.role] || 'Patient'} · @{user.username}</span>
            <div className="bar-track" aria-label={`Profile ${pct}% complete`}><i style={{ width: `${pct}%` }} /></div>
          </div>
          <b>{pct}%</b>
        </div>
        <ul className="checklist">
          {checklist.map(([label, ok]) => <li key={label} className={ok ? 'ok' : ''}><Icon name={ok ? 'check' : 'plus'} size={14} /> {label}</li>)}
        </ul>
      </div>

      <ProfileCard />
      <HealthCard />
      <PasswordCard />

      <div className="card form">
        <h3>Privacy &amp; data</h3>
        <div className="pref"><span>{shared === null ? 'Checking sharing...' : shared === 0 ? 'You are not sharing data with anyone.' : `You are sharing data with ${shared} ${shared === 1 ? 'person' : 'people'}.`}</span><Link className="btn ghost sm" to="/care">Manage</Link></div>
        <div className="pref"><span>Download a copy of all your data (JSON)</span><button type="button" className="btn ghost sm" onClick={exportData}>Export</button></div>
      </div>

      <div className="card form">
        <h3>Preferences</h3>
        <div className="pref"><span>Dark mode</span><button className="btn ghost sm" onClick={toggleTheme}>{theme === 'dark' ? 'On' : 'Off'}</button></div>
        <div className="pref"><span>Alarm sound</span><button className="btn ghost sm" onClick={() => setSoundEnabled(!soundEnabled)}>{soundEnabled ? 'On' : 'Off'}</button></div>
        <div className="pref">
          <span>Phone / desktop notifications</span>
          {perm === 'granted' ? <span className="tag Taken">Enabled</span> : perm === 'unsupported' ? <span className="muted">Not supported</span> : perm === 'denied' ? <span className="muted">Blocked in browser settings</span> : <button className="btn soft sm" onClick={enableNotifications}>Enable</button>}
        </div>
        <p className="muted small">If you do not answer an alarm it rings for 1 minute, pauses, and tries again up to 3 times. After that the dose is recorded as &quot;No response&quot; and your Care Circle is told.</p>
      </div>

      <div className="card form danger-zone">
        <h3>Account</h3>
        <div className="row gap wrap">
          {user.isAdmin && <Link className="btn soft" to="/admin"><Icon name="grid" size={18} /> Admin portal</Link>}
          <button className="btn ghost" onClick={logout}><Icon name="logout" size={18} /> Log out</button>
          <button className="btn warn" onClick={() => { setConfirm('deactivate'); setPassword(''); setError(''); }}>Deactivate account</button>
          <button className="btn danger" onClick={() => { setConfirm('delete'); setPassword(''); setError(''); }}>Delete permanently</button>
        </div>
      </div>

      {confirm && (
        <Modal title={confirm === 'delete' ? 'Delete account permanently' : 'Deactivate account'} onClose={() => setConfirm(null)}>
          <form className="form" onSubmit={runDanger}>
            <p className="muted">{confirm === 'delete' ? 'This removes your profile, medicines, history and Care Circle connections forever.' : 'Your profile is hidden until you log in again.'} Enter your password to confirm.</p>
            <PasswordInput placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
            {error && <p className="error">{error}</p>}
            <button className={`btn ${confirm === 'delete' ? 'danger' : 'warn'} block`}>{confirm === 'delete' ? 'Delete forever' : 'Deactivate'}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
