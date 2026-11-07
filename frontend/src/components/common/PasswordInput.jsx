import { useState, forwardRef } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

/**
 * Reusable PasswordInput Component
 *
 * Provides accessible, secure, independent show/hide password toggle.
 *
 * Features:
 * - Hidden by default (type="password")
 * - Toggle visibility without losing the entered value
 * - Independent state per field (e.g. Password vs Confirm Password)
 * - Accessible toggle button: type="button", aria-label, aria-pressed
 * - Does not trigger accidental form submission
 * - Preserves standard input attributes, ref forwarding, and event handlers
 * - Supports left icon decoration (e.g. Lock icon) and error states
 */
const PasswordInput = forwardRef(function PasswordInput(
  {
    id,
    name,
    value,
    onChange,
    placeholder = 'Enter password',
    required = false,
    minLength,
    maxLength,
    disabled = false,
    autoComplete = 'current-password',
    className = '',
    inputClassName = '',
    icon: LeftIcon,
    showLeftIcon = false,
    error,
    onKeyDown,
    ...rest
  },
  ref
) {
  const [showPassword, setShowPassword] = useState(false);

  const toggleVisibility = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setShowPassword((prev) => !prev);
  };

  return (
    <div className={`relative w-full ${className}`}>
      {showLeftIcon && (
        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400 dark:text-surface-500 pointer-events-none flex items-center justify-center">
          {LeftIcon ? (
            <LeftIcon className="w-4 h-4 text-surface-400" />
          ) : (
            <Lock className="w-4 h-4 text-surface-400" />
          )}
        </div>
      )}

      <input
        ref={ref}
        id={id}
        name={name}
        type={showPassword ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        minLength={minLength}
        maxLength={maxLength}
        disabled={disabled}
        autoComplete={autoComplete}
        onKeyDown={onKeyDown}
        className={`input-field w-full ${showLeftIcon ? 'pl-10' : ''} pr-11 ${
          error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''
        } ${inputClassName}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />

      <button
        type="button"
        onClick={toggleVisibility}
        disabled={disabled}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-surface-400 hover:text-surface-700 dark:text-surface-500 dark:hover:text-surface-200 hover:bg-surface-100 dark:hover:bg-surface-800 focus:outline-none focus:ring-2 focus:ring-primary-500/30 transition-colors"
        aria-label={showPassword ? 'Hide password' : 'Show password'}
        aria-pressed={showPassword}
        title={showPassword ? 'Hide password' : 'Show password'}
        tabIndex={0}
      >
        {showPassword ? (
          <EyeOff className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Eye className="w-4 h-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
});

PasswordInput.displayName = 'PasswordInput';

export default PasswordInput;
