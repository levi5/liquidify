import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createCliProject, runCli } from '#tests/helpers/cli-project.mjs'

test('CLI explain and phase profiling consume the public build inspection', (context) => {
  const directory = createCliProject(context)
  const result = runCli(directory, ['--explain', '--profile', '--no-banner'])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Card.tsx: Initial build/)
  assert.match(result.stdout, /discovery: [\d.]+ ms/)
  assert.match(result.stdout, /compile: [\d.]+ ms/)
  assert.match(result.stdout, /publish: [\d.]+ ms/)
  const quiet = runCli(directory, ['--explain', '--profile', '--quiet'])
  assert.equal(quiet.status, 0, quiet.stderr)
  assert.equal(quiet.stdout, '')
})

test('JSON previews expose inspection without writing output', (context) => {
  const directory = createCliProject(context)
  const result = runCli(directory, ['check', '--explain', '--profile', '--json', '--no-plugins'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const report = JSON.parse(result.stdout)
  assert.equal(report.inspection.rebuilds[0].kind, 'initial')
  assert.ok(report.inspection.phases.some(({ phase }) => phase === 'publish'))
  assert.equal(fs.existsSync(path.join(directory, 'out')), false)
})

test('configuration errors expose stable identities in JSON and human reports', (context) => {
  const directory = createCliProject(context)
  fs.writeFileSync(path.join(directory, 'liquidify.config.json'), '{broken')
  const json = runCli(directory, ['--json'])
  assert.notEqual(json.status, 0)
  const diagnostic = JSON.parse(json.stdout).diagnostics[0]
  assert.equal(diagnostic.code, 'LQ_INVALID_CONFIG')
  assert.equal(diagnostic.phase, 'configuration')
  assert.ok(diagnostic.hint)
  const text = runCli(directory, ['--no-banner'])
  assert.match(text.stderr, /\[LQ_INVALID_CONFIG\]/)
  assert.match(text.stderr, /Phase: configuration/)
})

test('explain rejects commands that cannot compile', (context) => {
  const directory = createCliProject(context)
  for (const args of [
    ['doctor', '--explain'],
    ['init', '--explain'],
  ]) {
    const result = runCli(directory, [...args, '--json'])
    assert.notEqual(result.status, 0)
    assert.equal(JSON.parse(result.stdout).status, 'error')
  }
})
