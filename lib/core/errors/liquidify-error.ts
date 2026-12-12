import type { DiagnosticCode, DiagnosticContext, DiagnosticPhase } from '@core/entities/diagnostic'

export class LiquidifyError extends Error {
  code: DiagnosticCode
  phase?: DiagnosticPhase
  hint?: string
  cause?: unknown

  constructor(
    public readonly message: string,
    public readonly filePath?: string,
    public readonly location?: { line: number; column: number },
    context: DiagnosticContext = {},
  ) {
    super(message)
    this.name = 'LiquidifyError'
    this.code = context.code ?? 'LQ_BUILD_FAILED'
    this.phase = context.phase
    this.hint = context.hint
  }
}
