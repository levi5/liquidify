import { it } from 'node:test'
import assert from 'node:assert/strict'
import { studioConversion } from '#dist/application/services/studio-conversion.js'
import { diagnosticNextStep } from '#dist/application/services/diagnostic-guidance.js'

const node = (filename, kind, extra = {}) => ({
  filename,
  kind,
  entry: false,
  dependencies: [],
  content: '',
  bytes: 0,
  truncated: false,
  ...extra,
})

const output = (filename, sources) => ({
  filename,
  sources,
  shared: sources.length > 1,
  bytes: 0,
  hash: filename,
  content: '',
  truncated: false,
})

it('Reports direct Liquid and script conversions with their generated files', () => {
  const section = studioConversion(node('src/Page.tsx', 'section'), [output('sections/page.liquid', ['src/Page.tsx'])], new Set(), true)
  assert.equal(section.target, '.liquid')
  assert.deepEqual(section.outputs, ['sections/page.liquid'])

  const script = studioConversion(
    node('src/theme.ts', 'script'),
    [output('assets/theme.js', ['src/theme.ts']), output('snippets/script-global.liquid', ['src/theme.ts'])],
    new Set(),
    true,
  )
  assert.equal(script.target, '.js + .liquid')
  assert.equal(script.outputs.length, 2)
})

it('Explains shared stylesheets and bundled modules instead of implying missing output', () => {
  const stylesheet = studioConversion(
    node('src/card.css', 'stylesheet'),
    [output('assets/global.css', ['src/Card.tsx', 'src/Page.tsx'])],
    new Set(['src/card.css', 'src/Card.tsx', 'src/Page.tsx']),
    true,
  )
  assert.equal(stylesheet.target, 'shared CSS')
  assert.match(stylesheet.detail, /merged into assets\/global\.css/)
  assert.deepEqual(stylesheet.outputs, ['assets/global.css'])

  const module = studioConversion(
    node('src/helpers.ts', 'module'),
    [output('assets/card.js', ['src/Card.tsx'])],
    new Set(['src/helpers.ts', 'src/Card.tsx']),
    true,
  )
  assert.equal(module.target, 'bundle')
  assert.match(module.detail, /No standalone output by design/)
  assert.deepEqual(module.outputs, ['assets/card.js'])
})

it('Gives a concrete next action when output is genuinely missing or the build failed', () => {
  assert.equal(studioConversion(node('src/Empty.tsx', 'snippet'), [], new Set(), true).target, 'not converted')
  assert.match(studioConversion(node('src/Empty.tsx', 'snippet'), [], new Set(), true).detail, /directive/)
  assert.equal(studioConversion(node('src/card.css', 'stylesheet'), [], new Set(), true).target, 'shared CSS')
  assert.match(studioConversion(node('src/card.css', 'stylesheet'), [], new Set(), true).detail, /Import this file/)
  assert.equal(studioConversion(node('tsconfig.json', 'configuration'), [], new Set(), true).target, 'config')
  assert.equal(studioConversion(node('src/Page.tsx', 'section'), [], new Set(), false).target, 'unavailable')
})

it('Every diagnostic code exposes an actionable next step and keeps explicit hints', () => {
  assert.match(diagnosticNextStep({ code: 'LQ_SYNTAX_ERROR', phase: 'parse' }), /syntax/)
  assert.match(diagnosticNextStep({ code: 'LQ_CSP_INLINE_HANDLER' }), /registerLiquidifyAction/)
  assert.match(diagnosticNextStep({ code: 'LQ_INVALID_CONFIG' }), /liquidify doctor/)
  assert.equal(diagnosticNextStep({ code: 'LQ_SYNTAX_ERROR', phase: 'parse', hint: 'Custom hint' }), 'Custom hint')
  assert.match(diagnosticNextStep({ phase: 'dependencies' }), /import path/)
  assert.match(diagnosticNextStep({}), /build again/)
})
