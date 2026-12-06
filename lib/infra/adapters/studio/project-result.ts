import path from 'node:path'
import type { StudioProjectResult } from '@core/entities/studio'

export function relativeStudioResult(result: StudioProjectResult, root: string): StudioProjectResult {
  const relative = (filename: string) => (path.isAbsolute(filename) ? path.relative(root, filename) || '.' : filename)
  return {
    ...result,
    files: result.files.map(relative),
    rebuilt: result.rebuilt.map(relative),
    skipped: result.skipped.map(relative),
    outputFiles: result.outputFiles.map(relative),
    changes: result.changes.map((change) => ({ ...change, filename: relative(change.filename) })),
    ...(result.inspection
      ? {
          inspection: {
            phases: result.inspection.phases,
            rebuilds: result.inspection.rebuilds.map((reason) => ({
              ...reason,
              filePath: relative(reason.filePath),
              ...(reason.trigger ? { trigger: relative(reason.trigger) } : {}),
            })),
          },
        }
      : {}),
  }
}
