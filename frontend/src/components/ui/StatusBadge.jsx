/**
 * Standardized Educational ERP Status Badge
 */
export default function StatusBadge({ status, size = 'sm', className = '' }) {
  const norm = String(status || '').toLowerCase().trim();

  let config = {
    label: status || 'Unknown',
    bg: 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-color)]',
    dot: 'bg-[var(--text-muted)]',
  };

  switch (norm) {
    case 'verified':
    case 'active':
    case 'online':
    case 'completed':
    case 'passed':
    case 'accepted':
    case 'success':
      config = {
        label: norm === 'verified' ? 'Verified' : norm === 'online' ? 'Online' : norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
        dot: 'bg-emerald-500',
      };
      break;

    case 'pending':
    case 'pending_verification':
    case 'busy':
    case 'in_progress':
    case 'in-progress':
    case 'reviewing':
      config = {
        label: norm === 'pending_verification' ? 'Pending Review' : norm.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        bg: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50',
        dot: 'bg-amber-500',
      };
      break;

    case 'rejected':
    case 'suspended':
    case 'failed':
    case 'cancelled':
    case 'error':
      config = {
        label: norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50',
        dot: 'bg-red-500',
      };
      break;

    case 'offline':
    case 'inactive':
    case 'draft':
      config = {
        label: norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border-color)]',
        dot: 'bg-[var(--text-muted)]',
      };
      break;

    case 'admin':
    case 'super admin':
      config = {
        label: norm.toUpperCase(),
        bg: 'bg-[var(--accent-primary)] text-white border-transparent',
        dot: 'bg-white',
      };
      break;

    case 'recruiter':
      config = {
        label: 'RECRUITER',
        bg: 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] border-[var(--accent-border)]',
        dot: 'bg-[var(--accent-primary)]',
      };
      break;

    case 'fresher':
    case 'candidate':
      config = {
        label: 'CANDIDATE',
        bg: 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-color)]',
        dot: 'bg-[var(--text-secondary)]',
      };
      break;

    default:
      config.label = status || 'Unknown';
      break;
  }

  const sizeClasses = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-md border ${config.bg} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${config.dot}`} />
      <span>{config.label}</span>
    </span>
  );
}
