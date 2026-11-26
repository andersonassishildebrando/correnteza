import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  base: './',
  publicDir: 'assets',
  server: { port: 5174, open: true },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), emulador: resolve(__dirname, 'emulador.html') } },
  },
});
