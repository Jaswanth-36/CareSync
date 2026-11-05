import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useRealtime, notificationText } from '../context/RealtimeContext';
import { timeAgo } from '../utils/dates';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

const ICON = { low_stock: 'box', missed_dose: 'alert', invite: 'userplus', invite_accepted: 'users', access_removed: 'lock', nudge: 'bell' };

export default function Notifications() {
  const { socket, setUnread } = useRealtime();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const fresh = useRef(new Set());

  useEffect(() => {
    api
      .get('/notifications')
      .then((r) => {
        r.data.filter((n) => !n.read).forEach((n) => fresh.current.add(n._id));
        setItems(r.data);
        if (fresh.current.size) api.patch('/notifications/read-all').then(() => setUnread(0));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [setUnread]);

  useEffect(() => {
    if (!socket) return undefined;
    const onNote = (n) => {
      fresh.current.add(n._id);
      setItems((l) => [n, ...l]);
      api.patch('/notifications/read-all').then(() => setUnread(0));
    };
    socket.on('notification', onNote);
    return () => socket.off('notification', onNote);
  }, [socket, setUnread]);

  return (
    <>
      <h2 className="page-title">Notifications</h2>
      {loading && <div className="card empty"><p>Loading...</p></div>}
      {!loading && items.length === 0 && <div className="card empty"><p>Nothing yet. Care circle requests, missed-dose alerts and low-stock warnings appear here in real time.</p></div>}
      {items.length > 0 && (
        <div className="card list">
          {items.map((n) => {
            const body = (
              <>
                {n.sender ? <Avatar user={n.sender} size={44} /> : <span className="note-ico"><Icon name={ICON[n.type] || 'bell'} size={22} /></span>}
                <div className="note-body">
                  <p>{notificationText(n)}</p>
                  <small className="muted">{timeAgo(n.createdAt)}</small>
                </div>
                {n.type === 'nudge' && <span className="tag Snoozed">Reminder</span>}
                {['missed_dose', 'low_stock'].includes(n.type) && <span className={`tag ${n.type === 'missed_dose' ? 'Missed' : 'Snoozed'}`}>{n.type === 'missed_dose' ? 'Missed dose' : 'Low stock'}</span>}
              </>
            );
            const cls = `note ${fresh.current.has(n._id) ? 'new' : ''}`;
            return n.link ? <Link key={n._id} to={n.link} className={cls}>{body}</Link> : <div key={n._id} className={cls}>{body}</div>;
          })}
        </div>
      )}
    </>
  );
}
