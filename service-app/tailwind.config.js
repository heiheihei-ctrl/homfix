/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EAF6EF',
          100: '#D2ECDC',
          200: '#A7D9BB',
          300: '#74C094',
          400: '#48A573',
          500: '#2E8B57',
          600: '#247045',
          700: '#1B5635',
          800: '#143F27',
          900: '#0E2C1B',
        },
        sky: {
          50: '#EAF4FF',
          100: '#D2E8FF',
          200: '#A6D1FF',
          300: '#71B5FF',
          400: '#4298FF',
          500: '#1E90FF',
          600: '#1672CC',
          700: '#11579C',
        },
        steel: {
          50: '#F5F7FA',
          100: '#EBEFF5',
          200: '#DCE3EC',
          300: '#C3CEDC',
        },
        ink: {
          900: '#141C2B',
          700: '#39445A',
          500: '#64708A',
          400: '#8792A8',
          300: '#B3BCCB',
          200: '#D8DEE8',
          100: '#EDF1F6',
        },
        sun: {
          50: '#FFF6E6',
          100: '#FFE9C2',
          500: '#F5A623',
          600: '#D2870B',
        },
        danger: {
          50: '#FFEEEE',
          500: '#EF4444',
          600: '#D22F2F',
        },
        grape: {
          50: '#F3EAFB',
          500: '#9C27B0',
        },
      },
      borderRadius: {
        '4xl': '28px',
        '5xl': '34px',
      },
      fontFamily: {
        sans: ['System'],
      },
    },
  },
  plugins: [],
};
