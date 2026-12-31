import { Outlet } from 'react-router-dom';
import Navbar from '../common/Navbar';

/**
 * Clean Public Layout Wrapper
 * Provides structured neutral educational ERP background and sticky navigation bar.
 */
export default function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <Navbar />
      <main className="flex-1">
        {children || <Outlet />}
      </main>
    </div>
  );
}
