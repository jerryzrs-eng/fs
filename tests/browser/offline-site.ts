import { test as base } from '@playwright/test'
import type { AddressInfo } from 'node:net'
import { preview } from 'vite'

interface OfflineSite {
  url: string
  stop: () => Promise<void>
}

// Shut down the origin to test Cache Storage independently of browser-specific
// network emulation. no-store prevents HTTP disk cache from masking missing files.
export async function startOfflineSite(outDir = 'dist'): Promise<OfflineSite> {
  const app = await preview({
    configFile: false,
    base: '/fs/',
    build: { outDir },
    logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'no-store' } },
  })
  const { port } = app.httpServer.address() as AddressInfo
  const stop = async () => {
    if (!app.httpServer.listening) return
    const closing = app.close()
    if ('closeAllConnections' in app.httpServer) app.httpServer.closeAllConnections()
    await closing
  }
  return { url: `http://127.0.0.1:${port}/fs/?qa=1`, stop }
}

export const test = base.extend<{ offlineSite: OfflineSite }>({
  offlineSite: async ({}, use) => {
    const site = await startOfflineSite()
    try {
      await use(site)
    } finally {
      await site.stop()
    }
  },
})
