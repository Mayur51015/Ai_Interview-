import RecruiterDashboardComponent from './recruiter/RecruiterDashboard';

/**
 * RecruiterDashboard
 * Forwarding wrapper for backward compatibility.
 * Delegates to the modularized RecruiterDashboard component.
 */
export default function RecruiterDashboard(props) {
  return <RecruiterDashboardComponent {...props} />;
}
