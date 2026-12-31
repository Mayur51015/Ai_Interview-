import { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Check, Search, AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * Accessible, compact Role Framework selector using unified Zeal ERP tokens.
 * Expands cleanly in-flow with a bounded scrollable listbox so option text stays
 * high-contrast in dark and light themes without ever overlapping sibling buttons.
 */
export default function RoleFrameworkSelect({
  roles = [],
  value = '',
  loading = false,
  error = null,
  onChange,
  onRetry,
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const listRef = useRef(null);

  const selectedRole = useMemo(
    () => roles.find((r) => r.roleId === value || r.title === value) || null,
    [roles, value]
  );

  const filteredRoles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.track.toLowerCase().includes(q)
    );
  }, [roles, filterText]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (roleItem) => {
    onChange?.(roleItem);
    setIsOpen(false);
    setFilterText('');
    setActiveIndex(-1);
  };

  const handleKeyDown = (e) => {
    if (disabled || loading || roles.length === 0) return;

    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
        setActiveIndex(0);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 < filteredRoles.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : Math.max(0, filteredRoles.length - 1)));
    } else if (e.key === 'Enter' && activeIndex >= 0 && filteredRoles[activeIndex]) {
      e.preventDefault();
      handleSelect(filteredRoles[activeIndex]);
    }
  };

  if (loading) {
    return (
      <div
        className="input-field flex items-center gap-2 text-[var(--text-muted)] cursor-wait"
        aria-busy="true"
        role="status"
      >
        <div className="w-3.5 h-3.5 border-2 border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin shrink-0" />
        <span className="text-xs sm:text-sm">Loading available role frameworks...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="p-3 rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50/80 dark:bg-red-950/30 flex items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Unable to load role frameworks. Please try again.</span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-300 dark:border-red-700 bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] font-medium shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  if (roles.length === 0) {
    return (
      <div className="p-3 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
        <span>No role frameworks are currently available.</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] font-medium shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        id="canonical-role-framework-trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls="canonical-role-framework-listbox"
        disabled={disabled}
        onClick={() => {
          setIsOpen((prev) => !prev);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        className="input-field flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className={selectedRole ? 'text-[var(--text-primary)] font-medium truncate' : 'text-[var(--text-muted)] truncate'}>
          {selectedRole
            ? `${selectedRole.title}${selectedRole.category ? ` (${selectedRole.category})` : ''}`
            : '-- Choose a role framework --'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* In-flow bounded panel prevents any overlap with the form's Submit button */}
      {isOpen && (
        <div
          id="canonical-role-framework-listbox"
          role="listbox"
          aria-label="Canonical Role Frameworks"
          className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] shadow-[var(--shadow-elevated)] overflow-hidden z-20"
        >
          {roles.length > 6 && (
            <div className="p-2 border-b border-[var(--border-color)] bg-[var(--surface-subtle)] flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search role frameworks..."
                aria-label="Filter role frameworks"
                className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                autoFocus
              />
            </div>
          )}

          <div ref={listRef} className="max-h-48 overflow-y-auto py-1 divide-y divide-[var(--border-color)]/40">
            {filteredRoles.length === 0 ? (
              <div className="px-3 py-3 text-xs text-[var(--text-muted)] text-center">
                No role frameworks match &ldquo;{filterText}&rdquo;.
              </div>
            ) : (
              filteredRoles.map((roleItem, idx) => {
                const isSelected = selectedRole?.roleId === roleItem.roleId;
                const isHighlighted = idx === activeIndex;
                return (
                  <button
                    key={roleItem.roleId}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(roleItem)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)] font-semibold'
                        : isHighlighted
                          ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="block truncate">{roleItem.title}</span>
                      {roleItem.category && (
                        <span className="block text-[11px] text-[var(--text-muted)] truncate font-normal">
                          {roleItem.category}
                          {roleItem.track ? ` · ${roleItem.track === 'NON_TECHNICAL' ? 'Non-Technical' : 'Technical'}` : ''}
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
