import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // 情绪配色
        mood: {
          happy:    { light: '#fef3c7', DEFAULT: '#f59e0b', dark: '#92400e' },
          warm:     { light: '#ffedd5', DEFAULT: '#f97316', dark: '#9a3412' },
          sad:      { light: '#e0e7ff', DEFAULT: '#6366f1', dark: '#3730a3' },
          calm:     { light: '#d1fae5', DEFAULT: '#10b981', dark: '#065f46' },
          romantic: { light: '#fce7f3', DEFAULT: '#ec4899', dark: '#9d174d' },
          lonely:   { light: '#e2e8f0', DEFAULT: '#64748b', dark: '#334155' },
          excited:  { light: '#fee2e2', DEFAULT: '#ef4444', dark: '#991b1b' },
          nostalgic:{ light: '#fef9c3', DEFAULT: '#ca8a04', dark: '#854d0e' },
          dreamy:   { light: '#ede9fe', DEFAULT: '#8b5cf6', dark: '#5b21b6' },
          fresh:    { light: '#dcfce7', DEFAULT: '#22c55e', dark: '#166534' },
        }
      },
      animation: {
        'float': 'float 3s ease-in-out infinite',
        'pulse-soft': 'pulse-soft 2s ease-in-out infinite',
        'spin-slow': 'spin 8s linear infinite',
        'fade-in': 'fade-in 0.8s ease-out',
        'slide-up': 'slide-up 0.6s ease-out',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      }
    },
  },
  plugins: [],
}

export default config
