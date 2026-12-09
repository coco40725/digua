import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  plugins: [vue(), viteSingleFile()],
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', cssCodeSplit: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/locale-setup.ts'],
    css: { include: [/\.css/] },
  },
});
