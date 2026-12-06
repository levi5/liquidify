import type { Diagnostic } from '@core/entities/build-result'
import { LiquidifyError } from '@core/errors/liquidify-error'
import { sourceCodeFrame } from '@shared/source-code-frame'
import { AggregateValidationError } from '@core/errors/error-collector'
import { withDiagnosticPhase } from '@core/errors/with-diagnostic-phase'
import { diagnosticNextStep } from '@application/services/diagnostic-guidance'

export function errorDiagnostic(error: unknown, source?: string): Diagnostic {
  const failure = withDiagnosticPhase(error, 'build')
  const diagnostic: Diagnostic = {
    severity: 'error',
    message: failure.message,
    code: failure.code,
    phase: failure.phase,
    ...(error instanceof AggregateValidationError
      ? { related: error.errors.map((entry) => ({ severity: 'error' as const, ...entry })) }
      : {}),
    ...(error instanceof LiquidifyError && error.filePath ? { filePath: error.filePath } : {}),
    ...(error instanceof LiquidifyError && error.location ? { location: error.location } : {}),
    ...(error instanceof LiquidifyError && error.location && source !== undefined
      ? { codeFrame: sourceCodeFrame(source, error.location) }
      : {}),
  }
  return { ...diagnostic, hint: diagnosticNextStep({ code: failure.code, phase: failure.phase, hint: failure.hint }) }
}
