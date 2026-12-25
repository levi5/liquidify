export type StudioLiveStatus = 'starting' | 'ready' | 'building' | 'failed'

export interface StudioLiveSummary {
  durationMs: number
  files: number
  rebuilt: number
  skipped: number
  outputFiles: number
  errors: number
  warnings: number
}

interface StudioLiveEnvelope {
  id: number
  at: number
}

export type StudioLiveEvent = StudioLiveEnvelope &
  (
    | { type: 'watch:ready' }
    | { type: 'file:change'; filename: string }
    | { type: 'build:start' }
    | { type: 'build:end'; summary: StudioLiveSummary; outputs: string[]; outputsTruncated: boolean }
    | { type: 'build:failed'; message: string }
    | { type: 'session:end' }
  )

export interface StudioLiveSnapshot {
  status: StudioLiveStatus
  events: StudioLiveEvent[]
  historyTruncated: boolean
}

export interface StudioLiveDescription {
  attached: boolean
  writes: boolean
  mode?: 'development' | 'production'
}
