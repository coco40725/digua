import { defineConfig } from 'vitest/config';
import { createLogger, type Logger } from 'vite';
import vue from '@vitejs/plugin-vue';
import { viteSingleFile } from 'vite-plugin-singlefile';

function createStrictLogger(): Logger {
  const logger = createLogger();
  const printWarning = logger.warn.bind(logger);

  logger.warn = (message, options) => {
    printWarning(message, options);
    process.exitCode = 1;
  };

  return logger;
}

export default defineConfig(({ command }) => ({
  plugins: [vue(), viteSingleFile()],
  customLogger: command === 'build' ? createStrictLogger() : undefined,
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2020', cssCodeSplit: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER, rolldownOptions: { checks: { bundlerTimings: false } } },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'eslint-rules/**/*.test.js'],
    setupFiles: ['src/test/locale-setup.ts', 'src/test/fail-on-warning.ts'],
    css: { include: [/\.css/] },
  },
}));
