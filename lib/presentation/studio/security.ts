import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { StudioHttpError } from '@presentation/studio/http-error'

export function secureStudioResponse(response: ServerResponse): void {
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  )
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'no-referrer')
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  response.setHeader('Cache-Control', 'no-store')
}

export function authorizeStudioRequest(request: IncomingMessage, origin: string, token: string, api: boolean): void {
  if (request.headers.host !== new URL(origin).host) throw new StudioHttpError(403, 'Invalid Host.')
  if (request.headers.origin && request.headers.origin !== origin) throw new StudioHttpError(403, 'Invalid Origin.')
  if (!api) return
  if (request.method === 'POST' && request.headers.origin !== origin) throw new StudioHttpError(403, 'Origin is required.')
  const supplied = request.headers['x-liquidify-token']
  const candidate = Buffer.from(typeof supplied === 'string' ? supplied : '')
  const expected = Buffer.from(token)
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected))
    throw new StudioHttpError(403, 'Invalid session token.')
}
