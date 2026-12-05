/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// GitHub Pages sirve la app en https://jaimesldh-cmd.github.io/potes-tracker/
export default defineConfig({
  base: '/potes-tracker/',
  test: {
    // Las pruebas de navegador (tests/e2e) las ejecuta Playwright, no Vitest.
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'tests/unit/**/*.test.ts'],
  },
});
