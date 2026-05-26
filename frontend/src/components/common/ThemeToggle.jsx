import { useTheme } from '../../context/ThemeContext';
import { HiOutlineSun, HiOutlineMoon } from 'react-icons/hi';

export default function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="relative w-10 h-10 rounded-xl flex items-center justify-center
                 bg-surface-800 dark:bg-surface-700/60 border border-surface-600/50
                 hover:bg-surface-700 dark:hover:bg-surface-600/60
                 transition-all duration-300 group"
    >
      {/* Sun icon (visible in dark mode) */}
      <HiOutlineSun
        className={`absolute text-lg transition-all duration-300 ${
          isDark
            ? 'opacity-100 rotate-0 scale-100 text-amber-400'
            : 'opacity-0 rotate-90 scale-0'
        }`}
      />
      {/* Moon icon (visible in light mode) */}
      <HiOutlineMoon
        className={`absolute text-lg transition-all duration-300 ${
          isDark
            ? 'opacity-0 -rotate-90 scale-0'
            : 'opacity-100 rotate-0 scale-100 text-primary-500'
        }`}
      />
    </button>
  );
}
