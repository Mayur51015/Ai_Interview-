import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, User, LogOut, Settings, ChevronDown, Shield, Camera } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../common/NotificationBell';
import Breadcrumbs from './Breadcrumbs';
import AvatarModal from '../common/AvatarModal';

/**
 * Enterprise Top Navigation Bar (Zeal ERP Style)
 * Height: 64px, Sticky, Top-level actions, breadcrumbs, search, user menu.
 */
export default function TopNavigation({ onToggleSidebar, onToggleMobile }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const primaryRole = (user?.role || 'FRESHER').toUpperCase();
  const displayName = user?.name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User';
  const displayEmail = user?.email || '';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 h-16 bg-white dark:bg-surface-800 border-b border-surface-200 dark:border-surface-700/80 px-4 sm:px-6 flex items-center justify-between shadow-2xs transition-colors">
      {/* Left: Sidebar Toggle & Breadcrumbs */}
      <div className="flex items-center gap-3 sm:gap-4 min-w-0">
        {/* Mobile Hamburger */}
        <button
          onClick={onToggleMobile}
          className="md:hidden p-2 rounded-lg text-[#64748B] hover:text-[#172033] dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-700 focus:outline-none transition-colors"
          aria-label="Open mobile menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Desktop Collapse Toggle */}
        <button
          onClick={onToggleSidebar}
          className="hidden md:flex p-2 rounded-lg text-[#64748B] hover:text-[#172033] dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-700 focus:outline-none transition-colors"
          aria-label="Toggle sidebar collapse"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Breadcrumb Navigation */}
        <div className="hidden sm:block">
          <Breadcrumbs />
        </div>
      </div>

      {/* Right: Actions, Notifications, Theme, User Menu */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Interactive Role Portal Switcher */}
        <div className="relative group">
          <button
            type="button"
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold tracking-wider uppercase border border-surface-200 bg-surface-50 text-[#1E3A5F] hover:bg-surface-100 hover:border-surface-300 transition-all shadow-2xs"
          >
            <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{primaryRole} PORTAL</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {/* Quick Portal Switcher Dropdown */}
          <div className="absolute right-0 mt-1 w-52 bg-white border border-surface-200 rounded-xl shadow-xl hidden group-hover:block z-50 py-1.5 text-xs animate-slide-down">
            <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-surface-100 mb-1">
              Switch Role Portal View
            </div>
            <Link
              to="/fresher/dashboard"
              className="flex items-center justify-between px-3 py-2 text-slate-700 hover:bg-blue-50 hover:text-[#2563EB] transition-colors"
            >
              <span>Fresher / Learner Hub</span>
              {primaryRole === 'FRESHER' && <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />}
            </Link>
            <Link
              to="/recruiter/dashboard"
              className="flex items-center justify-between px-3 py-2 text-slate-700 hover:bg-blue-50 hover:text-[#2563EB] transition-colors"
            >
              <span>Recruiter Pipeline</span>
              {primaryRole === 'RECRUITER' && <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />}
            </Link>
            <Link
              to="/admin/dashboard"
              className="flex items-center justify-between px-3 py-2 text-slate-700 hover:bg-blue-50 hover:text-[#2563EB] transition-colors"
            >
              <span>Admin Control Center</span>
              {primaryRole === 'ADMIN' && <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />}
            </Link>
          </div>
        </div>

        {/* Notification Bell */}
        <NotificationBell />

        <div className="h-5 w-px bg-surface-200 dark:bg-surface-700 mx-1 hidden sm:block" />

        {/* User Profile Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border border-transparent hover:border-surface-200 dark:hover:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-all focus:outline-none"
            aria-expanded={profileOpen}
          >
            {user?.avatar || user?.avatarUrl ? (
              <img
                src={user.avatar || user.avatarUrl}
                alt={displayName}
                className="w-8 h-8 rounded-lg object-cover border border-surface-200 shadow-xs"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs">
                {initial}
              </div>
            )}

            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-[#172033] dark:text-white leading-tight truncate max-w-[120px]">
                {displayName}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-surface-400 leading-tight">
                {primaryRole}
              </p>
            </div>

            <ChevronDown className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-200 ${profileOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Dropdown Menu */}
          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 erp-card shadow-lg py-2 z-50 animate-fade-in divide-y divide-surface-100 dark:divide-surface-700/60">
              <div className="px-4 py-3">
                <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                  {displayName}
                </p>
                <p className="text-xs text-[#64748B] dark:text-surface-400 truncate mt-0.5">
                  {displayEmail}
                </p>
                <div className="mt-2">
                  <span className="inline-block px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-[#1E3A5F]/10 dark:bg-primary-950/60 text-[#1E3A5F] dark:text-primary-300">
                    {primaryRole}
                  </span>
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    setAvatarModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-[#2563EB] hover:bg-blue-50 transition-colors text-left font-medium"
                >
                  <Camera className="w-4 h-4 text-[#2563EB]" />
                  <span>Change Profile Picture</span>
                </button>

                <Link
                  to="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#172033] dark:text-surface-200 hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-colors"
                >
                  <User className="w-4 h-4 text-[#64748B]" />
                  <span>My Profile</span>
                </Link>

                <Link
                  to="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#172033] dark:text-surface-200 hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-colors"
                >
                  <Settings className="w-4 h-4 text-[#64748B]" />
                  <span>Settings</span>
                </Link>

                {primaryRole === 'RECRUITER' && (
                  <Link
                    to="/recruiter/onboarding"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#172033] dark:text-surface-200 hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-colors"
                  >
                    <Settings className="w-4 h-4 text-[#64748B]" />
                    <span>Recruiter Verification Details</span>
                  </Link>
                )}

                {primaryRole === 'ADMIN' && (
                  <Link
                    to="/admin/recruiters"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-xs text-[#172033] dark:text-surface-200 hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-colors"
                  >
                    <Shield className="w-4 h-4 text-[#64748B]" />
                    <span>Recruiter Queue</span>
                  </Link>
                )}
              </div>

              <div className="py-1">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-[#DC2626] hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors text-left font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Profile Picture Change Modal */}
      <AvatarModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
      />
    </header>
  );
}

