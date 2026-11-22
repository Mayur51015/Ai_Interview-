import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import CandidateDashboard from '../components/dashboard/candidate/CandidateDashboard';

/**
 * FresherDashboardPage
 * Route page view for Candidate Workspace (/candidate/dashboard and /fresher/dashboard alias).
 * Mounts the modular, data-driven CandidateDashboard.
 */
export default function FresherDashboardPage() {
  const { user } = useAuth();

  // If candidate has not completed track-first onboarding, direct to /onboarding
  if (user && user.onboardingStatus === 'pending') {
    return <Navigate to="/onboarding" replace />;
  }

  return <CandidateDashboard user={user} />;
}
