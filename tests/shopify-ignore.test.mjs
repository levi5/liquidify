import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeLiquidifyBuilder } from '#dist/index.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { INTERNAL_IGNORE_PATTERNS } from '#dist/infra/adapters/generators/liquid/shopify-ignore.js'

const starter = path.join(process.cwd(), 'resources/templates/theme/.shopifyignore')

function theme(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const componentsDir = path.join(root, 'src/components')
  const output = path.join(root, 'theme')
  fs.mkdirSync(componentsDir, { recursive: true })
  fs.mkdirSync(output, { recursive: true })
  fs.writeFileSync(path.join(componentsDir, 'Card.tsx'), '"use snippets"\nexport default function Card(){return <div class="card">x</div>}')
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return { root, componentsDir, output, ignoreFile: path.join(output, '.shopifyignore') }
}

async function build(t, { componentsDir, output }, dependencies = { logger: new SilentLogger() }) {
  const builder = makeLiquidifyBuilder({ componentsDir, output, cache: false }, dependencies)
  t.after(async () => {
    await builder.dispose().catch(() => undefined)
  })
  await builder.build()
}

describe('Shopify ignore file', { timeout: 120000 }, () => {
  it('creates the file with the internal patterns in a theme that has none', async (t) => {
    const fixture = theme(t, 'liquidify-ignore-new-')
    await build(t, fixture)
    const lines = fs.readFileSync(fixture.ignoreFile, 'utf8').split('\n')
    for (const pattern of INTERNAL_IGNORE_PATTERNS) assert.ok(lines.includes(pattern), `missing pattern: ${pattern}`)
  })

  it('appends only what is missing and never rewrites user entries', async (t) => {
    const fixture = theme(t, 'liquidify-ignore-merge-')
    fs.writeFileSync(fixture.ignoreFile, '# mine\nconfig/settings_data.json\n.liquidify-*.tmp\n')
    await build(t, fixture)
    const source = fs.readFileSync(fixture.ignoreFile, 'utf8')
    assert.match(source, /^# mine\nconfig\/settings_data\.json\n\.liquidify-\*\.tmp\n/)
    assert.equal(source.match(/^\.liquidify-\*\.tmp$/gm).length, 1, 'an existing pattern must not be duplicated')
    for (const pattern of INTERNAL_IGNORE_PATTERNS) assert.ok(source.includes(pattern), `missing pattern: ${pattern}`)
  })

  it('leaves a complete file byte for byte untouched', async (t) => {
    const fixture = theme(t, 'liquidify-ignore-complete-')
    const original = `${INTERNAL_IGNORE_PATTERNS.join('\n')}\n`
    fs.writeFileSync(fixture.ignoreFile, original)
    await build(t, fixture)
    assert.equal(fs.readFileSync(fixture.ignoreFile, 'utf8'), original)
  })

  it('writes nothing when the build runs on an injected file system', async (t) => {
    const fixture = theme(t, 'liquidify-ignore-injected-')
    const { NodeFileSystem } = await import('#dist/infra/adapters/fs/node-file-system.js')
    await build(t, fixture, { logger: new SilentLogger(), fileSystem: new NodeFileSystem(fixture.root) })
    assert.equal(fs.existsSync(fixture.ignoreFile), false)
  })

  it('keeps the starter theme covering every internal pattern', () => {
    const source = fs.readFileSync(starter, 'utf8')
    for (const pattern of INTERNAL_IGNORE_PATTERNS) assert.ok(source.includes(pattern), `the starter .shopifyignore must list ${pattern}`)
  })
})
