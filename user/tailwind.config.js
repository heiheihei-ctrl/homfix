/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EAF4F5',
          100: '#DDF2F4',
          200: '#B8D9DF',
          300: '#83C9D1',
          400: '#32A8B1',
          500: '#007F8E',
          600: '#006974',
          700: '#03414C',
          800: '#053743',
          900: '#082932',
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
          50: '#FAFCFC',
          100: '#F3F8F9',
          200: '#EAF4F5',
          300: '#DDECEF',
        },
        ink: {
          900: '#142F39',
          700: '#334D59',
          500: '#536976',
          400: '#657B85',
          300: '#A4B7BF',
          200: '#B8D9DF',
          100: '#EAF4F5',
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
        card: '0 6px 20px rgba(20, 47, 57, 0.06)',
      },
    },
  },
  plugins: [],
};
