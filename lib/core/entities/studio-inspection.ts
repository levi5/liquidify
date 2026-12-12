import type { Diagnostic } from '@core/entities/diagnostic'
import type { StudioProjectResult } from '@core/entities/studio'
import type { LiquidSourceMapping } from '@core/entities/compile-result'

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
  mappings?: { source: string; sourceHash: string; ranges: LiquidSourceMapping[] }[]
}

export interface StudioInspectionResult {
  nodes: StudioSourceFile[]
  graphComplete: boolean
  project?: StudioProjectResult
  diagnostics: Diagnostic[]
}
