import type { Diagnostic } from '@core/entities/diagnostic'
import type { StudioProjectResult } from '@core/entities/studio'

export interface StudioSourceFile {
  filename: string
  kind: 'section' | 'snippet' | 'island' | 'script' | 'module' | 'stylesheet' | 'configuration'
  entry: boolean
  dependencies: string[]
  content: string
  bytes: number
  truncated: boolean
}

export interface StudioOutputFile {
  filename: string
  sources: string[]
  shared: boolean
  bytes: number
  hash: string
  content: string
  truncated: boolean
}

export interface StudioInspectionResult {
  nodes: StudioSourceFile[]
  graphComplete: boolean
  project?: StudioProjectResult
  diagnostics: Diagnostic[]
}
