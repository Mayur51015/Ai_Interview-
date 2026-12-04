import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import Sidebar from './Sidebar';

/**
 * Obsidian Glass Authenticated Portal Shell
 * Preserves the collapsible left sidebar architecture rendered as a floating translucent glass dock.
 */
export default function ApplicationLayout({ children }) {
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('mavi-sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('mavi-sidebar-collapsed', String(isCollapsed));
    } catch {
      // Ignore storage failures
    }
  }, [isCollapsed]);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex transition-colors duration-200">
      {/* 1. Floating Translucent Left Sidebar Navigation */}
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
          className="p-2.5 rounded-xl glass-surface-strong text-[var(--text-primary)] hover:bg-[var(--glass-hover)] focus:outline-none transition-transform active:scale-95"
          aria-label="Open navigation menu"
          title="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
      </div>

      {/* 3. Main Content Canvas */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          isCollapsed ? 'md:ml-[88px]' : 'md:ml-[264px]'
        }`}
      >
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-8 md:pt-6">
          {children || <Outlet context={{ isCollapsed, openMobileMenu: () => setMobileOpen(true) }} />}
        </main>
      </div>
    </div>
  );
}
