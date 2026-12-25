import fs from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { _try } from 'funcio'
import type { BuildCacheSnapshot } from '@core/entities/build-cache'
import type { BuildCacheStore } from '@core/protocols/build-cache'
import { sha256Hex } from '@shared/liquid-helpers'
import { writeAtomicFileSync } from '@adapters/fs/atomic-write'

const CACHE_FILE_LIMIT = 32

export class FileBuildCacheStore implements BuildCacheStore {
  private readonly file: string

  constructor(directory: string, key: string) {
    this.file = path.join(directory, `${sha256Hex(key).slice(0, 32)}.json`)
  }

  public read(): unknown {
    if (!fs.existsSync(this.file)) return undefined
    return _try.sync(() => JSON.parse(fs.readFileSync(this.file, 'utf8'))).match({ right: (value) => value, left: () => undefined })
  }

  public write(snapshot: BuildCacheSnapshot): void {
    const directory = path.dirname(this.file)
    fs.mkdirSync(directory, { recursive: true })
    writeAtomicFileSync(this.file, JSON.stringify(snapshot), () => undefined)
    _try.sync(() => this.evictOldest(directory))
  }

  private evictOldest(directory: string): void {
    const files = fs
      .readdirSync(directory)
      .filter((name) => name.endsWith('.json'))
      .map((name) => path.join(directory, name))
    if (files.length <= CACHE_FILE_LIMIT) return
    files
      .map((file) => ({ file, stamp: fs.statSync(file).mtimeMs }))
      .sort((first, second) => first.stamp - second.stamp)
      .slice(0, files.length - CACHE_FILE_LIMIT)
      .forEach(({ file }) => {
        fs.rmSync(file, { force: true })
      })
  }
}

export function buildCacheDirectory(projectRoot: string): string {
  const modules = path.join(projectRoot, 'node_modules')
  return fs.existsSync(modules) ? path.join(modules, '.cache', 'liquidify') : path.join(tmpdir(), 'liquidify-cache')
}
