import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Long-lived vendor chunks: framework, icon set and schema runtime change far less often than app
 * code, so splitting them keeps the entry chunk small and lets browsers cache them across deploys.
 * Secondary surfaces (sandbox, simulator dock, onboarding, rollback) are split via React.lazy.
 */
function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;
  if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
  if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) return 'icons';
  if (/[\\/]node_modules[\\/]zod[\\/]/.test(id)) return 'zod';
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: { manualChunks },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
  },
});
