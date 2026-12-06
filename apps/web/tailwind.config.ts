import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        subtle: 'var(--border-subtle)',
        accent: {
          DEFAULT: '#2e7d5b',
          hover: '#256b4c',
          blue: '#3b946e',
          tint: 'var(--accent-tint)',
          line: 'var(--accent-line)',
        },
        ink: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Source Serif 4"', 'ui-serif', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 18px 40px -18px rgba(30, 40, 35, 0.24)',
        card: '0 10px 30px -16px rgba(30, 40, 35, 0.16)',
      },
    },
  },
  plugins: [],
};

export default config;
