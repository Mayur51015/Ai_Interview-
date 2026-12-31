/**
 * Standardized Educational ERP Table Primitives
 */

export function Table({ children, className = '', ...props }) {
  return (
    <div className="w-full overflow-x-auto rounded-lg erp-card">
      <table className={`w-full text-left text-[13px] border-collapse ${className}`} {...props}>
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ children, className = '', ...props }) {
  return (
    <thead
      className={`bg-[var(--table-head-bg)] border-b border-[var(--border-color)] ${className}`}
      {...props}
    >
      {children}
    </thead>
  );
}

export function TableBody({ children, className = '', ...props }) {
  return (
    <tbody
      className={`divide-y divide-[var(--border-color)] bg-[var(--table-bg)] ${className}`}
      {...props}
    >
      {children}
    </tbody>
  );
}

export function TableRow({ children, className = '', hover = true, ...props }) {
  const hoverClass = hover ? 'even:bg-[var(--table-stripe-bg)] hover:bg-[var(--table-row-hover)] transition-colors' : 'even:bg-[var(--table-stripe-bg)]';
  return (
    <tr className={`${hoverClass} ${className}`} {...props}>
      {children}
    </tr>
  );
}

export function TableHead({ children, className = '', ...props }) {
  return (
    <th
      className={`px-3.5 py-2.5 text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap ${className}`}
      {...props}
    >
      {children}
    </th>
  );
}

export function TableCell({ children, className = '', ...props }) {
  return (
    <td
      className={`px-3.5 py-2.5 text-[13px] text-[var(--text-primary)] whitespace-nowrap ${className}`}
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
        className="px-4 py-8 text-center text-[13px] text-[var(--text-secondary)]"
      >
        {message}
      </td>
    </tr>
  );
}

export default Table;
