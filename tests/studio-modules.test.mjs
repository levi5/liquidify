import { it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { previewStudioProject, STUDIO_FILE_PREVIEW_LIMIT, STUDIO_PREVIEW_BUDGET } from '#dist/infra/adapters/studio/preview.js'
import { studioProjectHealth } from '#dist/infra/adapters/studio/project-health.js'
import { createStudioSession } from '#dist/presentation/studio/session.js'
import { makeStudioOperations } from '#dist/main/factories/make-studio-operations.js'
import { comparisonLines } from '#dist/presentation/studio/client/comparison-lines.js'
import { tokenizeCss, tokenizeJson, tokenizeLiquid } from '#dist/presentation/studio/client/highlight.js'
import { formatCode, formatCss, formatJson, formatLiquid } from '#dist/presentation/studio/client/code-format.js'
import { makeLiquidifyBuilder } from '#dist/main/factories/make-liquidify-builder.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { createTemporaryDirectory } from '#tests/helpers/temp-directory.mjs'

async function fixture(run) {
  const root = createTemporaryDirectory('liquidify-studio-')
  const componentsDir = path.join(root, 'src')
  const output = path.join(root, 'out')
  await fs.mkdir(componentsDir)
  const config = { cwd: root, componentsDir, output, force: true, plugins: [], react: { strictCsp: true } }
  try {
    await run(config)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
}

it('Studio preview shows bounded before/after content for creates, updates and stale deletions without publishing', async () => {
  await fixture(async (config) => {
    const source = path.join(config.componentsDir, 'Card.tsx')
    await fs.writeFile(source, '"use snippets"; export default function Card() { return <p>Original</p> }')
    const created = await previewStudioProject(config)
    const card = created.changes.find((change) => change.filename === 'out/snippets/card.liquid')
    assert.equal(card.operation, 'create')
    assert.equal(card.before, '')
    assert.match(card.after, /Original/)
    await assert.rejects(fs.stat(config.output), { code: 'ENOENT' })
    const builder = makeLiquidifyBuilder(config, { logger: new SilentLogger() })
    try {
      await builder.build()
    } finally {
      await builder.dispose()
    }
    const target = path.join(config.output, 'snippets/card.liquid')
    const oldContent = await fs.readFile(target, 'utf8')
    await fs.writeFile(source, '"use snippets"; export default function Card() { return <p>Updated</p> }')
    const updated = await previewStudioProject(config)
    const update = updated.changes.find((change) => change.filename === 'out/snippets/card.liquid')
    assert.equal(update.operation, 'update')
    assert.equal(update.before, oldContent)
    assert.match(update.after, /Updated/)
    assert.equal(await fs.readFile(target, 'utf8'), oldContent)
    await fs.unlink(source)
    await fs.writeFile(
      path.join(config.componentsDir, 'Other.tsx'),
      '"use snippets"; export default function Other() { return <p>Other</p> }',
    )
    const deleted = await previewStudioProject(config)
    const removal = deleted.changes.find((change) => change.filename === 'out/snippets/card.liquid')
    assert.equal(removal.operation, 'delete')
    assert.equal(removal.before, oldContent)
    assert.equal(removal.after, '')
    assert.equal(removal.risk, 'delete')
    assert.equal(await fs.readFile(target, 'utf8'), oldContent)
  })
})

it('Studio preview bounds large generated text and marks truncation', async () => {
  await fixture(async (config) => {
    await fs.writeFile(
      path.join(config.componentsDir, 'Big.tsx'),
      `"use snippets"; export default function Big() { return <p>${'x'.repeat(STUDIO_FILE_PREVIEW_LIMIT + 1000)}</p> }`,
    )
    const result = await previewStudioProject(config)
    const big = result.changes.find((change) => change.filename.endsWith('big.liquid'))
    assert.equal(big.after.length, STUDIO_FILE_PREVIEW_LIMIT)
    assert.equal(big.truncated, true)
    assert.ok(result.changes.reduce((total, change) => total + change.before.length + change.after.length, 0) <= STUDIO_PREVIEW_BUDGET)
  })
})

it('Project health reports missing source discovery and safely checks the real example', async () => {
  await fixture(async (config) => {
    const result = await studioProjectHealth(config)
    assert.equal(result.checks.find((check) => check.name === 'Source components').success, false)
    const response = await makeStudioOperations(config).execute({ operation: 'doctor' })
    assert.equal(response.status, 'error')
  })
  const { configuration } = createStudioSession(path.resolve('resources/templates/theme'))
  const result = await makeStudioOperations(configuration).execute({ operation: 'doctor' })
  assert.equal(result.status, 'success')
  assert.equal(result.data.checks.length, 6)
  assert.ok(result.data.checks.every((check) => check.success))
})

it('Preview content budget is shared fairly across many output files', async () => {
  await fixture(async (config) => {
    await Promise.all(
      Array.from({ length: 24 }, (_, index) => {
        const name = `Card${String(index).padStart(2, '0')}`
        return fs.writeFile(
          path.join(config.componentsDir, `${name}.tsx`),
          `"use snippets"; export default function ${name}() { return <p>${'x'.repeat(30000)}</p> }`,
        )
      }),
    )
    const result = await previewStudioProject(config)
    const cards = result.changes.filter((change) => change.filename.endsWith('.liquid'))
    assert.equal(cards.length, 24)
    assert.ok(cards.every((change) => change.after.length >= 4000 && change.truncated))
    assert.ok(result.changes.reduce((total, change) => total + change.before.length + change.after.length, 0) <= STUDIO_PREVIEW_BUDGET)
  })
})

it('Line comparison identifies a changed region while preserving shared context', () => {
  const result = comparisonLines('header\nold\nfooter', 'header\nnew\nfooter')
  assert.deepEqual(
    result.before.map((line) => line.changed),
    [false, true, false],
  )
  assert.deepEqual(
    result.after.map((line) => line.changed),
    [false, true, false],
  )
  assert.deepEqual(comparisonLines('', 'new').after, [{ text: 'new', changed: true }])
  assert.deepEqual(comparisonLines('old', '').before, [{ text: 'old', changed: true }])
  assert.ok(comparisonLines('same\nsame', 'same\nsame').before.every((line) => !line.changed))
})

it('Studio highlighter covers CSS, JSON and Liquid embedded schema and stylesheet blocks', () => {
  const css = tokenizeCss(':root { --ink: #171717; font-size: 62.5%; color: rgba(0, 0, 0, .5); }')
  assert.ok(css.some((token) => token.type === 'property' && token.text === '--ink'))
  assert.ok(css.some((token) => token.type === 'constant' && token.text === '#171717'))
  assert.ok(css.some((token) => token.type === 'number' && token.text === '62.5%'))
  assert.ok(css.some((token) => token.type === 'fn' && token.text === 'rgba'))

  const json = tokenizeJson('{ "name": "Card", "required": true, "limit": 5 }')
  assert.ok(json.some((token) => token.type === 'property' && token.text === '"name"'))
  assert.ok(json.some((token) => token.type === 'string' && token.text === '"Card"'))
  assert.ok(json.some((token) => token.type === 'constant' && token.text === 'true'))
  assert.ok(json.some((token) => token.type === 'number' && token.text === '5'))

  const liquid = tokenizeLiquid(
    '{% schema %}\n{ "name": "Card" }\n{% endschema %}\n{% stylesheet %}\n.card { color: red; }\n{% endstylesheet %}',
  )
  assert.ok(liquid.some((token) => token.type === 'keyword' && token.text === 'schema'))
  assert.ok(liquid.some((token) => token.type === 'keyword' && token.text === 'endschema'))
  assert.ok(liquid.some((token) => token.type === 'property' && token.text === '"name"'))
  assert.ok(liquid.some((token) => token.type === 'property' && token.text === 'color'))
})

it('Studio code formatter applies the standard JSON and CSS formatting', () => {
  assert.equal(formatJson('{"a":1}'), '{\n  "a": 1\n}\n')
  assert.equal(formatJson('{ bad json'), '{ bad json')

  const css = formatCss('.product-card {\n  display: flex;\n}\n.product-card .image { width: 100%; }')
  assert.ok(css.includes('.product-card {\n  display: flex;\n}'))
  assert.ok(css.includes('.product-card .image {\n  width: 100%;\n}'))

  const liquid = formatLiquid('{% schema %}\n{"name":"Card"}\n{% endschema %}')
  assert.ok(liquid.includes('"name": "Card"'))
  assert.ok(liquid.includes('{% endschema %}'))

  assert.equal(formatCode('const x = 1', 'tsx'), 'const x = 1')
})
