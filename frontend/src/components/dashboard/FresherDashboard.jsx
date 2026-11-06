import CandidateDashboard from './candidate/CandidateDashboard';

/**
 * FresherDashboard
 * Forwarding wrapper for backward compatibility.
 * Delegates to the modular CandidateDashboard component.
 */
export default function FresherDashboard(props) {
  return <CandidateDashboard {...props} />;
}
