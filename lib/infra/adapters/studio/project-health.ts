import fs from 'node:fs'
import path from 'node:path'
import { globSync } from 'glob'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioHealthResult } from '@core/entities/studio'
import { NodeFileSystem } from '@adapters/fs/node-file-system'

export async function studioProjectHealth(configuration: LiquidifyConfig): Promise<StudioHealthResult> {
  const root = configuration.cwd ?? process.cwd()
  const directory = (filename: string) => fs.existsSync(filename) && fs.statSync(filename).isDirectory()
  let safe = true
  try {
    new NodeFileSystem().assertSafePath(configuration.output, root)
  } catch {
    safe = false
  }
  const files = directory(configuration.componentsDir)
    ? globSync('**/*.{tsx,jsx}', { cwd: configuration.componentsDir, ignore: ['**/node_modules/**', '**/.git/**'], nodir: true })
    : []
  return {
    diagnostics: [],
    checks: [
      { name: 'Node.js >= 22', success: Number(process.versions.node.split('.')[0]) >= 22, detail: process.version },
      {
        name: 'Components directory',
        success: directory(configuration.componentsDir),
        detail: path.relative(root, configuration.componentsDir) || '.',
      },
      { name: 'Source components', success: files.length > 0, detail: `${files.length} TSX / JSX files discovered` },
      {
        name: 'Output boundary',
        success: safe,
        detail: safe ? 'Output stays inside the selected project' : 'Output escapes the project boundary',
      },
      { name: 'Strict CSP', success: configuration.react?.strictCsp !== false, detail: 'Enforced for Studio operations' },
      { name: 'Plugins disabled', success: !configuration.plugins?.length, detail: 'No project plugin code is loaded' },
    ],
  }
}
