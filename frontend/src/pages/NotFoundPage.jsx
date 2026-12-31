import { Link } from 'react-router-dom';
import MaViLogo from '../components/common/MaViLogo';

export default function NotFoundPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
      <div className="erp-card p-8 sm:p-10 max-w-md w-full text-center shadow-erp-elevated">
        <div className="flex justify-center mb-5">
          <MaViLogo size="lg" to="/" />
        </div>
        <p className="text-5xl font-bold text-[var(--accent-primary)] tracking-tight mb-2">404</p>
        <h1 className="erp-page-title mb-2">Page Not Found</h1>
        <p className="text-[13px] text-[var(--text-secondary)] mb-6">
          The page you&apos;re looking for does not exist or has been moved.
        </p>
        <Link to="/" className="btn-primary w-full justify-center">
          Return to Home
        </Link>
      </div>
    </div>
  );
}
