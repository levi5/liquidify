import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compile } from '#dist/compiler.js'
import { ErrorCollector } from '#dist/core/errors/error-collector.js'
import { ValidationError } from '#dist/core/errors/validation-error.js'
import { errorDiagnostic } from '#dist/application/services/diagnostics.js'

test('syntax and unsupported expressions expose stable codes, phases and hints', async () => {
  const syntax = await compile('export default function Broken( {', { filename: 'Broken.tsx' })
  assert.equal(syntax.diagnostics[0].code, 'LQ_SYNTAX_ERROR')
  assert.equal(syntax.diagnostics[0].phase, 'parse')
  assert.ok(syntax.diagnostics[0].hint)
  const result = await compile(
    '"use snippets"; export default function Card() { return <p>{product.price.toFixed(product.precision)}</p> }',
  )
  assert.equal(result.diagnostics[0].code, 'LQ_UNSUPPORTED_EXPRESSION')
  assert.equal(result.diagnostics[0].phase, 'transform')
  assert.equal(result.diagnostics[0].related[0].code, 'LQ_UNSUPPORTED_EXPRESSION')
})

test('CSP failures have their own diagnostic identity', async () => {
  const result = await compile('"use react"; export default function Card() { return <button onClick="alert(1)" /> }')
  assert.equal(result.diagnostics[0].code, 'LQ_CSP_INLINE_HANDLER')
  assert.equal(result.diagnostics[0].phase, 'transform')
  assert.match(result.diagnostics[0].hint, /registerLiquidifyAction/)
})

test('aggregate diagnostics preserve individual error identities across files', () => {
  const first = new ErrorCollector()
  first.add(new ValidationError('first', '/a.tsx', { line: 2, column: 3 }, { code: 'LQ_UNSUPPORTED_EXPRESSION', phase: 'transform' }))
  const all = new ErrorCollector()
  all.add(first.toError())
  all.add(new ValidationError('second', '/b.tsx'))
  const diagnostic = errorDiagnostic(all.toError())
  assert.equal(diagnostic.code, 'LQ_MULTIPLE_ERRORS')
  assert.equal(diagnostic.related.length, 2)
  assert.equal(diagnostic.related[0].code, 'LQ_UNSUPPORTED_EXPRESSION')
  assert.equal(diagnostic.related[0].filePath, '/a.tsx')
  assert.equal(diagnostic.related[1].code, 'LQ_VALIDATION_FAILED')
})

test('plain failures and cancellation use explicit fallback codes', async () => {
  assert.equal(errorDiagnostic(new Error('unexpected')).code, 'LQ_BUILD_FAILED')
  const result = await compile('export const a = 1', { signal: AbortSignal.abort() })
  assert.equal(result.diagnostics[0].code, 'LQ_ABORTED')
})

test('unsupported TSX constructs identify the source location and an actionable alternative', async () => {
  const cases = [
    ['<div {...props} />', /spread attributes/, /explicitly/],
    ['<div {...{ [key]: value }} />', /Computed keys/, /static names/],
    ['<div {...{ ...props }} />', /Spread elements/, /explicitly/],
    ['<div>{items.map(renderItem)}</div>', /inline arrow callback/, /inline arrow/],
    ['<div>{product.title.padStart(5)}</div>', /padStart/, /helper/],
  ]
  for (const [jsx, message, hint] of cases) {
    const source = `"use snippets";\nexport default function Card() {\n  return ${jsx}\n}`
    const result = await compile(source, { filename: 'Card.tsx' })
    const diagnostic = result.diagnostics[0]
    assert.equal(diagnostic.code, 'LQ_UNSUPPORTED_EXPRESSION', jsx)
    assert.equal(diagnostic.phase, 'transform', jsx)
    assert.match(diagnostic.message, message, jsx)
    assert.match(diagnostic.hint, hint, jsx)
    assert.match(diagnostic.filePath, /Card\.tsx$/, jsx)
    assert.equal(diagnostic.location.line, 3, jsx)
    assert.ok(diagnostic.location.column > 1, jsx)
  }
})
