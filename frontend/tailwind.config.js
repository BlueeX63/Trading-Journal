/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0B0D10',
        sidebar: '#101318',
        surface: '#15191F',
        elevated: '#1A2027',
        line: '#272D35',
        ink: '#F1F3F5',
        muted: '#89919C',
        profit: '#36B37E',
        loss: '#E05B62',
        gold: '#D6AD72',
      },
      fontFamily: {
        sans: ['"Inter"', '"Geist"', 'system-ui', '-apple-system', 'sans-serif'],
        ui: ['"Geist"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        xs: '2px',
        sm: '3px',
        DEFAULT: '3px',
        md: '4px',
      },
    },
  },
  plugins: [],
};
