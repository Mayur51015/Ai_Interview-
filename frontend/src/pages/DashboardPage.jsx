import { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { normalizeRole, CANONICAL_ROLES } from '../components/common/ProtectedRoute';
import { profileAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';

/**
 * Smart Dashboard Dispatcher.
 * Inspects the verified canonical user role and directs to:
 * - ADMIN     -> /admin/dashboard
 * - RECRUITER -> /recruiter/dashboard (or /recruiter/pending if awaiting verification)
 * - CANDIDATE -> /onboarding (if pending) or /fresher/dashboard (if completed)
 */
export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [profileLoading, setProfileLoading] = useState(false);
  const [candidateOnboardingStatus, setCandidateOnboardingStatus] = useState(user?.onboardingStatus || null);

  useEffect(() => {
    if (!user) return;
    const nr = normalizeRole(user.role);
    if (nr === CANONICAL_ROLES.CANDIDATE || !nr) {
      let cancelled = false;
      const syncStatus = async () => {
        await Promise.resolve();
        if (cancelled) return;
        if (!user.onboardingStatus) {
          setProfileLoading(true);
          try {
            const res = await profileAPI.getMyProfile();
            if (!cancelled) {
              const p = res.data?.data?.profile;
              setCandidateOnboardingStatus(p?.onboardingStatus || 'pending');
            }
          } catch {
            if (!cancelled) setCandidateOnboardingStatus('pending');
          } finally {
            if (!cancelled) setProfileLoading(false);
          }
        } else {
          setCandidateOnboardingStatus(user.onboardingStatus);
        }
      };
      syncStatus();
      return () => {
        cancelled = true;
      };
    }
  }, [user]);

  if (authLoading || profileLoading) {
    return <LoadingSpinner size="lg" text="Resolving your workspace..." />;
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

  // 3. CANDIDATE (Track-First Routing)
  if (candidateOnboardingStatus === 'pending') {
    return <Navigate to="/onboarding" replace />;
  }

  return <Navigate to="/candidate/dashboard" replace />;
}
