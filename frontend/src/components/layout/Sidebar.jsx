import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import MaViLogo from '../common/MaViLogo';
import {
  LayoutDashboard,
  FileText,
  BrainCircuit,
  Video,
  BarChart3,
  MessageSquare,
  ShieldCheck,
  Briefcase,
  Compass,
  Users,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Settings,
  Camera,
  X,
  Shield,
  Server,
  Award,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AvatarModal from '../common/AvatarModal';

/**
 * Enterprise Left Sidebar Navigation
 * Sole primary navigation system for authenticated layouts.
 * Supports:
 * - 3 Canonical Roles: CANDIDATE, RECRUITER, ADMIN
 * - Expanded (250px) and Collapsed (72px) modes
 * - Active route styling, badges, and floating tooltips
 * - Mobile slide-out drawer
 * - Persistent footer with avatar upload, settings, and sign out
 */
export default function Sidebar({
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const handleLogout = async () => {
    if (setMobileOpen) setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  // Resolve the active role strictly to one of the 3 supported roles
  const userRoles = (user?.roles || [user?.role || 'Candidate']).map((r) =>
    typeof r === 'string' ? r.toLowerCase() : ''
  );

  let activeRole = 'CANDIDATE';
  if (userRoles.includes('admin') || userRoles.includes('super admin')) {
    activeRole = 'ADMIN';
  } else if (userRoles.includes('recruiter') || userRoles.includes('interviewer')) {
    activeRole = 'RECRUITER';
  }

  // 1. Candidate Navigation
  const candidateNav = [
    { label: 'Dashboard', path: '/fresher/dashboard', icon: LayoutDashboard },
    { label: 'Expert Interviewers', path: '/candidate/interviewers', icon: Award, badge: 'Free' },
    { label: 'AI Mock Interview', path: '/interview', icon: BrainCircuit, badge: 'AI' },
    { label: 'HR Simulator (STAR)', path: '/hr-coach', icon: Compass },
    { label: 'Resume AI Analyzer', path: '/resume', icon: FileText, badge: 'AI' },
    { label: 'Live Connect', path: '/live-interview', icon: Video, badge: 'Live' },
    { label: 'Performance Reports', path: '/reports', icon: BarChart3 },
    { label: 'Community', path: '/community', icon: MessageSquare },
  ];

  // 2. Recruiter Navigation
  const recruiterNav = [
    { label: 'Recruiter Dashboard', path: '/recruiter/dashboard', icon: LayoutDashboard },
    { label: 'Interviewer Workspace', path: '/interviewer/dashboard', icon: Award },
    { label: 'Discover Candidates', path: '/recruiter/candidates', icon: Users, badge: 'Pipeline' },
    { label: 'Live Interview Rooms', path: '/live-interview', icon: Video, badge: 'Active' },
    { label: 'Evaluations & Reports', path: '/reports', icon: BarChart3 },
    { label: 'Verification Profile', path: '/recruiter/onboarding', icon: Briefcase },
    { label: 'Candidate Community', path: '/community', icon: MessageSquare },
  ];

  // 3. Admin Navigation
  const adminNav = [
    { label: 'Control Center', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'User Directory', path: '/admin/users', icon: Users },
    { label: 'Recruiter Verification', path: '/admin/recruiters', icon: ShieldCheck, badge: 'Queue' },
    { label: 'Interviewer Approvals', path: '/admin/expert-interviewers', icon: UserCheck, badge: 'Queue' },
    { label: 'Evaluation Review Queue', path: '/admin/review-queue', icon: ShieldAlert, badge: 'Audit' },
    { label: 'Interview Monitoring', path: '/admin/interviews', icon: Video, badge: 'Live' },
    { label: 'Platform Analytics', path: '/admin/analytics', icon: BarChart3 },
    { label: 'Evaluation Reports', path: '/reports', icon: FileText },
    { label: 'Security Audit Logs', path: '/admin/audit-logs', icon: Shield },
    { label: 'System Diagnostics', path: '/admin/health', icon: Server },
    { label: 'Platform Settings', path: '/admin/settings', icon: Settings },
  ];

  let currentNav = candidateNav;
  if (activeRole === 'RECRUITER') currentNav = recruiterNav;
  if (activeRole === 'ADMIN') currentNav = adminNav;

  const displayName = user?.name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User';
  const displayEmail = user?.email || '';
  const displayAvatar = user?.avatar || user?.avatarUrl;
  const initial = displayName.charAt(0).toUpperCase();

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-surface-900 border-r border-surface-200 dark:border-surface-800 select-none">
      {/* Brand Header */}
      <div className={`h-16 border-b border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shrink-0 flex items-center ${
        isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
      }`}>
        {!isCollapsed ? (
          <>
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen && setMobileOpen(false)}
              className="flex items-center overflow-hidden min-w-0 group"
            >
              <MaViLogo
                size="sm"
                showWordmark
                subtitle="Interview Platform"
                imgClassName="w-8 h-8 group-hover:scale-105 transition-transform"
              />
            </Link>

            <div className="flex items-center gap-1">
              {/* Desktop Collapse Toggle */}
              {setIsCollapsed && (
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="hidden md:flex p-1.5 rounded-lg text-[#64748B] hover:text-[#172033] dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              {/* Mobile Close Drawer Button */}
              {setMobileOpen && (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="md:hidden p-1.5 rounded-lg text-surface-400 hover:text-surface-700 dark:hover:text-surface-200 hover:bg-surface-100 transition-colors"
                  aria-label="Close sidebar drawer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="w-10 h-10 rounded-xl flex items-center justify-center shadow-2xs hover:bg-surface-100 dark:hover:bg-surface-800 transition-all p-1"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <img
              src="/brand/mavi-logo.png"
              alt="Expand sidebar — MaVi AI"
              className="w-8 h-8 object-contain"
            />
          </button>
        )}
      </div>

      {/* Role Indicator Banner */}
      {!isCollapsed ? (
        <div className="px-4 py-2.5 bg-surface-50 dark:bg-surface-800/60 border-b border-surface-200 dark:border-surface-800/80 shrink-0 flex items-center justify-between">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#64748B] dark:text-surface-400">
            Role Portal
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase ${
              activeRole === 'ADMIN'
                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                : activeRole === 'RECRUITER'
                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
            }`}
          >
            {activeRole}
          </span>
        </div>
      ) : (
        <div className="py-2 flex justify-center border-b border-surface-200 dark:border-surface-800/80 shrink-0">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              activeRole === 'ADMIN'
                ? 'bg-purple-600'
                : activeRole === 'RECRUITER'
                ? 'bg-blue-600'
                : 'bg-emerald-600'
            }`}
            title={`Active Role: ${activeRole}`}
          />
        </div>
      )}

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        {currentNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen && setMobileOpen(false)}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-[#1E3A5F]/10 dark:bg-primary-950/50 text-[#1E3A5F] dark:text-white font-semibold border-l-4 border-[#2563EB] shadow-2xs'
                    : 'text-[#64748B] dark:text-surface-400 hover:text-[#172033] dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800'
                } ${isCollapsed ? 'justify-center px-0' : ''}`
              }
            >
              <Icon className="w-4 h-4 shrink-0 transition-colors" />

              {!isCollapsed && (
                <span className="truncate flex-1">{item.label}</span>
              )}

              {!isCollapsed && item.badge && (
                <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase rounded tracking-wider bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300">
                  {item.badge}
                </span>
              )}

              {/* Tooltip for Collapsed Sidebar */}
              {isCollapsed && (
                <div className="fixed left-[76px] hidden group-hover:flex items-center z-50 pointer-events-none">
                  <div className="px-3 py-1.5 text-xs font-semibold text-white bg-[#102033] rounded-lg shadow-xl whitespace-nowrap border border-slate-700/50 flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="px-1.5 py-0.2 text-[9px] font-bold uppercase rounded bg-[#2563EB] text-white">
                        {item.badge}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* User Footer Profile & Settings */}
      {!isCollapsed ? (
        <div className="p-3 border-t border-surface-200 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-800/40 shrink-0">
          <div className="flex items-center justify-between gap-2.5">
            {/* Clickable Avatar to change picture */}
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="relative block rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                title="Change profile picture"
              >
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={displayName}
                    className="w-9 h-9 rounded-xl object-cover border border-surface-200 shrink-0 shadow-xs group-hover:opacity-85 transition-opacity"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-xs shrink-0 uppercase shadow-xs">
                    {initial}
                  </div>
                )}
                <span className="absolute inset-0 bg-black/40 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Camera className="w-3 h-3" />
                </span>
              </button>
            </div>

            {/* User Details with direct link to /profile */}
            <Link
              to="/profile"
              onClick={() => setMobileOpen && setMobileOpen(false)}
              className="min-w-0 flex-1 group/user"
              title="View & Edit Profile"
            >
              <p className="text-xs font-semibold text-[#172033] dark:text-white truncate group-hover/user:text-[#2563EB] transition-colors">
                {displayName}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-surface-400 truncate">
                {displayEmail}
              </p>
            </Link>

            {/* Action Icons: Settings & Logout */}
            <div className="flex items-center gap-1 shrink-0">
              <Link
                to="/settings"
                onClick={() => setMobileOpen && setMobileOpen(false)}
                className="p-1.5 text-[#64748B] hover:text-[#2563EB] dark:hover:text-blue-400 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                title="Account Settings"
                aria-label="Account Settings"
              >
                <Settings className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[#64748B] hover:text-[#DC2626] dark:hover:text-red-400 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-700 transition-colors"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-2 border-t border-surface-200 dark:border-surface-800 bg-surface-50/70 dark:bg-surface-800/40 shrink-0 flex flex-col items-center gap-2">
          <div className="relative group">
            <Link
              to="/profile"
              className="block"
              title={`${displayName} (${activeRole}) - Settings`}
            >
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={displayName}
                  className="w-8 h-8 rounded-xl object-cover border border-surface-200 shadow-xs hover:ring-2 hover:ring-[#2563EB] transition-all"
                />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-xs uppercase shadow-xs hover:ring-2 hover:ring-[#2563EB] transition-all">
                  {initial}
                </div>
              )}
            </Link>
            <div className="fixed left-[76px] hidden group-hover:flex items-center z-50 pointer-events-none">
              <div className="px-3 py-1.5 text-xs font-semibold text-white bg-[#102033] rounded-lg shadow-xl whitespace-nowrap border border-slate-700/50">
                {displayName} ({activeRole})
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-surface-100 transition-colors group relative"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
            <div className="fixed left-[76px] hidden group-hover:flex items-center z-50 pointer-events-none">
              <div className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-900 rounded-md shadow-xl whitespace-nowrap">
                Sign Out
              </div>
            </div>
          </button>
        </div>
      )}

      {/* Profile Picture Change Modal */}
      <AvatarModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
      />
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside
        className={`hidden md:block fixed top-0 left-0 bottom-0 z-40 transition-all duration-200 ${
          isCollapsed ? 'w-[72px]' : 'w-[250px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Sidebar */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 animate-slide-right">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
