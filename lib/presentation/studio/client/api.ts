import type { StudioRequest, StudioResponse, StudioSession } from '@core/entities/studio'
import { get } from '@presentation/studio/client/dom'

const token = get<HTMLMetaElement>('meta[name="studio-token"]').content

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Liquidify-Token': token },
  })
  const value = await response.json()
  if (!response.ok) throw new Error(value.error ?? `Studio request failed (${response.status}).`)
  return value as T
}

export const session = () => request<StudioSession>('/api/session')
export const execute = (input: StudioRequest, signal: AbortSignal) =>
  request<StudioResponse>('/api/execute', { method: 'POST', body: JSON.stringify(input), signal })
