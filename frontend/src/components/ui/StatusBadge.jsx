/**
 * Standardized Enterprise Status Badge Component
 */
export default function StatusBadge({ status, size = 'sm', className = '' }) {
  const norm = String(status || '').toLowerCase().trim();

  let config = {
    label: status || 'Unknown',
    bg: 'bg-surface-100 text-[#64748B] border-surface-200 dark:bg-surface-800 dark:text-surface-300 dark:border-surface-700',
    dot: 'bg-surface-400',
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
        bg: 'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
        dot: 'bg-[#16A34A]',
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
        bg: 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
        dot: 'bg-[#D97706]',
      };
      break;

    case 'rejected':
    case 'suspended':
    case 'failed':
    case 'cancelled':
    case 'error':
      config = {
        label: norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
        dot: 'bg-[#DC2626]',
      };
      break;

    case 'offline':
    case 'inactive':
    case 'draft':
      config = {
        label: norm.charAt(0).toUpperCase() + norm.slice(1),
        bg: 'bg-surface-100 text-[#64748B] border-surface-200 dark:bg-surface-800 dark:text-surface-300 dark:border-surface-700',
        dot: 'bg-surface-400',
      };
      break;

    case 'admin':
    case 'super admin':
      config = {
        label: norm.toUpperCase(),
        bg: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
        dot: 'bg-purple-500',
      };
      break;

    case 'recruiter':
      config = {
        label: 'RECRUITER',
        bg: 'bg-blue-50 text-[#2563EB] border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
        dot: 'bg-[#2563EB]',
      };
      break;

    case 'fresher':
    case 'candidate':
      config = {
        label: 'FRESHER',
        bg: 'bg-[#1E3A5F]/10 text-[#1E3A5F] border-[#1E3A5F]/20 dark:bg-primary-950/50 dark:text-primary-300 dark:border-primary-800',
        dot: 'bg-[#1E3A5F]',
      };
      break;

    default:
      config.label = status || 'Unknown';
      break;
  }

  const sizeClasses = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : size === 'md' ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-md border tracking-wide ${config.bg} ${sizeClasses} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      {config.label}
    </span>
  );
}

