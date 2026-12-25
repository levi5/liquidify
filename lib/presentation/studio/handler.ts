import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StudioSession } from '@core/entities/studio'
import type { StudioWorkerRunner } from '@adapters/studio/worker-runner'
import { authorizeStudioRequest, secureStudioResponse } from '@presentation/studio/security'
import { readStudioRequest } from '@presentation/studio/request-body'
import { StudioHttpError } from '@presentation/studio/http-error'
import { streamStudioEvents } from '@presentation/studio/event-stream'
import type { StudioLiveChannel } from '@presentation/studio/live'

interface HandlerOptions {
  origin(): string
  token: string
  session: StudioSession
  runner: StudioWorkerRunner
  assets: Map<string, { type: string; content: string | Buffer }>
  live?: StudioLiveChannel
}

export function createStudioHandler(options: HandlerOptions) {
  let busy = false
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    secureStudioResponse(response)
    try {
      const pathname = new URL(request.url ?? '/', options.origin()).pathname
      const api = pathname.startsWith('/api/')
      authorizeStudioRequest(request, options.origin(), options.token, api)
      if (request.method === 'GET' && pathname === '/api/session') return json(response, 200, options.session)
      if (pathname === '/api/events') {
        if (request.method !== 'GET') throw new StudioHttpError(405, 'Use GET.')
        if (!options.live) throw new StudioHttpError(404, 'This Studio session is not attached to a watch session.')
        return streamStudioEvents(request, response, options.live)
      }
      if (request.method === 'GET' && options.assets.has(pathname)) {
        const asset = options.assets.get(pathname)!
        response.writeHead(200, { 'Content-Type': asset.type }).end(asset.content)
        return
      }
      if (pathname !== '/api/execute') throw new StudioHttpError(404, 'Not found.')
      if (request.method !== 'POST') throw new StudioHttpError(405, 'Use POST.')
      if (busy) throw new StudioHttpError(409, 'Another operation is running. Try again when it finishes.')
      busy = true
      try {
        const input = await readStudioRequest(request)
        const cancel = () => {
          if (!response.writableEnded) void options.runner.cancelCurrent().catch(() => undefined)
        }
        response.once('close', cancel)
        try {
          json(response, 200, await options.runner.execute(input))
        } finally {
          response.removeListener('close', cancel)
        }
      } finally {
        busy = false
      }
    } catch (error) {
      request.resume()
      json(response, error instanceof StudioHttpError ? error.status : 500, {
        error: error instanceof Error ? error.message : 'Studio operation failed.',
      })
    }
  }
}

function json(response: ServerResponse, status: number, value: unknown): void {
  if (response.destroyed || response.writableEnded) return
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(value))
}
