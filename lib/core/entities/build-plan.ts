import type { RebuildReason } from '@core/entities/build-inspection'

export interface BuildPlan {
  changed: Set<string>
  dependencies: Set<string>
  reasons?: Map<string, RebuildReason>
  commit(): void
}
