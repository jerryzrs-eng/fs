import { defineConfig } from 'vitest/config'
import { execFileSync } from 'node:child_process'
import { gameVersion } from './package.json'

export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.GAME_VERSION': JSON.stringify(gameVersion),
    'import.meta.env.BUILD_SHA': JSON.stringify(execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim().slice(0, 7)),
    'import.meta.env.BUILD_KIND': JSON.stringify(mode === 'test-console' ? 'QA' : 'Production'),
  },
  base: './',
  build: { chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } },
  test: { include: ['tests/**/*.test.ts'] },
}))
