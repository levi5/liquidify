import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse } from '@babel/parser'
import { SchemaExtractor } from '#dist/infra/adapters/parsers/babel/schema/schema-extractor.js'
import { ImportResolver } from '#dist/infra/adapters/parsers/babel/liquid/import-resolver.js'
import { ModuleResolver } from '#dist/infra/adapters/fs/module-resolver.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { compile } from '#dist/compiler.js'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const makeExtractor = (fs) => new SchemaExtractor(fs, new ModuleResolver(fs), new SilentLogger())

function fixture() {
  const files = new Map([
    ['/theme/tsconfig.json', '{ // aliases\n "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"], }, }, }'],
    ['/theme/src/settings/index.ts', 'export { defaults as settings } from "./values"'],
    ['/theme/src/settings/values.ts', 'const title = "Title"; export const defaults = [{type:"text",id:"title",label:title}] as const'],
    ['/theme/src/barrel.ts', 'export * from "./settings"'],
    ['/theme/src/default.ts', 'const value = { type: "text", id: "title" }; export default value'],
  ])
  return { files, fs: { existsSync: (file) => files.has(file), readFileSync: (file) => files.get(file) } }
}

test('schemas resolve aliases, index files, named and star reexports', () => {
  const { fs } = fixture()
  const extractor = makeExtractor(fs)
  const ast = parse('import { settings } from "@/barrel"; export const schema = { name:"Hero", settings }', { sourceType: 'module' })
  assert.deepEqual(extractor.extract(ast, '/theme/src/Hero.tsx'), {
    name: 'Hero',
    settings: [{ type: 'text', id: 'title', label: 'Title' }],
  })
})

test('Liquid imports share schema resolution and preserve objects with a type key', () => {
  const { fs } = fixture()
  assert.deepEqual(new ImportResolver(makeExtractor(fs)).resolveExternalVariable('@/default', 'default', '/theme/src/Hero.tsx'), {
    type: 'text',
    id: 'title',
  })
})

test('tsconfig comment stripping preserves wildcard characters inside strings', () => {
  const files = new Map([
    ['/theme/tsconfig.json', '{ // aliases\n "compilerOptions": { "paths": { "@src/*": ["src/*"] } } }'],
    ['/theme/src/data.ts', 'export const value = "resolved"'],
  ])
  const fs = { existsSync: (file) => files.has(file), readFileSync: (file) => files.get(file) }
  assert.equal(new ModuleResolver(fs).resolve('@src/data', '/theme/Card.tsx'), '/theme/src/data.ts')
})

test('circular reexports fail clearly instead of exhausting the call stack', () => {
  const { files, fs } = fixture()
  files.set('/theme/a.ts', 'export { x } from "./b"')
  files.set('/theme/b.ts', 'export { x } from "./a"')
  assert.throws(() => makeExtractor(fs).resolveExternalSchema('./a', 'x', '/theme/Hero.tsx'), /Circular import/)
})

test('component schema can be reexported directly from another file', () => {
  const { files, fs } = fixture()
  files.set('/theme/src/schema.ts', 'export default { name:"Hero" }')
  const ast = parse('export {default as schema} from "./schema"', { sourceType: 'module' })
  assert.deepEqual(makeExtractor(fs).extract(ast, '/theme/src/Hero.tsx'), { name: 'Hero' })
})

for (const scenario of [
  { name: 'child paths without baseUrl', parent: {}, child: { paths: { '@/*': ['src/*'] } }, target: '/theme/app/src/data.ts' },
  { name: 'inherited paths without baseUrl', parent: { paths: { '@/*': ['shared/*'] } }, child: {}, target: '/theme/shared/data.ts' },
  {
    name: 'child paths with inherited baseUrl',
    parent: { baseUrl: './base' },
    child: { paths: { '@/*': ['data/*'] } },
    target: '/theme/base/data/data.ts',
  },
  {
    name: 'child baseUrl with inherited paths',
    parent: { paths: { '@/*': ['data/*'] } },
    child: { baseUrl: './local' },
    target: '/theme/app/local/data/data.ts',
  },
  {
    name: 'explicit empty baseUrl',
    parent: { baseUrl: './base' },
    child: { baseUrl: '', paths: { '@/*': ['src/*'] } },
    target: '/theme/app/src/data.ts',
  },
]) {
  test(`aliases preserve configuration origins: ${scenario.name}`, () => {
    const { files, fs } = fixture()
    files.set('/theme/base.json', JSON.stringify({ compilerOptions: scenario.parent }))
    files.set('/theme/app/tsconfig.json', JSON.stringify({ extends: '../base.json', compilerOptions: scenario.child }))
    files.set(scenario.target, 'export const value = "resolved"')
    assert.equal(new ImportResolver(makeExtractor(fs)).resolveExternalVariable('@/data', 'value', '/theme/app/Card.tsx'), 'resolved')
  })
}

test('imported scalar constants are inlined into Liquid output instead of becoming undefined variables', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'liquidify-imports-'))
  writeFileSync(path.join(directory, 'labels.ts'), 'export const LABEL = "Sale"\nexport const LIMIT = 4\nexport const WIDE = true\n')
  writeFileSync(path.join(directory, 'config.ts'), 'export const SLIDER = { loop: true }\n')
  const source = [
    '"use snippets"',
    'import { LABEL, LIMIT, WIDE } from "./labels"',
    'import { SLIDER } from "./config"',
    'export default function Card(){',
    '  return (<div data-wide={WIDE} data-limit={LIMIT}><span title={LABEL}>{LABEL}</span><b>{SLIDER}</b></div>)',
    '}',
  ].join('\n')
  writeFileSync(path.join(directory, 'Card.tsx'), source)
  const result = await compile(source, { cwd: directory, filename: 'Card.tsx' })
  assert.deepEqual(result.diagnostics, [])
  assert.match(result.liquid, /assign liquidify_attribute_0 = "Sale"/)
  assert.match(result.liquid, /\{\{ "Sale" \| escape \}\}/)
  assert.match(result.liquid, /data-limit="\{\{ 4 \| escape \}\}"/)
  assert.match(result.liquid, /data-wide="\{\{ true \| escape \}\}"/)
  for (const name of ['LABEL', 'LIMIT', 'WIDE']) assert.doesNotMatch(result.liquid, new RegExp(name))
  assert.match(result.liquid, /\{\{ SLIDER \| escape \}\}/)
})

test('imported identifiers in callee position keep their helper translation', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'liquidify-imports-'))
  const source = [
    '"use snippets"',
    'import { money } from "liquidify"',
    'export default function Price(){ return <p>{money(product.price)}</p> }',
  ].join('\n')
  writeFileSync(path.join(directory, 'Price.tsx'), source)
  const result = await compile(source, { cwd: directory, filename: 'Price.tsx' })
  assert.deepEqual(result.diagnostics, [])
  assert.match(result.liquid, /product\.price \| money/)
})

test('cached alias resolution is refreshed when tsconfig paths change', () => {
  const { files, fs } = fixture()
  files.set('/theme/src/data.ts', 'export const value = "first"')
  files.set('/theme/lib/data.ts', 'export const value = "second"')
  const resolver = new ModuleResolver(fs)
  assert.equal(resolver.resolve('@/data', '/theme/Card.tsx'), '/theme/src/data.ts')
  assert.equal(resolver.resolve('@/data', '/theme/Card.tsx'), '/theme/src/data.ts')
  files.set('/theme/tsconfig.json', '{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["lib/*"] } } }')
  assert.equal(resolver.resolve('@/data', '/theme/Card.tsx'), '/theme/lib/data.ts')
})

test('candidate caching keeps new files and deletions visible', () => {
  const { files, fs } = fixture()
  const resolver = new ModuleResolver(fs)
  assert.equal(resolver.resolve('./late', '/theme/src/Card.tsx'), null)
  files.set('/theme/src/late.ts', 'export const value = 1')
  assert.equal(resolver.resolve('./late', '/theme/src/Card.tsx'), '/theme/src/late.ts')
  files.delete('/theme/src/late.ts')
  assert.equal(resolver.resolve('./late', '/theme/src/Card.tsx'), null)
})

test('unreadable tsconfig keeps reporting a validation error for the same file', () => {
  const { files, fs } = fixture()
  const resolver = new ModuleResolver(fs)
  files.set('/theme/tsconfig.json', '{"extends":"./missing.json"}')
  assert.throws(
    () => resolver.resolve('@/data', '/theme/Card.tsx'),
    (error) => error.name === 'ValidationError' && error.filePath === '/theme/missing.json',
  )
})
