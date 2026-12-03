import { defineConfig } from 'vite';

const e01bProxy = {
  '/e01b': {
    target: `http://127.0.0.1:${process.env.E01B_PORT ?? 3081}`,
    ws: true,
    rewrite: (path: string) => path.replace(/^\/e01b/, ''),
  },
};
export default defineConfig({ server: { proxy: e01bProxy }, preview: { proxy: e01bProxy } });
