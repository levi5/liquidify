import path from 'node:path'
import fs from 'node:fs'
import { readFile } from 'node:fs/promises'

export async function loadStudioAssets(token: string): Promise<Map<string, { type: string; content: string | Buffer }>> {
  const local = path.join(__dirname, 'public')
  const root = fs.existsSync(local) ? local : path.resolve(__dirname, '../../../dist/presentation/studio/public')
  const definitions = [
    ['/', 'index.html', 'text/html; charset=utf-8'],
    ['/studio.css', 'studio.css', 'text/css; charset=utf-8'],
    ['/studio.js', 'studio.js', 'text/javascript; charset=utf-8'],
    ['/debug-worker.js', 'debug-worker.js', 'text/javascript; charset=utf-8'],
    ['/logo.png', 'logo.png', 'image/png'],
  ]
  const assets = await Promise.all(
    definitions.map(async ([route, filename, type]) => {
      const source = await readFile(path.join(root, filename))
      return [
        route,
        { type, content: filename.endsWith('.png') ? source : source.toString('utf8').replace('__STUDIO_TOKEN__', token) },
      ] as const
    }),
  )
  return new Map(assets)
}
