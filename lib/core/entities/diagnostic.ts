export type DiagnosticCode =
  | 'LQ_BUILD_FAILED'
  | 'LQ_BUILD_WARNING'
  | 'LQ_VALIDATION_FAILED'
  | 'LQ_SYNTAX_ERROR'
  | 'LQ_INVALID_CONFIG'
  | 'LQ_UNSUPPORTED_EXPRESSION'
  | 'LQ_CSP_INLINE_HANDLER'
  | 'LQ_MULTIPLE_ERRORS'
  | 'LQ_ABORTED'

export type DiagnosticPhase =
  | 'build'
  | 'configuration'
  | 'discovery'
  | 'dependencies'
  | 'registry'
  | 'prepare'
  | 'runtime'
  | 'compile'
  | 'publish'
  | 'plugins:start'
  | 'plugins:end'
  | 'parse'
  | 'transform'
  | 'validation'

export interface DiagnosticContext {
  code?: DiagnosticCode
  phase?: DiagnosticPhase
  hint?: string
}

export interface Diagnostic extends DiagnosticContext {
  severity: 'error' | 'warning'
  message: string
  filePath?: string
  location?: { line: number; column: number }
  codeFrame?: string
  related?: Diagnostic[]
}
