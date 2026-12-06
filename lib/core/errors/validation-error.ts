import { LiquidifyError } from '@core/errors/liquidify-error'
import type { DiagnosticContext } from '@core/entities/diagnostic'

export class ValidationError extends LiquidifyError {
  constructor(message: string, filePath?: string, location?: { line: number; column: number }, context: DiagnosticContext = {}) {
    super(message, filePath, location, { code: 'LQ_VALIDATION_FAILED', phase: 'validation', ...context })
    this.name = 'ValidationError'
  }
}
