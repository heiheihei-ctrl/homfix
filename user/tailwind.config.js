/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EFF8F2',
          100: '#D7EFDF',
          200: '#B0DFC1',
          300: '#7FC89C',
          400: '#4FAD77',
          500: '#2E8B57',
          600: '#247046',
          700: '#1C5838',
          800: '#15432B',
          900: '#0F3120',
        },
        sky: {
          50: '#EFF7FF',
          100: '#D9ECFF',
          200: '#B7DBFF',
          300: '#83C2FF',
          400: '#4AA4FF',
          500: '#1E90FF',
          600: '#1670CC',
          700: '#1258A3',
        },
        sand: {
          50: '#FDFCF9',
          100: '#F7F5F0',
          200: '#EFECE3',
          300: '#E3DFD3',
        },
        ink: {
          900: '#17251C',
          700: '#3A4A40',
          500: '#66756B',
          400: '#8A978E',
          300: '#B5BDB7',
          200: '#D9DEDA',
          100: '#ECEFEC',
        },
        sun: {
          50: '#FFF8E8',
          100: '#FFEDC7',
          500: '#F5A623',
          600: '#D88A0D',
        },
        danger: {
          50: '#FFF1F1',
          500: '#EB5757',
          600: '#D33F3F',
        },
      },
      borderRadius: {
        '4xl': '28px',
        '5xl': '36px',
      },
      fontFamily: {
        sans: ['System'],
      },
      boxShadow: {
        card: '0 6px 20px rgba(23, 37, 28, 0.06)',
      },
    },
  },
  plugins: [],
};
