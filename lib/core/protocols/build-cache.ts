import type { BuildCacheSnapshot } from '@core/entities/build-cache'

export interface BuildCacheStore {
  read(): unknown
  write(snapshot: BuildCacheSnapshot): void
}
