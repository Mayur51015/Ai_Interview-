import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopNavigation from './TopNavigation';

/**
 * Authenticated Enterprise Portal Shell
 * Docked collapsible left sidebar + sticky global top header + consistent responsive main canvas.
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
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      {/* 1. Docked Left Sidebar Navigation */}
      <Sidebar
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* 2. Main Shell Column: Top Navigation + Scrollable Page Canvas */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[margin] duration-200 ${
          isCollapsed ? 'md:ml-[68px]' : 'md:ml-[248px]'
        }`}
      >
        <TopNavigation
          isCollapsed={isCollapsed}
          onToggleSidebar={() => setIsCollapsed((prev) => !prev)}
          onToggleMobile={() => setMobileOpen(true)}
        />

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children || <Outlet context={{ isCollapsed, openMobileMenu: () => setMobileOpen(true) }} />}
        </main>
      </div>
    </div>
  );
}
