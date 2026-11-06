import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { normalizeRole, CANONICAL_ROLES } from '../components/common/ProtectedRoute';
import LoadingSpinner from '../components/common/LoadingSpinner';

/**
 * Smart Dashboard Dispatcher.
 * Inspects the verified canonical user role and directs to:
 * - CANDIDATE -> /fresher/dashboard
 * - RECRUITER -> /recruiter/dashboard (or /recruiter/pending if awaiting verification)
 * - ADMIN     -> /admin/dashboard
 */
export default function DashboardPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return <LoadingSpinner size="lg" text="Resolving your dashboard..." />;
  }

  const userRoles = new Set();
  if (user?.role) {
    const nr = normalizeRole(user.role);
    if (nr) userRoles.add(nr);
  }
  if (Array.isArray(user?.roles)) {
    user.roles.forEach((r) => {
      const nr = normalizeRole(r);
      if (nr) userRoles.add(nr);
    });
  }

  // 1. ADMIN
  if (userRoles.has(CANONICAL_ROLES.ADMIN)) {
    return <Navigate to="/admin/dashboard" replace />;
  }

  // 2. RECRUITER
  if (userRoles.has(CANONICAL_ROLES.RECRUITER)) {
    const isVerified =
      (user?.verificationStatus || user?.recruiter?.verification_status || '').toLowerCase() === 'verified';

    if (!isVerified) {
      return <Navigate to="/recruiter/pending" replace />;
    }
    return <Navigate to="/recruiter/dashboard" replace />;
  }

  // 3. CANDIDATE (Default)
  return <Navigate to="/fresher/dashboard" replace />;
}
