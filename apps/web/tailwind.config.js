/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#3a1115',
        muted: '#846d70',
        canvas: '#fffafa',
        navy: '#a91d2b',
        red: '#c62838',
        gold: '#d6a44b',
        line: '#f0dfe1',
      },
      boxShadow: {
        card: '0 10px 30px rgba(28, 53, 84, 0.07)',
        float: '0 14px 35px rgba(26, 46, 76, 0.14)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
