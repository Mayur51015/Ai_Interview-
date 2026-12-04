import { useState, useMemo } from 'react';
import { Search, ChevronLeft, ChevronRight, ArrowUpDown, ChevronUp, ChevronDown } from 'lucide-react';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';

/**
 * Enterprise Data Table Component (Zeal ERP Style)
 * Supports client-side or server-side pagination, search, sort, filters.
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
  // For server-side pagination (optional)
  serverPagination = false,
  totalItems,
  currentPage = 1,
  onPageChange,
  onSearchChange,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [localPage, setLocalPage] = useState(1);
  const [sortKey, setSortKey] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc' | 'desc'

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

  // Filtered & Sorted Data (client-side)
  const processedData = useMemo(() => {
    if (serverPagination) return data;

    let result = [...data];

    // Client-side search
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      result = result.filter((row) =>
        columns.some((col) => {
          const val = col.accessor ? row[col.accessor] : col.searchVal ? col.searchVal(row) : '';
          return String(val || '').toLowerCase().includes(q);
        })
      );
    }

    // Client-side sort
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

  // Pagination calculations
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
    <div className={`glass-card overflow-hidden ${className}`}>
      {/* Table Toolbar */}
      {(searchable || filters) && (
        <div className="p-4 border-b border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {searchable && (
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchTerm}
                onChange={handleSearch}
                placeholder={searchPlaceholder}
                className="input-field pl-9 py-1.5 text-xs sm:text-sm"
              />
            </div>
          )}

          {filters && <div className="flex items-center gap-2 self-end sm:self-auto">{filters}</div>}
        </div>
      )}

      {/* Main Table Content */}
      <div className="overflow-x-auto">
        {loading ? (
          <div className="p-6">
            <LoadingSkeleton variant="table" count={5} />
          </div>
        ) : pageData.length === 0 ? (
          <div className="p-8">
            <EmptyState title={emptyTitle} description={emptyDescription} />
          </div>
        ) : (
          <table className="w-full text-left text-xs sm:text-sm border-collapse">
            <thead className="bg-[var(--table-head-bg)] border-b border-[var(--glass-border)] text-[var(--text-muted)] uppercase font-semibold text-[11px] tracking-wider select-none">
              <tr>
                {columns.map((col, idx) => (
                  <th
                    key={col.accessor || col.header || col.id || `col-${idx}`}
                    onClick={() => col.sortable && col.accessor && handleSort(col.accessor)}
                    className={`px-4 py-3 ${
                      col.sortable ? 'cursor-pointer hover:text-[var(--text-primary)]' : ''
                    } ${col.headerClassName || ''}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{col.header}</span>
                      {col.sortable && (
                        <span className="text-[var(--text-muted)]">
                          {sortKey === col.accessor ? (
                            sortOrder === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 opacity-40" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--glass-border)] bg-[var(--table-bg)] text-[var(--text-primary)]">
              {pageData.map((row, rowIdx) => (
                <tr
                  key={row.id || row._id || row.uuid || `row-${rowIdx}`}
                  className="hover:bg-[var(--table-row-hover)] transition-colors"
                >
                  {columns.map((col, colIdx) => (
                    <td key={col.accessor || col.header || col.id || `cell-${colIdx}`} className={`px-4 py-3.5 ${col.className || ''}`}>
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

      {/* Pagination Footer */}
      {pagination && !loading && total > 0 && (
        <div className="px-4 py-3 border-t border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <div>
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
              className="p-1.5 rounded-lg border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Previous Page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 py-1 font-medium text-[var(--text-primary)]">
              {activePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => changePage(activePage + 1)}
              disabled={activePage >= totalPages}
              className="p-1.5 rounded-lg border border-[var(--glass-border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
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

