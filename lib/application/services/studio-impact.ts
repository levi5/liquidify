import type { StudioSourceFile } from '@core/entities/studio-inspection'

export function studioImpact(nodes: StudioSourceFile[], filename: string): { importers: string[]; affected: string[] } {
  const reverse = new Map<string, Set<string>>()
  for (const node of nodes)
    for (const dependency of node.dependencies) {
      if (!reverse.has(dependency)) reverse.set(dependency, new Set())
      reverse.get(dependency)!.add(node.filename)
    }
  const visited = new Set([filename])
  const queue = [...(reverse.get(filename) ?? [])]
  for (let index = 0; index < queue.length; index++) {
    const next = queue[index]
    if (visited.has(next)) continue
    visited.add(next)
    queue.push(...(reverse.get(next) ?? []))
  }
  visited.delete(filename)
  return { importers: [...(reverse.get(filename) ?? [])].filter((name) => name !== filename).sort(), affected: [...visited].sort() }
}
