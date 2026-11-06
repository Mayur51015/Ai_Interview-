import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';

/**
 * Enterprise Application Shell
 * Authenticated Layout with Left Sidebar as the SOLE primary navigation system.
 * Zero horizontal navbar.
 * Supports both {children} and React Router <Outlet />.
 */
export default function ApplicationLayout({ children }) {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem('mavi-sidebar-collapsed') === 'true';
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('mavi-sidebar-collapsed', String(isCollapsed));
  }, [isCollapsed]);

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-surface-950 text-[#172033] dark:text-surface-100 flex transition-colors duration-200">
      {/* 1. Sole Primary Left Sidebar Navigation */}
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* 2. Floating Mobile Drawer Trigger (Hidden on Desktop) */}
      <div className="md:hidden fixed top-3 left-3 z-30">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="p-2.5 rounded-xl bg-white dark:bg-surface-800 text-[#1E3A5F] dark:text-blue-400 shadow-md border border-surface-200 dark:border-surface-700 hover:bg-surface-50 focus:outline-none transition-transform active:scale-95"
          aria-label="Open navigation menu"
          title="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* 3. Main Content Canvas */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          isCollapsed ? 'md:ml-[72px]' : 'md:ml-[250px]'
        }`}
      >
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-6 md:pt-6">
          {children || <Outlet context={{ isCollapsed, openMobileMenu: () => setMobileOpen(true) }} />}
        </main>
      </div>
    </div>
  );
}
