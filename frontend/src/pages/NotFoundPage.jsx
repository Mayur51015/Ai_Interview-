import { Link } from 'react-router-dom';
import MaViLogo from '../components/common/MaViLogo';

export default function NotFoundPage() {
  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
      <div className="text-center animate-scale-in">
        <div className="flex justify-center mb-6">
          <MaViLogo size="lg" to="/" />
        </div>
        <p className="text-8xl font-display font-bold text-[var(--text-primary)] tracking-tight mb-4">404</p>
        <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">Page Not Found</h1>
        <p className="text-[var(--text-secondary)] mb-8">The page you're looking for doesn't exist or has been moved.</p>
        <Link to="/" className="btn-primary">Go Home</Link>
      </div>
    </div>
  );
}
