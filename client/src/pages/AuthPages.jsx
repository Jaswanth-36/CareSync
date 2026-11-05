import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Layout';
import Icon from '../components/Icon';
import PasswordInput from '../components/PasswordInput';
import { USERNAME_MAX, USERNAME_MIN, nameError, passwordError, usernameError } from '../utils/validators';

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <div className="auth-hero">
        <Logo size={44} />
        <h1>Medicines, managed.<br />Care, coordinated.</h1>
        <p>Reliable dose alarms, adherence reports for your doctor, and a private Care Circle for the people who support you.</p>
        <ul>
          <li><Icon name="bell" size={20} /> Alarms that keep ringing - even offline</li>
          <li><Icon name="users" size={20} /> Share with family or clinicians, only what you choose</li>
          <li><Icon name="file" size={20} /> One-page adherence reports to print or save</li>
          <li><Icon name="shield" size={20} /> Private by design - no public profiles</li>
        </ul>
      </div>
      <div className="auth-side">
        <div className="card auth-card">
          <div className="auth-mobile-logo"><Logo size={36} /></div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
        </div>
        {footer && <div className="card auth-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deactivated, setDeactivated] = useState(false);
  const notice = location.state?.notice || '';

  const submit = async (e, reactivate = false) => {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      const u = await login(identifier, password, reactivate);
      nav(u.isAdmin ? '/admin' : '/', { replace: true });
    } catch (err) {
      const d = err.response?.data;
      if (d?.deactivated) setDeactivated(true);
      else if (d?.unverified) nav('/verify-email', { state: { email: d.email, devOtp: d.devOtp, notice: d.emailFailed ? 'We could not send the code. Tap "Resend code".' : d.message } });
      else setError(errMsg(err, 'Login failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Log in to see today's doses and your care circle." footer={<>New to CareSync? <Link to="/register">Create an account</Link></>}>
      {notice && <p className="success-text" role="status">{notice}</p>}
      <form onSubmit={submit} className="form">
        <input className="input" placeholder="Email or username" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <PasswordInput placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Logging in...' : 'Log in'}</button>
        <Link className="link-center" to="/forgot-password">Forgot password?</Link>
      </form>
      {deactivated && (
        <div className="notice">
          <p>This account is deactivated. Reactivate it and continue?</p>
          <button className="btn soft block" onClick={() => submit(null, true)}>Reactivate &amp; log in</button>
        </div>
      )}
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', role: 'patient' });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const nErr = nameError(form.name);
  const uErr = usernameError(form.username);
  const pErr = passwordError(form.password);

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, username: true, password: true });
    if (nErr || uErr || pErr) return setError(nErr || uErr || pErr);
    setBusy(true);
    setError('');
    try {
      const d = await register({ ...form, name: form.name.trim(), username: form.username.trim() });
      nav('/verify-email', { replace: true, state: { email: d.email, devOtp: d.devOtp, notice: d.message } });
    } catch (err) {
      setError(errMsg(err, 'Sign up failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Join CareSync" subtitle="Create your account in seconds." footer={<>Have an account? <Link to="/login">Log in</Link></>}>
      <form onSubmit={submit} className="form" noValidate>
        <div>
          <input
            className={`input ${touched.name && nErr ? 'invalid' : ''}`}
            placeholder="Full name (at least 3 letters)"
            autoComplete="name"
            value={form.name}
            onChange={set('name')}
            onBlur={blur('name')}
            maxLength={60}
            aria-invalid={!!(touched.name && nErr)}
            required
          />
          {touched.name && nErr && <small className="error">{nErr}</small>}
        </div>
        <div>
          <input
            className={`input ${touched.username && uErr ? 'invalid' : ''}`}
            placeholder={`Username (${USERNAME_MIN}-${USERNAME_MAX} characters)`}
            autoComplete="username"
            value={form.username}
            onChange={set('username')}
            onBlur={blur('username')}
            maxLength={USERNAME_MAX + 5}
            aria-invalid={!!(touched.username && uErr)}
            required
          />
          <small className={touched.username && uErr ? 'error' : 'muted'}>
            {touched.username && uErr ? uErr : 'More than 3 characters. Letters, numbers, dot or underscore.'}
          </small>
        </div>
        <input className="input" type="email" placeholder="Email" autoComplete="email" value={form.email} onChange={set('email')} required />
        <select className="input" value={form.role} onChange={set('role')} aria-label="I am a">
          <option value="patient">I manage my own medicines</option>
          <option value="caregiver">I look after a family member</option>
          <option value="clinician">I am a doctor / pharmacist / nurse</option>
        </select>
        <div>
          <PasswordInput
            className={touched.password && pErr ? 'invalid' : ''}
            placeholder="Password (min 6 characters)"
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
            onBlur={blur('password')}
            required
          />
          {touched.password && pErr && <small className="error">{pErr}</small>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Creating...' : 'Sign up'}</button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [identifier, setIdentifier] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/forgot-password', { identifier });
      setResult(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  // Local development without SMTP: the server hands back the link so you can finish the flow on screen.
  const devPath = result?.devResetLink ? new URL(result.devResetLink).pathname : '';

  return (
    <AuthShell title="Forgot password?" subtitle="Enter your email or username and we will send you a reset link." footer={<Link to="/login">Back to log in</Link>}>
      {result ? (
        <div className="form">
          <p className="success-text" role="status">{result.message}</p>
          <p className="muted">The link works for 1 hour. Check your spam folder if you cannot find it.</p>
          {devPath && (
            <div className="notice">
              <p><b>Development mode:</b> email is not configured on the server, so here is your link directly.</p>
              <Link className="btn soft block" to={devPath}>Open reset page</Link>
            </div>
          )}
          <button type="button" className="btn ghost block" onClick={() => setResult(null)}>Try a different account</button>
        </div>
      ) : (
        <form onSubmit={submit} className="form">
          <input className="input" placeholder="Email or username" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoFocus />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary block lg" disabled={busy}>{busy ? 'Sending...' : 'Send reset link'}</button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const { token } = useParams();
  const nav = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const pErr = passwordError(password);
    if (pErr) return setError(pErr);
    if (password !== confirm) return setError('Passwords do not match');
    setBusy(true);
    setError('');
    try {
      await api.post(`/auth/reset-password/${token}`, { password });
      nav('/login', { replace: true, state: { notice: 'Password updated. You can log in with your new password.' } });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Choose a new password" footer={<Link to="/login">Back to log in</Link>}>
      <form onSubmit={submit} className="form">
        <PasswordInput placeholder="New password (min 6 characters)" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        <PasswordInput placeholder="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        {error && (
          <p className="error" role="alert">
            {error} {/invalid or has expired/.test(error) && <Link to="/forgot-password">Request a new link</Link>}
          </p>
        )}
        <button className="btn primary block lg" disabled={busy}>{busy ? 'Saving...' : 'Update password'}</button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmail() {
  const { verifyEmail } = useAuth();
  const nav = useNavigate();
  const { state } = useLocation();
  const email = state?.email || '';
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(state?.notice || '');
  const [devOtp, setDevOtp] = useState(state?.devOtp || '');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(60);
  const refs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!email) return <Navigate to="/login" replace />;

  const code = digits.join('');

  const submit = async (value = code) => {
    if (!/^\d{6}$/.test(value)) return setError('Enter the 6-digit code');
    setBusy(true);
    setError('');
    try {
      const u = await verifyEmail(email, value);
      nav(u.isAdmin ? '/admin' : '/', { replace: true });
    } catch (err) {
      setError(errMsg(err, 'Verification failed'));
      setDigits(['', '', '', '', '', '']);
      refs.current[0]?.focus();
    } finally {
      setBusy(false);
    }
  };

  const setDigit = (i, v) => {
    const d = v.replace(/\D/g, '');
    if (!d) return setDigits((a) => a.map((x, k) => (k === i ? '' : x)));
    const next = [...digits];
    d.slice(0, 6 - i).split('').forEach((ch, k) => { next[i + k] = ch; });
    setDigits(next);
    const last = Math.min(i + d.length, 5);
    refs.current[last]?.focus();
    if (next.every(Boolean)) submit(next.join(''));
  };

  const onKey = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const resend = async () => {
    setError('');
    setNotice('');
    try {
      const { data } = await api.post('/auth/resend-otp', { email });
      setNotice(data.message);
      if (data.devOtp) setDevOtp(data.devOtp);
      setCooldown(60);
    } catch (err) {
      setError(errMsg(err));
      const m = /(\d+) seconds/.exec(err.response?.data?.message || '');
      if (m) setCooldown(Number(m[1]));
    }
  };

  return (
    <AuthShell title="Verify your email" subtitle={`Enter the 6-digit code we sent to ${email}.`} footer={<Link to="/login">Back to log in</Link>}>
      <div className="form">
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }} onPaste={(e) => { e.preventDefault(); setDigit(0, e.clipboardData.getData('text')); }}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              className="input"
              style={{ width: 46, textAlign: 'center', fontSize: 22, padding: '10px 0' }}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              value={d}
              onChange={(e) => setDigit(i, e.target.value)}
              onKeyDown={(e) => onKey(i, e)}
              aria-label={`Digit ${i + 1}`}
              autoFocus={i === 0}
            />
          ))}
        </div>
        {notice && <p className="success-text" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {devOtp && (
          <div className="notice">
            <p><b>Development mode:</b> email is not configured on the server, so your code is <b>{devOtp}</b>.</p>
          </div>
        )}
        <button className="btn primary block lg" disabled={busy || code.length < 6} onClick={() => submit()}>{busy ? 'Verifying...' : 'Verify & continue'}</button>
        <button type="button" className="btn ghost block" disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        </button>
        <p className="muted">The code expires in 10 minutes. Check your spam folder if you cannot find it.</p>
      </div>
    </AuthShell>
  );
}
