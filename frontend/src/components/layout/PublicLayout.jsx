import { Outlet } from 'react-router-dom';
import Navbar from '../common/Navbar';

/**
 * Obsidian Glass Public Layout Wrapper
 * Renders the floating translucent top navigation bar over obsidian/porcelain backgrounds.
 */
export default function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col transition-colors duration-200">
      <Navbar />
      <main className="flex-1">
        {children || <Outlet />}
      </main>
    </div>
  );
}
