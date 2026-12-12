import { _match } from 'funcio'
import type { RebuildExplanation, RebuildReason } from '@core/entities/build-inspection'

export function explainRebuilds(
  files: string[],
  changed: Set<string>,
  planned: Set<string>,
  reasons: Map<string, RebuildReason> | undefined,
  registryChanged: boolean,
): RebuildExplanation[] {
  return files
    .filter((file) => changed.has(file))
    .map((filePath) => ({
      filePath,
      ...(_match(true)
        .with(planned.has(filePath), () => reasons?.get(filePath) ?? { kind: 'source-changed' as const })
        .with(registryChanged, () => ({ kind: 'registry-changed' as const }))
        .with(true, () => ({ kind: 'missing-output' as const }))
        .exec() as RebuildReason),
    }))
}
