import type { Diagnostic } from '@core/entities/diagnostic'
import type { BuildInspection } from '@core/entities/build-inspection'
export type { Diagnostic } from '@core/entities/diagnostic'

export interface BuildRequest {
  signal?: AbortSignal
}

export interface ProjectBuildResult {
  durationMs: number
  files: string[]
  rebuilt: string[]
  skipped: string[]
  outputFiles: string[]
  diagnostics: Diagnostic[]
  inspection?: BuildInspection
}
