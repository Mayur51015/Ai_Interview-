import { useState } from 'react';
import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom';
import MaViLogo from '../common/MaViLogo';
import ThemeToggle from '../common/ThemeToggle';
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
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AvatarModal from '../common/AvatarModal';

/**
 * Educational ERP Left Sidebar Navigation
 * Docked left navigation rail with logically grouped sections, uniform 16px icons,
 * crisp Royal Blue active states, collapsible desktop rail (68px / 248px), and mobile drawer.
 */
export default function Sidebar({
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const handleLogout = async () => {
    if (setMobileOpen) setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const userRoles = (user?.roles || [user?.role || 'Candidate']).map((r) =>
    typeof r === 'string' ? r.toLowerCase() : ''
  );

  let activeRole = 'CANDIDATE';
  if (userRoles.includes('admin') || userRoles.includes('super admin')) {
    activeRole = 'ADMIN';
  } else if (userRoles.includes('recruiter') || userRoles.includes('interviewer')) {
    activeRole = 'RECRUITER';
  }

  const candidateGroups = [
    {
      group: 'Overview',
      items: [
        {
          label: 'Dashboard',
          path: '/candidate/dashboard',
          aliases: ['/fresher/dashboard'],
          icon: LayoutDashboard,
        },
      ],
    },
    {
      group: 'Practice & Interviews',
      items: [
        { label: 'AI Mock Interview', path: '/interview', icon: BrainCircuit },
        { label: 'Project Defense', path: '/project-defense', icon: ShieldCheck },
        { label: 'HR Simulator (STAR)', path: '/hr-coach', icon: Compass },
        { label: 'Live Connect', path: '/live-interview', icon: Video },
        { label: 'Expert Interviewers', path: '/candidate/interviewers', icon: Award },
      ],
    },
    {
      group: 'Career Intelligence',
      items: [
        { label: 'Opportunities', path: '/opportunities', icon: Compass },
        { label: 'Career Applications', path: '/applications', icon: Briefcase },
        { label: 'Job Blueprints', path: '/blueprints', icon: BookOpen },
        { label: 'Interview Debriefs', path: '/debriefs', icon: MessageSquare },
        { label: 'Learning Planner', path: '/learning', icon: BookOpen },
        { label: 'Resume AI Analyzer', path: '/resume', icon: FileText },
        { label: 'Performance Reports', path: '/reports', icon: BarChart3 },
      ],
    },
    {
      group: 'Community & Profile',
      items: [
        { label: 'Community Forum', path: '/community', icon: MessageSquare },
      ],
    },
  ];

  const recruiterGroups = [
    {
      group: 'Operations',
      items: [
        { label: 'Recruiter Dashboard', path: '/recruiter/dashboard', icon: LayoutDashboard },
        { label: 'Interviewer Workspace', path: '/interviewer/dashboard', icon: Award },
      ],
    },
    {
      group: 'Pipeline & Interviews',
      items: [
        { label: 'Opportunity Postings', path: '/recruiter/opportunities', icon: Compass },
        { label: 'Candidate Pipeline', path: '/recruiter/candidates', icon: Users },
        { label: 'Live Interview Rooms', path: '/live-interview', icon: Video },
        { label: 'Evaluations & Reports', path: '/reports', icon: BarChart3 },
      ],
    },
    {
      group: 'Account & Community',
      items: [
        { label: 'Verification Profile', path: '/recruiter/onboarding', icon: Briefcase },
        { label: 'Community Forum', path: '/community', icon: MessageSquare },
      ],
    },
  ];

  const adminGroups = [
    {
      group: 'Overview',
      items: [
        { label: 'Control Center', path: '/admin/dashboard', icon: LayoutDashboard },
        { label: 'Platform Analytics', path: '/admin/analytics', icon: BarChart3 },
      ],
    },
    {
      group: 'Users & Verification',
      items: [
        { label: 'User Directory', path: '/admin/users', icon: Users },
        { label: 'Recruiter Verification', path: '/admin/recruiters', icon: ShieldCheck },
        { label: 'Interviewer Approvals', path: '/admin/expert-interviewers', icon: UserCheck },
        { label: 'Evaluation Review Queue', path: '/admin/review-queue', icon: ShieldAlert },
      ],
    },
    {
      group: 'Operations & System',
      items: [
        { label: 'Opportunity Hub', path: '/admin/opportunities', icon: Compass },
        { label: 'Interview Monitoring', path: '/admin/interviews', icon: Video },
        { label: 'Assessment Integrity', path: '/admin/assessment-integrity', icon: ShieldAlert },
        { label: 'Evaluation Reports', path: '/reports', icon: FileText },
        { label: 'Security Audit Logs', path: '/admin/audit-logs', icon: Shield },
        { label: 'System Diagnostics', path: '/admin/health', icon: Server },
        { label: 'Platform Settings', path: '/admin/settings', icon: Settings },
      ],
    },
  ];

  let navGroups = candidateGroups;
  if (activeRole === 'RECRUITER') navGroups = recruiterGroups;
  if (activeRole === 'ADMIN') navGroups = adminGroups;

  const displayName = user?.name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'User';
  const displayEmail = user?.email || '';
  const displayAvatar = user?.avatar || user?.avatarUrl || user?.user_metadata?.avatar_url;
  const initial = displayName.charAt(0).toUpperCase();

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--surface-sidebar)] border-r border-[var(--border-color)] select-none">
      {/* Brand Header (Matches 56px TopHeader Height) */}
      <div
        className={`h-14 border-b border-[var(--border-color)] shrink-0 flex items-center ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!isCollapsed ? (
          <>
            <Link
              to="/dashboard"
              onClick={() => setMobileOpen && setMobileOpen(false)}
              className="flex items-center overflow-hidden min-w-0"
            >
              <MaViLogo
                size="sm"
                showWordmark
                subtitle="Learner & Interview ERP"
                imgClassName="w-7 h-7"
              />
            </Link>

            <div className="flex items-center gap-1">
              {setIsCollapsed && (
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="hidden md:flex p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}

              {setMobileOpen && (
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="md:hidden p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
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
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[var(--surface-hover)] transition-colors"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <img
              src="/brand/mavi-logo.png"
              alt="Expand sidebar — MaVi AI"
              className="w-7 h-7 object-contain"
            />
          </button>
        )}
      </div>

      {/* Role Context Strip */}
      {!isCollapsed ? (
        <div className="px-4 py-2 bg-[var(--surface-subtle)] border-b border-[var(--border-color)] shrink-0 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            Portal Role
          </span>
          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
            {activeRole}
          </span>
        </div>
      ) : (
        <div className="py-2 flex justify-center border-b border-[var(--border-color)] shrink-0">
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            title={`Active Role: ${activeRole} — Expand sidebar`}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {navGroups.map((group) => (
          <div key={group.group} className="space-y-1">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.group}
              </div>
            )}

            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const aliasActive = item.aliases?.some((alias) => location.pathname === alias);
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setMobileOpen && setMobileOpen(false)}
                    className={({ isActive }) => {
                      const active = isActive || aliasActive;
                      return `group relative flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-colors ${
                        active
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      } ${isCollapsed ? 'justify-center px-0' : ''}`;
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />

                    {!isCollapsed && (
                      <span className="truncate flex-1">{item.label}</span>
                    )}

                    {/* Collapsed Tooltip */}
                    {isCollapsed && (
                      <div className="fixed left-[74px] hidden group-hover:flex items-center z-50 pointer-events-none">
                        <div className="px-2.5 py-1.5 text-xs font-medium bg-[var(--surface-card)] border border-[var(--border-color)] shadow-[var(--shadow-elevated)] text-[var(--text-primary)] rounded-md whitespace-nowrap">
                          {item.label}
                        </div>
                      </div>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Theme Switcher Row */}
      <div className="px-3 py-2 border-t border-[var(--border-color)] shrink-0 flex justify-center">
        <ThemeToggle variant={isCollapsed ? 'icon' : 'segmented'} />
      </div>

      {/* User Footer Profile & Actions */}
      {!isCollapsed ? (
        <div className="p-3 border-t border-[var(--border-color)] bg-[var(--surface-subtle)] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                className="relative block rounded-md overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/40"
                title="Change profile picture"
              >
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={displayName}
                    className="w-8 h-8 rounded-md object-cover border border-[var(--border-color)]"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center font-semibold text-xs uppercase">
                    {initial}
                  </div>
                )}
                <span className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Camera className="w-3 h-3" />
                </span>
              </button>
            </div>

            <Link
              to="/profile"
              onClick={() => setMobileOpen && setMobileOpen(false)}
              className="min-w-0 flex-1"
              title="View & Edit Profile"
            >
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {displayName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {displayEmail}
              </p>
            </Link>

            <div className="flex items-center gap-0.5 shrink-0">
              <Link
                to="/settings"
                onClick={() => setMobileOpen && setMobileOpen(false)}
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] rounded-md hover:bg-[var(--surface-hover)] transition-colors"
                title="Account Settings"
                aria-label="Account Settings"
              >
                <Settings className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-[var(--surface-hover)] transition-colors"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-2 border-t border-[var(--border-color)] bg-[var(--surface-subtle)] shrink-0 flex flex-col items-center gap-1.5">
          <Link
            to="/profile"
            className="block"
            title={`${displayName} (${activeRole})`}
          >
            {displayAvatar ? (
              <img
                src={displayAvatar}
                alt={displayName}
                className="w-8 h-8 rounded-md object-cover border border-[var(--border-color)]"
              />
            ) : (
              <div className="w-8 h-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center font-semibold text-xs uppercase">
                {initial}
              </div>
            )}
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-[var(--surface-hover)] transition-colors"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}

      <AvatarModal
        isOpen={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
      />
    </div>
  );

  return (
    <>
      {/* Desktop Docked Sidebar */}
      <aside
        className={`hidden md:block fixed inset-y-0 left-0 z-40 transition-[width] duration-200 ${
          isCollapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop & Sidebar */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50 transition-opacity"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
