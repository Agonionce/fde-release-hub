/**
 * Every colour is an RGB-channel CSS variable defined twice in `src/index.css`
 * (`:root` = Daylight, `.dark` = Obsidian Night), so alpha modifiers such as `bg-rail/70`
 * or `ring-brand/20` keep working in both themes.
 */
const c = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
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
        canvas: c('canvas'),
        surface: c('surface'),
        elevated: c('elevated'),
        code: c('code'),
        rail: { DEFAULT: c('rail'), hover: c('rail-hover'), active: c('rail-active') },
        line: { DEFAULT: c('line'), strong: c('line-strong') },
        ink: { DEFAULT: c('ink'), 2: c('ink-2'), 3: c('ink-3'), 4: c('ink-4') },
        brand: {
          DEFAULT: c('brand'),
          hover: c('brand-hover'),
          soft: c('brand-soft'),
          ink: c('brand-ink'),
          solid: c('brand-solid'),
          'solid-hover': c('brand-solid-hover'),
          'solid-active': c('brand-solid-active'),
        },
        st: {
          dev: { DEFAULT: c('st-dev'), soft: c('st-dev-soft'), ink: c('st-dev-ink') },
          test: { DEFAULT: c('st-test'), soft: c('st-test-soft'), ink: c('st-test-ink') },
          pend: { DEFAULT: c('st-pend'), soft: c('st-pend-soft'), ink: c('st-pend-ink') },
          merged: { DEFAULT: c('st-merged'), soft: c('st-merged-soft'), ink: c('st-merged-ink') },
          rel: { DEFAULT: c('st-rel'), soft: c('st-rel-soft'), ink: c('st-rel-ink') },
        },
        alert: {
          DEFAULT: c('alert'),
          soft: c('alert-soft'),
          ink: c('alert-ink'),
          line: c('alert-line'),
          solid: c('alert-solid'),
          'solid-hover': c('alert-solid-hover'),
          'solid-active': c('alert-solid-active'),
        },
        debt: { DEFAULT: c('debt'), soft: c('debt-soft'), ink: c('debt-ink'), line: c('debt-line') },
        /** Business key tiles: solid fills that keep white text legible in both themes. */
        tile: { 1: c('tile-1'), 2: c('tile-2'), 3: c('tile-3'), 4: c('tile-4'), 5: c('tile-5'), 6: c('tile-6') },
      },
      boxShadow: {
        card: 'var(--sh-card)',
        raised: 'var(--sh-raised)',
        overlay: 'var(--sh-overlay)',
      },
      keyframes: {
        'flash-ring': {
          '0%': { boxShadow: '0 0 0 0 rgb(var(--c-brand) / 0)', backgroundColor: 'rgb(var(--c-brand-soft))' },
          '30%': { boxShadow: '0 0 0 3px rgb(var(--c-brand) / 0.35)', backgroundColor: 'rgb(var(--c-brand-soft))' },
          '100%': { boxShadow: '0 0 0 0 rgb(var(--c-brand) / 0)', backgroundColor: 'rgb(var(--c-surface))' },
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
