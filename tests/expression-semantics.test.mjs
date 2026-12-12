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
    'product.title.slice(-1.5)',
    'product.title.slice(1.5)',
    'product.title.substring(1.5, 2)',
    'product.title.substring(-1.5, 2)',
    'product.title.replace(/a+/g, "b")',
    'product.title.replaceAll(/a/, "b")',
    'product.title.replace("", "b")',
    'product.title.replace("a", "$&b")',
    'product.title.replace("a", product.replacement)',
    'product.title.replace("a", () => "b")',
    'product.price.toFixed(product.precision)',
    'product.price.unknownMethod(2)',
    'unknownHelper(product.price)',
    'Math.min()',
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

test('dynamic toFixed formats fractional digits and property comparators sort collections', async () => {
  for (const price of [0, 1, 1.2, 12.34, -5.25]) {
    const product = { price }
    for (const digits of [0, 1, 2, 4]) assert.equal(await render(`product.price.toFixed(${digits})`, product), price.toFixed(digits))
  }
  const items = [{ price: 12 }, { price: 3 }, { price: 8 }]
  for (const [expression, expected] of [
    ['items.sort((a, b) => a.price - b.price)', [3, 8, 12]],
    ['items.sort((a, b) => b.price - a.price)', [12, 8, 3]],
  ]) {
    const result = await compile(`"use snippets"; export default function Probe() { return <>{json(${expression})}</> }`)
    assert.deepEqual(result.diagnostics, [])
    assert.deepEqual(
      JSON.parse(await engine.parseAndRender(result.liquid, { items })).map((item) => item.price),
      expected,
    )
  }
})

test('constant toFixed and literal regular-expression replacements preserve JavaScript output', async () => {
  const product = { title: 'banana' }
  for (const [expression, expected] of [
    ['(12.5).toFixed(2)', (12.5).toFixed(2)],
    ['(1.005).toFixed(2)', (1.005).toFixed(2)],
    ['product.title.replace(/a/, "o")', product.title.replace(/a/, 'o')],
    ['product.title.replace(/a/g, "o")', product.title.replace(/a/g, 'o')],
    ['product.title.replaceAll(/a/g, "o")', product.title.replaceAll(/a/g, 'o')],
    ['"a.b.a".replace(/\\./g, "-")', 'a.b.a'.replace(/\./g, '-')],
    ['"a+b".replace(/\\+/, "-")', 'a+b'.replace(/\+/, '-')],
  ])
    assert.equal(await render(expression, product), expected, expression)
})

test('dynamic integer substring bounds and variadic Math.min/max render like JavaScript', async () => {
  for (const start of [-2, 0, 2, 8]) {
    for (const end of [-1, 0, 3, 10]) {
      const product = { title: 'abcdef', start, end, price: 12 }
      assert.equal(await render('product.title.substring(product.start, product.end)', product), product.title.substring(start, end))
      assert.equal(await render('product.title.substring(product.start)', product), product.title.substring(start))
    }
  }
  const product = { price: 12, start: 4, end: 20 }
  assert.equal(await render('Math.max(product.price, product.start, product.end)', product), '20')
  assert.equal(await render('Math.min(product.price, product.start, product.end)', product), '4')
  assert.equal(await render('Math.min(product.price)', product), '12')
})

test('substring accepts negative literal bounds using JavaScript clamping and swapping', async () => {
  const product = { title: 'abcdef' }
  for (const [start, end] of [
    [-4, 3],
    [3, -2],
    [-3, -1],
  ]) {
    assert.equal(await render(`product.title.substring(${start}, ${end})`, product), product.title.substring(start, end))
  }
  assert.equal(await render('product.title.substring(-2)', product), product.title.substring(-2))
})

test('slice supports negative literal bounds for strings and arrays', async () => {
  const product = { title: 'abcdef', items: [1, 2, 3, 4], end: 3 }
  for (const [start, end] of [
    [-2, undefined],
    [-20, -1],
    [1, -2],
    [-1, -3],
    [-3, 20],
  ]) {
    const args = end === undefined ? `${start}` : `${start}, ${end}`
    assert.equal(await render(`product.title.slice(${args})`, product), product.title.slice(start, end))
    const result = await compile(`"use snippets"; export default function Probe() { return <>{json(product.items.slice(${args}))}</> }`)
    assert.deepEqual(result.diagnostics, [])
    assert.deepEqual(JSON.parse(await engine.parseAndRender(result.liquid, { product })), product.items.slice(start, end))
  }
  assert.equal(await render('product.title.slice(-4, product.end)', product), product.title.slice(-4, product.end))
})

test('slice handles dynamic negative, reversed and out-of-range integer bounds', async () => {
  for (const start of [-10, -3, 0, 3, 10]) {
    for (const end of [-10, -1, 0, 3, 10]) {
      const product = { title: 'abcdef', start, end }
      assert.equal(await render('product.title.slice(product.start, product.end)', product), product.title.slice(start, end))
      assert.equal(await render('product.title.slice(product.start)', product), product.title.slice(start))
    }
  }
})
