/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#DDF2F3',
          100: '#CAEBED',
          200: '#A0D9DE',
          300: '#65C2CA',
          400: '#2AA5B0',
          500: '#008696',
          600: '#007D8B',
          700: '#006573',
          800: '#004C60',
          900: '#073841',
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
          50: '#F7FBFB',
          100: '#F3F8F8',
          200: '#E5F1F2',
          300: '#CBDEE0',
        },
        ink: {
          900: '#142E39',
          700: '#415761',
          500: '#596F7B',
          400: '#69808A',
          300: '#A6B9BF',
          200: '#B6DCE0',
          100: '#E8F3F4',
        },
        sun: {
          50: '#FFF6E6',
          100: '#FFE9C2',
          500: '#F5A623',
          600: '#D2870B',
        },
        danger: {
          50: '#FFF0F1',
          500: '#C51B28',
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
