import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useUI } from '../context/UIContext';
import { useRealtime } from '../context/RealtimeContext';
import { useMedicines } from '../context/MedicineContext';
import { ROLE_LABEL } from '../utils/labels';
import Avatar from './Avatar';
import Icon from './Icon';
import AdherenceCard from './AdherenceCard';

export function Logo({ size = 32 }) {
  return (
    <span className="logo">
      <span className="logo-mark" style={{ width: size, height: size }}><Icon name="pill" size={size * 0.62} /></span>
      <span className="logo-text">CareSync</span>
    </span>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useUI();
  const { unread, online } = useRealtime();
  const { todayList, stats, pendingCount } = useMedicines();
  const { pathname } = useLocation();

  const pendingToday = todayList.filter((m) => !stats.today?.[m._id]).length;

  const nav = [
    ['/', 'home', 'Dashboard', true],
    ['/medicines', 'pill', 'Medicines'],
    ['/care', 'users', 'Care Circle'],
    ['/reports', 'file', 'Reports'],
    ['/history', 'history', 'Dose log'],
    ['/library', 'book', 'Health Library'],
    ['/notifications', 'bell', 'Notifications'],
    ['/settings', 'settings', 'Settings'],
    ...(user.isAdmin ? [['/admin', 'grid', 'Admin portal']] : []),
  ];

  const badge = (to) => (to === '/notifications' ? unread : to === '/medicines' ? pendingToday : 0);
  const bottom = [['/', 'home', true], ['/medicines', 'pill'], ['/care', 'users'], ['/reports', 'file'], ['/library', 'book']];

  return (
    <div className="app">
      <aside className="sidebar">
        <Link to="/" className="side-logo"><Logo /></Link>
        <nav aria-label="Primary">
          {nav.map(([to, icon, label, end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-ico"><Icon name={icon} size={22} />{badge(to) > 0 && <b className="dot-badge">{badge(to) > 9 ? '9+' : badge(to)}</b>}</span>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <button className="nav-item" onClick={toggleTheme}>
            <span className="nav-ico"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={22} /></span>
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
          <div className="me">
            <Avatar user={user} size={38} />
            <div><strong>{user.name}</strong><span>{ROLE_LABEL[user.role] || 'Patient'}</span></div>
            <button className="icon-btn" onClick={logout} aria-label="Log out" title="Log out"><Icon name="logout" size={20} /></button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link to="/"><Logo size={30} /></Link>
          <div className="topbar-actions">
            <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={22} /></button>
            <Link to="/notifications" className="icon-btn nav-ico" aria-label="Notifications">
              <Icon name="bell" size={24} />{unread > 0 && <b className="dot-badge">{unread > 9 ? '9+' : unread}</b>}
            </Link>
            <Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" size={22} /></Link>
          </div>
        </header>

        {!online && <div className="offline-bar"><Icon name="wifi" size={16} /> You are offline - reminders, alarms, medicines and saved pages still work{pendingCount > 0 ? `. ${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync.` : '; changes will sync later.'}</div>}
        {online && pendingCount > 0 && <div className="offline-bar"><Icon name="wifi" size={16} /> Syncing {pendingCount} change{pendingCount === 1 ? '' : 's'} saved while you were offline...</div>}

        <div className="content">
          <main className="center" key={pathname}>
            <Outlet />
          </main>
          <aside className="rail">
            <AdherenceCard />
            <div className="card rail-note">
              <Icon name="shield" size={18} />
              <p>Your health data is private. Only people in your <Link to="/care">Care Circle</Link> can see what you allow.</p>
            </div>
            <footer className="rail-foot">CareSync is a reminder tool, not medical advice.<br />In an emergency call your local emergency number.</footer>
          </aside>
        </div>
      </div>

      <nav className="bottom-nav" aria-label="Primary">
        {bottom.map(([to, icon, end]) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `bn ${isActive ? 'active' : ''}`} aria-label={to}>
            <span className="nav-ico"><Icon name={icon} size={25} />{badge(to) > 0 && <b className="dot-badge">{badge(to)}</b>}</span>
          </NavLink>
        ))}
      </nav>

    </div>
  );
}
