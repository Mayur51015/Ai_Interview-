import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'mavi-theme';
const VALID_THEMES = ['light', 'dark', 'system'];

function readStoredTheme() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return VALID_THEMES.includes(val) ? val : 'system';
  } catch {
    return 'system';
  }
}

function getSystemPrefersDark() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

function applyThemeToDocument(isDarkActive) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isDarkActive) {
    root.classList.add('dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.style.colorScheme = 'light';
  }
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isDarkActive ? '#050505' : '#F7F7F7');
  }
}

/**
 * Obsidian Glass Theme Context — supports Dark Obsidian ('dark'), Light Porcelain ('light'),
 * and System Preference ('system') for first-time visitors with persistence via localStorage.
 */
const ThemeContext = createContext({
  theme: 'system',
  setTheme: () => {},
  toggleTheme: () => {},
  isDark: true,
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme);
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);

  const resolvedIsDark = theme === 'dark' || (theme === 'system' && systemDark);

  useEffect(() => {
    applyThemeToDocument(resolvedIsDark);
  }, [resolvedIsDark]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => setSystemDark(e.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  const setTheme = useCallback((newTheme) => {
    if (!VALID_THEMES.includes(newTheme)) return;
    setThemeState(newTheme);
    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
    } catch {
      // Ignore restricted storage environments
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const currentlyDark = prev === 'dark' || (prev === 'system' && getSystemPrefersDark());
      const next = currentlyDark ? 'light' : 'dark';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore restricted storage environments
      }
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        toggleTheme,
        isDark: resolvedIsDark,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default ThemeContext;
