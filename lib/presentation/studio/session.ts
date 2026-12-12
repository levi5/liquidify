import path from 'node:path'
import { createHash } from 'node:crypto'
import { loadConfig } from '@adapters/config/config-loader'
import { NodeFileSystem } from '@adapters/fs/node-file-system'
import type { StudioSession } from '@core/entities/studio'

export function createStudioSession(cwd: string, configPath?: string) {
  const configuration = loadConfig(cwd, configPath, { plugins: false })
  const root = configuration.cwd ?? path.resolve(cwd)
  const reader = new NodeFileSystem()
  for (const target of [configuration.componentsDir, configuration.output]) reader.assertSafePath(target, root)
  const session: StudioSession = {
    workspaceId: createHash('sha256').update(`${root}\0${configuration.componentsDir}`).digest('hex').slice(0, 24),
    project: path.basename(root),
    components: path.relative(root, configuration.componentsDir) || '.',
    output: path.relative(root, configuration.output) || '.',
    operations: [
      {
        id: 'inspect',
        title: 'Theme inspector',
        description: 'Explore real sources, generated files and dependency impact. Replacements are simulated, never applied.',
      },
      {
        id: 'compile',
        title: 'Compile TSX',
        description: 'Compile standalone TSX or inspect a project file with its imports. No files are written.',
      },
      { id: 'check', title: 'Check project', description: 'Compile and validate the selected project without writing files.' },
      { id: 'preview', title: 'Preview changes', description: 'Inspect planned file creation, updates and removal before a build.' },
      {
        id: 'doctor',
        title: 'Project health',
        description: 'Check local configuration, source discovery and output safety. No Shopify requests or plugins.',
      },
    ],
  }
  return { configuration: { ...configuration, plugins: [], react: { strictCsp: true } }, session }
}
