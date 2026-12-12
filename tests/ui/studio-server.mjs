import path from 'node:path'
import fs from 'node:fs/promises'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { startStudio } from '#dist/presentation/studio/server.js'

const repository = process.cwd()
const template = path.resolve('resources/templates/theme')
const fixtureId = process.env.STUDIO_UI_FIXTURE_ID
if (fixtureId && !/^[a-f0-9-]{36}$/.test(fixtureId)) throw new Error('Invalid Studio UI fixture identifier.')
const root = fixtureId
  ? path.join(os.tmpdir(), `liquidify-studio-ui-${fixtureId}`)
  : await fs.mkdtemp(path.join(os.tmpdir(), 'liquidify-studio-ui-'))
if (fixtureId) await fs.mkdir(root)
const theme = path.join(root, 'theme')

try {
  const files = spawnSync('git', ['ls-files', '-z', '--', 'resources/templates/theme'], { cwd: repository, encoding: 'utf8' })
  if (files.status !== 0 || !files.stdout) throw new Error(files.stderr || 'Cannot discover the shipped theme fixture.')
  for (const file of files.stdout.split('\0').filter(Boolean)) {
    const source = path.resolve(file)
    const destination = path.join(theme, path.relative(template, source))
    await fs.mkdir(path.dirname(destination), { recursive: true })
    await fs.copyFile(source, destination)
  }
  await fs.symlink(path.resolve('node_modules'), path.join(root, 'node_modules'), 'junction')
  const studio = await startStudio({ cwd: theme, port: Number(process.env.STUDIO_UI_PORT ?? 4180) })
  console.log(`Example store Studio: ${studio.url}`)
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      void studio.close()
    })
  await studio.closed
} finally {
  await fs.rm(root, { recursive: true, force: true })
}
