import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { makeLiquidifyBuilder, SilentLogger } from '#dist/index.js'
import { createCliProject } from '#tests/helpers/cli-project.mjs'

test('public builds explain initial, unchanged, changed and missing-output entries', async (context) => {
  const directory = createCliProject(context)
  const filename = path.join(directory, 'components/Card.tsx')
  const builder = makeLiquidifyBuilder({ cwd: directory, componentsDir: 'components', output: 'out' }, { logger: new SilentLogger() })
  context.after(() => builder.dispose())
  const initial = await builder.build()
  assert.deepEqual(initial.inspection.rebuilds, [{ filePath: filename, kind: 'initial' }])
  assert.deepEqual(
    initial.inspection.phases.map(({ phase }) => phase),
    ['plugins:start', 'discovery', 'dependencies', 'registry', 'prepare', 'runtime', 'compile', 'publish'],
  )
  assert.ok(initial.inspection.phases.every(({ durationMs }) => durationMs >= 0))
  const unchanged = await builder.build()
  assert.deepEqual(unchanged.inspection.rebuilds, [])
  assert.deepEqual(unchanged.rebuilt, [])
  fs.unlinkSync(path.join(directory, 'out/snippets/card.liquid'))
  const repaired = await builder.build()
  assert.deepEqual(repaired.inspection.rebuilds, [{ filePath: filename, kind: 'missing-output' }])
  fs.appendFileSync(filename, '\nexport const changed = true')
  const changed = await builder.build()
  assert.deepEqual(changed.inspection.rebuilds, [{ filePath: filename, kind: 'source-changed' }])
  assert.equal(initial.inspection.rebuilds[0].kind, 'initial')
})

test('adding an island explains registry invalidation separately from its initial compilation', async (context) => {
  const directory = createCliProject(context)
  const builder = makeLiquidifyBuilder({ cwd: directory, componentsDir: 'components', output: 'out' }, { logger: new SilentLogger() })
  context.after(() => builder.dispose())
  await builder.build()
  fs.writeFileSync(
    path.join(directory, 'components/Counter.tsx'),
    '"use react"; export default function Counter() { return <button>+</button> }',
  )
  const result = await builder.build()
  assert.equal(result.inspection.rebuilds.find(({ filePath }) => filePath.endsWith('Card.tsx')).kind, 'registry-changed')
  assert.equal(result.inspection.rebuilds.find(({ filePath }) => filePath.endsWith('Counter.tsx')).kind, 'initial')
})
