/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Android: noexec on /storage prevents loading native .node addons.
      // Redirect rollup to its pure-WASM build so Vite can run on Android.
      'rollup/parseAst': path.resolve('node_modules/@rollup/wasm-node/dist/wasm-node/rollup.js'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
  build: {
    target: 'esnext',
  },
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
});
