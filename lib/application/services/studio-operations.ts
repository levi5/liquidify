import { _match } from 'funcio'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioRequest, StudioResponse, StudioProjectResult, StudioHealthResult } from '@core/entities/studio'
import type { CompileResult } from '@core/entities/compile-result'
import type { StudioInspectionResult } from '@core/entities/studio-inspection'
import type { StudioExecutor, StudioOperationPorts } from '@core/protocols/studio-operations'
import { errorDiagnostic } from '@application/services/diagnostics'

export class StudioOperations implements StudioExecutor {
  constructor(
    private readonly configuration: LiquidifyConfig,
    private readonly ports: StudioOperationPorts,
  ) {}

  async execute(request: StudioRequest): Promise<StudioResponse> {
    try {
      const data: CompileResult | StudioProjectResult | StudioHealthResult | StudioInspectionResult | undefined = await _match(
        request.operation,
      )
        .with('inspect', () => this.ports.inspect({ ...this.configuration, force: true, plugins: [], react: { strictCsp: true } }))
        .with('compile', () => this.compile(request.source ?? ''))
        .with('check', () => this.preview(request.force))
        .with('preview', () => this.preview(request.force))
        .with('doctor', () => this.ports.doctor(this.configuration))
        .exec()
      if (!data) throw new Error('Unknown Studio operation.')
      return {
        version: 1,
        operation: request.operation,
        status:
          data.diagnostics.some(({ severity }) => severity === 'error') || ('checks' in data && data.checks.some(({ success }) => !success))
            ? 'error'
            : 'success',
        diagnostics: data.diagnostics,
        data,
      }
    } catch (error) {
      return { version: 1, operation: request.operation, status: 'error', diagnostics: [errorDiagnostic(error)] }
    }
  }

  private compile(source: string) {
    this.ports.validateSource(source)
    return this.ports.compile(source, {
      cwd: this.configuration.cwd,
      filename: 'StudioPreview.tsx',
      react: { strictCsp: true },
      liquidMappings: true,
    })
  }

  private preview(force = false) {
    return this.ports.preview({ ...this.configuration, force, plugins: [], react: { strictCsp: true } })
  }
}
