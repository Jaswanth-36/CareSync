import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../api/client';
import { useRealtime, notificationText } from '../context/RealtimeContext';
import { useUI } from '../context/UIContext';
import { timeAgo } from '../utils/dates';
import Avatar from '../components/Avatar';
import Icon from '../components/Icon';

const ICON = { low_stock: 'box', missed_dose: 'alert', invite: 'userplus', invite_accepted: 'users', access_removed: 'lock', nudge: 'bell' };

export default function Notifications() {
  const { socket, setUnread } = useRealtime();
  const { toast } = useUI();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [deleting, setDeleting] = useState(false);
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

  // Handle individual selection toggle
  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Toggle select all notifications
  const toggleSelectAll = () => {
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((n) => n._id)));
    }
  };

  // Delete selected notifications (or a single ID if passed)
  const deleteNotifications = async (idToDelete = null) => {
    const ids = idToDelete ? [idToDelete] : Array.from(selectedIds);
    if (!ids.length) return;

    setDeleting(true);
    try {
      await api.delete('/notifications', { data: { ids } });
      setItems((prev) => prev.filter((n) => !ids.includes(n._id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      toast(`${ids.length} ${ids.length === 1 ? 'notification' : 'notifications'} deleted`, 'success');
    } catch (err) {
      toast(errMsg(err) || 'Failed to delete notifications', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const allSelected = items.length > 0 && selectedIds.size === items.length;

  return (
    <>
      <div className="row spread wrap gap align-center mb-3">
        <h2 className="page-title" style={{ margin: 0 }}>Notifications</h2>

        {items.length > 0 && (
          <div className="row gap align-center">
            <button
              type="button"
              className="btn ghost sm"
              onClick={toggleSelectAll}
            >
              {allSelected ? 'Deselect all' : 'Select all'}
            </button>
            {selectedIds.size > 0 && (
              <button
                type="button"
                className="btn danger sm row gap-xs align-center"
                disabled={deleting}
                onClick={() => deleteNotifications()}
              >
                <Icon name="trash" size={14} />
                Delete selected ({selectedIds.size})
              </button>
            )}
          </div>
        )}
      </div>

      {loading && <div className="card empty"><p>Loading...</p></div>}
      {!loading && items.length === 0 && <div className="card empty"><p>Nothing yet. Care circle requests, missed-dose alerts and low-stock warnings appear here in real time.</p></div>}

      {items.length > 0 && (
        <div className="card list">
          {items.map((n) => {
            const isSelected = selectedIds.has(n._id);
            const body = (
              <>
                <div 
                  className="note-checkbox" 
                  onClick={(e) => { 
                    e.preventDefault(); 
                    e.stopPropagation(); 
                    toggleSelect(n._id); 
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}} // Handled by parent wrapper click
                  />
                </div>
                {n.sender ? <Avatar user={n.sender} size={44} /> : <span className="note-ico"><Icon name={ICON[n.type] || 'bell'} size={22} /></span>}
                <div className="note-body grow">
                  <p>{notificationText(n)}</p>
                  <small className="muted">{timeAgo(n.createdAt)}</small>
                </div>
                {n.type === 'nudge' && <span className="tag Snoozed">Reminder</span>}
                {['missed_dose', 'low_stock'].includes(n.type) && (
                  <span className={`tag ${n.type === 'missed_dose' ? 'Missed' : 'Snoozed'}`}>
                    {n.type === 'missed_dose' ? 'Missed dose' : 'Low stock'}
                  </span>
                )}
                <button
                  type="button"
                  className="btn ghost icon-only sm"
                  title="Delete notification"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    deleteNotifications(n._id);
                  }}
                >
                  <Icon name="trash" size={16} />
                </button>
              </>
            );
            const cls = `note ${fresh.current.has(n._id) ? 'new' : ''} ${isSelected ? 'selected' : ''}`;
            return n.link ? (
              <Link key={n._id} to={n.link} className={cls}>{body}</Link>
            ) : (
              <div key={n._id} className={cls}>{body}</div>
            );
          })}
        </div>
      )}
    </>
  );
}