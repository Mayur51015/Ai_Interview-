/**
 * Standardized Obsidian Glass Status Badge Component
 * Preserves semantic status hues (success/warning/error) while rendering role/draft badges monolithically.
 */
export default function StatusBadge({ status, size = 'sm', className = '' }) {
  const norm = String(status || '').toLowerCase().trim();

  let config = {
    label: status || 'Unknown',
    bg: 'bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] border-[var(--glass-border)]',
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
        bg: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300',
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
        bg: 'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:text-amber-300',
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
        bg: 'bg-red-500/10 text-red-700 border-red-500/25 dark:text-red-300',
        dot: 'bg-red-500',
      };
      break;

    case 'offline':
    case 'inactive':
    case 'draft':
      config = {
        label: norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-[var(--glass-surface-subtle)] text-[var(--text-muted)] border-[var(--glass-border)]',
        dot: 'bg-[var(--text-muted)]',
      };
      break;

    case 'admin':
    case 'super admin':
      config = {
        label: norm.toUpperCase(),
        bg: 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent',
        dot: 'bg-current',
      };
      break;

    case 'recruiter':
      config = {
        label: 'RECRUITER',
        bg: 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
        dot: 'bg-[var(--text-primary)]',
      };
      break;

    case 'fresher':
    case 'candidate':
      config = {
        label: 'CANDIDATE',
        bg: 'bg-[var(--glass-surface)] text-[var(--text-secondary)] border-[var(--glass-border)]',
        dot: 'bg-[var(--text-secondary)]',
      };
      break;

    default:
      config.label = status || 'Unknown';
      break;
  }

  const sizeClasses = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border tracking-wide ${config.bg} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      <span>{config.label}</span>
    </span>
  );
}
