import path from 'node:path'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioInspectionResult } from '@core/entities/studio-inspection'
import { studioSourceGraph } from '@adapters/studio/source-graph'
import { previewStudioProject } from '@adapters/studio/preview'
import { inspectionDiagnostics } from '@adapters/studio/output-metadata'
import { errorDiagnostic } from '@application/services/diagnostics'

export async function inspectStudioProject(options: LiquidifyConfig): Promise<StudioInspectionResult> {
  const root = path.resolve(options.cwd ?? process.cwd())
  const graph = await studioSourceGraph(options)
  const result: StudioInspectionResult = { ...graph }
  try {
    result.project = await previewStudioProject({ ...options, force: true, plugins: [], react: { strictCsp: true } })
    result.diagnostics.push(...result.project.diagnostics)
  } catch (error) {
    result.diagnostics.push(errorDiagnostic(error))
  }
  const relative = (diagnostic: StudioInspectionResult['diagnostics'][number]): StudioInspectionResult['diagnostics'][number] => ({
    ...diagnostic,
    ...(diagnostic.filePath
      ? { filePath: path.isAbsolute(diagnostic.filePath) ? path.relative(root, diagnostic.filePath) : diagnostic.filePath }
      : {}),
    ...(diagnostic.related ? { related: diagnostic.related.map(relative) } : {}),
  })
  result.diagnostics = inspectionDiagnostics(result).map(relative)
  return result
}
