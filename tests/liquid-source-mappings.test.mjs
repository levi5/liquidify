import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { compile } from '#dist/compiler.js'

const source =
  '"use snippets"; export default function Card(){return <div>{product.title}{product.available ? <b>yes</b> : <i>no</i>}{products.map(p => <span>{p.title}</span>)}</div>}'

test('optional mappings point to actual output without modifying it', async () => {
  const ordinary = await compile(source)
  const mapped = await compile(source, { liquidMappings: true })
  assert.equal(ordinary.liquidMappings, undefined)
  assert.equal(mapped.liquid, ordinary.liquid)
  const pairs = mapped.liquidMappings.map((entry) => [
    source.slice(entry.source.start, entry.source.end),
    mapped.liquid.slice(entry.liquid.start, entry.liquid.end),
  ])
  assert.ok(pairs.some(([tsx, liquid]) => tsx === 'product.title' && liquid.includes('product.title')))
  assert.ok(pairs.some(([tsx, liquid]) => tsx.startsWith('product.available ?') && liquid.startsWith('{% if ')))
  assert.ok(pairs.some(([tsx, liquid]) => tsx.startsWith('products.map(') && liquid.startsWith('{% for ')))
  assert.ok(pairs.some(([tsx, liquid]) => tsx === 'p.title' && liquid.includes('p.title')))
})

test('ambiguous emissions and preprocessed source do not produce guessed mappings', async () => {
  const repeated = '"use snippets"; export default function Card(){return <p>{product.title}{product.title}</p>}'
  const result = await compile(repeated, { liquidMappings: true })
  assert.deepEqual(result.liquidMappings, [])
  const preprocessed = '"use snippets"; export default function Card(){return <p>{{ product.title }}</p>}'
  const preprocessedResult = await compile(preprocessed, { liquidMappings: true })
  assert.deepEqual(preprocessedResult.liquidMappings, [])
})

test('maps sources that declare imports', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'liquidify-mappings-'))
  writeFileSync(path.join(directory, 'labels.ts'), 'export const LABEL = "Sale"\n')
  const imported = [
    '"use snippets"',
    'import { LABEL } from "./labels"',
    'export default function Card(){',
    '  return (<div><h2>{product.title}</h2><a href={product.url}>{LABEL}</a></div>)',
    '}',
  ].join('\n')
  writeFileSync(path.join(directory, 'Card.tsx'), imported)
  const result = await compile(imported, { cwd: directory, filename: 'Card.tsx', liquidMappings: true })
  assert.deepEqual(result.diagnostics, [])
  const mapped = result.liquidMappings.map((entry) => [
    imported.slice(entry.source.start, entry.source.end),
    result.liquid.slice(entry.liquid.start, entry.liquid.end),
  ])
  assert.ok(mapped.some(([tsx, liquid]) => tsx === 'product.title' && liquid.includes('product.title')))
  assert.ok(mapped.some(([tsx, liquid]) => tsx === 'product.url' && liquid.startsWith('href="')))
  for (const [tsx, liquid] of mapped) assert.equal(result.liquid.indexOf(liquid) >= 0 && imported.includes(tsx), true)
})

test('maps dynamic JSX attributes to their actual Liquid attribute', async () => {
  const input = '"use snippets"; export default function Card(){return <a href={product.url}>{product.title}</a>}'
  const result = await compile(input, { liquidMappings: true })
  const mapping = result.liquidMappings.find(({ source }) => input.slice(source.start, source.end) === 'product.url')
  assert.ok(mapping)
  assert.match(result.liquid.slice(mapping.liquid.start, mapping.liquid.end), /^href=".*product\.url/)
})
