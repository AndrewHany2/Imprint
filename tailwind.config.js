/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Archivo', 'system-ui', 'sans-serif'],
        sans: ['Archivo', 'system-ui', 'sans-serif'],
        mono: ['Space Mono', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Darkroom palette (mirrors the CSS vars in index.css)
        ink: {
          900: '#141110',
          800: '#1b1714',
          700: '#241e19',
          600: '#2e2620',
          500: '#38302a',
        },
        accent: {
          DEFAULT: '#e8a24a',
          hover: '#f4b860',
        },
        keep: '#76c99a',
        danger: '#d9744e',
        paper: '#f3eee5',
        muted: '#938a7d',
        faint: '#5c544b',
      },
      letterSpacing: {
        eyebrow: '0.18em',
      },
      keyframes: {
        shimmer: {
          '0%': { 'background-position': '-200% 0' },
          '100%': { 'background-position': '200% 0' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.5s linear infinite',
      },
    },
  },
  plugins: [],
}
