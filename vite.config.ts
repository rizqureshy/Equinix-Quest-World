import { defineConfig } from 'vite';

// Relative base keeps the static build portable (any sub-path, any static host).
export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
