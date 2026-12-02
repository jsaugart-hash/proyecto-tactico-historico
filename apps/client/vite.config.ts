import { defineConfig } from 'vite';

export default defineConfig({
  server: { allowedHosts: ['.preview.chatgpt.site'] },
  preview: { allowedHosts: ['.preview.chatgpt.site'] },
});
