import { after, before, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeLiquidifyBuilder } from '#dist/index.js'
import { SilentLogger } from '#dist/shared/logger.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const repository = path.resolve(here, '..')
const example = path.join(repository, 'resources/templates/theme')
const fixture = path.join(here, 'fixtures/example-output.sha256.json')
const manifestName = '.liquidify-manifest.json'
const textFile = /\.(liquid|json|js|css|svg|txt|md|xml|map)$/
const update = process.env.UPDATE_EXAMPLE_SNAPSHOT === '1'

function normalize(source, output) {
  return source
    .split(example)
    .join('<PROJECT>')
    .split(output)
    .join('<OUTPUT>')
    .split(repository)
    .join('<REPOSITORY>')
    .replace(/\r\n/g, '\n')
}

function relativeFiles(directory, root) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const filename = path.join(directory, entry.name)
      return entry.isDirectory() ? relativeFiles(filename, root) : [path.relative(root, filename).split(path.sep).join('/')]
    })
    .sort()
}

function digest(filename, output) {
  const buffer = fs.readFileSync(filename)
  const content = textFile.test(filename) ? Buffer.from(normalize(buffer.toString('utf8'), output)) : buffer
  return crypto.createHash('sha256').update(content).digest('hex')
}

export function snapshotOutput(output) {
  const snapshot = {}
  for (const relative of relativeFiles(output, output)) {
    if (relative === manifestName) continue
    snapshot[relative] = digest(path.join(output, relative), output)
  }
  return snapshot
}

function differences(expected, actual) {
  const expectedFiles = new Set(Object.keys(expected))
  const actualFiles = new Set(Object.keys(actual))
  return {
    added: [...actualFiles].filter((file) => !expectedFiles.has(file)).sort(),
    removed: [...expectedFiles].filter((file) => !actualFiles.has(file)).sort(),
    changed: [...actualFiles].filter((file) => expectedFiles.has(file) && expected[file] !== actual[file]).sort(),
  }
}

function schemaBlocks(source) {
  const schemas = [...source.matchAll(/\{%\s*schema\s*%\}([\s\S]*?)\{%\s*endschema\s*%\}/g)]
  return { count: (source.match(/\{%\s*schema\s*%\}/g) ?? []).length, schemas }
}

function balanced(source, name) {
  const opening = (source.match(new RegExp(`\\{%\\s*${name}\\s*%\\}`, 'g')) ?? []).length
  const closing = (source.match(new RegExp(`\\{%\\s*end${name}\\s*%\\}`, 'g')) ?? []).length
  return opening === closing
}

describe('example theme output contract', { timeout: 120000 }, () => {
  let output
  let builder
  let previousDirectory

  before(async () => {
    previousDirectory = process.cwd()
    process.chdir(example)
    output = fs.mkdtempSync(path.join(os.tmpdir(), 'liquidify-example-snapshot-'))
    builder = makeLiquidifyBuilder({ componentsDir: path.join(example, 'src/app'), output }, { logger: new SilentLogger() })
    try {
      await builder.build()
    } finally {
      process.chdir(previousDirectory)
    }
  })

  after(async () => {
    if (builder) {
      await builder.dispose().catch(() => undefined)
      builder.disposeSync()
    }
    if (output) fs.rmSync(output, { recursive: true, force: true })
  })

  it('keeps every generated theme file byte-stable', () => {
    if (update && process.env.CI) {
      assert.fail('Refusing to update the example output snapshot in CI. Run the update locally and commit the fixture.')
    }
    const actual = snapshotOutput(output)
    if (update) {
      fs.mkdirSync(path.dirname(fixture), { recursive: true })
      fs.writeFileSync(fixture, `${JSON.stringify(actual, null, 2)}\n`)
      return
    }
    const expected = JSON.parse(fs.readFileSync(fixture, 'utf8'))
    const diff = differences(expected, actual)
    const total = diff.added.length + diff.removed.length + diff.changed.length
    assert.equal(
      total,
      0,
      [
        'The example theme output changed.',
        diff.added.length ? `Added:\n  ${diff.added.join('\n  ')}` : '',
        diff.removed.length ? `Removed:\n  ${diff.removed.join('\n  ')}` : '',
        diff.changed.length ? `Changed:\n  ${diff.changed.join('\n  ')}` : '',
        'Review the change. If it is intentional, run: npm run test:example:snapshot:update',
      ]
        .filter(Boolean)
        .join('\n'),
    )
  })

  it('writes no dot files that the Shopify CLI rejects as illegal file names', () => {
    const allowed = new Set([manifestName, '.shopifyignore'])
    const hidden = relativeFiles(output, output).filter((file) => !allowed.has(file) && path.basename(file).startsWith('.'))
    assert.deepEqual(hidden, [], `Shopify rejects these names when serving or pushing the theme:\n  ${hidden.join('\n  ')}`)
  })

  it('emits valid Shopify schemas without delimiter injection', () => {
    const sections = relativeFiles(path.join(output, 'sections'), output).filter((file) => file.endsWith('.liquid'))
    assert.ok(sections.length > 10, `expected many sections, got ${sections.length}`)
    for (const relative of sections) {
      const source = fs.readFileSync(path.join(output, relative), 'utf8')
      const { count, schemas } = schemaBlocks(source)
      assert.equal(count, 1, `${relative} must contain exactly one {% schema %} block`)
      assert.equal(schemas.length, 1, `${relative} must close its {% schema %} block exactly once`)
      const schema = JSON.parse(schemas[0][1])
      assert.equal(typeof schema.name, 'string', `${relative} schema.name must be a string`)
      assert.ok(schema.name.trim().length > 0, `${relative} schema.name must not be empty`)
      if (schema.settings !== undefined) assert.ok(Array.isArray(schema.settings), `${relative} schema.settings must be an array`)
      if (schema.blocks !== undefined) assert.ok(Array.isArray(schema.blocks), `${relative} schema.blocks must be an array`)
      for (const setting of schema.settings ?? []) {
        assert.equal(typeof setting.type, 'string', `${relative} setting type must be a string`)
        if (setting.id !== undefined) assert.equal(typeof setting.id, 'string', `${relative} setting id must be a string`)
      }
    }
  })

  it('keeps stylesheet and javascript blocks balanced', () => {
    const files = relativeFiles(output, output).filter((file) => file.endsWith('.liquid'))
    for (const relative of files) {
      const source = fs.readFileSync(path.join(output, relative), 'utf8')
      assert.ok(balanced(source, 'stylesheet'), `${relative} has unbalanced {% stylesheet %} blocks`)
      assert.ok(balanced(source, 'javascript'), `${relative} has unbalanced {% javascript %} blocks`)
    }
  })

  it('does not leak local absolute paths into theme files', () => {
    const files = relativeFiles(output, output).filter((file) => file !== manifestName && textFile.test(file))
    for (const relative of files) {
      const source = fs.readFileSync(path.join(output, relative), 'utf8')
      assert.ok(!source.includes(repository), `${relative} leaks the repository path`)
      assert.ok(!source.includes(example), `${relative} leaks the example project path`)
      assert.ok(!source.includes(output), `${relative} leaks the temporary output path`)
    }
  })
})
