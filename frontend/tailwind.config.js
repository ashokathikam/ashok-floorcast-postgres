/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0f0ff',
          100: '#e0e0ff',
          200: '#c4c4fe',
          300: '#a5a5fd',
          400: '#8585fb',
          500: '#6666f9',
          600: '#5050f0',
          700: '#3d3de0',
          800: '#2e2eb8',
          900: '#212192',
        },
      },
    },
  },
  plugins: [],
}
