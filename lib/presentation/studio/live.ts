import type { ProjectBuildResult } from '@core/entities/build-result'
import type { StudioLiveEvent, StudioLiveSnapshot, StudioLiveStatus, StudioLiveSummary } from '@core/entities/studio-live'

type WithoutEnvelope<T> = T extends { id: number; at: number } ? Omit<T, 'id' | 'at'> : never

export type StudioLiveInput = WithoutEnvelope<StudioLiveEvent>

export const STUDIO_LIVE_HISTORY = 50
export const STUDIO_LIVE_SUBSCRIBERS = 8
export const STUDIO_LIVE_OUTPUTS = 50
const MESSAGE_LIMIT = 500
const FILENAME_LIMIT = 300

export type StudioLiveListener = (event: StudioLiveEvent) => void

export class StudioLiveChannel {
  private readonly listeners = new Set<StudioLiveListener>()
  private readonly history: StudioLiveEvent[] = []
  private sequence = 0
  private truncated = false
  private state: StudioLiveStatus = 'starting'
  private closed = false

  get status(): StudioLiveStatus {
    return this.state
  }

  get subscribers(): number {
    return this.listeners.size
  }

  publish(input: StudioLiveInput): StudioLiveEvent | undefined {
    if (this.closed) return undefined
    const event = { ...bound(input), id: ++this.sequence, at: Date.now() } as StudioLiveEvent
    this.state = nextStatus(this.state, event.type)
    this.history.push(event)
    if (this.history.length > STUDIO_LIVE_HISTORY) {
      this.history.shift()
      this.truncated = true
    }
    for (const listener of Array.from(this.listeners)) listener(event)
    return event
  }

  subscribe(listener: StudioLiveListener): () => void {
    if (this.closed) throw new Error('The watch session is no longer available.')
    if (this.listeners.size >= STUDIO_LIVE_SUBSCRIBERS) throw new Error('Too many live Studio connections.')
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  snapshot(): StudioLiveSnapshot {
    return { status: this.state, events: [...this.history], historyTruncated: this.truncated }
  }

  close(): void {
    if (this.closed) return
    this.publish({ type: 'session:end' })
    this.closed = true
    this.listeners.clear()
  }
}

export function summarizeBuild(result: ProjectBuildResult): StudioLiveSummary {
  return {
    durationMs: Math.round(result.durationMs),
    files: result.files.length,
    rebuilt: result.rebuilt.length,
    skipped: result.skipped.length,
    outputFiles: result.outputFiles.length,
    errors: result.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').length,
    warnings: result.diagnostics.filter((diagnostic) => diagnostic.severity === 'warning').length,
  }
}

function nextStatus(current: StudioLiveStatus, type: StudioLiveEvent['type']): StudioLiveStatus {
  if (type === 'build:start') return 'building'
  if (type === 'build:end') return 'ready'
  if (type === 'build:failed') return 'failed'
  if (type === 'watch:ready') return current === 'building' ? current : 'ready'
  return current
}

function bound(input: StudioLiveInput): StudioLiveInput {
  if (input.type === 'file:change') return { ...input, filename: input.filename.slice(0, FILENAME_LIMIT) }
  if (input.type === 'build:failed') return { ...input, message: input.message.slice(0, MESSAGE_LIMIT) }
  if (input.type === 'build:end')
    return {
      ...input,
      outputs: input.outputs.slice(0, STUDIO_LIVE_OUTPUTS).map((filename) => filename.slice(0, FILENAME_LIMIT)),
      outputsTruncated: input.outputs.length > STUDIO_LIVE_OUTPUTS,
    }
  return input
}
