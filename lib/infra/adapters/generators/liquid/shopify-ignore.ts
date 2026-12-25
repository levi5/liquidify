import { join } from 'node:path'
import type { IFileSystem } from '@core/protocols/file-system'

export const IGNORE_FILE = '.shopifyignore'
export const IGNORE_HEADER = '# Written by Liquidify: internal files the Shopify CLI must not upload.'
export const INTERNAL_IGNORE_PATTERNS = ['.liquidify-manifest.json', '.liquidify-*.tmp', '**/.liquidify-*.tmp']

function patterns(source: string): Set<string> {
  return new Set(
    source
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#')),
  )
}

function missing(source: string): string[] {
  const present = patterns(source)
  return INTERNAL_IGNORE_PATTERNS.filter((pattern) => !present.has(pattern))
}

function appended(source: string, absent: string[]): string {
  const body = source.endsWith('\n') || source.length === 0 ? source : `${source}\n`
  const separator = body.length === 0 || body.endsWith('\n\n') ? '' : '\n'
  return `${body}${separator}${IGNORE_HEADER}\n${absent.join('\n')}\n`
}

export async function ensureShopifyIgnore(fileSystem: IFileSystem, outputDir: string): Promise<string[]> {
  const file = join(outputDir, IGNORE_FILE)
  fileSystem.assertSafePath?.(file, outputDir)
  const current = (await fileSystem.exists(file)) ? await fileSystem.readFile(file) : ''
  const absent = missing(current)
  if (absent.length === 0) return []
  await fileSystem.writeFile(file, appended(current, absent))
  return absent
}
