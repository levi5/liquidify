import type { ImportGraphBuilder } from '@application/services/import-graph-builder'
import { sha256Hex } from '@shared/liquid-helpers'
import type { BuildPlan } from '@core/entities/build-plan'
import { changedDependencies } from '@application/services/dependency-changes'
export type { BuildPlan } from '@core/entities/build-plan'

export { ImportGraphBuilder } from '@application/services/import-graph-builder'
export type { ImportGraph } from '@application/services/import-graph-builder'

export class DependencyTracker {
  private previousSources = new Map<string, string>()
  private previousEdges = new Map<string, Set<string>>()
  private previousEntries = new Set<string>()
  readonly watchedFiles = new Set<string>()

  constructor(private readonly graphBuilder: ImportGraphBuilder) {}

  plan(files: string[]): BuildPlan {
    this.watchedFiles.clear()
    const graph = this.graphBuilder.build(files, this.watchedFiles)
    const digests = new Map(Array.from(graph.sources, ([filename, source]) => [filename, sha256Hex(source)]))
    const reasons = changedDependencies(digests, graph.edges, this.previousSources, this.previousEdges)
    for (const filename of files) {
      if (!this.previousEntries.has(filename)) reasons.set(filename, { kind: 'initial' })
    }
    return {
      changed: new Set(files.filter((filename) => reasons.has(filename))),
      reasons,
      dependencies: this.watchedFiles,
      commit: () => {
        this.previousSources = digests
        this.previousEdges = graph.edges
        this.previousEntries = new Set(files)
      },
    }
  }
}
