import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Menu, X } from 'lucide-react';
import NotificationBell from './NotificationBell';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import MaViLogo from './MaViLogo';
import ThemeToggle from './ThemeToggle';
import { NAV_ITEMS } from '../landing/landingData';

/**
 * Unified Enterprise Public Top Navbar
 * Clean, flat sticky bar matching the educational ERP header language.
 */
export default function Navbar() {
  const { user, isAuthenticated, roles, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLandingRoute = location.pathname === '/';

  const userRoles = (roles || []).map((r) => (typeof r === 'string' ? r.toLowerCase() : ''));
  const isAdmin = userRoles.includes('admin') || userRoles.includes('super admin');
  const isRecruiter = userRoles.includes('recruiter') || userRoles.includes('interviewer');

  const roleNavLinks = isAdmin
    ? [
        { path: '/admin/dashboard', label: 'Admin Hub' },
        { path: '/admin/recruiters', label: 'Recruiter Queue' },
        { path: '/community', label: 'Community' },
      ]
    : isRecruiter
    ? [
        { path: '/recruiter/dashboard', label: 'Recruiter Hub' },
        { path: '/live-interview', label: 'Live Interview' },
        { path: '/reports', label: 'Evaluations' },
        { path: '/recruiter/onboarding', label: 'Verification' },
        { path: '/community', label: 'Community' },
      ]
    : [
        { path: '/candidate/dashboard', label: 'Dashboard' },
        { path: '/reports', label: 'Reports' },
        { path: '/interview', label: 'AI Mock' },
        { path: '/hr-coach', label: 'HR Simulator' },
        { path: '/resume', label: 'Resume AI' },
        { path: '/live-interview', label: 'Live Connect' },
        { path: '/community', label: 'Community' },
      ];

  const primaryRole = roles?.[0] || 'Candidate';
  const showMarketingNav = !isAuthenticated || isLandingRoute;

  const handleMarketingNavClick = (item) => (e) => {
    setMobileOpen(false);
    if (isLandingRoute) {
      const target = document.getElementById(item.targetId);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', item.href);
      }
    }
  };

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  const avatarUrl = user?.avatar || user?.avatarUrl || user?.user_metadata?.avatar_url;

  return (
    <header className="sticky top-0 z-40 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <MaViLogo to="/" size="sm" showWordmark subtitle="AI Interview" />

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1">
            {showMarketingNav
              ? NAV_ITEMS.map((item) => {
                  const isActiveHash =
                    location.hash === `#${item.targetId}` ||
                    (!location.hash && isLandingRoute && item.targetId === 'home');
                  return (
                    <Link
                      key={item.targetId}
                      to={item.href}
                      onClick={handleMarketingNavClick(item)}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/40 ${
                        isActiveHash
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })
              : roleNavLinks.map(({ path, label }) => {
                  const isActive = location.pathname === path;
                  return (
                    <Link
                      key={path}
                      to={path}
                      className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {label}
                    </Link>
                  );
                })}
          </div>

          {/* Right Header Area */}
          <div className="hidden md:flex items-center gap-2.5">
            <ThemeToggle variant="icon" />
            {isAuthenticated && <NotificationBell />}
            {isAuthenticated ? (
              <div className="flex items-center gap-2.5 pl-2.5 border-l border-[var(--border-color)]">
                <Link to="/dashboard">
                  <Button variant="secondary" size="sm">
                    Workspace
                  </Button>
                </Link>
                <Link
                  to="/profile"
                  className="flex items-center gap-2 p-1 rounded-lg hover:bg-[var(--surface-hover)] transition-colors"
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={user?.name || 'User'}
                      className="w-8 h-8 rounded-full object-cover border border-[var(--border-color)]"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[var(--accent-primary)] text-white flex items-center justify-center text-xs font-semibold">
                      {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                  )}
                  <div className="text-left hidden lg:block">
                    <span className="text-xs font-semibold text-[var(--text-primary)] block leading-tight">
                      {user?.name?.split(' ')[0] || 'User'}
                    </span>
                    <Badge variant="neutral" size="sm" className="mt-0.5">
                      {primaryRole}
                    </Badge>
                  </div>
                </Link>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  Sign Out
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Login
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    Get Started
                  </Button>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Menu Trigger */}
          <div className="flex items-center gap-2 md:hidden">
            <ThemeToggle variant="icon" />
            {isAuthenticated && <NotificationBell />}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileOpen && (
          <div className="md:hidden py-3 border-t border-[var(--border-color)] animate-slide-down">
            <div className="flex flex-col gap-1">
              {showMarketingNav && (
                <div className="flex flex-col gap-1 pb-2 border-b border-[var(--border-color)]">
                  {NAV_ITEMS.map((item) => (
                    <Link
                      key={item.targetId}
                      to={item.href}
                      onClick={handleMarketingNavClick(item)}
                      className="px-3 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}

              {isAuthenticated ? (
                <>
                  <div className="px-3 py-2 flex items-center justify-between erp-surface-subtle rounded-lg my-1">
                    <div>
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{user?.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">{user?.email}</p>
                    </div>
                    <Badge variant="neutral" size="sm">
                      {primaryRole}
                    </Badge>
                  </div>
                  {roleNavLinks.map(({ path, label }) => (
                    <Link
                      key={path}
                      to={path}
                      onClick={() => setMobileOpen(false)}
                      className={`px-3 py-2 rounded-lg text-sm font-medium ${
                        location.pathname === path
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {label}
                    </Link>
                  ))}
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 rounded-lg text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
                  >
                    Profile
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-2 text-left rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="flex flex-col gap-2 pt-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" size="sm" className="w-full">
                      Login
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)}>
                    <Button variant="primary" size="sm" className="w-full">
                      Get Started
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
