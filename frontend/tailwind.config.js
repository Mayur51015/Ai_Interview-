/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        obsidian: {
          bg: '#0F141A',
          secondary: '#131922',
          elevated: '#161C24',
          text: '#F1F5F9',
          textSecondary: '#CBD5E1',
          muted: '#94A3B8',
        },
        porcelain: {
          bg: '#F4F6F9',
          secondary: '#EEF2F6',
          elevated: '#FFFFFF',
          text: '#212529',
          textSecondary: '#4B5563',
          muted: '#6B7280',
        },
        brand: {
          navy: '#1456A3',
          blue: '#1867C0',
          light: '#EFF6FF',
        },
        // Primary Royal Blue Scale inspired by EduPlusCampus / Zeal ERP
        primary: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#1867C0',
          700: '#1456A3',
          800: '#0F427D',
          900: '#0B315E',
          950: '#071E3B',
        },
        accent: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          200: '#BFDBFE',
          300: '#93C5FD',
          400: '#60A5FA',
          500: '#3B82F6',
          600: '#1867C0',
          700: '#1456A3',
          800: '#0F427D',
          900: '#0B315E',
          950: '#071E3B',
        },
        // Clean Neutral Slate Surface Scale
        surface: {
          50: '#F4F6F9',
          100: '#EEF2F6',
          200: '#E0E0E0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#6B7280',
          600: '#4B5563',
          700: '#2A3441',
          750: '#212A36',
          800: '#1C232D',
          850: '#161C24',
          900: '#131922',
          950: '#0F141A',
        },
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgba(15, 23, 42, 0.03)',
        xs: '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
        erp: 'var(--shadow-card)',
        'erp-elevated': 'var(--shadow-elevated)',
        glass: 'var(--shadow-card)',
        'glass-lg': 'var(--shadow-elevated)',
      },
      fontFamily: {
        sans: ['Roboto', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Roboto', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.22s ease-out',
        'slide-down': 'slideDown 0.18s ease-out',
        'scale-in': 'scaleIn 0.15s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.98)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
};
