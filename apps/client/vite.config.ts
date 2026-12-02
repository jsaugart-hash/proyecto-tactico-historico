import { defineConfig } from 'vite';

const previewHost = process.env.PTH_PREVIEW_HOST;
const allowedHosts = previewHost ? [previewHost] : [];

export default defineConfig({
  server: { allowedHosts },
  preview: { allowedHosts },
});
