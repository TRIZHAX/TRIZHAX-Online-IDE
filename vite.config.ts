import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    headers: {
      'X-Content-Type-Options': 'nosniff',
    },
    proxy: {
      '/api/auth': {
        target: `http://127.0.0.1:${process.env.AUTH_SERVER_PORT || 8788}`,
        changeOrigin: false,
      },
      '/api/drive': {
        target: `http://127.0.0.1:${process.env.AUTH_SERVER_PORT || 8788}`,
        changeOrigin: false,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api/auth': {
        target: `http://127.0.0.1:${process.env.AUTH_SERVER_PORT || 8788}`,
        changeOrigin: false,
      },
      '/api/drive': {
        target: `http://127.0.0.1:${process.env.AUTH_SERVER_PORT || 8788}`,
        changeOrigin: false,
      },
    },
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['sql.js'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 3500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/monaco-editor')) return 'monaco';
          if (id.includes('node_modules/prettier')) return 'prettier';
          if (id.includes('node_modules/@xterm')) return 'xterm';
          if (id.includes('node_modules/jszip')) return 'jszip';
          if (id.includes('node_modules/sql.js')) return 'sqljs';
          if (id.includes('node_modules/sucrase')) return 'sucrase';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
  },
});
