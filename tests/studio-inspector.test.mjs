import { it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { inspectStudioProject } from '#dist/infra/adapters/studio/inspect-project.js'
import { studioImpact } from '#dist/application/services/studio-impact.js'
import { assetSizeDeltas, compareStudioOutputs, groupStudioDiagnostics } from '#dist/application/services/studio-review.js'
import { makeLiquidifyBuilder } from '#dist/main/factories/make-liquidify-builder.js'
import { makeStudioOperations } from '#dist/main/factories/make-studio-operations.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { STUDIO_SOURCE_BUDGET } from '#dist/infra/adapters/studio/source-graph.js'
import { validateStudioRequest } from '#dist/presentation/studio/request-body.js'
import { observeBuildReview } from '#dist/presentation/studio/client/build-review.js'
import { createTemporaryDirectory } from '#tests/helpers/temp-directory.mjs'

async function fixture(run) {
  const root = createTemporaryDirectory('studio-inspector-')
  const config = {
    cwd: root,
    componentsDir: path.join(root, 'src'),
    output: path.join(root, 'out'),
    plugins: [],
    react: { strictCsp: true },
  }
  await fs.mkdir(config.componentsDir)
  await fs.writeFile(
    path.join(root, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { baseUrl: '.', paths: { '@src/*': ['src/*'] } } }),
  )
  await fs.writeFile(path.join(config.componentsDir, 'leaf.css'), '.leaf { color: red; }')
  await fs.writeFile(
    path.join(config.componentsDir, 'Leaf.tsx'),
    '"use snippets"; import "./leaf.css"; export default function Leaf() { return <p>Olá</p> }',
  )
  await fs.writeFile(
    path.join(config.componentsDir, 'Page.tsx'),
    '"use sections"; import Leaf from "@src/Leaf"; export default function Page() { return <main><Leaf /></main> }',
  )
  try {
    await run(config)
  } finally {
    await fs.rm(root, { recursive: true, force: true })
  }
}

it('Inspector links real source imports, aliases, shared CSS and exact generated output ownership without writes', async () => {
  await fixture(async (config) => {
    const result = await inspectStudioProject(config)
    assert.equal(result.graphComplete, true)
    assert.equal(result.diagnostics.length, 0)
    const page = result.nodes.find((node) => node.filename === 'src/Page.tsx')
    assert.equal(page.kind, 'section')
    assert.ok(page.dependencies.includes('src/Leaf.tsx'))
    const leaf = result.nodes.find((node) => node.filename === 'src/Leaf.tsx')
    assert.equal(leaf.kind, 'snippet')
    assert.ok(leaf.dependencies.includes('src/leaf.css'))
    const output = result.project.outputs.find((file) => file.filename === 'out/snippets/leaf.liquid')
    assert.deepEqual(output.sources, ['src/Leaf.tsx'])
    assert.match(output.content, /Olá/)
    assert.equal(output.bytes, Buffer.byteLength(output.content))
    const css = result.project.outputs.find((file) => file.filename === 'out/assets/global.css')
    assert.equal(css.shared, true)
    assert.ok(css.sources.includes('src/Leaf.tsx'))
    const impact = studioImpact(result.nodes, 'src/leaf.css')
    assert.deepEqual(impact.importers, ['src/Leaf.tsx'])
    assert.deepEqual(impact.affected, ['src/Leaf.tsx', 'src/Page.tsx'])
    assert.ok(!JSON.stringify(result.nodes).includes(config.cwd))
    assert.ok(!result.project.changes.some((change) => change.filename.endsWith('.liquidify-manifest.json')))
    await assert.rejects(fs.stat(config.output), { code: 'ENOENT' })
  })
})

it('Inspector maps real project expressions to the generated Liquid with imports', async () => {
  await fixture(async (config) => {
    const source = '"use snippets"; import "./leaf.css"; export default function Leaf() { return <p>{product.title}</p> }'
    await fs.writeFile(path.join(config.componentsDir, 'Leaf.tsx'), source)
    const result = await inspectStudioProject(config)
    const output = result.project.outputs.find((file) => file.filename === 'out/snippets/leaf.liquid')
    const mapping = output.mappings
      .find((item) => item.source === 'src/Leaf.tsx')
      .ranges.find((item) => source.slice(item.source.start, item.source.end) === 'product.title')
    assert.ok(mapping)
    assert.match(output.content.slice(mapping.liquid.start, mapping.liquid.end), /product\.title/)
  })
})

it('Inspector detects unmanaged and modified output replacements independently of in-memory simulation', async () => {
  await fixture(async (config) => {
    const target = path.join(config.output, 'snippets/leaf.liquid')
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, 'Manual file')
    const initial = await inspectStudioProject(config)
    assert.equal(initial.project.changes.find((change) => change.filename.endsWith('/leaf.liquid')).risk, 'unmanaged')
    assert.match(initial.diagnostics.find((item) => item.severity === 'warning').message, /unmanaged/)
    assert.equal(await fs.readFile(target, 'utf8'), 'Manual file')
    const builder = makeLiquidifyBuilder({ ...config, force: true }, { logger: new SilentLogger() })
    try {
      await builder.build()
    } finally {
      await builder.dispose()
    }
    const previous = await inspectStudioProject(config)
    const cssPath = path.join(config.output, 'assets/global.css')
    const generatedCss = await fs.readFile(cssPath, 'utf8')
    await fs.writeFile(cssPath, generatedCss.replace('red', 'blue'))
    const editedCss = await inspectStudioProject(config)
    assert.equal(editedCss.project.changes.find((item) => item.filename.endsWith('global.css')).risk, 'modified')
    await fs.writeFile(cssPath, `${generatedCss}\n/* User content outside the managed block */`)
    const preservedCss = await inspectStudioProject(config)
    assert.ok(!preservedCss.project.changes.some((item) => item.filename.endsWith('global.css')))
    await fs.writeFile(target, 'Hand edited')
    await fs.writeFile(
      path.join(config.componentsDir, 'Leaf.tsx'),
      '"use snippets"; export default function Leaf() { return <p>Changed</p> }',
    )
    const updated = await inspectStudioProject(config)
    const change = updated.project.changes.find((item) => item.filename.endsWith('/leaf.liquid'))
    assert.equal(change.risk, 'modified')
    assert.equal(change.beforeBytes, Buffer.byteLength('Hand edited'))
    assert.equal(change.afterBytes, Buffer.byteLength(change.after))
    assert.ok(compareStudioOutputs(previous.project.outputs, updated.project.outputs).changed.includes('out/snippets/leaf.liquid'))
    assert.equal(await fs.readFile(target, 'utf8'), 'Hand edited')
  })
})

it('Inspector keeps sources and source-located diagnostics when compilation or parsing fails', async () => {
  await fixture(async (config) => {
    await fs.writeFile(
      path.join(config.componentsDir, 'Broken.tsx'),
      '"use snippets"; export default function Broken() { return <p>{product.price.toFixed(product.precision)}</p> }',
    )
    const response = await makeStudioOperations(config).execute({ operation: 'inspect' })
    assert.equal(response.status, 'error')
    assert.ok(response.data.nodes.some((node) => node.filename === 'src/Broken.tsx'))
    assert.equal(response.data.project, undefined)
    const diagnostic = groupStudioDiagnostics(response.diagnostics)
      .flat()
      .find((item) => item.filePath === 'src/Broken.tsx')
    assert.equal(diagnostic.code, 'LQ_UNSUPPORTED_EXPRESSION')
    assert.equal(diagnostic.location.line, 1)
    await fs.writeFile(path.join(config.componentsDir, 'Broken.tsx'), 'export default function Broken( {')
    const invalid = await inspectStudioProject(config)
    assert.equal(invalid.graphComplete, false)
    assert.ok(invalid.nodes.some((node) => node.filename === 'src/Leaf.tsx'))
    assert.ok(invalid.nodes.some((node) => node.filename === 'src/Broken.tsx'))
    assert.ok(invalid.diagnostics.length > 0)
    await assert.rejects(fs.stat(config.output), { code: 'ENOENT' })
  })
})

it('Inspector bounds source and generated content and compares full output hashes despite truncation', async () => {
  await fixture(async (config) => {
    const filename = path.join(config.componentsDir, 'Big.tsx')
    const source = (suffix) => `"use snippets"; export default function Big() { return <p>${'x'.repeat(40000)}${suffix}</p> }`
    await fs.writeFile(filename, source('a'))
    const first = await inspectStudioProject(config)
    await fs.writeFile(filename, source('b'))
    const second = await inspectStudioProject(config)
    assert.ok(first.nodes.find((node) => node.filename.endsWith('Big.tsx')).truncated)
    assert.ok(first.nodes.reduce((total, node) => total + node.content.length, 0) <= STUDIO_SOURCE_BUDGET)
    const before = first.project.outputs.find((file) => file.filename.endsWith('big.liquid'))
    const after = second.project.outputs.find((file) => file.filename.endsWith('big.liquid'))
    assert.equal(before.truncated, true)
    assert.equal(before.content, after.content)
    assert.notEqual(before.hash, after.hash)
    assert.ok(compareStudioOutputs(first.project.outputs, second.project.outputs).changed.includes('out/snippets/big.liquid'))
  })
})

it('Inspector rejects symlink sources, arbitrary file fields and mutation flags', async () => {
  await fixture(async (config) => {
    await fs.symlink(path.join(config.cwd, 'tsconfig.json'), path.join(config.componentsDir, 'Escape.ts'))
    const response = await makeStudioOperations(config).execute({ operation: 'inspect' })
    assert.equal(response.status, 'error')
    assert.equal(response.data, undefined)
    assert.match(response.diagnostics[0].message, /Symbolic links/)
    await assert.rejects(fs.stat(config.output), { code: 'ENOENT' })
  })
  assert.deepEqual(validateStudioRequest({ operation: 'inspect' }), { operation: 'inspect' })
  for (const request of [
    { operation: 'inspect', filename: '/etc/passwd' },
    { operation: 'inspect', source: 'x' },
    { operation: 'inspect', force: true },
  ])
    assert.throws(() => validateStudioRequest(request))
})

it('Impact is cycle-safe, diagnostics preserve occurrences and asset deltas use full UTF-8 sizes', () => {
  const nodes = [
    { filename: 'a', dependencies: ['b'] },
    { filename: 'b', dependencies: ['a'] },
    { filename: 'c', dependencies: ['a'] },
  ]
  assert.deepEqual(studioImpact(nodes, 'a'), { importers: ['b', 'c'], affected: ['b', 'c'] })
  const diagnostics = [
    {
      code: 'LQ_MULTIPLE_ERRORS',
      related: [
        {
          severity: 'error',
          code: 'LQ_UNSUPPORTED_EXPRESSION',
          phase: 'compile',
          filePath: 'a',
          message: 'one',
          location: { line: 1, column: 1 },
        },
        {
          severity: 'error',
          code: 'LQ_UNSUPPORTED_EXPRESSION',
          phase: 'compile',
          filePath: 'b',
          message: 'two',
          location: { line: 2, column: 1 },
        },
      ],
    },
  ]
  assert.equal(groupStudioDiagnostics(diagnostics).length, 1)
  assert.equal(groupStudioDiagnostics(diagnostics)[0].length, 2)
  assert.deepEqual(
    assetSizeDeltas([
      { filename: 'a.js', beforeBytes: 100, afterBytes: 120 },
      { filename: 'b.js', beforeBytes: 50, afterBytes: 0 },
      { filename: 'a.css', beforeBytes: 0, afterBytes: 20 },
    ]),
    [
      { extension: 'js', before: 150, after: 120 },
      { extension: 'css', before: 0, after: 20 },
    ],
  )
})

it('Automatic build review retains the last successful reference across failed analyses', () => {
  const response = (status, hash) => ({
    status,
    data: { outputFiles: ['a.js'], outputs: [{ filename: 'a.js', hash }], diagnostics: [] },
  })
  assert.equal(observeBuildReview(response('success', 'first')), undefined)
  assert.equal(observeBuildReview(response('error', 'failed')), undefined)
  assert.deepEqual(observeBuildReview(response('success', 'first')), { added: [], changed: [], removed: [] })
  assert.deepEqual(observeBuildReview(response('success', 'next')), { added: [], changed: ['a.js'], removed: [] })
})
