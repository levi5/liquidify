import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DependencyTracker } from '#dist/application/services/dependency-tracker.js'

const graph = (value, target = '/data.ts') => ({
  sources: new Map([
    ['/a.tsx', 'import data'],
    ['/b.tsx', 'import a'],
    [target, value],
  ]),
  edges: new Map([
    ['/a.tsx', new Set([target])],
    ['/b.tsx', new Set(['/a.tsx'])],
    [target, new Set()],
  ]),
})

test('dependency explanations retain the original trigger through transitive imports', () => {
  let current = graph('one')
  const tracker = new DependencyTracker({ build: () => current })
  const initial = tracker.plan(['/a.tsx', '/b.tsx'])
  assert.equal(initial.reasons.get('/a.tsx').kind, 'initial')
  initial.commit()
  assert.equal(tracker.plan(['/a.tsx', '/b.tsx']).changed.size, 0)
  current = graph('two')
  const update = tracker.plan(['/a.tsx', '/b.tsx'])
  assert.deepEqual(update.reasons.get('/a.tsx'), { kind: 'dependency-changed', trigger: '/data.ts' })
  assert.deepEqual(update.reasons.get('/b.tsx'), { kind: 'dependency-changed', trigger: '/data.ts' })
})

test('resolution changes explain unchanged source and failed plans do not advance state', () => {
  let current = graph('one')
  const tracker = new DependencyTracker({ build: () => current })
  tracker.plan(['/a.tsx', '/b.tsx']).commit()
  current = graph('one', '/other.ts')
  const update = tracker.plan(['/a.tsx', '/b.tsx'])
  assert.equal(update.reasons.get('/a.tsx').kind, 'imports-changed')
  assert.equal(tracker.plan(['/a.tsx', '/b.tsx']).changed.size, 2)
  update.commit()
  assert.equal(tracker.plan(['/a.tsx', '/b.tsx']).changed.size, 0)
})

test('dependency cycles terminate and removed imports use the previous graph', () => {
  let current = graph('one')
  current.edges.get('/data.ts').add('/a.tsx')
  const tracker = new DependencyTracker({ build: () => current })
  tracker.plan(['/a.tsx', '/b.tsx']).commit()
  current = graph('two')
  current.edges.get('/data.ts').add('/a.tsx')
  assert.equal(tracker.plan(['/a.tsx', '/b.tsx']).changed.size, 2)
  current = {
    sources: new Map([
      ['/a.tsx', 'new source'],
      ['/b.tsx', 'import a'],
    ]),
    edges: new Map([
      ['/a.tsx', new Set()],
      ['/b.tsx', new Set(['/a.tsx'])],
    ]),
  }
  assert.equal(tracker.plan(['/a.tsx', '/b.tsx']).reasons.get('/b.tsx').kind, 'dependency-changed')
})
