import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HiOutlineMenu, HiOutlineX } from 'react-icons/hi';
import NotificationBell from './NotificationBell';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import MaViLogo from './MaViLogo';
import { NAV_ITEMS } from '../landing/landingData';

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
        { path: '/recruiter/onboarding', label: 'Interviewer Profile' },
        { path: '/community', label: 'Community' },
      ]
    : [
        { path: '/fresher/dashboard', label: 'Dashboard' },
        { path: '/reports', label: 'Reports' },
        { path: '/interview', label: 'AI Mock' },
        { path: '/hr-coach', label: 'HR Simulator' },
        { path: '/resume', label: 'Resume AI' },
        { path: '/live-interview', label: 'Live Connect' },
        { path: '/community', label: 'Community' },
      ];

  const primaryRole = roles?.[0] || 'Candidate';
  const roleVariant = isAdmin ? 'error' : isRecruiter ? 'info' : 'primary';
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

  return (
    <nav className="sticky top-0 z-50 bg-white/95 dark:bg-surface-950/95 backdrop-blur-md border-b border-surface-200 dark:border-surface-800 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <MaViLogo to="/" size="sm" showWordmark subtitle="AI Interview" />

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1">
            {showMarketingNav
              ? NAV_ITEMS.map((item) => {
                  const isActiveHash = location.hash === `#${item.targetId}`;
                  return (
                    <Link
                      key={item.targetId}
                      to={item.href}
                      onClick={handleMarketingNavClick(item)}
                      className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 ${
                        isActiveHash
                          ? 'bg-[#F5F7FA] text-[#1E3A5F] font-semibold'
                          : 'text-[#475569] hover:text-[#172033] hover:bg-[#F5F7FA]'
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
                      className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-surface-100 dark:bg-surface-800 text-primary-600 dark:text-primary-400 font-semibold'
                          : 'text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white hover:bg-surface-50 dark:hover:bg-surface-800/50'
                      }`}
                    >
                      {label}
                    </Link>
                  );
                })}
          </div>

          {/* Right Header Area */}
          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated && <NotificationBell />}
            {isAuthenticated ? (
              <div className="flex items-center gap-3 pl-2 border-l border-surface-200 dark:border-surface-800">
                <Link to="/dashboard">
                  <Button variant="secondary" size="sm">
                    Workspace
                  </Button>
                </Link>
                <Link
                  to="/profile"
                  className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-surface-50 dark:hover:bg-surface-800/60 transition-colors"
                >
                  {user?.avatar || user?.avatarUrl ? (
                    <img
                      src={user.avatar || user.avatarUrl}
                      alt={user?.name || 'User'}
                      className="w-8 h-8 rounded-full object-cover border border-surface-200 shadow-sm"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-primary-600 text-white flex items-center justify-center text-xs font-bold shadow-sm">
                      {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </div>
                  )}
                  <div className="text-left hidden lg:block">
                    <span className="text-xs font-semibold text-surface-900 dark:text-white block leading-tight">
                      {user?.name?.split(' ')[0] || 'User'}
                    </span>
                    <Badge variant={roleVariant} size="sm" className="mt-0.5">
                      {primaryRole}
                    </Badge>
                  </div>
                </Link>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  Logout
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign In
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
            {isAuthenticated && <NotificationBell />}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800"
              aria-label="Toggle Navigation Menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <HiOutlineX className="w-5 h-5" /> : <HiOutlineMenu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileOpen && (
          <div className="md:hidden pb-4 border-t border-surface-200 dark:border-surface-800 animate-slide-down">
            <div className="flex flex-col gap-1 pt-3">
              {showMarketingNav && (
                <div className="flex flex-col gap-1 pb-2 border-b border-surface-100">
                  {NAV_ITEMS.map((item) => (
                    <Link
                      key={item.targetId}
                      to={item.href}
                      onClick={handleMarketingNavClick(item)}
                      className="px-3 py-2 rounded-lg text-sm font-medium text-[#475569] hover:text-[#172033] hover:bg-[#F5F7FA]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}

              {isAuthenticated ? (
                <>
                  <div className="px-3 py-2 flex items-center justify-between bg-surface-50 dark:bg-surface-800/40 rounded-lg my-1">
                    <div>
                      <p className="text-sm font-semibold text-surface-900 dark:text-white">{user?.name}</p>
                      <p className="text-xs text-surface-500">{user?.email}</p>
                    </div>
                    <Badge variant={roleVariant} size="sm">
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
                          ? 'bg-surface-100 dark:bg-surface-800 text-primary-600 font-semibold'
                          : 'text-surface-600 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800/60'
                      }`}
                    >
                      {label}
                    </Link>
                  ))}
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 rounded-lg text-sm text-surface-600 dark:text-surface-300 hover:bg-surface-50"
                  >
                    Profile
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-2 text-left rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="flex flex-col gap-2 pt-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" size="sm" className="w-full">
                      Sign In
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
      </div>
    </nav>
  );
}
