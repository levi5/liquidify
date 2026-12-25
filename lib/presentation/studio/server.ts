import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { StudioWorkerRunner } from '@adapters/studio/worker-runner'
import { createStudioSession } from '@presentation/studio/session'
import { loadStudioAssets } from '@presentation/studio/assets'
import { createStudioHandler } from '@presentation/studio/handler'
import type { StudioLiveChannel } from '@presentation/studio/live'

export interface StudioServer {
  url: string
  closed: Promise<void>
  close(): Promise<void>
}

export interface StudioServerOptions {
  cwd: string
  configPath?: string
  port?: number
  live?: StudioLiveChannel
  mode?: 'development' | 'production'
}

export async function startStudio(options: StudioServerOptions): Promise<StudioServer> {
  const port = options.port ?? 4174
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Studio port must be an integer between 0 and 65535.')
  const { configuration, session: workspace } = createStudioSession(options.cwd, options.configPath)
  const session = {
    ...workspace,
    live: { attached: Boolean(options.live), writes: Boolean(options.live), ...(options.mode ? { mode: options.mode } : {}) },
  }
  const token = randomBytes(32).toString('hex')
  const runner = new StudioWorkerRunner(configuration)
  const assets = await loadStudioAssets(token)
  let origin = ''
  const server = createServer(createStudioHandler({ origin: () => origin, token, runner, assets, session, live: options.live }))
  server.requestTimeout = 10000
  server.headersTimeout = 10000
  server.keepAliveTimeout = 5000
  server.maxConnections = 24
  const closed = new Promise<void>((resolve) => server.once('close', resolve))
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', reject)
      const address = server.address()
      if (!address || typeof address === 'string') return reject(new Error('Studio did not receive a TCP address.'))
      origin = `http://127.0.0.1:${address.port}`
      resolve()
    })
  })
  let closing: Promise<void> | undefined
  return {
    url: origin,
    closed,
    close: () => {
      closing ??= (async () => {
        await runner.close()
        server.close()
        server.closeAllConnections()
        await closed
      })()
      return closing
    },
  }
}
