import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import api, { SERVER_URL } from '../api/client';
import { getToken } from '../utils/session';
import { useAuth } from './AuthContext';
import { useUI } from './UIContext';

const RealtimeContext = createContext(null);
export const useRealtime = () => useContext(RealtimeContext);

// Server-written message; fall back to a sensible default per type.
export const notificationText = (n) => {
  if (n.message) return n.message;
  const who = n.sender?.name || 'Someone';
  if (n.type === 'invite') return `${who} sent you a care circle invitation`;
  if (n.type === 'invite_accepted') return `${who} accepted your invitation`;
  if (n.type === 'invite_declined') return `${who} declined your invitation`;
  if (n.type === 'access_removed') return `${who} ended a care connection with you`;
  if (n.type === 'missed_dose') return `${who} skipped a dose`;
  if (n.type === 'nudge') return `${who} is reminding you to take your medicine`;
  return 'Notification';
};

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const { toast } = useUI();
  const [socket, setSocket] = useState(null);
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!user?._id) return undefined;
    let alive = true;
    const CARE_TYPES = ['invite', 'invite_accepted', 'invite_declined', 'access_removed'];
    const seen = new Set(); // a notification can arrive by socket AND by the fallback check - show it once
    const careChanged = () => window.dispatchEvent(new Event('cs:care-changed'));

    const handle = (n) => {
      if (n?._id) {
        if (seen.has(n._id)) return;
        seen.add(n._id);
      }
      setUnread((c) => c + 1);
      toast(notificationText(n), ['low_stock', 'missed_dose', 'nudge', 'invite_declined'].includes(n.type) ? 'warn' : 'info');
      if (CARE_TYPES.includes(n.type)) careChanged(); // e.g. "X accepted your invitation" -> refresh the Care Circle now
    };

    const syncCount = () =>
      api.get('/notifications/unread-count').then((r) => { if (alive) setUnread(r.data.count); }).catch(() => {});

    // Fallback for when the live connection is blocked or asleep: ask the server for anything we missed.
    let lastTop = null;
    const catchUp = async () => {
      try {
        const { data, cached } = await api.get('/notifications');
        if (!alive || cached || !Array.isArray(data)) return;
        const fresh = lastTop === null ? [] : data.filter((n) => !n.read && new Date(n.createdAt) > lastTop);
        if (data[0]) lastTop = new Date(data[0].createdAt);
        fresh.reverse().forEach(handle);
        if (fresh.length) careChanged();
        syncCount();
      } catch { /* offline */ }
    };

    syncCount();
    catchUp();

    const s = io(SERVER_URL, { auth: { token: getToken() }, reconnectionDelayMax: 10000 });
    s.on('notification', handle);
    s.on('care:update', careChanged);
    s.on('connect', () => { syncCount(); careChanged(); });
    setSocket(s);

    const poll = setInterval(() => { if (document.visibilityState === 'visible' && navigator.onLine) catchUp(); }, 25000);
    const onBack = () => { if (document.visibilityState === 'visible') { catchUp(); careChanged(); } };
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('online', onBack);

    return () => {
      alive = false;
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('online', onBack);
      s.disconnect();
      setSocket(null);
    };
  }, [user?._id, toast]);

  return <RealtimeContext.Provider value={{ socket, unread, setUnread, online }}>{children}</RealtimeContext.Provider>;
}
