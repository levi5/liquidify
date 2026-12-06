import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const repository = process.cwd()
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'liquidify-installed-example-'))
const project = path.join(root, 'store')
const tarball = path.join(root, 'liquidify.tgz')

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: 180000, maxBuffer: 10 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')}\n${result.stdout}\n${result.stderr}\n${result.error ?? ''}`)
  return result.stdout
}

try {
  run('pnpm', ['pack', '--out', tarball], repository)
  run(process.execPath, [path.join(repository, 'dist/cli/index.js'), 'init', project, '--quiet'], repository)
  const filename = path.join(project, 'package.json')
  const metadata = JSON.parse(await fs.readFile(filename, 'utf8'))
  metadata.dependencies.liquidify = `file:${tarball}`
  await fs.writeFile(filename, `${JSON.stringify(metadata, null, 2)}\n`)
  run('pnpm', ['install', '--ignore-workspace', '--ignore-scripts'], project)
  for (const executable of ['liquidify', 'liquidx', 'liquidify-watch', 'liquidx-watch']) {
    const report = JSON.parse(run('pnpm', ['exec', executable, '--version', '--json'], project))
    assert.equal(report.version, JSON.parse(await fs.readFile(path.join(repository, 'package.json'), 'utf8')).version)
  }
  const initialized = path.join(root, 'packed-init')
  run('pnpm', ['exec', 'liquidify', 'init', initialized, '--quiet'], project)
  const initializedMetadata = JSON.parse(await fs.readFile(path.join(initialized, 'package.json'), 'utf8'))
  assert.equal(initializedMetadata.name, 'packed-init')
  assert.ok(!initializedMetadata.dependencies.liquidify.startsWith('file:'))
  const build = JSON.parse(run('pnpm', ['exec', 'liquidify', 'build', '--force', '--json'], project))
  assert.equal(build.status, 'success')
  assert.ok(build.inspection.phases.some(({ phase }) => phase === 'compile'))
  assert.ok(build.inspection.rebuilds.length > 0)
  run('pnpm', ['run', 'typecheck'], project)
  run('pnpm', ['exec', 'liquidify', 'check', '--quiet'], project)
  run(process.execPath, ['-e', `
    const assert = require('node:assert/strict')
    const { startStudio } = require('./node_modules/liquidify/dist/presentation/studio/server.js')
    ;(async () => {
      const studio = await startStudio({ cwd: process.cwd(), port: 0 })
      try {
        const home = await fetch(studio.url)
        assert.equal(home.status, 200)
        const token = (await home.text()).match(/name="studio-token" content="([^"]+)"/)[1]
        assert.equal((await fetch(studio.url + '/studio.js')).status, 200)
        assert.equal((await fetch(studio.url + '/studio.css')).status, 200)
        assert.equal((await fetch(studio.url + '/logo.png')).status, 200)
        const response = await fetch(studio.url + '/api/execute', {
          method: 'POST',
          headers: { Origin: studio.url, 'X-Liquidify-Token': token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ operation: 'compile', source: 'export default () => <p>{product.title}</p>' }),
        })
        assert.equal(response.status, 200)
        assert.equal((await response.json()).status, 'success')
        const health = await fetch(studio.url + '/api/execute', {
          method: 'POST',
          headers: { Origin: studio.url, 'X-Liquidify-Token': token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ operation: 'doctor' }),
        })
        assert.equal((await health.json()).status, 'success')
      } finally { await studio.close() }
    })().catch((error) => { console.error(error); process.exitCode = 1 })
  `], project)
  console.log('PASS: independently installed example theme builds, typechecks, validates and runs Studio against the packed library.')
} finally {
  await fs.rm(root, { recursive: true, force: true })
}
