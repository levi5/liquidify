import type { DiagnosticPhase } from '@core/entities/diagnostic'

export type RebuildReasonKind =
  | 'initial'
  | 'source-changed'
  | 'dependency-changed'
  | 'imports-changed'
  | 'registry-changed'
  | 'missing-output'

export interface RebuildReason {
  kind: RebuildReasonKind
  trigger?: string
}

export interface RebuildExplanation extends RebuildReason {
  filePath: string
}

export interface PhaseTiming {
  phase: DiagnosticPhase
  durationMs: number
}

export interface BuildInspection {
  phases: PhaseTiming[]
  rebuilds: RebuildExplanation[]
}
