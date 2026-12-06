import type { BuildInspection, PhaseTiming, RebuildExplanation } from '@core/entities/build-inspection'
import type { DiagnosticPhase } from '@core/entities/diagnostic'
import { withDiagnosticPhase } from '@core/errors/with-diagnostic-phase'

export class BuildObservation {
  private phases: PhaseTiming[] = []
  private rebuilds: RebuildExplanation[] = []

  reset(): void {
    this.phases = []
    this.rebuilds = []
  }

  async measure<T>(phase: DiagnosticPhase, operation: () => T | Promise<T>): Promise<T> {
    const startedAt = performance.now()
    try {
      return await operation()
    } catch (error) {
      throw withDiagnosticPhase(error, phase)
    } finally {
      this.phases.push({ phase, durationMs: performance.now() - startedAt })
    }
  }

  explain(rebuilds: RebuildExplanation[]): void {
    this.rebuilds = rebuilds.map((reason) => ({ ...reason }))
  }

  snapshot(): BuildInspection {
    return {
      phases: this.phases.map((timing) => ({ ...timing })),
      rebuilds: this.rebuilds.map((reason) => ({ ...reason })),
    }
  }
}
