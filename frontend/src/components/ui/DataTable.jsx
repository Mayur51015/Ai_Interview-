import { useState, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight, ArrowUpDown, ChevronUp, ChevronDown } from 'lucide-react';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';

/**
 * Educational ERP Data Table Component (Zeal ERP Compact Style)
 * Clean 1px bordered table with striped rows, 12-13px cell density, search, sort, and pagination.
 */
export default function DataTable({
  columns = [],
  data = [],
  loading = false,
  searchPlaceholder = 'Search records...',
  searchable = true,
  filters,
  pagination = true,
  pageSize = 10,
  emptyTitle = 'No data available',
  emptyDescription = 'No matching records were found.',
  className = '',
  serverPagination = false,
  totalItems,
  currentPage = 1,
  onPageChange,
  onSearchChange,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [localPage, setLocalPage] = useState(1);
  const [sortKey, setSortKey] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc');

  const handleSearch = (e) => {
    const val = e.target.value;
    setSearchTerm(val);
    setLocalPage(1);
    if (onSearchChange) onSearchChange(val);
  };

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
  };

  const processedData = useMemo(() => {
    if (serverPagination) return data;

    let result = [...data];

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter((row) =>
        columns.some((col) => {
          const val = col.accessor ? row[col.accessor] : col.searchVal ? col.searchVal(row) : '';
          return String(val || '').toLowerCase().includes(q);
        })
      );
    }

    if (sortKey) {
      result.sort((a, b) => {
        const valA = a[sortKey];
        const valB = b[sortKey];
        if (valA === valB) return 0;
        if (valA == null) return 1;
        if (valB == null) return -1;
        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortOrder === 'asc' ? valA - valB : valB - valA;
        }
        return sortOrder === 'asc'
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
    }

    return result;
  }, [data, columns, searchTerm, sortKey, sortOrder, serverPagination]);

  const total = serverPagination ? totalItems || 0 : processedData.length;
  const activePage = serverPagination ? currentPage : localPage;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const pageData = useMemo(() => {
    if (serverPagination || !pagination) return processedData;
    const start = (activePage - 1) * pageSize;
    return processedData.slice(start, start + pageSize);
  }, [processedData, activePage, pageSize, serverPagination, pagination]);

  const changePage = (p) => {
    const next = Math.max(1, Math.min(totalPages, p));
    if (serverPagination && onPageChange) {
      onPageChange(next);
    } else {
      setLocalPage(next);
    }
  };

  return (
    <div className={`erp-card overflow-hidden ${className}`}>
      {(searchable || filters) && (
        <div className="px-4 py-3 border-b border-[var(--border-color)] bg-[var(--surface-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {searchable && (
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchTerm}
                onChange={handleSearch}
                placeholder={searchPlaceholder}
                className="input-field pl-9 py-1.5 text-[13px]"
              />
            </div>
          )}

          {filters && <div className="flex items-center gap-2 self-end sm:self-auto">{filters}</div>}
        </div>
      )}

      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-5">
            <LoadingSkeleton variant="table" count={5} />
          </div>
        ) : pageData.length === 0 ? (
          <div className="p-6">
            <EmptyState title={emptyTitle} description={emptyDescription} className="border-0 shadow-none" />
          </div>
        ) : (
          <table className="w-full text-left text-[13px] border-collapse">
            <thead className="bg-[var(--table-head-bg)] border-b border-[var(--border-color)] text-[var(--text-secondary)] font-semibold text-xs select-none">
              <tr>
                {columns.map((col, idx) => (
                  <th
                    key={col.accessor || col.header || col.id || `col-${idx}`}
                    onClick={() => col.sortable && col.accessor && handleSort(col.accessor)}
                    className={`px-3.5 py-2.5 whitespace-nowrap ${
                      col.sortable ? 'cursor-pointer hover:text-[var(--text-primary)]' : ''
                    } ${col.headerClassName || ''}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{col.header}</span>
                      {col.sortable && (
                        <span className="text-[var(--text-muted)]">
                          {sortKey === col.accessor ? (
                            sortOrder === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)] bg-[var(--table-bg)] text-[var(--text-primary)]">
              {pageData.map((row, rowIdx) => (
                <tr
                  key={row.id || row._id || row.uuid || `row-${rowIdx}`}
                  className="even:bg-[var(--table-stripe-bg)] hover:bg-[var(--table-row-hover)] transition-colors"
                >
                  {columns.map((col, colIdx) => (
                    <td key={col.accessor || col.header || col.id || `cell-${colIdx}`} className={`px-3.5 py-2.5 ${col.className || ''}`}>
                      {col.render
                        ? col.render(row, rowIdx)
                        : col.accessor
                        ? String(row[col.accessor] ?? '—')
                        : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && !loading && total > 0 && (
        <div className="px-4 py-2.5 border-t border-[var(--border-color)] bg-[var(--surface-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <div className="tabular-nums">
            Showing{' '}
            <span className="font-semibold text-[var(--text-primary)]">
              {(activePage - 1) * pageSize + 1}
            </span>{' '}
            to{' '}
            <span className="font-semibold text-[var(--text-primary)]">
              {Math.min(total, activePage * pageSize)}
            </span>{' '}
            of <span className="font-semibold text-[var(--text-primary)]">{total}</span> entries
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => changePage(activePage - 1)}
              disabled={activePage <= 1}
              className="p-1.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 py-1 font-medium text-[var(--text-primary)] tabular-nums">
              {activePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => changePage(activePage + 1)}
              disabled={activePage >= totalPages}
              className="p-1.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Next Page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
