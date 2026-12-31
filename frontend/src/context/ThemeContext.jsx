import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'mavi-theme';
const DENSITY_KEY = 'mavi-density';
const VALID_THEMES = ['light', 'dark', 'system'];
const VALID_DENSITIES = ['compact', 'normal', 'large'];

function readStoredTheme() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return VALID_THEMES.includes(val) ? val : 'light';
  } catch {
    return 'light';
  }
}

function readStoredDensity() {
  try {
    const val = localStorage.getItem(DENSITY_KEY);
    return VALID_DENSITIES.includes(val) ? val : 'normal';
  } catch {
    return 'normal';
  }
}

function getSystemPrefersDark() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

function applyThemeToDocument(isDarkActive) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isDarkActive) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
  }
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isDarkActive ? '#0F141A' : '#F4F6F9');
  }
}

function applyDensityToDocument(densityValue) {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-density', densityValue);
}

/**
 * Unified Enterprise Portal Theme & Density Context
 * Defaults to Light ERP aesthetic matching EduPlusCampus / Zeal ERP while preserving Dark & System choices.
 */
const ThemeContext = createContext({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  isDark: false,
  density: 'normal',
  setDensity: () => {},
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readStoredTheme);
  const [density, setDensityState] = useState(readStoredDensity);
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);

  const resolvedIsDark = theme === 'dark' || (theme === 'system' && systemDark);

  useEffect(() => {
    applyThemeToDocument(resolvedIsDark);
  }, [resolvedIsDark]);

  useEffect(() => {
    applyDensityToDocument(density);
  }, [density]);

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

  const setDensity = useCallback((newDensity) => {
    if (!VALID_DENSITIES.includes(newDensity)) return;
    setDensityState(newDensity);
    try {
      localStorage.setItem(DENSITY_KEY, newDensity);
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
        density,
        setDensity,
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
