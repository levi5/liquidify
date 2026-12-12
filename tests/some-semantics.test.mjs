import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'
import { stripHtmlAndWhitespace } from '#tests/helpers/html.mjs'

const engine = new Liquid({ strictFilters: true })

async function probe(expression) {
  return compile(`"use snippets"; export default function Probe() { return <p>{${expression}}</p> }`, { filename: 'Probe.tsx' })
}

test('.some() evaluates predicates and their temporary assignments inside each iteration', async () => {
  const cases = [
    ['items.some(item => item.value)', (items) => items.some((item) => item.value)],
    ['items.some(item => item.value.trim() === "yes")', (items) => items.some((item) => item.value.trim() === 'yes')],
    ['items.some(item => { return item.value.trim() === "yes" })', (items) => items.some((item) => item.value.trim() === 'yes')],
    ['items.some(item => !(item.value === "no"))', (items) => items.some((item) => !(item.value === 'no'))],
    [
      'items.some(item => item.value === "yes" && (item.active || item.other))',
      (items) => items.some((item) => item.value === 'yes' && (item.active || item.other)),
    ],
    [
      'items.some(item => item.children.some(item => item.value))',
      (items) => items.some((item) => item.children.some((item) => item.value)),
    ],
  ]
  for (const [expression, evaluate] of cases) {
    const result = await probe(expression)
    assert.deepEqual(result.diagnostics, [], expression)
    for (const items of [
      [],
      [{ value: '', children: [] }],
      [
        { value: 'no', children: [] },
        { value: ' yes ', active: true, children: [{ value: 1 }] },
      ],
      [{ value: 'yes', active: false, other: true, children: [{ value: 0 }] }],
    ]) {
      const html = await engine.parseAndRender(result.liquid, { items })
      assert.equal(stripHtmlAndWhitespace(html), String(evaluate(items)), expression)
    }
  }
})

test('.some() treats zero, empty strings, false and nil as falsy', async () => {
  const result = await probe('items.some(item => item.value)')
  assert.deepEqual(result.diagnostics, [])
  for (const value of [0, '', false, null, 1, 'yes']) {
    const html = await engine.parseAndRender(result.liquid, { items: [{ value }] })
    assert.equal(stripHtmlAndWhitespace(html), String(Boolean(value)))
  }
})

test('unsupported predicates and discarded call arguments produce located diagnostics', async () => {
  for (const expression of [
    'items.some(async item => item.value)',
    'items.some(({ value }) => value)',
    'items.some((item, index) => index)',
    'items.some(item => { const value = item.value; return value })',
    'items.some(item => { item.value; return true })',
    'items.some(item => { return })',
    'items.some(predicate)',
    'items.some(item => item.value, context)',
    'items.find(item => item.value, context)',
    'items.includes(value, 2)',
    'items.join(",", ignored)',
    'value.toString(16)',
    'value.trim(ignored)',
    'items.reverse(ignored)',
    'Math.floor(value, ignored)',
    'JSON.stringify(value, null, 2)',
    'String(value, ignored)',
    'Number(value, ignored)',
    'money(value, ignored)',
    'raw(value, ignored)',
    'json(value, ignored)',
    'imageUrl(value, 100, ignored)',
    'defaultValue(value, fallback, ignored)',
    't("key", { ...params })',
    'imageUrl(value, { [key]: 100 })',
    'asset_url(value, ...args)',
    'clsx("a", ...args)',
  ]) {
    const result = await probe(expression)
    const diagnostic = result.diagnostics.find((diagnostic) => diagnostic.code === 'LQ_UNSUPPORTED_EXPRESSION')
    assert.ok(diagnostic, expression)
    assert.equal(diagnostic.location.line, 1, expression)
    assert.ok(diagnostic.location.column > 0, expression)
  }
})
