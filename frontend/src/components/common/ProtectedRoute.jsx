import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * Canonical Application Roles: Strictly 3
 */
export const CANONICAL_ROLES = {
  CANDIDATE: 'CANDIDATE',
  RECRUITER: 'RECRUITER',
  ADMIN: 'ADMIN',
};

/**
 * Normalizes any role string from MySQL, Supabase, or JWT into one of the 3 canonical roles.
 */
export function normalizeRole(role) {
  if (!role || typeof role !== 'string') return null;
  const lower = role.trim().toLowerCase();
  if (['candidate', 'fresher', 'premium candidate'].includes(lower)) return CANONICAL_ROLES.CANDIDATE;
  if (['recruiter', 'interviewer'].includes(lower)) return CANONICAL_ROLES.RECRUITER;
  if (['admin', 'super admin'].includes(lower)) return CANONICAL_ROLES.ADMIN;
  return null;
}

/**
 * ProtectedRoute — guards access by authentication state, account status, and canonical RBAC roles.
 * Supports both {children} and React Router <Outlet />.
 *
 * @param {Array<string>} rolesAllowed - Allowed canonical roles (e.g. ['RECRUITER'], ['CANDIDATE'], ['ADMIN'])
 * @param {boolean} adminGovernance - When true, permits Admin role with governance permissions to inspect
 */
export default function ProtectedRoute({ children, rolesAllowed = [], adminGovernance = false }) {
  const { user, isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="w-10 h-10 border-4 border-[var(--text-primary)] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // 1. Authentication check
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 2. Account suspension check
  if (user?.accountStatus === 'suspended' || user?.status === 'suspended') {
    return <Navigate to="/suspended" replace />;
  }

  // 3. RBAC Role check
  if (rolesAllowed && rolesAllowed.length > 0) {
    // Collect and normalize all roles associated with the authenticated user
    const userCanonicalRoles = new Set();
    if (user?.role) {
      const nr = normalizeRole(user.role);
      if (nr) userCanonicalRoles.add(nr);
    }
    if (Array.isArray(user?.roles)) {
      user.roles.forEach((r) => {
        const nr = normalizeRole(r);
        if (nr) userCanonicalRoles.add(nr);
      });
    }
    if (userCanonicalRoles.size === 0) {
      userCanonicalRoles.add(CANONICAL_ROLES.CANDIDATE);
    }

    // Normalize required roles
    const requiredCanonicalRoles = rolesAllowed
      .map(normalizeRole)
      .filter(Boolean);

    // Direct role match
    const hasAllowedRole = requiredCanonicalRoles.some((reqRole) =>
      userCanonicalRoles.has(reqRole)
    );

    // Documented Admin Governance Permission Mechanism:
    // Legitimate admin governance is permitted ONLY if adminGovernance is explicitly enabled
    // on the route AND user holds ADMIN role or an explicit 'admin:govern' permission.
    const hasAdminGovernance =
      adminGovernance &&
      (userCanonicalRoles.has(CANONICAL_ROLES.ADMIN) ||
        user?.permissions?.includes('admin:govern') ||
        user?.permissions?.includes('admin.access'));

    if (!hasAllowedRole && !hasAdminGovernance) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  return children || <Outlet />;
}
