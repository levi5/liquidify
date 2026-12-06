import { test } from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'

const engine = new Liquid({ strictFilters: true })

async function render(expression, product) {
  const result = await compile(`"use snippets"; export default function Probe() { return <p>{${expression}}</p> }`, {
    filename: 'Probe.tsx',
  })
  assert.deepEqual(result.diagnostics, [])
  const html = await engine.parseAndRender(result.liquid, { product })
  return html.replace(/^\s*<p>\s*|\s*<\/p>\s*$/g, '').trim()
}

test('supported string methods preserve JavaScript behavior when rendered as Liquid', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom('a', 'b', 'c'), { minLength: 1, maxLength: 20 }).map((letters) => letters.join('')),
      fc.integer({ min: 0, max: 12 }),
      async (title, start) => {
        const product = { title }
        assert.equal(await render(`product.title.slice(${start})`, product), title.slice(start))
        assert.equal(await render('product.title.replace("a", "b")', product), title.replace('a', 'b'))
        assert.equal(await render('product.title.replaceAll("a", "b")', product), title.replaceAll('a', 'b'))
        assert.equal(await render('product.title.substring(4, 1)', product), title.substring(4, 1))
      },
    ),
    { numRuns: 30, seed: 20261205 },
  )
})

test('ambiguous JavaScript calls fail with diagnostics instead of silently changing their meaning', async () => {
  for (const expression of [
    'product.title.split()',
    'product.title.split(" ", 2)',
    'product.title.split(/a/)',
    'product.title.split(...product.separators)',
    'product.title.slice(-2)',
    'product.title.slice(1.5)',
    'product.title.substring(product.start, 2)',
    'product.title.substring(1.5, 2)',
    'product.title.replace(/a/g, "b")',
    'product.title.replace("", "b")',
    'product.title.replace("a", "$&b")',
    'product.title.replace("a", product.replacement)',
    'product.title.replace("a", () => "b")',
    'product.price.toFixed(2)',
    'product.price.unknownMethod(2)',
    'unknownHelper(product.price)',
    'Math.max(product.price, 10, 100)',
    'Math.min(product.price)',
    'product.items.sort((a, b) => b - a)',
  ]) {
    const result = await compile(`"use snippets"; export default function Probe() { return <p>{${expression}}</p> }`, {
      filename: 'Probe.tsx',
    })
    assert.ok(
      result.diagnostics.some((diagnostic) => diagnostic.severity === 'error'),
      expression,
    )
    assert.equal(result.liquid, undefined, expression)
  }
})
