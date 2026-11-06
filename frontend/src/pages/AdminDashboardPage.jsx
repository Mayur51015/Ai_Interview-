import { useAuth } from '../context/AuthContext';
import AdminDashboard from '../components/dashboard/AdminDashboard';

export default function AdminDashboardPage() {
  const { user } = useAuth();

  return <AdminDashboard user={user} />;
}
