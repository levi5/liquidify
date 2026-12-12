import type { StudioFileChange } from '@core/entities/studio'
import type { StudioOutputFile } from '@core/entities/studio-inspection'
import type { Diagnostic } from '@core/entities/diagnostic'

export function assetSizeDeltas(changes: StudioFileChange[]) {
  return ['js', 'css'].map((extension) => {
    const files = changes.filter((change) => change.filename.endsWith(`.${extension}`))
    return {
      extension,
      before: files.reduce((total, file) => total + (file.beforeBytes ?? 0), 0),
      after: files.reduce((total, file) => total + (file.afterBytes ?? 0), 0),
    }
  })
}

export function compareStudioOutputs(previous: StudioOutputFile[], current: StudioOutputFile[]) {
  const before = new Map(previous.map((file) => [file.filename, file]))
  const after = new Map(current.map((file) => [file.filename, file]))
  return {
    added: current.filter((file) => !before.has(file.filename)).map((file) => file.filename),
    changed: current
      .filter((file) => before.has(file.filename) && before.get(file.filename)!.hash !== file.hash)
      .map((file) => file.filename),
    removed: previous.filter((file) => !after.has(file.filename)).map((file) => file.filename),
  }
}

export function groupStudioDiagnostics(diagnostics: Diagnostic[]): Diagnostic[][] {
  const groups = new Map<string, Diagnostic[]>()
  const visit = (diagnostic: Diagnostic) => {
    if (!diagnostic.related?.length) {
      const key = [diagnostic.severity, diagnostic.code ?? diagnostic.message, diagnostic.phase, diagnostic.hint].join('\0')
      if (!groups.has(key)) groups.set(key, [])
      const group = groups.get(key)!
      if (
        !group.some(
          (item) =>
            item.filePath === diagnostic.filePath &&
            item.message === diagnostic.message &&
            item.location?.line === diagnostic.location?.line &&
            item.location?.column === diagnostic.location?.column,
        )
      )
        group.push(diagnostic)
    }
    for (const related of diagnostic.related ?? []) visit(related)
  }
  for (const diagnostic of diagnostics) visit(diagnostic)
  return [...groups.values()]
}
