import { defineConfig } from 'vite';

/** The API of `apps/api`, in the same origin as in production. */
const proxy = { '/api': 'http://127.0.0.1:8787' };

export default defineConfig({
  // Listen on the local network, to play from a phone during development.
  server: { host: true, proxy },
  preview: { host: true, proxy },
  build: {
    target: 'es2022',
    // Phaser alone is far over the default limit.
    chunkSizeWarningLimit: 1800,
  },
});
