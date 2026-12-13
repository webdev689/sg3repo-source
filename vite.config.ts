import { defineConfig } from 'vite';

// No cross-origin isolation headers: the threads talk by messages, not shared memory, so nothing needs them.
export default defineConfig({
  root: 'client',
  // The game's thread loads its parts as it needs them, so its workers are modules that can be split.
  worker: { format: 'es' },
  build: { outDir: '../dist', emptyOutDir: true },
});
