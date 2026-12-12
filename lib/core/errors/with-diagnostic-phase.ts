import { LiquidifyError } from '@core/errors/liquidify-error'
import type { DiagnosticPhase } from '@core/entities/diagnostic'

export function withDiagnosticPhase(error: unknown, phase: DiagnosticPhase): LiquidifyError {
  if (error instanceof LiquidifyError) {
    error.phase ??= phase
    return error
  }
  const failure = new LiquidifyError(error instanceof Error ? error.message : String(error), undefined, undefined, {
    code: error instanceof Error && error.name === 'AbortError' ? 'LQ_ABORTED' : 'LQ_BUILD_FAILED',
    phase,
  })
  failure.cause = error
  return failure
}
