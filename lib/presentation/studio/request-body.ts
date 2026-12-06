import type { IncomingMessage } from 'node:http'
import type { StudioRequest } from '@core/entities/studio'
import { StudioHttpError } from '@presentation/studio/http-error'

export const STUDIO_BODY_LIMIT = 128 * 1024

export async function readStudioRequest(request: IncomingMessage): Promise<StudioRequest> {
  if (request.headers['content-type'] !== 'application/json') throw new StudioHttpError(415, 'Use application/json.')
  if (Number(request.headers['content-length']) > STUDIO_BODY_LIMIT) throw new StudioHttpError(413, 'Request is too large.')
  const body = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let overflow = false
    request.on('data', (chunk: Buffer) => {
      if (overflow) return
      size += chunk.length
      if (size > STUDIO_BODY_LIMIT) {
        overflow = true
        chunks.length = 0
        reject(new StudioHttpError(413, 'Request is too large.'))
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
    request.on('aborted', () => reject(new StudioHttpError(400, 'Request was interrupted.')))
  })
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new StudioHttpError(400, 'Invalid JSON.')
  }
  return validateStudioRequest(value)
}

export function validateStudioRequest(value: unknown): StudioRequest {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new StudioHttpError(400, 'Expected an operation object.')
  const input = value as Record<string, unknown>
  if (Object.keys(input).some((key) => !['operation', 'source', 'force'].includes(key)))
    throw new StudioHttpError(400, 'Unknown operation field.')
  if (!['inspect', 'compile', 'check', 'preview', 'doctor'].includes(String(input.operation)))
    throw new StudioHttpError(400, 'Unknown operation.')
  if (input.force !== undefined && typeof input.force !== 'boolean') throw new StudioHttpError(400, 'force must be boolean.')
  if (input.operation === 'compile' && input.force !== undefined)
    throw new StudioHttpError(400, 'force is only accepted by project operations.')
  if (input.operation === 'doctor' && input.force !== undefined) throw new StudioHttpError(400, 'force is not accepted by doctor.')
  if (input.operation === 'inspect' && input.force !== undefined) throw new StudioHttpError(400, 'force is not accepted by inspect.')
  if (input.operation === 'compile' && (typeof input.source !== 'string' || !input.source.trim()))
    throw new StudioHttpError(400, 'Provide non-empty TSX source.')
  if (input.operation !== 'compile' && input.source !== undefined) throw new StudioHttpError(400, 'Source is only accepted by compile.')
  return input as unknown as StudioRequest
}
