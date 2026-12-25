import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StudioLiveEvent } from '@core/entities/studio-live'
import type { StudioLiveChannel } from '@presentation/studio/live'
import { StudioHttpError } from '@presentation/studio/http-error'

const HEARTBEAT_MS = 15000
const BUFFER_LIMIT = 1024 * 1024

export function streamStudioEvents(request: IncomingMessage, response: ServerResponse, channel: StudioLiveChannel): void {
  let unsubscribe: (() => void) | undefined
  const heartbeat = setInterval(() => send(':keep-alive\n\n'), HEARTBEAT_MS)
  heartbeat.unref?.()
  const stop = (): void => {
    clearInterval(heartbeat)
    unsubscribe?.()
    unsubscribe = undefined
    if (!response.writableEnded) response.end()
  }

  function send(chunk: string): void {
    if (response.writableEnded || response.destroyed) {
      stop()
      return
    }
    if (response.writableLength > BUFFER_LIMIT) {
      stop()
      response.destroy()
      return
    }
    response.write(chunk)
  }

  try {
    unsubscribe = channel.subscribe((event: StudioLiveEvent) => {
      send(frame(event))
      if (event.type === 'session:end') stop()
    })
  } catch (error) {
    clearInterval(heartbeat)
    throw new StudioHttpError(503, error instanceof Error ? error.message : 'Live events are unavailable.')
  }

  request.setTimeout(0)
  response.setTimeout(0)
  request.socket.setKeepAlive(true)
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  const snapshot = channel.snapshot()
  send(`event: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`)
  request.once('close', stop)
  response.once('close', stop)
  response.once('error', stop)
}

function frame(event: StudioLiveEvent): string {
  return `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
}
