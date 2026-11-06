import { forwardRef } from 'react';

/**
 * Modern SaaS Form Input
 * Supports label, helper text, error message, and left icon slot
 */
const Input = forwardRef(function Input(
  {
    label,
    error,
    helperText,
    icon: Icon,
    className = '',
    id,
    disabled = false,
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold uppercase tracking-wider text-surface-700 dark:text-surface-300 mb-1.5"
        >
          {label}
        </label>
      )}

      <div className="relative">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
            <Icon className="w-4 h-4 text-current" />
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          disabled={disabled}
          className={`w-full px-3.5 py-2.5 rounded-lg text-sm transition-all duration-150 outline-none
            bg-white dark:bg-surface-900
            border ${
              error
                ? 'border-red-500 focus:ring-red-500/20 focus:border-red-500'
                : 'border-surface-300 dark:border-surface-700 focus:border-primary-500 focus:ring-primary-500/20'
            }
            text-surface-900 dark:text-surface-100
            placeholder-surface-400 dark:placeholder-surface-500
            focus:ring-2
            disabled:bg-surface-100 dark:disabled:bg-surface-800 disabled:cursor-not-allowed
            ${Icon ? 'pl-9' : ''}
            ${className}`}
          {...props}
        />
      </div>

      {error ? (
        <p className="mt-1.5 text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : helperText ? (
        <p className="mt-1.5 text-xs text-surface-500 dark:text-surface-400">{helperText}</p>
      ) : null}
    </div>
  );
});

export default Input;
