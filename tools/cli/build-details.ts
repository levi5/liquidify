import { _match } from 'funcio'
import type { ProjectBuildResult } from '#dist/core/entities/build-result.js'
import type { RebuildReasonKind } from '#dist/core/entities/build-inspection.js'

const REASONS: Record<RebuildReasonKind, string> = {
  initial: 'Initial build',
  'source-changed': 'Source changed',
  'dependency-changed': 'Dependency changed',
  'imports-changed': 'Import resolution changed',
  'registry-changed': 'Island registry changed',
  'missing-output': 'Missing generated output',
}

export function buildDetails(result: ProjectBuildResult, options: { profile?: boolean; explain?: boolean }): string[] {
  return [
    ...(_match(options.profile === true)
      .with(true, () => [
        `Total: ${result.durationMs.toFixed(1)} ms`,
        ...(result.inspection?.phases ?? []).map(({ phase, durationMs }) => `  ${phase}: ${durationMs.toFixed(1)} ms`),
      ])
      .with(false, () => [])
      .exec() as string[]),
    ...(_match(options.explain === true)
      .with(true, () =>
        (result.inspection?.rebuilds ?? []).map(
          ({ filePath, kind, trigger }) => `${filePath}: ${REASONS[kind]}${trigger ? ` (${trigger})` : ''}`,
        ),
      )
      .with(false, () => [])
      .exec() as string[]),
  ]
}
