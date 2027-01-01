import toast from 'react-hot-toast';
import { shouldNotifyError } from './errorDedupe';

/**
 * Centralized error notification.
 *
 * Repeated identical errors for the same operation/key within a short window are
 * suppressed so a single failed operation cannot produce duplicate toasts (for
 * example when a socket emits both a generic and a room-specific error, or when
 * a retried request repeats the same failure). Distinct errors still notify.
 *
 * Pass an explicit `key` for operation-scoped deduplication.
 */
export default function notifyError(message, options = {}) {
  const text = typeof message === 'string'
    ? message
    : message?.message || message?.error || 'Something went wrong. Please try again.';

  const key = options.key || `error:${text}`;

  if (!shouldNotifyError(key)) {
    return false;
  }

  toast.error(text, options);
  return true;
}

export function notifySuccess(message, options = {}) {
  toast.success(message, options);
  return true;
}

export function notifyInfo(message, options = {}) {
  toast(message, options);
  return true;
}