import AdminDashboardComponent from './admin/AdminDashboard';

/**
 * AdminDashboard
 * Forwarding wrapper for backward compatibility.
 * Delegates to the modularized AdminDashboard component.
 */
export default function AdminDashboard(props) {
  return <AdminDashboardComponent {...props} />;
}
