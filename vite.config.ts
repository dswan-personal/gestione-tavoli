/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  // Percorso relativo: funziona sia in locale sia su GitHub Pages (sottocartella del repository).
  // Da rivedere nella fase 6 insieme al service worker.
  base: './',
  plugins: [preact()],
  test: {
    environment: 'node',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.ts'],
  },
});
