/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'sand': '#D4A574',
        'sand-dark': '#C49A6C',
        'navy': '#2C3E50',
        'sunset': '#E67E22',
        'sand-light': '#FDF5E6',
        'text-dark': '#333333',
      },
      fontFamily: {
        'sans': ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}