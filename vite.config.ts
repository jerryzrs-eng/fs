import { defineConfig } from 'vitest/config'
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } },
  test: { include: ['tests/**/*.test.ts'] },
})
