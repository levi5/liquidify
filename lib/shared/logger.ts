import type { Logger } from '@core/protocols/logger'
export type { Logger } from '@core/protocols/logger'

export class ConsoleLogger implements Logger {
  info(message: string): void {
    console.log(message)
  }
  warn(message: string): void {
    console.warn(message)
  }
  error(message: string, cause?: unknown): void {
    if (cause === undefined) {
      console.error(message)
      return
    }
    console.error(message, cause)
  }
}

export class SilentLogger implements Logger {
  info(): void {}
  warn(): void {}
  error(): void {}
}
