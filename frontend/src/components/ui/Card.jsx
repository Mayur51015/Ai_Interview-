/**
 * Unified Educational ERP Card System
 * Crisp 1px border surface with subtle card shadow and 8px radius.
 */

export function Card({ children, className = '', hover = false, ...props }) {
  return (
    <div
      className={`${hover ? 'erp-card-hover' : 'erp-card'} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={`px-5 py-4 border-b border-[var(--border-color)] ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '', ...props }) {
  return (
    <h3
      className={`erp-card-title ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardDescription({ children, className = '', ...props }) {
  return (
    <p className={`text-[13px] text-[var(--text-secondary)] mt-0.5 ${className}`} {...props}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={`p-5 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div
      className={`px-5 py-3.5 border-t border-[var(--border-color)] bg-[var(--surface-subtle)] rounded-b-lg flex items-center justify-between gap-4 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export default Card;
