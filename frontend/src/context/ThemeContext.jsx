import { createContext, useContext, useState, useEffect, useCallback } from 'react';

/**
 * Theme Context — supports Light, Dark, and System Default themes.
 * Persists user choice in localStorage ('mavi-theme') and dynamically
 * toggles the 'dark' CSS class on document.documentElement.
 */
const ThemeContext = createContext({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  isDark: false,
});

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    try {
      return localStorage.getItem('mavi-theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const [resolvedIsDark, setResolvedIsDark] = useState(false);

  // Apply theme to DOM and handle system media query
  useEffect(() => {
    const root = document.documentElement;

    const applyTheme = (currentTheme) => {
      let isDarkActive = false;

      if (currentTheme === 'dark') {
        isDarkActive = true;
      } else if (currentTheme === 'system') {
        if (typeof window !== 'undefined' && window.matchMedia) {
          isDarkActive = window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
      } else {
        isDarkActive = false; // 'light' is default
      }

      setResolvedIsDark(isDarkActive);
      if (isDarkActive) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    };

    applyTheme(theme);

    // If theme is 'system', listen for OS appearance change
    if (theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = (e) => {
        setResolvedIsDark(e.matches);
        if (e.matches) {
          root.classList.add('dark');
        } else {
          root.classList.remove('dark');
        }
      };

      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [theme]);

  const setTheme = useCallback((newTheme) => {
    if (!['light', 'dark', 'system'].includes(newTheme)) return;
    setThemeState(newTheme);
    try {
      localStorage.setItem('mavi-theme', newTheme);
    } catch {
      // ignore in restricted environments
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('mavi-theme', next);
      } catch {
        // ignore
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

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export default ThemeContext;
