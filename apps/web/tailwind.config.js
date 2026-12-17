/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Segoe UI"',
          '"Microsoft YaHei"',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
        mono: ['ui-monospace', '"SF Mono"', '"JetBrains Mono"', 'Menlo', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['11px', '16px'],
        xs: ['12px', '18px'],
        sm: ['13px', '20px'],
        base: ['14px', '22px'],
        lg: ['16px', '24px'],
        xl: ['18px', '26px'],
        '2xl': ['22px', '30px'],
      },
      colors: {
        canvas: '#F7F8FA',
        rail: { DEFAULT: '#EEF1F5', hover: '#E4E8EE', active: '#DDE3EC' },
        line: { DEFAULT: '#E4E7EC', strong: '#D0D5DD' },
        ink: { DEFAULT: '#1F2329', 2: '#4B5361', 3: '#646B77', 4: '#9AA1AC' },
        brand: { DEFAULT: '#3370FF', hover: '#245BDB', soft: '#EBF1FF', ink: '#1D4FD7' },
        st: {
          dev: { DEFAULT: '#8A93A3', soft: '#EEF0F3', ink: '#4B5361' },
          test: { DEFAULT: '#F2A50C', soft: '#FFF5DE', ink: '#8A5600' },
          pend: { DEFAULT: '#8B5CF6', soft: '#F2ECFF', ink: '#6234D4' },
          merged: { DEFAULT: '#1B9AD6', soft: '#E3F4FC', ink: '#0A6596' },
          rel: { DEFAULT: '#2EA44F', soft: '#E6F6EA', ink: '#17743A' },
        },
        alert: { DEFAULT: '#E0245E', soft: '#FDECF1', ink: '#B4153F', line: '#F6C1D0' },
        debt: { DEFAULT: '#F07B1D', soft: '#FFF2E5', ink: '#A84B00', line: '#FBD3AE' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 24, 40, 0.05)',
        raised: '0 2px 6px -1px rgba(16, 24, 40, 0.08), 0 1px 2px rgba(16, 24, 40, 0.04)',
        overlay: '0 12px 32px -8px rgba(16, 24, 40, 0.22), 0 4px 10px -4px rgba(16, 24, 40, 0.10)',
      },
      keyframes: {
        'flash-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(51, 112, 255, 0.0)', backgroundColor: '#EBF1FF' },
          '30%': { boxShadow: '0 0 0 3px rgba(51, 112, 255, 0.35)', backgroundColor: '#EBF1FF' },
          '100%': { boxShadow: '0 0 0 0 rgba(51, 112, 255, 0.0)', backgroundColor: '#FFFFFF' },
        },
        'sheet-in': {
          '0%': { transform: 'translateX(24px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        'dialog-in': {
          '0%': { transform: 'translateY(8px) scale(0.985)', opacity: '0' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
        'toast-in': {
          '0%': { transform: 'translateY(12px)', opacity: '0', filter: 'blur(2px)' },
          '100%': { transform: 'translateY(0)', opacity: '1', filter: 'blur(0)' },
        },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: {
        'flash-ring': 'flash-ring 2.4s cubic-bezier(0.16, 1, 0.3, 1) 1',
        'sheet-in': 'sheet-in 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        'dialog-in': 'dialog-in 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        'toast-in': 'toast-in 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fade-in 160ms ease-out',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
