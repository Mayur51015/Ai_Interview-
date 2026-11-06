import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';
import RecruiterDashboard from '../components/dashboard/RecruiterDashboard';

export default function RecruiterDashboardPage() {
  const { user } = useAuth();

  const isVerified =
    user?.verificationStatus === 'verified' ||
    user?.recruiter?.verification_status === 'verified';

  if (!isVerified && user?.recruiter?.verification_status === 'pending') {
    return <Navigate to="/recruiter/pending" replace />;
  }

  return <RecruiterDashboard user={user} />;
}
