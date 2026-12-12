import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'
import fc from 'fast-check'

const engine = new Liquid({ strictFilters: true })

async function probe(body) {
  const result = await compile(`"use snippets"; export default function Probe() { ${body} }`, { filename: 'Probe.tsx' })
  assert.deepEqual(result.diagnostics, [])
  assert.doesNotMatch(result.liquid, /where_exp/)
  return result.liquid
}

async function renderJson(body, data) {
  return JSON.parse(await engine.parseAndRender(await probe(body), data))
}

test('.filter() preserves object values, order and chained filters without non-Shopify filters', async () => {
  const items = [
    { id: 1, title: 'First', active: true },
    { id: 2, title: 'Second', active: false },
    { id: 3, title: 'Third', active: true },
    { id: 0, title: 'Zero', active: true },
  ]
  const body = `
    const other = items.filter(item => item.id !== product.id)
    const valid = other.filter(item => item.id)
    const products = valid.slice(0, limit)
    return <>{json(products)}</>
  `
  for (const limit of [0, 1, 4])
    assert.deepEqual(
      await renderJson(body, { items, product: { id: 2 }, limit }),
      items
        .filter((item) => item.id !== 2)
        .filter((item) => item.id)
        .slice(0, limit),
    )
})

test('.filter() evaluates truthiness, comparisons and nested predicate assignments inside the loop', async () => {
  const items = [
    { value: '', active: true, children: [] },
    { value: 'no', active: false, children: [{ value: 0 }] },
    { value: ' yes ', active: true, children: [{ value: 1 }] },
    { value: 'yes', active: false, children: [] },
  ]
  for (const [expression, expected] of [
    ['items.filter(item => item.active)', items.filter((item) => item.active)],
    ['items.filter(item => !item.active)', items.filter((item) => !item.active)],
    ['items.filter(item => item.value.trim() === "yes")', items.filter((item) => item.value.trim() === 'yes')],
    ['items.filter(item => { return item.value.trim() === "yes" })', items.filter((item) => item.value.trim() === 'yes')],
    [
      'items.filter(item => item.active && (item.value === "yes" || item.value === " yes "))',
      items.filter((item) => item.active && (item.value === 'yes' || item.value === ' yes ')),
    ],
    ['items.filter(item => item.children.some(item => item.value))', items.filter((item) => item.children.some((item) => item.value))],
  ])
    assert.deepEqual(await renderJson(`return <>{json(${expression})}</>`, { items }), expected, expression)
})

test('.filter() preserves primitive values and does not mutate its input or a reassigned source', async () => {
  const items = [0, '', false, null, 1, 'yes', 2, 1]
  assert.deepEqual(
    await renderJson('return <>{json(items.filter(item => item))}</>', { items }),
    items.filter((item) => item),
  )
  assert.deepEqual(
    await renderJson('return <>{json(items.filter(item => !item))}</>', { items }),
    items.filter((item) => !item),
  )
  assert.deepEqual(await renderJson('return <>{json(items.filter(item => false))}</>', { items }), [])
  assert.deepEqual(
    await renderJson('const original = items; items = items.filter(item => item); return <>{json(original)}</>', { items }),
    items,
  )
  assert.deepEqual(await renderJson('items = items.filter(item => item); return <>{json(items)}</>', { items }), items.filter(Boolean))
})

test('inline filter/map chains use filtered indices and support slicing and member access', async () => {
  const items = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]
  const liquid = await probe(
    'return <div>{items.filter(item => item.id > 1).slice(0, 2).map((item, index) => <span>{index}:{item.id}</span>)}</div>',
  )
  const html = await engine.parseAndRender(liquid, { items })
  assert.deepEqual(
    [...html.matchAll(/<span>\s*(\d+):(\d+)\s*<\/span>/g)].map((match) => match.slice(1)),
    [
      ['0', '2'],
      ['1', '3'],
    ],
  )
  assert.equal(await renderJson('return <>{json(items.filter(item => item.id > 2).length)}</>', { items }), 2)
})

test('filter results work with find assignments rather than translating find to where_exp', async () => {
  const items = [{ id: 1 }, { id: 2 }, { id: 3 }]
  assert.deepEqual(await renderJson('const found = items.find(item => item.id > 1); return <>{json(found)}</>', { items }), items[1])
  assert.deepEqual(
    await renderJson('const found = items.filter(item => item.id > 1).find(item => item.id < 3); return <>{json(found)}</>', { items }),
    items[1],
  )
  assert.deepEqual(
    await renderJson('const found = items.find(item => item.value); return <>{json(found)}</>', {
      items: [{ value: 0 }, { value: false }, { value: '' }, { value: null }, { value: 'yes' }],
    }),
    { value: 'yes' },
  )
})

test('unsupported filter callbacks fail with located diagnostics instead of silently dropping statements or parameters', async () => {
  for (const expression of [
    'items.filter()',
    'items.filter(predicate)',
    'items.filter(async item => item.id)',
    'items.filter(({ id }) => id)',
    'items.filter((item, index) => index)',
    'items.filter(item => item.id, context)',
    'items.filter(...args)',
    'items.filter(item => { const id = item.id; return id })',
    'items.filter(item => { return })',
  ]) {
    for (const body of [
      `const filtered = ${expression}; return <>{json(filtered)}</>`,
      `return <div>{${expression}.map(item => <p>{item.id}</p>)}</div>`,
    ]) {
      const result = await compile(`"use snippets"; export default function Probe() { ${body} }`, { filename: 'Probe.tsx' })
      assert.equal(result.liquid, undefined, expression)
      const diagnostic = result.diagnostics.find((entry) => entry.code === 'LQ_UNSUPPORTED_EXPRESSION')
      assert.ok(diagnostic, expression)
      assert.equal(diagnostic.location.line, 1, expression)
      assert.ok(diagnostic.location.column > 0, expression)
    }
  }
})

test('rendered chained filters match JavaScript across generated products and conditions', async () => {
  const liquid = await probe(`
    const selected = items.filter(item => item.price >= minimum && (!activeOnly || item.active))
    const result = selected.filter(item => item.id !== excludedId)
    return <>{json(result)}</>
  `)
  const template = engine.parse(liquid)
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.record({ id: fc.integer({ min: 0, max: 8 }), price: fc.integer({ min: 0, max: 100 }), active: fc.boolean() }), {
        maxLength: 20,
      }),
      fc.integer({ min: 0, max: 100 }),
      fc.boolean(),
      fc.integer({ min: 0, max: 8 }),
      async (items, minimum, activeOnly, excludedId) => {
        const html = await engine.render(template, { items, minimum, activeOnly, excludedId })
        const expected = items
          .filter((item) => item.price >= minimum && (!activeOnly || item.active))
          .filter((item) => item.id !== excludedId)
        assert.deepEqual(JSON.parse(html), JSON.parse(JSON.stringify(expected)))
      },
    ),
    { numRuns: 50, seed: 20261212 },
  )
})
