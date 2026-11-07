import DashboardHeader from './DashboardHeader';

/**
 * Enterprise Page Header Component
 * Forwards to the unified DashboardHeader component with global notification
 * bell, active live room re-entry detection, and user profile dropdown.
 */
export default function PageHeader(props) {
  return <DashboardHeader {...props} />;
}
