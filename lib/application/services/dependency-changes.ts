import type { ImportGraph } from '@application/services/import-graph-builder'
import type { RebuildReason } from '@core/entities/build-inspection'

export function changedDependencies(
  digests: Map<string, string>,
  edges: ImportGraph['edges'],
  previousSources: Map<string, string>,
  previousEdges: ImportGraph['edges'],
): Map<string, RebuildReason> {
  const reasons = new Map<string, RebuildReason>()
  for (const [filename, digest] of digests) {
    if (digest !== previousSources.get(filename)) reasons.set(filename, { kind: 'source-changed' })
  }
  for (const filename of previousSources.keys()) {
    if (!digests.has(filename)) reasons.set(filename, { kind: 'source-changed' })
  }
  for (const [filename, imports] of edges) {
    const previous = previousEdges.get(filename)
    const changed = !previous || imports.size !== previous.size || [...imports].some((dependency) => !previous.has(dependency))
    if (changed && !reasons.has(filename)) reasons.set(filename, { kind: 'imports-changed' })
  }
  propagateReasons(reasons, [edges, previousEdges])
  return reasons
}

function propagateReasons(reasons: Map<string, RebuildReason>, graphs: ImportGraph['edges'][]): void {
  const dependents = new Map<string, Set<string>>()
  for (const graph of graphs) {
    for (const [importer, imports] of graph) {
      for (const dependency of imports) {
        if (!dependents.has(dependency)) dependents.set(dependency, new Set())
        dependents.get(dependency)?.add(importer)
      }
    }
  }
  const pending = [...reasons.keys()]
  for (let index = 0; index < pending.length; index++) {
    const dependency = pending[index]
    for (const importer of dependents.get(dependency) ?? []) {
      if (reasons.has(importer)) continue
      reasons.set(importer, { kind: 'dependency-changed', trigger: reasons.get(dependency)?.trigger ?? dependency })
      pending.push(importer)
    }
  }
}
