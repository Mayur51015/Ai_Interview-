import { Outlet } from 'react-router-dom';
import Navbar from '../common/Navbar';

/**
 * Public Layout Wrapper
 * Renders the top navigation bar for unauthenticated / marketing pages.
 */
export default function PublicLayout({ children }) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-surface-950 text-[#172033] dark:text-surface-100 flex flex-col transition-colors duration-200">
      <Navbar />
      <main className="flex-1">
        {children || <Outlet />}
      </main>
    </div>
  );
}

