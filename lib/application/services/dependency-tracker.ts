import type { ImportGraphBuilder } from '@application/services/import-graph-builder'
import { sha256Hex } from '@shared/liquid-helpers'
import type { BuildPlan } from '@core/entities/build-plan'
import { changedDependencies } from '@application/services/dependency-changes'
import type { BuildCache } from '@application/services/build-cache'
export type { BuildPlan } from '@core/entities/build-plan'

export { ImportGraphBuilder } from '@application/services/import-graph-builder'
export type { ImportGraph } from '@application/services/import-graph-builder'

export class DependencyTracker {
  private previousSources = new Map<string, string>()
  private previousEdges = new Map<string, Set<string>>()
  private previousEntries = new Set<string>()
  private restored = false
  readonly watchedFiles = new Set<string>()

  constructor(
    private readonly graphBuilder: ImportGraphBuilder,
    private readonly cache?: BuildCache,
  ) {}

  plan(files: string[]): BuildPlan {
    this.restore()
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
        this.cache?.commit({ entries: files, digests, edges: graph.edges })
      },
    }
  }

  private restore(): void {
    if (this.restored) return
    this.restored = true
    const state = this.cache?.dependencyState()
    if (state === undefined) return
    this.previousSources = state.digests
    this.previousEdges = state.edges
    this.previousEntries = new Set(state.entries)
  }
}
