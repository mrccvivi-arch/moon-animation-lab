import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        lab: resolve(import.meta.dirname, 'index.html'),
        explore: resolve(import.meta.dirname, 'explore/index.html'),
        style: resolve(import.meta.dirname, 'style/index.html'),
        springDepths: resolve(import.meta.dirname, 'spring-depths/index.html'),
      },
    },
  },
});
