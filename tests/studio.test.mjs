import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { request } from 'node:http'
import { startStudio } from '#dist/presentation/studio/server.js'
import { createStudioSession } from '#dist/presentation/studio/session.js'
import { validateStudioRequest, STUDIO_BODY_LIMIT } from '#dist/presentation/studio/request-body.js'
import { validateStandaloneSource } from '#dist/infra/adapters/studio/standalone-source.js'
import { StudioWorkerRunner } from '#dist/infra/adapters/studio/worker-runner.js'
import { parseCliArgs } from '#dist/cli/args.js'

const cwd = path.resolve('resources/templates/theme')
const source = '"use snippets"; export default function Badge() { return <p>{product.title}</p> }'

describe('Studio contracts', () => {
  it('accepts only supported operation fields and values', () => {
    for (const value of [
      null,
      [],
      {},
      { operation: 'build' },
      { operation: 'compile', source: '' },
      { operation: 'check', source },
      { operation: 'preview', force: 'yes' },
      { operation: 'doctor', force: true },
      { operation: 'compile', source, force: true },
      { operation: 'check', cwd: '/' },
    ]) {
      assert.throws(() => validateStudioRequest(value))
    }
    for (const value of [{ operation: 'compile', source }, { operation: 'check' }, { operation: 'preview', force: true }]) {
      assert.deepEqual(validateStudioRequest(value), value)
    }
  })

  it('rejects imports, custom components and executable directives', () => {
    validateStandaloneSource(source)
    for (const input of [
      'import x from "./x";',
      'export * from "./x";',
      'export { x } from "./x";',
      'const x = require("./x");',
      'const x = import("./x");',
      '"use client"; export default () => <div />',
      'export default () => <Card />',
      'export default () => <UI.Card />',
    ]) {
      assert.throws(() => validateStandaloneSource(input), /Liquid-only/)
    }
  })

  it('parses Studio ports and rejects write-oriented flags', () => {
    assert.equal(parseCliArgs(['studio']).command, 'studio')
    assert.equal(parseCliArgs(['studio', '--port', '0']).port, 0)
    assert.equal(parseCliArgs(['studio', '--port=4180']).port, 4180)
    for (const args of [
      ['studio', '--port=-1'],
      ['studio', '--port=65536'],
      ['studio', '--port=x'],
      ['studio', '--force'],
      ['studio', '--watch'],
      ['build', '--port=4180'],
    ]) {
      assert.throws(() => parseCliArgs(args))
    }
  })

  it('disables plugins and enforces strict CSP in the example session', () => {
    const { configuration, session } = createStudioSession(cwd)
    assert.deepEqual(configuration.plugins, [])
    assert.deepEqual(configuration.react, { strictCsp: true })
    assert.equal(session.project, 'theme')
    assert.equal(session.operations.length, 5)
  })
})

describe('Studio HTTP boundary', () => {
  it('requires same-origin authenticated API requests and serves only known assets', async () => {
    const studio = await startStudio({ cwd, port: 0 })
    try {
      const home = await fetch(studio.url)
      assert.equal(home.status, 200)
      assert.match(home.headers.get('content-security-policy'), /default-src 'none'/)
      assert.equal(home.headers.get('cache-control'), 'no-store')
      const logo = await fetch(`${studio.url}/logo.png`)
      assert.equal(logo.status, 200)
      assert.equal(logo.headers.get('content-type'), 'image/png')
      assert.deepEqual(Buffer.from(await logo.arrayBuffer()), await readFile('web/public/assets/logo-mark.png'))
      const token = (await home.text()).match(/name="studio-token" content="([^"]+)"/)[1]
      const headers = { 'X-Liquidify-Token': token, Origin: studio.url, 'Content-Type': 'application/json' }
      assert.equal((await fetch(`${studio.url}/api/session`)).status, 403)
      assert.equal((await fetch(`${studio.url}/api/session`, { headers })).status, 200)
      const invalidHost = await new Promise((resolve, reject) => {
        const req = request(studio.url, { headers: { Host: 'evil.example' } }, (response) => {
          response.resume()
          response.once('end', () => resolve(response.statusCode))
        })
        req.once('error', reject)
        req.end()
      })
      assert.equal(invalidHost, 403)
      assert.equal((await fetch(`${studio.url}/studio.js`, { headers: { Origin: 'https://evil.example' } })).status, 403)
      assert.equal((await fetch(`${studio.url}/package.json`)).status, 404)
      const post = (body, overrides = {}) =>
        fetch(`${studio.url}/api/execute`, {
          method: 'POST',
          headers: { ...headers, ...overrides },
          body,
        })
      assert.equal((await post('{}', { Origin: '' })).status, 403)
      assert.equal((await post('{}', { 'X-Liquidify-Token': 'wrong' })).status, 403)
      assert.equal((await post('{}', { 'Content-Type': 'text/plain' })).status, 415)
      assert.equal((await post('{')).status, 400)
      assert.equal((await post(JSON.stringify({ operation: 'build' }))).status, 400)
      assert.equal((await post(JSON.stringify({ operation: 'inspect', filename: '/etc/passwd' }))).status, 400)
      assert.equal((await post(JSON.stringify({ operation: 'inspect', force: true }))).status, 400)
      assert.equal((await post('x'.repeat(STUDIO_BODY_LIMIT + 1))).status, 413)
      const result = await post(JSON.stringify({ operation: 'compile', source }))
      assert.equal(result.status, 200)
      const value = await result.json()
      assert.equal(value.status, 'success')
      assert.match(value.data.liquid, /product.title/)
      const rejected = await post(JSON.stringify({ operation: 'compile', source: 'import x from "./x"' }))
      assert.equal((await rejected.json()).status, 'error')
      const health = await post(JSON.stringify({ operation: 'doctor' }))
      assert.equal(health.status, 200)
      const healthReport = await health.json()
      assert.equal(healthReport.status, 'success')
      assert.ok(healthReport.data.checks.every((check) => check.success))
      const inspection = await post(JSON.stringify({ operation: 'inspect' }))
      assert.equal(inspection.status, 200)
      const report = await inspection.json()
      assert.equal(report.status, 'success')
      assert.ok(report.data.nodes.some((node) => node.filename === 'src/app/components/Card/index.tsx'))
      const card = report.data.project.outputs.find((file) => file.filename === 'snippets/card.liquid')
      assert.deepEqual(card.sources, ['src/app/components/Card/index.tsx'])
    } finally {
      await studio.close()
      await studio.close()
    }
  })
})

describe('Studio workers', () => {
  it('enforces deadlines and remains reusable after cancellation', async () => {
    const { configuration } = createStudioSession(cwd)
    const timed = new StudioWorkerRunner(configuration, 1)
    await assert.rejects(timed.execute({ operation: 'compile', source }), /limit/)
    await timed.close()
    const runner = new StudioWorkerRunner(configuration)
    try {
      const pending = runner.execute({ operation: 'compile', source })
      const cancelled = assert.rejects(pending, /cancelled/)
      await assert.rejects(runner.execute({ operation: 'compile', source }), /busy/)
      await runner.cancelCurrent()
      await cancelled
      assert.equal((await runner.execute({ operation: 'compile', source })).status, 'success')
    } finally {
      await runner.close()
    }
    await assert.rejects(runner.execute({ operation: 'compile', source }), /closed/)
  })
})
