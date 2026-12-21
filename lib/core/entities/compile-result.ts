import type { Diagnostic } from '@core/entities/build-result'
import type { LiquidifyConfig } from '@core/entities/config'
import type { Logger } from '@shared/logger'

export interface CompileOptions {
  filename?: string
  cwd?: string
  react?: LiquidifyConfig['react']
  logger?: Logger
  signal?: AbortSignal
  mode?: 'development' | 'production'
  sourcemap?: boolean
  liquidMappings?: boolean
}

export interface CompiledAsset {
  filename: string
  content: string
}

export interface CompileResult {
  name?: string
  liquid?: string
  assets: CompiledAsset[]
  diagnostics: Diagnostic[]
  liquidMappings?: LiquidSourceMapping[]
}

export interface LiquidSourceMapping {
  source: { start: number; end: number }
  liquid: { start: number; end: number }
}
