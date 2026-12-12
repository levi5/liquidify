import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BuildObservation } from '#dist/application/services/build-observation.js'
import { LiquidifyError } from '#dist/core/errors/liquidify-error.js'

test('phase observation measures synchronous and asynchronous operations without changing results', async () => {
  const observation = new BuildObservation()
  assert.equal(await observation.measure('discovery', () => 42), 42)
  assert.equal(await observation.measure('compile', async () => 'compiled'), 'compiled')
  const snapshot = observation.snapshot()
  assert.deepEqual(
    snapshot.phases.map(({ phase }) => phase),
    ['discovery', 'compile'],
  )
  assert.ok(snapshot.phases.every(({ durationMs }) => Number.isFinite(durationMs) && durationMs >= 0))
})

test('phase failures preserve typed errors and annotate unexpected failures', async () => {
  const observation = new BuildObservation()
  const known = new LiquidifyError('syntax', '/a.tsx', undefined, { code: 'LQ_SYNTAX_ERROR', phase: 'parse' })
  await assert.rejects(
    observation.measure('registry', () => {
      throw known
    }),
    (error) => error === known && error.phase === 'parse',
  )
  await assert.rejects(
    observation.measure('publish', async () => {
      throw new Error('disk failure')
    }),
    (error) => {
      assert.equal(error.phase, 'publish')
      assert.equal(error.code, 'LQ_BUILD_FAILED')
      assert.equal(error.cause.message, 'disk failure')
      return true
    },
  )
  assert.equal(observation.snapshot().phases.length, 2)
})

test('inspection snapshots do not expose mutable build state or survive reset', () => {
  const observation = new BuildObservation()
  const reasons = [{ filePath: '/a.tsx', kind: 'initial' }]
  observation.explain(reasons)
  reasons[0].kind = 'source-changed'
  const snapshot = observation.snapshot()
  snapshot.rebuilds[0].kind = 'missing-output'
  assert.equal(observation.snapshot().rebuilds[0].kind, 'initial')
  observation.reset()
  assert.deepEqual(observation.snapshot(), { phases: [], rebuilds: [] })
})
