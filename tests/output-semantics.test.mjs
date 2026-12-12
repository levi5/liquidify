import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'

const engine = new Liquid({ strictFilters: true })

async function probe(body) {
  return compile(`"use snippets"; export default function Probe({ items, title, target, suffix }) { ${body} }`, {
    filename: 'Probe.tsx',
  })
}

async function render(body, data) {
  const result = await probe(body)
  assert.deepEqual(result.diagnostics, [], body)
  return engine.parseAndRender(result.liquid, data)
}

function text(html) {
  return rawText(html).trim()
}

function rawText(html) {
  return html.replace(/<[^>]+>/g, '')
}

async function marked(expression, data) {
  const html = await render(`return <p>BEGIN{${expression}}END</p>`, data)
  const match = html.match(/BEGIN([\s\S]*?)END/)
  assert.ok(match, expression)
  return match[1].replace(/^\s+/, '')
}

test('.includes() in output materializes a real boolean instead of leaking contains into a value', async () => {
  const result = await probe('return <p>{items.includes(target)}</p>')
  assert.deepEqual(result.diagnostics, [])
  assert.doesNotMatch(result.liquid, /\{\{[^}]*\bcontains\b/)
  for (const [items, target, expected] of [
    [['a', 'b'], 'b', true],
    [['a', 'b'], 'c', false],
    [[], 'a', false],
    ['Big Sale', 'Sale', true],
    ['Big Sale', 'Small', false],
  ]) {
    assert.equal(text(await engine.parseAndRender(result.liquid, { items, target })), String(expected))
  }
})

test('.includes() works in assignments, conditions and template literals', async () => {
  assert.equal(text(await render('const found = items.includes(target); return <p>{found}</p>', { items: ['a'], target: 'a' })), 'true')
  assert.equal(text(await render('return <p>{items.includes(target) ? "yes" : "no"}</p>', { items: ['a'], target: 'b' })), 'no')
  assert.equal(text(await render('return <p>{`found:${items.includes(target)}`}</p>', { items: ['a'], target: 'a' })), 'found:true')
})

test('.map().join() builds the same string as JavaScript, including separators, indices and slices', async () => {
  const items = [{ title: 'First' }, { title: 'Second' }, { title: ' Third ' }]
  const cases = [
    ['items.map(item => item.title).join(", ")', items.map((item) => item.title).join(', ')],
    ['items.map(item => item.title).join()', items.map((item) => item.title).join()],
    ['items.map((item, index) => `${index}:${item.title}`).join(" | ")', items.map((item, index) => `${index}:${item.title}`).join(' | ')],
    [
      'items.slice(1).map(item => item.title).join("-")',
      items
        .slice(1)
        .map((item) => item.title)
        .join('-'),
    ],
    [
      'items.slice(0, 2).map(item => item.title).join("")',
      items
        .slice(0, 2)
        .map((item) => item.title)
        .join(''),
    ],
    ['items.map(item => { return item.title.trim() }).join("/")', items.map((item) => item.title.trim()).join('/')],
    ['items.map(item => item.title.toUpperCase()).join(", ")', items.map((item) => item.title.toUpperCase()).join(', ')],
    ['items.map(item => item.title).join(separator)', items.map((item) => item.title).join(', ')],
    ['items.map(item => item.title).join(separator || ";")', items.map((item) => item.title).join(', ')],
    ['items.map(item => item.active).join(",")', items.map((item) => item.active).join(',')],
  ]
  for (const [expression, expected] of cases) {
    assert.equal(await marked(expression, { items, separator: ', ' }), expected, expression)
  }
})

test('.every() preserves short-circuit semantics and JavaScript truthiness', async () => {
  const cases = [
    ['items.every(item => item.active)', (items) => items.every((item) => item.active)],
    ['items.every(item => item.value)', (items) => items.every((item) => item.value)],
    ['items.every(item => item.value.trim() === "yes")', (items) => items.every((item) => item.value.trim() === 'yes')],
    ['items.every(item => !(item.value === "no"))', (items) => items.every((item) => !(item.value === 'no'))],
    [
      'items.every(item => item.value === "yes" && (item.active || item.other))',
      (items) => items.every((item) => item.value === 'yes' && (item.active || item.other)),
    ],
  ]
  const datasets = [
    [],
    [{ value: '', active: true }],
    [
      { value: 'no', active: false },
      { value: ' yes ', active: true },
    ],
    [{ value: 'yes', active: true }],
    [{ value: 'yes', active: false, other: true }],
  ]
  for (const [expression, evaluate] of cases) {
    for (const items of datasets) {
      assert.equal(text(await render(`return <p>{${expression}}</p>`, { items })), String(evaluate(items)), expression)
    }
  }
})

test('.startsWith() and .endsWith() match JavaScript for empty, longer and dynamic boundaries', async () => {
  const cases = [
    ['title.startsWith("Big")', 'Big Sale', true],
    ['title.startsWith("Sale")', 'Big Sale', false],
    ['title.startsWith("")', 'Big Sale', true],
    ['title.startsWith("Bigger")', 'Big Sale', false],
    ['title.endsWith("Sale")', 'Big Sale', true],
    ['title.endsWith("Big")', 'Big Sale', false],
    ['title.endsWith("")', 'Big Sale', true],
    ['title.endsWith("Big Sale and more")', 'Big Sale', false],
    ['title.startsWith(suffix)', 'Big Sale', true],
    ['title.endsWith(suffix)', 'Big Sale', false],
  ]
  for (const [expression, title, expected] of cases) {
    assert.equal(text(await render(`return <p>{${expression}}</p>`, { title, suffix: 'Big' })), String(expected), expression)
  }
})

test('new collection helpers keep located diagnostics for unsupported callbacks and arguments', async () => {
  for (const expression of [
    'items.map(item => <span>{item.title}</span>).join("")',
    'items.map(item => item.title).join(",", ignored)',
    'items.every(async item => item.active)',
    'items.every(({ active }) => active)',
    'items.every((item, index) => index)',
    'items.every(item => item.active, context)',
    'items.every(predicate)',
    'title.startsWith()',
    'title.startsWith("a", 1)',
    'title.endsWith("a", 1)',
  ]) {
    const result = await probe(`return <p>{${expression}}</p>`)
    const diagnostic = result.diagnostics.find((entry) => entry.code === 'LQ_UNSUPPORTED_EXPRESSION')
    assert.ok(diagnostic, expression)
    assert.equal(diagnostic.location.line, 1, expression)
    assert.ok(diagnostic.location.column > 0, expression)
  }
})
