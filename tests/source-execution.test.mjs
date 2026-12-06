import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { createCliProject } from '#tests/helpers/cli-project.mjs'

const require = createRequire(import.meta.url)
const executable = path.resolve('tools/cli/index.ts')
const configuration = path.resolve('tsconfig.runtime.json')
const runner = require.resolve('tsx/cli')

test('source CLI resolves aliases outside the repository working directory', (context) => {
  const directory = createCliProject(context)
  const result = spawnSync(process.execPath, [runner, '--conditions=liquidify-source', '--tsconfig', configuration, executable, '--json'], {
    cwd: directory,
    encoding: 'utf8',
    timeout: 15000,
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
  assert.equal(JSON.parse(result.stdout).status, 'success')
  assert.match(fs.readFileSync(path.join(directory, 'out/snippets/card.liquid'), 'utf8'), /Card/)
})

test('source Studio CLI serves the logo and compiles in its worker', { timeout: 20000 }, async (context) => {
  const directory = createCliProject(context)
  const child = spawn(
    process.execPath,
    [runner, '--conditions=liquidify-source', '--tsconfig', configuration, executable, 'studio', '--port=0', '--json'],
    {
      cwd: directory,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let stderr = ''
  child.stderr.on('data', (chunk) => {
    stderr += chunk
  })
  context.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return
    const exit = once(child, 'exit')
    child.kill('SIGTERM')
    await exit
  })
  const lines = createInterface({ input: child.stdout })
  let url
  for await (const line of lines) {
    const report = JSON.parse(line)
    if (report.status === 'ready') {
      url = report.url
      break
    }
  }
  assert.ok(url, stderr)
  const home = await fetch(url)
  const token = (await home.text()).match(/name="studio-token" content="([^"]+)"/)[1]
  assert.equal((await fetch(`${url}/logo.png`)).status, 200)
  const response = await fetch(`${url}/api/execute`, {
    method: 'POST',
    headers: { Origin: url, 'X-Liquidify-Token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation: 'compile', source: 'export default () => <p>{product.title}</p>' }),
  })
  assert.equal(response.status, 200, await response.clone().text())
  assert.equal((await response.json()).status, 'success', stderr)
  assert.equal(fs.existsSync(path.join(directory, 'out')), false)
})
