/**
 * Modern SaaS Table System
 * Primitives: Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableEmpty
 */

export function Table({ children, className = '', ...props }) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-sm">
      <table className={`w-full text-left text-sm border-collapse ${className}`} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ children, className = '', ...props }) {
  return (
    <thead
      className={`bg-surface-50 dark:bg-surface-800/60 border-b border-surface-200 dark:border-surface-800 ${className}`}
      {...props}
    >
      {children}
    </thead>
  );
}

export function TableBody({ children, className = '', ...props }) {
  return (
    <tbody
      className={`divide-y divide-surface-100 dark:divide-surface-800/80 bg-white dark:bg-surface-900 ${className}`}
      {...props}
    >
      {children}
    </tbody>
  );
}

export function TableRow({ children, className = '', hover = true, ...props }) {
  const hoverClass = hover ? 'hover:bg-surface-50/80 dark:hover:bg-surface-800/40 transition-colors' : '';
  return (
    <tr className={`${hoverClass} ${className}`} {...props}>
      {children}
    </tr>
  );
}

export function TableHead({ children, className = '', ...props }) {
  return (
    <th
      className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 ${className}`}
      {...props}
    >
      {children}
    </th>
  );
}

export function TableCell({ children, className = '', ...props }) {
  return (
    <td
      className={`px-4 py-3.5 text-sm text-surface-800 dark:text-surface-200 whitespace-nowrap ${className}`}
      {...props}
    >
      {children}
    </td>
  );
}

export function TableEmpty({ colSpan = 1, message = 'No records found' }) {
  return (
    <tr>
      <td
        colSpan={colSpan}
        className="px-4 py-8 text-center text-sm text-surface-500 dark:text-surface-400"
      >
        {message}
      </td>
    </tr>
  );
}

export default Table;
