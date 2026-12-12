import { LiquidifyError } from '@core/errors/liquidify-error'
import { ValidationError } from '@core/errors/validation-error'

export function configurationError(error: unknown, filename: string): LiquidifyError {
  const failure = error instanceof LiquidifyError ? error : new ValidationError(String(error), filename)
  failure.code = 'LQ_INVALID_CONFIG'
  failure.phase = 'configuration'
  failure.hint ??= 'Check the configuration path, JSON syntax and supported options.'
  return failure
}
