import { defineConfig } from 'vite';

export default defineConfig({
  root: 'web',
  base: '/kana-trainer/',
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
  preview: { host: '127.0.0.1' },
});
