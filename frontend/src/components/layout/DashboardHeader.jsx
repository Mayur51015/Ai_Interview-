import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { liveAPI, notificationAPI } from '../../api';
import { io } from 'socket.io-client';
import { getSocketBaseUrl } from '../../utils/socketConfig';
import Breadcrumbs from './Breadcrumbs';
import ThemeToggle from '../common/ThemeToggle';
import toast from 'react-hot-toast';
import {
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  LogOut,
  Radio,
  Settings,
  Shield,
  User,
  X,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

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

/**
 * Enterprise Global Dashboard Header
 * Unifies the top-level section across Candidate, Recruiter, and Admin workspaces.
 * Features:
 * - Left: Page title, breadcrumbs, contextual description
 * - Right: Active interview re-entry pill, page action buttons, notification bell, user profile dropdown
 */
export default function DashboardHeader({
  title,
  subtitle,
  badge,
  breadcrumbs = true,
  customCrumbs,
  actions,
  className = '',
}) {
  const { user, session, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  // Active Live Interview Detection for Re-entry
  const [activeInterview, setActiveInterview] = useState(null);

  // Notification System State
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState('all'); // 'all' | 'unread'
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifError, setNotifError] = useState(null);

  // User Profile Dropdown State
  const [profileOpen, setProfileOpen] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const socketRef = useRef(null);

  // 1. Fetch active ongoing interview for instant re-entry access
  const checkActiveInterview = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await liveAPI.getActiveSession();
      if (res.data?.success && res.data.data?.hasActive) {
        setActiveInterview(res.data.data.activeInterview);
      } else {
        setActiveInterview(null);
      }
    } catch {
      // Non-critical background check
      setActiveInterview(null);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) checkActiveInterview();
    });
    // Poll every 30 seconds to keep live state fresh
    const interval = setInterval(checkActiveInterview, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [checkActiveInterview]);

  // 2. Load Real Backend Notifications
  const loadNotifications = useCallback(async () => {
    const token = session?.access_token || localStorage.getItem('accessToken');
    if (!isAuthenticated || !token) return;

      try {
        setNotifLoading(true);
        setNotifError(null);
        const res = await notificationAPI.getNotifications({ limit: 30 });
        if (res.data?.success) {
          setNotifications(res.data.data.notifications || []);
          setUnreadCount(Number(res.data.data.unreadCount) || 0);
        }
      } catch {
        setNotifError('Unable to load notifications');
      } finally {
        setNotifLoading(false);
      }
  }, [isAuthenticated, session]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadNotifications();
    });
    return () => {
      active = false;
    };
  }, [loadNotifications]);

  // 3. Socket.io Real-Time Push Notifications
  useEffect(() => {
    const token = session?.access_token || localStorage.getItem('accessToken');
    if (!isAuthenticated || !token) return;

    const socketUrl = getSocketBaseUrl();
    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnectionAttempts: 5,
    });

    socketRef.current = socket;

    socket.on('notification:new', (newNotif) => {
      setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)]);
      setUnreadCount((prev) => prev + 1);

      toast.custom(
        (t) => (
          <div
            className={`${
              t.visible ? 'animate-enter' : 'animate-leave'
            } max-w-md w-full glass-surface-strong rounded-2xl pointer-events-auto flex items-start gap-3 p-4 cursor-pointer transition-colors`}
            onClick={() => {
              toast.dismiss(t.id);
              if (newNotif.link) navigate(newNotif.link);
            }}
          >
            <div className="p-2 rounded-xl glass-surface-subtle text-[var(--text-primary)] shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                {newNotif.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                {newNotif.message}
              </p>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toast.dismiss(t.id);
              }}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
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

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated, session, navigate]);

  // 4. Outside Click & Keyboard Escape Listeners
  useEffect(() => {
    function handleClickOutside(event) {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Handlers for Notifications
  const handleMarkAsRead = async (id, e) => {
    e?.stopPropagation();
    try {
      await notificationAPI.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Ignore background failure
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

  const handleNotificationClick = async (notif) => {
    if (!notif.isRead) {
      handleMarkAsRead(notif.id);
    }
    setNotifOpen(false);
    if (notif.link) {
      navigate(notif.link);
    }
  };

  // Logout Workflow
  const handleLogout = async () => {
    setProfileOpen(false);
    if (socketRef.current) {
      socketRef.current.disconnect();
    }
    try {
      await logout();
      toast.success('Logged out successfully');
    } catch {
      // Fallback redirect
    }
    navigate('/login');
  };

  // User Profile Helpers
  const primaryRole = (user?.role || (user?.roles && user.roles[0]) || 'CANDIDATE').toUpperCase();
  const normalizedRole = primaryRole === 'FRESHER' ? 'CANDIDATE' : primaryRole;
  const displayName = user?.name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User';
  const displayEmail = user?.email || '';
  const initial = displayName.charAt(0).toUpperCase();
  const avatarUrl = user?.avatar_url || user?.user_metadata?.avatar_url;

  // Settings Route for user account settings
  const settingsRoute = '/settings';

  const filteredNotifications = notifFilter === 'unread'
    ? notifications.filter((n) => !n.isRead)
    : notifications;

  return (
    <header className={`mb-6 pb-4 border-b border-[var(--glass-border)] ${className}`}>
      {/* Top Breadcrumb Navigation */}
      {breadcrumbs && (
        <div className="mb-2">
          <Breadcrumbs customCrumbs={customCrumbs} />
        </div>
      )}

      {/* Main Header Container */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        {/* Left Side: Page Title & Contextual Subtitle */}
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] tracking-tight">
              {title}
            </h1>
            {badge && <span>{badge}</span>}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-3xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Right Side: Rejoin Pill, Actions, Theme Toggle, Notification Bell, User Profile */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 self-start md:self-auto flex-wrap">
          {activeInterview && (
            <Link
              to={activeInterview.rejoinUrl || `/live-interview?room=${activeInterview.roomId}`}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all"
              title="Click to return to your ongoing live interview"
            >
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Live Interview Active — Rejoin</span>
            </Link>
          )}

          {actions && <div className="flex items-center gap-2">{actions}</div>}

          <ThemeToggle variant="icon" />

          {/* --- Notification Bell --- */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen(!notifOpen);
                setProfileOpen(false);
              }}
              className={`relative p-2 rounded-xl glass-surface transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-current/25 ${
                notifOpen
                  ? 'bg-[var(--glass-hover)] border-[var(--glass-border-strong)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)]'
              }`}
              aria-label="View notifications"
              aria-expanded={notifOpen}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[10px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {/* Notification Dropdown Pane */}
            {notifOpen && (
              <div
                className="absolute right-0 mt-2 w-80 sm:w-96 glass-surface-strong rounded-2xl z-50 overflow-hidden animate-scale-in"
                role="region"
                aria-label="Notifications Pane"
              >
                <div className="px-4 py-3 border-b border-[var(--glass-border)] flex items-center justify-between glass-surface-subtle">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] text-[10px] font-bold">
                        {unreadCount} new
                      </span>
                    )}
                  </div>

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllAsRead}
                      className="text-[11px] font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
                      title="Mark all as read"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>

                {/* Filter Tabs */}
                <div className="flex border-b border-[var(--glass-border)] text-xs px-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setNotifFilter('all')}
                    className={`px-3 py-1.5 font-semibold border-b-2 transition-colors ${
                      notifFilter === 'all'
                        ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    All ({notifications.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifFilter('unread')}
                    className={`px-3 py-1.5 font-semibold border-b-2 transition-colors ${
                      notifFilter === 'unread'
                        ? 'border-[var(--text-primary)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Unread ({unreadCount})
                  </button>
                </div>

                {/* Notifications List */}
                <div className="max-h-80 overflow-y-auto divide-y divide-[var(--glass-border)]">
                  {notifLoading && (
                    <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                      <div className="w-5 h-5 border-2 border-[var(--text-primary)] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                      Loading notifications...
                    </div>
                  )}

                  {!notifLoading && notifError && (
                    <div className="p-4 text-center text-xs text-red-500 flex items-center justify-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      <span>{notifError}</span>
                    </div>
                  )}

                  {!notifLoading && !notifError && filteredNotifications.length === 0 && (
                    <div className="py-8 px-4 text-center text-xs text-[var(--text-muted)]">
                      <Bell className="w-6 h-6 mx-auto mb-1.5 opacity-40" />
                      <p className="font-semibold text-[var(--text-secondary)]">
                        No notifications
                      </p>
                      <p className="text-[11px] mt-0.5">
                        {notifFilter === 'unread'
                          ? "You're all caught up with unread messages."
                          : 'Recent alerts and session invitations will appear here.'}
                      </p>
                    </div>
                  )}

                  {!notifLoading &&
                    !notifError &&
                    filteredNotifications.map((notif) => (
                      <div
                        key={notif.id}
                        onClick={() => handleNotificationClick(notif)}
                        className={`p-3.5 text-xs transition-colors flex items-start gap-3 cursor-pointer ${
                          notif.isRead
                            ? 'hover:bg-[var(--glass-hover)] opacity-75'
                            : 'bg-[var(--glass-surface-subtle)] hover:bg-[var(--glass-hover)]'
                        }`}
                      >
                        <div
                          className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                            notif.isRead ? 'bg-transparent' : 'bg-[var(--text-primary)]'
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[var(--text-primary)] truncate">
                              {notif.title}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                              {formatTimeAgo(notif.createdAt || notif.created_at)}
                            </span>
                          </div>
                          <p className="text-[var(--text-secondary)] text-[11px] mt-0.5 line-clamp-2">
                            {notif.message}
                          </p>
                        </div>
                        {!notif.isRead && (
                          <button
                            type="button"
                            onClick={(e) => handleMarkAsRead(notif.id, e)}
                            className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                            title="Mark as read"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                </div>

                {notifications.length > 0 && (
                  <div className="p-2 border-t border-[var(--glass-border)] text-center glass-surface-subtle">
                    <span className="text-[10px] text-[var(--text-muted)]">
                      Real-time updates active
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* --- User Profile Dropdown --- */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen(!profileOpen);
                setNotifOpen(false);
              }}
              className={`flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl glass-surface transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-current/25 ${
                profileOpen ? 'bg-[var(--glass-hover)] border-[var(--glass-border-strong)]' : 'hover:bg-[var(--glass-hover)]'
              }`}
              aria-label="User account menu"
              aria-expanded={profileOpen}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="w-7 h-7 rounded-lg object-cover border border-[var(--glass-border)]"
                />
              ) : (
                <div className="w-7 h-7 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-xs font-bold">
                  {initial}
                </div>
              )}

              <div className="hidden sm:block text-left max-w-[120px]">
                <p className="text-xs font-bold text-[var(--text-primary)] truncate leading-none">
                  {displayName}
                </p>
                <span className="text-[10px] font-semibold text-[var(--text-muted)] leading-none">
                  {normalizedRole}
                </span>
              </div>

              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </button>

            {/* Profile Dropdown Menu */}
            {profileOpen && (
              <div
                className="absolute right-0 mt-2 w-56 glass-surface-strong rounded-2xl z-50 py-1.5 text-xs animate-scale-in"
                role="menu"
                aria-label="User Menu"
              >
                <div className="px-3.5 py-2.5 border-b border-[var(--glass-border)]">
                  <p className="font-bold text-[var(--text-primary)] truncate">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                    {displayEmail}
                  </p>
                  <div className="mt-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                      <Shield className="w-2.5 h-2.5" />
                      <span>{normalizedRole}</span>
                    </span>
                  </div>
                </div>

                <div className="py-1">
                  <Link
                    to="/profile"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)] transition-colors"
                    role="menuitem"
                  >
                    <User className="w-4 h-4 text-[var(--text-muted)]" />
                    <span>My Profile</span>
                  </Link>

                  <Link
                    to={settingsRoute}
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)] transition-colors"
                    role="menuitem"
                  >
                    <Settings className="w-4 h-4 text-[var(--text-muted)]" />
                    <span>Settings</span>
                  </Link>

                  {normalizedRole === 'ADMIN' && (
                    <Link
                      to="/admin/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--text-primary)] transition-colors"
                      role="menuitem"
                    >
                      <Shield className="w-4 h-4 text-[var(--text-muted)]" />
                      <span>Platform Settings</span>
                    </Link>
                  )}
                </div>

                <div className="border-t border-[var(--glass-border)] my-1" />

                <div className="px-1 py-0.5">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors font-medium text-left"
                    role="menuitem"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
