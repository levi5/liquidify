import { _try } from 'funcio'
import {
  BUILD_CACHE_VERSION,
  type BuildCacheSnapshot,
  type CachedComponent,
  type CachedSpecifiers,
  type DependencyState,
} from '@core/entities/build-cache'
import type { BuildCacheStore } from '@core/protocols/build-cache'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function readSnapshot(value: unknown, fingerprint: string): BuildCacheSnapshot | undefined {
  if (!isRecord(value)) return undefined
  if (value.version !== BUILD_CACHE_VERSION || value.fingerprint !== fingerprint) return undefined
  if (!Array.isArray(value.entries) || !value.entries.every((entry) => typeof entry === 'string')) return undefined
  if (!isRecord(value.digests) || !Object.values(value.digests).every((digest) => typeof digest === 'string')) return undefined
  if (!isRecord(value.edges) || !Object.values(value.edges).every((edge) => Array.isArray(edge))) return undefined
  if (!isRecord(value.components)) return undefined
  return value as unknown as BuildCacheSnapshot
}

export class BuildCache {
  private active = true
  private loaded = false
  private restored?: BuildCacheSnapshot
  private state?: DependencyState
  private readonly components = new Map<string, CachedComponent>()
  private readonly imports = new Map<string, CachedSpecifiers>()

  constructor(
    private readonly store: BuildCacheStore,
    private readonly fingerprint: string,
  ) {}

  public disable(): void {
    this.active = false
  }

  public dependencyState(): DependencyState | undefined {
    const snapshot = this.snapshot()
    if (snapshot === undefined) return undefined
    return {
      entries: snapshot.entries,
      digests: new Map(Object.entries(snapshot.digests)),
      edges: new Map(Object.entries(snapshot.edges).map(([file, imports]) => [file, new Set(imports)])),
    }
  }

  public component(filePath: string, digest: string): CachedComponent | undefined {
    if (!this.active) return undefined
    const current = this.components.get(filePath)
    if (current?.digest === digest) return current
    const stored = this.snapshot()?.components[filePath]
    if (stored?.digest !== digest) return undefined
    this.components.set(filePath, stored)
    return stored
  }

  public remember(filePath: string, entry: CachedComponent): void {
    this.components.set(filePath, entry)
  }

  public specifiers(filePath: string, digest: string): string[] | undefined {
    if (!this.active) return undefined
    const current = this.imports.get(filePath)
    if (current?.digest === digest) return current.values
    const stored = this.snapshot()?.specifiers?.[filePath]
    if (stored?.digest !== digest || !Array.isArray(stored.values)) return undefined
    this.imports.set(filePath, stored)
    return stored.values
  }

  public rememberSpecifiers(filePath: string, digest: string, values: string[]): void {
    this.imports.set(filePath, { digest, values })
  }

  public forget(active: Set<string>): void {
    for (const filePath of this.components.keys()) if (!active.has(filePath)) this.components.delete(filePath)
  }

  public commit(state: DependencyState): void {
    this.state = state
    for (const filePath of this.imports.keys()) if (!state.digests.has(filePath)) this.imports.delete(filePath)
    this.flush()
  }

  private flush(): void {
    if (!this.active || this.state === undefined) return
    const snapshot: BuildCacheSnapshot = {
      version: BUILD_CACHE_VERSION,
      fingerprint: this.fingerprint,
      entries: this.state.entries,
      digests: Object.fromEntries(this.state.digests),
      edges: Object.fromEntries(Array.from(this.state.edges, ([file, imports]) => [file, [...imports]])),
      components: Object.fromEntries(this.components),
      specifiers: Object.fromEntries(this.imports),
    }
    _try.sync(() => this.store.write(snapshot))
  }

  private snapshot(): BuildCacheSnapshot | undefined {
    if (!this.active) return undefined
    if (this.loaded) return this.restored
    this.loaded = true
    this.restored = _try
      .sync(() => readSnapshot(this.store.read(), this.fingerprint))
      .match({ right: (value) => value, left: () => undefined })
    return this.restored
  }
}
