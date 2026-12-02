import { defineConfig } from 'vitest/config'
import { buildInfo } from './scripts/build-info'

export default defineConfig(({ mode }) => ({
  define: buildInfo(mode),
  base: './',
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } },
  test: { include: ['tests/**/*.test.ts'] },
}))
