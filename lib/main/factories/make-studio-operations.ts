import type { LiquidifyConfig } from '@core/entities/config'
import { StudioOperations } from '@application/services/studio-operations'
import { compile } from '@main/compile'
import { validateStandaloneSource } from '@adapters/studio/standalone-source'
import { previewStudioProject } from '@adapters/studio/preview'
import { studioProjectHealth } from '@adapters/studio/project-health'
import { inspectStudioProject } from '@adapters/studio/inspect-project'

export function makeStudioOperations(configuration: LiquidifyConfig): StudioOperations {
  return new StudioOperations(configuration, {
    compile,
    validateSource: validateStandaloneSource,
    preview: previewStudioProject,
    doctor: studioProjectHealth,
    inspect: inspectStudioProject,
  })
}
