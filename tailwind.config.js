/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        sentinel: {
          bg: '#020604',
          surface: '#050D09',
          card: '#091710',
          emerald: '#003D25',
          forest: '#006B40',
          primary: '#00FF88',
          neon: '#39FF14',
          mint: '#64FFDA',
          border: '#123D29',
          text: '#F0FFF5',
          muted: '#8FAF9D',
          warning: '#FFB020',
          suspicious: '#FF7800',
          critical: '#FF1744',
        },
      },
      fontFamily: {
        brand: ['Orbitron', 'Space Grotesk', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        emerald: '0 0 24px rgba(0, 255, 136, 0.16)',
        critical: '0 0 22px rgba(255, 23, 68, 0.22)',
        panel: '0 14px 44px rgba(0, 0, 0, 0.65)',
      },
    },
  },
  plugins: [],
};
