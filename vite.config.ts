import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// Served from https://happycupcake.github.io/MineSweeper/
export default defineConfig({
  base: '/MineSweeper/',
  plugins: [preact()],
  test: { include: ['src/**/*.test.ts'] },
});
