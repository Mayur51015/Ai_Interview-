import { createContext, useContext, useEffect } from 'react';

/**
 * Enterprise Light Theme Context
 * MaVi AI platform is strictly locked to light theme (Zeal ERP Learner Portal aesthetic).
 * Dark mode has been disabled and decommissioned across the platform.
 */
const ThemeContext = createContext({
  theme: 'light',
  toggleTheme: () => {},
  isDark: false,
});

export function ThemeProvider({ children }) {
  useEffect(() => {
    // Strictly ensure light theme and remove any lingering dark class or cached setting
    try {
      document.documentElement.classList.remove('dark');
      localStorage.removeItem('mavi-theme');
    } catch {
      // ignore in non-browser or storage restricted environments
    }
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: 'light', toggleTheme: () => {}, isDark: false }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export default ThemeContext;
