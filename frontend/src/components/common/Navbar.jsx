import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { HiOutlineMenu, HiOutlineX } from 'react-icons/hi';
import { RiRobot2Fill } from 'react-icons/ri';
import NotificationBell from './NotificationBell';
import Badge from '../ui/Badge';
import Button from '../ui/Button';

export default function Navbar() {
  const { user, isAuthenticated, roles, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const userRoles = (roles || []).map((r) => (typeof r === 'string' ? r.toLowerCase() : ''));
  const isAdmin = userRoles.includes('admin') || userRoles.includes('super admin');
  const isRecruiter = userRoles.includes('recruiter') || userRoles.includes('interviewer');

  // Build role-tailored navigation items
  const navLinks = isAdmin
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
        { path: '/coding', label: 'Coding' },
        { path: '/community', label: 'Community' },
      ];

  const primaryRole = roles?.[0] || 'Candidate';
  const roleVariant = isAdmin ? 'error' : isRecruiter ? 'info' : 'primary';

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <nav className="sticky top-0 z-50 bg-white/95 dark:bg-surface-950/95 backdrop-blur-md border-b border-surface-200 dark:border-surface-800 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center text-white shadow-sm">
              <RiRobot2Fill className="text-lg" />
            </div>
            <div className="flex items-baseline gap-1">
              <span className="font-bold text-xl text-surface-900 dark:text-white tracking-tight">
                MaVi
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-primary-400">
                AI Interview
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1">
            {isAuthenticated &&
              navLinks.map(({ path, label }) => {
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
              <div className="flex items-center gap-2">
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
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 rounded-lg text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800"
              aria-label="Toggle Navigation Menu"
            >
              {mobileOpen ? <HiOutlineX className="w-5 h-5" /> : <HiOutlineMenu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileOpen && (
          <div className="md:hidden pb-4 border-t border-surface-200 dark:border-surface-800 animate-slide-down">
            <div className="flex flex-col gap-1 pt-3">
              {isAuthenticated ? (
                <>
                  <div className="px-3 py-2 flex items-center justify-between bg-surface-50 dark:bg-surface-800/40 rounded-lg mb-2">
                    <div>
                      <p className="text-sm font-semibold text-surface-900 dark:text-white">{user?.name}</p>
                      <p className="text-xs text-surface-500">{user?.email}</p>
                    </div>
                    <Badge variant={roleVariant} size="sm">
                      {primaryRole}
                    </Badge>
                  </div>
                  {navLinks.map(({ path, label }) => (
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
