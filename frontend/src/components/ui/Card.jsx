/**
 * Modern SaaS Card System
 * Composable primitives: Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter
 */

export function Card({ children, className = '', hover = false, ...props }) {
  const hoverClass = hover ? 'hover:border-surface-300 dark:hover:border-surface-700 hover:shadow-md' : '';
  return (
    <div
      className={`bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl shadow-sm transition-all duration-200 ${hoverClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={`p-6 border-b border-surface-100 dark:border-surface-800/80 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '', ...props }) {
  return (
    <h3
      className={`text-base sm:text-lg font-semibold text-surface-900 dark:text-white tracking-tight ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '', ...props }) {
  return (
    <p className={`text-sm text-surface-500 dark:text-surface-400 mt-1 ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={`p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div
      className={`p-6 border-t border-surface-100 dark:border-surface-800/80 flex items-center justify-between gap-4 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export default Card;
