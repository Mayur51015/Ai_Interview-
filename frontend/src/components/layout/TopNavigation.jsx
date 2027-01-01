import { useState, useRef, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, User, LogOut, Settings, ChevronDown, Shield, Camera, Radio, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { liveAPI } from '../../api';
import NotificationBell from '../common/NotificationBell';
import ThemeToggle from '../common/ThemeToggle';
import Breadcrumbs from './Breadcrumbs';
import AvatarModal from '../common/AvatarModal';

/**
 * Global Enterprise Top Navigation Bar
 * Compact 56px sticky bar across all authenticated portal views:
 * - Left: Mobile menu / Desktop sidebar collapse toggle & Breadcrumbs
 * - Right: Active live interview rejoin pill, Role indicator, NotificationBell, ThemeToggle, Profile menu
 */
export default function TopNavigation({ isCollapsed = false, onToggleSidebar, onToggleMobile }) {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [activeInterview, setActiveInterview] = useState(null);
  const dropdownRef = useRef(null);

  // Check active live interview for one-click session reentry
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
      setActiveInterview(null);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const timer = setTimeout(() => {
      checkActiveInterview();
    }, 0);
    const interval = setInterval(checkActiveInterview, 30000);
    const handleLiveUpdated = () => {
      checkActiveInterview();
    };
    window.addEventListener('live-session-updated', handleLiveUpdated);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener('live-session-updated', handleLiveUpdated);
    };
  }, [checkActiveInterview]);

  // Close profile dropdown on outside click or Escape
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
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

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const rawRole = (user?.role || (user?.roles && user.roles[0]) || 'CANDIDATE').toUpperCase();
  const primaryRole = rawRole === 'FRESHER' ? 'CANDIDATE' : rawRole;
  const displayName = user?.name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User';
  const displayEmail = user?.email || '';
  const avatarUrl = user?.avatar || user?.avatarUrl || user?.user_metadata?.avatar_url;
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-14 bg-[var(--surface-card)] border-b border-[var(--border-color)] px-4 sm:px-6 flex items-center justify-between gap-3">
      {/* Left: Sidebar Controls & Persistent Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobile}
          className="md:hidden p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] focus:outline-none transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden md:flex p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] focus:outline-none transition-colors"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <div className="min-w-0">
          <Breadcrumbs />
        </div>
      </div>

      {/* Right: Active Session Pill, Notifications, Theme, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {activeInterview && (
          <Link
            to={activeInterview.rejoinUrl || `/live-interview?room=${activeInterview.roomId}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
            title="Return to active live interview room"
          >
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span className="hidden sm:inline">Live Interview Active — Rejoin</span>
            <span className="sm:hidden">Rejoin</span>
          </Link>
        )}

        <NotificationBell />

        <ThemeToggle variant="icon" />

        <div className="h-5 w-px bg-[var(--border-color)] mx-0.5 hidden sm:block" />

        {/* Profile Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((prev) => !prev)}
            className="flex items-center gap-2 px-1.5 py-1 rounded-lg border border-transparent hover:border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors focus:outline-none"
            aria-expanded={profileOpen}
            aria-label="User account menu"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="w-7 h-7 rounded-md object-cover border border-[var(--border-color)]"
              />
            ) : (
              <div className="w-7 h-7 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center font-semibold text-xs uppercase">
                {initial}
              </div>
            )}

            <div className="hidden md:block text-left max-w-[130px]">
              <p className="text-xs font-semibold text-[var(--text-primary)] leading-tight truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                {primaryRole}
              </p>
            </div>

            <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform duration-150 ${profileOpen ? 'rotate-180' : ''}`} />
          </button>

          {profileOpen && (
            <div
              className="absolute right-0 mt-1.5 w-60 bg-[var(--surface-card)] border border-[var(--border-color)] shadow-[var(--shadow-elevated)] rounded-lg py-1.5 z-50 animate-scale-in divide-y divide-[var(--border-color)]"
              role="menu"
              aria-label="User account options"
            >
              <div className="px-3.5 py-2.5">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {displayName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                  {displayEmail}
                </p>
                <div className="mt-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide rounded bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
                    <Shield className="w-2.5 h-2.5" />
                    {primaryRole}
                  </span>
                </div>
              </div>

              <div className="py-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setAvatarModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors text-left"
                  role="menuitem"
                >
                  <Camera className="w-4 h-4 text-[var(--text-muted)]" />
                  <span>Change Profile Picture</span>
                </button>

                <Link
                  to="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
                  role="menuitem"
                >
                  <User className="w-4 h-4 text-[var(--text-muted)]" />
                  <span>My Profile</span>
                </Link>

                <Link
                  to="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
                  role="menuitem"
                >
                  <Settings className="w-4 h-4 text-[var(--text-muted)]" />
                  <span>Settings</span>
                </Link>

                {primaryRole === 'RECRUITER' && (
                  <Link
                    to="/recruiter/onboarding"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
                    role="menuitem"
                  >
                    <Shield className="w-4 h-4 text-[var(--text-muted)]" />
                    <span>Recruiter Verification</span>
                  </Link>
                )}

                {primaryRole === 'ADMIN' && (
                  <Link
                    to="/admin/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors"
                    role="menuitem"
                  >
                    <Shield className="w-4 h-4 text-[var(--text-muted)]" />
                    <span>Platform Settings</span>
                  </Link>
                )}
              </div>

              <div className="py-1 text-xs">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors text-left font-medium"
                  role="menuitem"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <AvatarModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
      />
    </header>
  );
}
