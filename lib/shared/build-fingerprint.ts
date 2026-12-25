import { statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { _try } from 'funcio'
import type { LiquidifyConfig } from '@core/entities/config'

function libraryVersion(): string {
  return _try
    .sync(() => createRequire(__filename)('../../package.json') as { version?: string })
    .match({ right: (value) => value.version ?? 'unknown', left: () => 'unknown' })
}

function libraryStamp(): number {
  return _try.sync(() => statSync(__filename).mtimeMs).match({ right: (value) => value, left: () => 0 })
}

export function buildFingerprint(options: LiquidifyConfig): string {
  return JSON.stringify({
    library: libraryVersion(),
    stamp: libraryStamp(),
    componentsDir: options.componentsDir,
    output: options.output,
    react: options.react ?? {},
    mode: options.mode ?? 'production',
    sourcemap: options.sourcemap === true,
    force: options.force === true,
    limits: options.limits ?? {},
  })
}
