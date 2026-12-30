import { defineConfig } from 'vite';

export default defineConfig({
  // Listen on the local network, to play from a phone during development.
  server: { host: true },
  preview: { host: true },
  build: {
    target: 'es2022',
    // Phaser alone is over the default limit.
    chunkSizeWarningLimit: 1600,
  },
});
