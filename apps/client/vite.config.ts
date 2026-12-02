import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const previewHost = process.env.PTH_PREVIEW_HOST;
const allowedHosts = previewHost ? [previewHost] : [];

export default defineConfig({
  server: { allowedHosts },
  preview: { allowedHosts },
  build: {
    rollupOptions: {
      input: {
        e00: resolve(import.meta.dirname, 'index.html'),
        e01a: resolve(import.meta.dirname, 'e01a.html'),
      },
    },
  },
});
