import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { loadConfig } from '#dist/infra/adapters/config/config-loader.js'
import { ValidationError } from '#dist/core/errors/validation-error.js'
import { buildLiquidContent } from '#dist/infra/adapters/generators/liquid/liquid-content.js'
import { createTemporaryDirectory } from '#tests/helpers/temp-directory.mjs'
import { runCli } from '#tests/helpers/cli-project.mjs'

const ISLAND = `"use react"

import './badge.css'

export default function Badge() {
  return <span className="badge">Badge</span>
}
`

const SECTION = `"use sections"

import Badge from '../islands/Badge'

export default function Shelf() {
  return (
    <div className="shelf">
      <Badge />
    </div>
  )
}
`

function createIslandProject(context, react) {
  const directory = createTemporaryDirectory('liquidify-island-css-')
  context.after(() => fs.rmSync(directory, { recursive: true, force: true }))
  fs.mkdirSync(path.join(directory, 'components/islands'), { recursive: true })
  fs.mkdirSync(path.join(directory, 'components/sections'), { recursive: true })
  fs.writeFileSync(path.join(directory, 'components/islands/Badge.tsx'), ISLAND)
  fs.writeFileSync(path.join(directory, 'components/islands/badge.css'), '.badge { color: rebeccapurple; }\n')
  fs.writeFileSync(path.join(directory, 'components/sections/Shelf.tsx'), SECTION)
  fs.writeFileSync(
    path.join(directory, 'liquidify.config.json'),
    JSON.stringify({ componentsDir: 'components', output: 'out', ...(react ? { react } : {}) }),
  )
  return directory
}

const read = (directory, relative) => fs.readFileSync(path.join(directory, 'out', relative), 'utf8')
const exists = (directory, relative) => fs.existsSync(path.join(directory, 'out', relative))

test('react.islandCss defaults to inlining island CSS in the bundle', (context) => {
  const directory = createIslandProject(context)
  const result = runCli(directory, ['--quiet'])
  assert.equal(result.status, 0, result.stderr)
  const script = read(directory, 'assets/badge.js')
  assert.match(script, /window\.__react_css_inject__\(/, 'default strategy keeps runtime injection')
  assert.match(script, /\.badge\{color:/, 'the stylesheet travels inside the bundle')
  assert.equal(exists(directory, 'assets/badge.css'), false, 'default strategy writes no CSS asset')
  assert.doesNotMatch(read(directory, 'sections/shelf.liquid'), /stylesheet_tag/)
})

test('react.islandCss "asset" extracts island CSS and links it from the consumer', (context) => {
  const directory = createIslandProject(context, { islandCss: 'asset' })
  const result = runCli(directory, ['--quiet'])
  assert.equal(result.status, 0, result.stderr)
  const script = read(directory, 'assets/badge.js')
  assert.doesNotMatch(script, /window\.__react_css_inject__\(/, 'asset strategy stops runtime injection')
  assert.doesNotMatch(script, /\.badge\{color:/, 'asset strategy keeps CSS out of the bundle')
  assert.match(read(directory, 'assets/badge.css'), /\.badge\{color:/)
  const section = read(directory, 'sections/shelf.liquid')
  assert.match(section, /\{\{ 'badge\.css' \| asset_url \| stylesheet_tag \}\}/)
  assert.ok(
    section.indexOf('stylesheet_tag') < section.indexOf('<div'),
    'the stylesheet tag precedes the markup so the CSS arrives before paint',
  )
})

test('extracted island CSS is removed from output when the source stops importing it', (context) => {
  const directory = createIslandProject(context, { islandCss: 'asset' })
  assert.equal(runCli(directory, ['--quiet']).status, 0)
  assert.equal(exists(directory, 'assets/badge.css'), true)
  fs.writeFileSync(path.join(directory, 'components/islands/Badge.tsx'), ISLAND.replace("import './badge.css'\n\n", ''))
  const rebuilt = runCli(directory, ['--quiet'])
  assert.equal(rebuilt.status, 0, rebuilt.stderr)
  assert.equal(exists(directory, 'assets/badge.css'), false, 'the orphaned CSS asset is swept')
  assert.doesNotMatch(read(directory, 'sections/shelf.liquid'), /stylesheet_tag/)
})

test('configuration rejects an unknown island CSS strategy', (context) => {
  const directory = createIslandProject(context, { islandCss: 'inline' })
  assert.throws(() => loadConfig(directory, undefined, { plugins: false }), ValidationError)
  const result = runCli(directory, ['check', '--json'])
  assert.equal(result.status, 1)
  const report = JSON.parse(result.stdout)
  assert.equal(report.status, 'error')
  assert.match(report.diagnostics[0].message, /react\.islandCss must be one of "inline-js", "asset"/)
  assert.equal(report.diagnostics[0].code, 'LQ_INVALID_CONFIG')
})

test('cssAssets render one deduplicated stylesheet tag per asset', () => {
  const content = buildLiquidContent(
    {
      name: 'Shelf',
      html: '<div></div>',
      script: '',
      liquidAssignments: [],
      hasScript: false,
      schema: {},
      blocksSchema: [],
      cssAssets: ['a.css', 'b.css'],
    },
    'shelf',
  )
  assert.equal(content.match(/stylesheet_tag/g).length, 2)
  assert.ok(content.indexOf("'a.css'") < content.indexOf("'b.css'"))
})
