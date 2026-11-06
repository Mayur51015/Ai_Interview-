import { useAuth } from '../context/AuthContext';
import CandidateDashboard from '../components/dashboard/candidate/CandidateDashboard';

/**
 * FresherDashboardPage
 * Route page view for Candidate Workspace (/fresher/dashboard).
 * Mounts the modular, data-driven CandidateDashboard.
 */
export default function FresherDashboardPage() {
  const { user } = useAuth();

  return <CandidateDashboard user={user} />;
}
