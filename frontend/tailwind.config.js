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
          bg: '#050505',
          secondary: '#0B0B0B',
          elevated: '#171717',
          text: '#FFFFFF',
          textSecondary: '#BDBDBD',
          muted: '#858585',
        },
        porcelain: {
          bg: '#F7F7F7',
          secondary: '#EEEEEE',
          elevated: '#FFFFFF',
          text: '#171717',
          textSecondary: '#555555',
          muted: '#858585',
        },
        brand: {
          navy: '#171717',
          blue: '#171717',
          light: '#F7F7F7',
        },
        // Strictly monochromatic silver-graphite primary scale
        primary: {
          50: '#F5F5F5',
          100: '#EAEAEA',
          200: '#D6D6D6',
          300: '#BDBDBD',
          400: '#A3A3A3',
          500: '#737373',
          600: '#171717',
          700: '#121212',
          800: '#0B0B0B',
          900: '#080808',
          950: '#050505',
        },
        accent: {
          50: '#F5F5F5',
          100: '#EAEAEA',
          200: '#D6D6D6',
          300: '#BDBDBD',
          400: '#A3A3A3',
          500: '#737373',
          600: '#171717',
          700: '#121212',
          800: '#0B0B0B',
          900: '#050505',
        },
        surface: {
          50: '#F7F7F7',
          100: '#EEEEEE',
          200: '#E2E2E2',
          300: '#CCCCCC',
          400: '#A3A3A3',
          500: '#858585',
          600: '#555555',
          700: '#2E2E2E',
          750: '#222222',
          800: '#171717',
          850: '#111111',
          900: '#0B0B0B',
          950: '#050505',
        },
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgba(0, 0, 0, 0.04)',
        xs: '0 1px 2px 0 rgba(0, 0, 0, 0.06)',
        glass: 'var(--glass-highlight), var(--glass-shadow)',
        'glass-lg': 'var(--glass-highlight), var(--glass-shadow-float)',
      },
      backdropBlur: {
        xs: '4px',
        glass: '18px',
        'glass-lg': '24px',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Outfit', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.35s ease-out',
        'slide-down': 'slideDown 0.25s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.97)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
};
