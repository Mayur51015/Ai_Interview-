import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { getSocketBaseUrl } from '../../utils/socketConfig';
import toast from 'react-hot-toast';
import {
  HiOutlineBell,
  HiOutlineCheckCircle,
  HiOutlineX,
  HiOutlineVideoCamera,
  HiOutlineSparkles,
  HiOutlineDocumentText,
  HiOutlineExclamationCircle,
} from 'react-icons/hi';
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
      return <HiOutlineSparkles className="w-5 h-5 text-[var(--text-primary)]" />;
    case 'interview_accepted':
      return <HiOutlineVideoCamera className="w-5 h-5 text-emerald-500" />;
    case 'recruiter_verified':
      return <HiOutlineCheckCircle className="w-5 h-5 text-emerald-500" />;
    case 'recruiter_rejected':
      return <HiOutlineExclamationCircle className="w-5 h-5 text-red-500" />;
    case 'evaluation_ready':
      return <HiOutlineDocumentText className="w-5 h-5 text-[var(--text-primary)]" />;
    default:
      return <HiOutlineBell className="w-5 h-5 text-[var(--text-muted)]" />;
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

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Fetch notifications on mount / auth change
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
        // Background fetch error ignored
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [isAuthenticated, session]);

  // Real-time Socket.io listener for push events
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
      setNotifications((prev) => [newNotif, ...prev]);
      setUnreadCount((prev) => prev + 1);

      toast.custom(
        (t) => (
          <div
            className={`${
              t.visible ? 'animate-enter' : 'animate-leave'
            } max-w-md w-full glass-surface-strong rounded-2xl pointer-events-auto flex p-4`}
            onClick={() => {
              toast.dismiss(t.id);
              if (newNotif.link) navigate(newNotif.link);
            }}
          >
            <div className="flex-shrink-0 pt-0.5">
              {getNotificationIcon(newNotif.type)}
            </div>
            <div className="ml-3 flex-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {newNotif.title}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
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
      // Ignore background error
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
      toast.success('All marked as read');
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
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl glass-surface text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] transition-colors focus:outline-none"
        aria-label="View Notifications"
      >
        <HiOutlineBell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 text-[10px] font-bold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] rounded-full">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 glass-surface-strong rounded-2xl overflow-hidden z-50 animate-scale-in">
          {/* Header */}
          <div className="p-4 border-b border-[var(--glass-border)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[var(--text-primary)] text-sm">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAsRead}
                className="text-xs font-medium text-[var(--text-primary)] hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* Filter Bar */}
          <div className="px-4 py-2 glass-surface-subtle border-b border-[var(--glass-border)] flex gap-2">
            <button
              type="button"
              onClick={() => setFilterUnread(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                !filterUnread
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterUnread(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                filterUnread
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Notifications List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--glass-border)]">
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
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors relative group ${
                    notif.isRead
                      ? 'hover:bg-[var(--glass-hover)] opacity-75'
                      : 'bg-[var(--glass-surface-subtle)] hover:bg-[var(--glass-hover)]'
                  }`}
                >
                  <div className="flex-shrink-0 mt-0.5 p-2 rounded-xl glass-surface-subtle">
                    {getNotificationIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0 pr-4">
                    <div className="flex items-center justify-between gap-1">
                      <p className={`text-xs ${notif.isRead ? 'font-medium text-[var(--text-secondary)]' : 'font-bold text-[var(--text-primary)]'}`}>
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-[var(--text-muted)] flex-shrink-0">
                        {formatTimeAgo(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                      {notif.message}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 self-center">
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[var(--text-primary)]" />
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, notif.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-red-500 rounded transition-opacity"
                      aria-label="Delete notification"
                    >
                      <HiOutlineX className="w-3.5 h-3.5" />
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
