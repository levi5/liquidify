import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const test = path.join(here, '..', 'tests/example-output-snapshot.test.mjs')
const result = spawnSync(process.execPath, ['--test', test], {
  stdio: 'inherit',
  env: { ...process.env, UPDATE_EXAMPLE_SNAPSHOT: '1' },
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
