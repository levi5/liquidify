import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeLiquidifyBuilder } from '#dist/index.js'
import { NodeFileSystem } from '#dist/infra/adapters/fs/node-file-system.js'
import { SilentLogger } from '#dist/shared/logger.js'

function setup(t, overrides = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'liquidify-cache-'))
  const componentsDir = path.join(root, 'src/components')
  const output = path.join(root, 'out')
  fs.mkdirSync(componentsDir, { recursive: true })
  fs.mkdirSync(path.join(root, 'node_modules'), { recursive: true })
  const builders = []
  t.after(() => {
    for (const builder of builders) builder.disposeSync()
    fs.rmSync(root, { recursive: true, force: true })
  })
  const write = (file, text) => {
    const destination = path.join(root, file)
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    fs.writeFileSync(destination, text)
  }
  const build = async (dependencies = {}, options = {}) => {
    const builder = makeLiquidifyBuilder(
      { componentsDir, output, cwd: root, ...overrides, ...options },
      { logger: new SilentLogger(), ...dependencies },
    )
    builders.push(builder)
    return builder.build()
  }
  const cacheFiles = () => {
    const directory = path.join(root, 'node_modules/.cache/liquidify')
    return fs.existsSync(directory) ? fs.readdirSync(directory) : []
  }
  write('src/data.ts', 'export const title = "One"')
  write('src/components/A.tsx', '"use snippets"; import {title} from "../data"; export default function A(){return <p>{title}</p>}')
  write('src/components/B.tsx', '"use snippets"; export default function B(){return <p>B</p>}')
  return { root, output, write, build, cacheFiles }
}

test('a later process reuses the cache and rebuilds nothing', async (t) => {
  const { build, output, cacheFiles } = setup(t)
  const first = await build()
  assert.equal(first.rebuilt.length, 2)
  assert.equal(cacheFiles().length, 1)
  const before = fs.readFileSync(path.join(output, 'snippets/a.liquid'), 'utf8')
  const second = await build()
  assert.deepEqual(second.rebuilt, [])
  assert.equal(fs.readFileSync(path.join(output, 'snippets/a.liquid'), 'utf8'), before)
})

test('a changed source and its dependents rebuild in a later process', async (t) => {
  const { build, write, output } = setup(t)
  await build()
  write('src/data.ts', 'export const title = "Two"')
  const result = await build()
  assert.deepEqual(
    result.rebuilt.map((file) => path.basename(file)),
    ['A.tsx'],
  )
  assert.match(fs.readFileSync(path.join(output, 'snippets/a.liquid'), 'utf8'), /Two/)
})

test('a deleted output is regenerated even when the cache reports no change', async (t) => {
  const { build, output } = setup(t)
  await build()
  fs.unlinkSync(path.join(output, 'snippets/b.liquid'))
  const result = await build()
  assert.deepEqual(
    result.rebuilt.map((file) => path.basename(file)),
    ['B.tsx'],
  )
  assert.equal(fs.existsSync(path.join(output, 'snippets/b.liquid')), true)
})

test('a corrupt cache file is ignored instead of failing the build', async (t) => {
  const { build, root, cacheFiles } = setup(t)
  await build()
  const [name] = cacheFiles()
  const file = path.join(root, 'node_modules/.cache/liquidify', name)
  fs.writeFileSync(file, '{"version":1,"fingerprint":')
  const result = await build()
  assert.equal(result.rebuilt.length, 2)
  assert.equal(result.diagnostics.filter(({ severity }) => severity === 'error').length, 0)
})

test('a cache snapshot from other options is not reused', async (t) => {
  const { build } = setup(t)
  await build()
  const result = await build({}, { react: { strictCsp: true, islandCss: 'asset' } })
  assert.equal(result.rebuilt.length, 2)
})

test('injected file systems never write a cache', async (t) => {
  const overlay = setup(t)
  await overlay.build({ fileSystem: new NodeFileSystem(path.join(overlay.root, 'out')) })
  assert.deepEqual(overlay.cacheFiles(), [])
})

test('a plugin that can change generated output never writes a cache', async (t) => {
  const observer = setup(t)
  await observer.build({}, { plugins: [{ name: 'noop', setup: () => undefined }] })
  assert.ok(observer.cacheFiles().length > 0, 'a plugin without hooks leaves the cache usable')
  const plugged = setup(t)
  await plugged.build({}, { plugins: [{ name: 'mutator', setup: (context) => context.onGenerate(() => undefined) }] })
  assert.deepEqual(plugged.cacheFiles(), [])
})

test('cache: false keeps every build independent', async (t) => {
  const { build, cacheFiles } = setup(t, { cache: false })
  const first = await build()
  const second = await build()
  assert.equal(first.rebuilt.length, 2)
  assert.equal(second.rebuilt.length, 2)
  assert.deepEqual(cacheFiles(), [])
})

test('the cache directory keeps a bounded number of snapshots', async (t) => {
  const { build, cacheFiles } = setup(t)
  for (let index = 0; index < 35; index++) await build({}, { limits: { maxFiles: 1000 + index } })
  assert.ok(cacheFiles().length <= 32, `expected at most 32 snapshots, found ${cacheFiles().length}`)
})
