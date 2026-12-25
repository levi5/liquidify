export const BUILD_CACHE_VERSION = 1

export interface CachedComponent {
  digest: string
  name?: string
  config?: unknown
}

export interface CachedSpecifiers {
  digest: string
  values: string[]
}

export interface BuildCacheSnapshot {
  version: number
  fingerprint: string
  entries: string[]
  digests: Record<string, string>
  edges: Record<string, string[]>
  components: Record<string, CachedComponent>
  specifiers: Record<string, CachedSpecifiers>
}

export interface DependencyState {
  entries: string[]
  digests: Map<string, string>
  edges: Map<string, Set<string>>
}
