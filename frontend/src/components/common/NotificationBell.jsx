import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { getSocketBaseUrl } from '../../utils/socketConfig';
import toast from 'react-hot-toast';
import {
  Bell,
  CheckCircle2,
  X,
  Video,
  Sparkles,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { notificationAPI } from '../../api';

function formatTimeAgo(dateString) {
  if (!dateString) return '';
  const now = new Date();
  const past = new Date(dateString);
  const diffSec = Math.floor((now - past) / 1000);

  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

function getNotificationIcon(type) {
  switch (type) {
    case 'interview_offer':
      return <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />;
    case 'interview_accepted':
      return <Video className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'recruiter_verified':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    case 'recruiter_rejected':
      return <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />;
    case 'evaluation_ready':
      return <FileText className="w-4 h-4 text-[var(--accent-primary)]" />;
    default:
      return <Bell className="w-4 h-4 text-[var(--text-muted)]" />;
  }
}

export default function NotificationBell() {
  const { session, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(false);

  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  useEffect(() => {
    let ignore = false;
    async function load() {
      const token = session?.access_token || localStorage.getItem('accessToken');
      if (!isAuthenticated || !token) return;
      try {
        setLoading(true);
        const res = await notificationAPI.getNotifications({ limit: 30 });
        if (!ignore && res.data?.success) {
          setNotifications(res.data.data.notifications || []);
          setUnreadCount(res.data.data.unreadCount || 0);
        }
      } catch {
        // Non-critical background fetch
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [isAuthenticated, session]);

  useEffect(() => {
    const token = session?.access_token || localStorage.getItem('accessToken') || localStorage.getItem('token');
    if (!isAuthenticated || !token) return;

    const socketUrl = getSocketBaseUrl();
    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnectionAttempts: 5,
    });

    socket.on('notification:new', (newNotif) => {
      setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
      setUnreadCount((prev) => prev + 1);

      toast.custom(
        (t) => (
          <div
            className={`${
              t.visible ? 'animate-enter' : 'animate-leave'
            } max-w-md w-full bg-[var(--surface-card)] border border-[var(--border-color)] shadow-[var(--shadow-elevated)] rounded-lg pointer-events-auto flex items-start gap-3 p-3.5 cursor-pointer`}
            onClick={() => {
              toast.dismiss(t.id);
              if (newNotif.link) navigate(newNotif.link);
            }}
          >
            <div className="shrink-0 mt-0.5">{getNotificationIcon(newNotif.type)}</div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {newNotif.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)] line-clamp-2">
                {newNotif.message}
              </p>
            </div>
          </div>
        ),
        { duration: 5000 }
      );
    });

    socket.on('notification:read', ({ id }) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    });

    socket.on('notification:all_read', () => {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    });

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, session?.access_token, navigate]);

  const handleMarkAsRead = async (id, link) => {
    try {
      await notificationAPI.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore background mark error
    }

    if (link) {
      setIsOpen(false);
      navigate(link);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationAPI.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch {
      toast.error('Failed to mark all as read');
    }
  };

  const handleDelete = async (e, id) => {
    e.stopPropagation();
    try {
      await notificationAPI.deleteNotification(id);
      const target = notifications.find((n) => n.id === id);
      if (target && !target.isRead) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      toast.error('Failed to delete notification');
    }
  };

  const displayedNotifications = filterUnread
    ? notifications.filter((n) => !n.isRead)
    : notifications;

  if (!isAuthenticated) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative w-8 h-8 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/40"
        aria-label="View Notifications"
        aria-expanded={isOpen}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[16px] h-[16px] px-1 text-[10px] font-bold bg-[var(--accent-primary)] text-white rounded-full">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-80 sm:w-96 bg-[var(--surface-card)] border border-[var(--border-color)] shadow-[var(--shadow-elevated)] rounded-lg overflow-hidden z-50 animate-scale-in">
          <div className="px-4 py-3 border-b border-[var(--border-color)] flex items-center justify-between bg-[var(--surface-subtle)]">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[var(--text-primary)] text-xs uppercase tracking-wider">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="px-3 py-2 border-b border-[var(--border-color)] flex gap-1.5">
            <button
              type="button"
              onClick={() => setFilterUnread(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                !filterUnread
                  ? 'bg-[var(--btn-primary-bg)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterUnread(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                filterUnread
                  ? 'bg-[var(--btn-primary-bg)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-color)]">
            {loading && notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">
                Loading notifications...
              </div>
            ) : displayedNotifications.length === 0 ? (
              <div className="p-8 text-center text-[var(--text-muted)] text-xs">
                {filterUnread ? 'No unread notifications' : 'No notifications yet'}
              </div>
            ) : (
              displayedNotifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleMarkAsRead(notif.id, notif.link)}
                  className={`p-3 flex items-start gap-2.5 cursor-pointer transition-colors relative group ${
                    notif.isRead
                      ? 'hover:bg-[var(--surface-hover)] opacity-75'
                      : 'bg-[var(--accent-subtle)]/40 hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="shrink-0 mt-0.5 p-1.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                    {getNotificationIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0 pr-3">
                    <div className="flex items-center justify-between gap-1">
                      <p className={`text-xs truncate ${notif.isRead ? 'font-medium text-[var(--text-secondary)]' : 'font-semibold text-[var(--text-primary)]'}`}>
                        {notif.title}
                      </p>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        {formatTimeAgo(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                      {notif.message}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 self-center">
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)]" />
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, notif.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-red-500 rounded transition-opacity"
                      aria-label="Delete notification"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
