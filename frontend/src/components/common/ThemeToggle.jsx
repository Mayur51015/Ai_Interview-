import { Moon, Sun, Monitor } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

/**
 * Obsidian Glass Theme Switcher
 * - variant="icon": compact floating glass button toggling Dark Obsidian <-> Light Porcelain
 * - variant="segmented": full 3-mode selector (Obsidian Dark / Porcelain Light / System)
 */
export default function ThemeToggle({ variant = 'icon', className = '' }) {
  const { theme, setTheme, toggleTheme, isDark } = useTheme();

  if (variant === 'segmented') {
    const options = [
      { id: 'dark', label: 'Obsidian', icon: Moon },
      { id: 'light', label: 'Porcelain', icon: Sun },
      { id: 'system', label: 'Auto', icon: Monitor },
    ];

    return (
      <div
        role="group"
        aria-label="Theme selection"
        className={`inline-flex items-center p-1 rounded-xl glass-surface-subtle gap-0.5 ${className}`}
      >
        {options.map((opt) => {
          const Icon = opt.icon;
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              aria-pressed={active}
              title={`Switch to ${opt.label} theme`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                active
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Light Porcelain theme' : 'Switch to Dark Obsidian theme'}
      title={isDark ? 'Obsidian (Dark) — Click for Porcelain (Light)' : 'Porcelain (Light) — Click for Obsidian (Dark)'}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl glass-surface hover:bg-[var(--glass-hover)] text-[var(--text-primary)] transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-current/25 ${className}`}
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
