import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';
import RecruiterDashboard from '../components/dashboard/RecruiterDashboard';

export default function RecruiterDashboardPage() {
  const { user } = useAuth();

  const verificationStatus = (
    user?.verificationStatus ||
    user?.recruiter?.verification_status ||
    'pending'
  ).toLowerCase();

  if (verificationStatus !== 'verified') {
    return <Navigate to="/recruiter/pending" replace />;
  }

  return <RecruiterDashboard user={user} />;
}
