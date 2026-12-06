import type { CompileOptions, CompileResult } from '@core/entities/compile-result'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioHealthResult, StudioProjectResult, StudioRequest, StudioResponse } from '@core/entities/studio'
import type { StudioInspectionResult } from '@core/entities/studio-inspection'

export interface StudioOperationPorts {
  compile(source: string, options: CompileOptions): Promise<CompileResult>
  preview(configuration: LiquidifyConfig): Promise<StudioProjectResult>
  validateSource(source: string): void
  doctor(configuration: LiquidifyConfig): Promise<StudioHealthResult>
  inspect(configuration: LiquidifyConfig): Promise<StudioInspectionResult>
}

export interface StudioExecutor {
  execute(request: StudioRequest): Promise<StudioResponse>
}
