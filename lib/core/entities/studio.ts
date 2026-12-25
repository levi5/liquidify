import type { CompileResult } from '@core/entities/compile-result'
import type { Diagnostic, ProjectBuildResult } from '@core/entities/build-result'
import type { StudioInspectionResult, StudioOutputFile } from '@core/entities/studio-inspection'
import type { StudioLiveDescription } from '@core/entities/studio-live'

export type StudioOperation = 'inspect' | 'compile' | 'check' | 'preview' | 'doctor'

export interface StudioRequest {
  operation: StudioOperation
  source?: string
  force?: boolean
}

export interface StudioProjectResult extends ProjectBuildResult {
  changes: StudioFileChange[]
  outputs?: StudioOutputFile[]
}

export interface StudioFileChange {
  filename: string
  operation: 'create' | 'update' | 'delete'
  before?: string
  after?: string
  truncated?: boolean
  beforeBytes?: number
  afterBytes?: number
  risk?: 'unmanaged' | 'modified' | 'delete'
}

export interface StudioHealthResult {
  checks: { name: string; success: boolean; detail: string }[]
  diagnostics: Diagnostic[]
}

export interface StudioResponse {
  version: 1
  operation: StudioOperation
  status: 'success' | 'error'
  diagnostics: Diagnostic[]
  data?: CompileResult | StudioProjectResult | StudioHealthResult | StudioInspectionResult
}

export interface StudioOperationDescription {
  id: StudioOperation
  title: string
  description: string
}

export interface StudioSession {
  workspaceId: string
  project: string
  components: string
  output: string
  operations: StudioOperationDescription[]
  live?: StudioLiveDescription
}
