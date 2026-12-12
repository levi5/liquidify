import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { StudioWorkerRunner } from '@adapters/studio/worker-runner'
import { createStudioSession } from '@presentation/studio/session'
import { loadStudioAssets } from '@presentation/studio/assets'
import { createStudioHandler } from '@presentation/studio/handler'

export interface StudioServer {
  url: string
  closed: Promise<void>
  close(): Promise<void>
}

export async function startStudio(options: { cwd: string; configPath?: string; port?: number }): Promise<StudioServer> {
  const port = options.port ?? 4174
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Studio port must be an integer between 0 and 65535.')
  const { configuration, session } = createStudioSession(options.cwd, options.configPath)
  const token = randomBytes(32).toString('hex')
  const runner = new StudioWorkerRunner(configuration)
  const assets = await loadStudioAssets(token)
  let origin = ''
  const server = createServer(createStudioHandler({ origin: () => origin, token, runner, assets, session }))
  server.requestTimeout = 10000
  server.headersTimeout = 10000
  server.keepAliveTimeout = 5000
  server.maxConnections = 16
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
