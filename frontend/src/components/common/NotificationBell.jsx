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
      return <HiOutlineSparkles className="w-5 h-5 text-indigo-500" />;
    case 'interview_accepted':
      return <HiOutlineVideoCamera className="w-5 h-5 text-emerald-500" />;
    case 'recruiter_verified':
      return <HiOutlineCheckCircle className="w-5 h-5 text-emerald-500" />;
    case 'recruiter_rejected':
      return <HiOutlineExclamationCircle className="w-5 h-5 text-rose-500" />;
    case 'evaluation_ready':
      return <HiOutlineDocumentText className="w-5 h-5 text-primary-500" />;
    default:
      return <HiOutlineBell className="w-5 h-5 text-surface-400" />;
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
            } max-w-md w-full bg-white dark:bg-surface-900 shadow-xl rounded-xl pointer-events-auto flex ring-1 ring-black/5 dark:ring-white/10 p-4 border border-surface-200 dark:border-surface-800`}
            onClick={() => {
              toast.dismiss(t.id);
              if (newNotif.link) navigate(newNotif.link);
            }}
          >
            <div className="flex-shrink-0 pt-0.5">
              {getNotificationIcon(newNotif.type)}
            </div>
            <div className="ml-3 flex-1">
              <p className="text-sm font-semibold text-surface-900 dark:text-white">
                {newNotif.title}
              </p>
              <p className="mt-1 text-xs text-surface-500 dark:text-surface-400">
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
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors focus:outline-none"
        aria-label="View Notifications"
      >
        <HiOutlineBell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-[1.125rem] h-[1.125rem] px-1 text-[10px] font-bold text-white bg-accent-600 rounded-full ring-2 ring-white dark:ring-surface-950 animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Card */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-surface-900 rounded-2xl shadow-2xl border border-surface-200 dark:border-surface-800 overflow-hidden z-50 animate-scale-in">
          {/* Header */}
          <div className="p-4 border-b border-surface-200 dark:border-surface-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-surface-900 dark:text-white text-sm">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-accent-100 text-accent-700 dark:bg-accent-950/60 dark:text-accent-300">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                className="text-xs font-medium text-accent-600 dark:text-accent-400 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* Filter Bar */}
          <div className="px-4 py-2 bg-surface-50 dark:bg-surface-800/50 border-b border-surface-200 dark:border-surface-800 flex gap-2">
            <button
              onClick={() => setFilterUnread(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                !filterUnread
                  ? 'bg-white dark:bg-surface-800 text-surface-900 dark:text-white shadow-xs font-semibold'
                  : 'text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => setFilterUnread(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                filterUnread
                  ? 'bg-white dark:bg-surface-800 text-surface-900 dark:text-white shadow-xs font-semibold'
                  : 'text-surface-500 hover:text-surface-700 dark:hover:text-surface-300'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {/* Notifications List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-surface-100 dark:divide-surface-800/60">
            {loading && notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-surface-400">
                Loading notifications...
              </div>
            ) : displayedNotifications.length === 0 ? (
              <div className="p-8 text-center text-surface-400 text-xs">
                {filterUnread ? 'No unread notifications' : 'No notifications yet'}
              </div>
            ) : (
              displayedNotifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleMarkAsRead(notif.id, notif.link)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors relative group ${
                    notif.isRead
                      ? 'bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/40 opacity-80'
                      : 'bg-primary-50/40 dark:bg-primary-950/20 hover:bg-primary-50/70 dark:hover:bg-primary-950/40'
                  }`}
                >
                  <div className="flex-shrink-0 mt-0.5 p-2 rounded-xl bg-surface-100 dark:bg-surface-800">
                    {getNotificationIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0 pr-4">
                    <div className="flex items-center justify-between gap-1">
                      <p className={`text-xs ${notif.isRead ? 'font-medium text-surface-800 dark:text-surface-200' : 'font-bold text-surface-900 dark:text-white'}`}>
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-surface-400 flex-shrink-0">
                        {formatTimeAgo(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5 line-clamp-2">
                      {notif.message}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-1.5 self-center">
                    {!notif.isRead && (
                      <span className="w-2 h-2 rounded-full bg-accent-600 dark:bg-accent-400" />
                    )}
                    <button
                      onClick={(e) => handleDelete(e, notif.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-surface-400 hover:text-rose-500 rounded transition-opacity"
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
