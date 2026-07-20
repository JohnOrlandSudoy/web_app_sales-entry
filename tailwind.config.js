/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: '#030712',
          soft: '#0B1220',
        },
        panel: {
          DEFAULT: '#111827',
          2: '#1F2937',
        },
        line: '#374151',
        cyan: {
          DEFAULT: '#22D3EE',
          dim: '#164E63',
        },
        mint: {
          DEFAULT: '#4ADE80',
          dim: '#166534',
        },
        sun: '#EAB308',
        coral: '#EF4444',
        mist: '#9CA3AF',
        ash: '#6B7280',
        ember: '#F97316',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Syne"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(34, 211, 238, 0.25), 0 12px 40px rgba(0,0,0,0.35)',
      },
    },
  },
  plugins: [],
};
