import path from 'node:path'
import fs from 'node:fs/promises'
import { build } from 'esbuild'

const root = path.resolve(import.meta.dirname, '..')
const destination = path.join(root, 'dist/presentation/studio/public')
await fs.mkdir(destination, { recursive: true })
await fs.copyFile(path.join(root, 'web/public/assets/logo-mark.png'), path.join(destination, 'logo.png'))
await Promise.all(['index.html', 'studio.css'].map((filename) =>
  fs.copyFile(path.join(root, 'tools/studio', filename), path.join(destination, filename)),
))
await build({
  absWorkingDir: root,
  entryPoints: ['lib/presentation/studio/client/index.ts'],
  outfile: path.join(destination, 'studio.js'),
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'es2020',
  legalComments: 'none',
  tsconfig: 'tsconfig.lib.json',
})
await build({
  absWorkingDir: root,
  entryPoints: ['lib/presentation/studio/client/debug-worker.ts'],
  outfile: path.join(destination, 'debug-worker.js'),
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'es2020',
  legalComments: 'none',
  tsconfig: 'tsconfig.lib.json',
})
