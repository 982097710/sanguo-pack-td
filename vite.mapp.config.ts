import { defineConfig } from 'vite';

const isDebug =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.MINI_APP_DEBUG === '1';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/mapp-web',
    emptyOutDir: true,
    target: 'es2022',
    minify: isDebug ? false : 'esbuild',
    sourcemap: isDebug ? 'inline' : false,
    cssCodeSplit: false,
    lib: {
      entry: 'src/main.ts',
      name: 'SanGuoPackTD',
      formats: ['iife'],
      fileName: () => 'app.js',
      cssFileName: 'app',
    },
  },
});
