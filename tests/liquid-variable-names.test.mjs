import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'

const engine = new Liquid({ strictFilters: true })

async function compileProbe(source) {
  const result = await compile(`"use snippets"; ${source}`, { filename: 'Probe.tsx' })
  assert.deepEqual(result.diagnostics, [])
  for (const match of result.liquid.matchAll(/{%\s*(?:assign|capture|for)\s+([a-zA-Z_$][\w$]*)/g)) {
    assert.match(match[1], /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/)
  }
  return result.liquid
}

test('Liquid locals become snake_case without changing HTML class attributes, properties or strings', async () => {
  const liquid = await compileProbe(`
    export default function Probe() {
      const className = product.className
      const labelText = "className stays literal"
      return <p className={className}>{labelText}:{product.labelText}:{className}</p>
    }
  `)
  assert.match(liquid, /assign class_name = product.className/)
  assert.match(liquid, /assign label_text = "className stays literal"/)
  const html = await engine.parseAndRender(liquid, { product: { className: 'card', labelText: 'external' } })
  assert.match(html, /class="card"/)
  assert.match(html, /className stays literal:external:card/)
  assert.doesNotMatch(html, /className=/)
})

test('destructured props preserve their public camelCase names and defaults', async () => {
  for (const declaration of [
    'export const Probe = ({ className = "fallback", labelText }) => { return <p className={className}>{labelText}</p> }',
    'export default function Probe({ className = "fallback", labelText }) { return <p className={className}>{labelText}</p> }',
  ]) {
    const liquid = await compileProbe(declaration)
    assert.match(liquid, /assign class_name = className/)
    assert.match(liquid, /assign label_text = labelText/)
    const supplied = await engine.parseAndRender(liquid, { className: 'custom', labelText: 'hello' })
    assert.match(supplied, /class="custom"/)
    assert.match(supplied, />\s*hello\s*<\/p>/)
    assert.match(await engine.parseAndRender(liquid, { labelText: 'hello' }), /class="fallback"/)
  }
})

test('normalization avoids collisions with existing snake_case bindings and free references', async () => {
  const liquid = await compileProbe(`
    export default function Probe() {
      const itemName = "first"
      const item_name = "second"
      const otherName = "third"
      return <p>{itemName}:{item_name}:{otherName}:{other_name}</p>
    }
  `)
  const html = await engine.parseAndRender(liquid, { other_name: 'external' })
  assert.match(html, />\s*first:second:third:external\s*<\/p>/)
})

test('generated temporaries avoid collisions with user bindings', async () => {
  const liquid = await compileProbe(`
    export default function Probe() {
      const liquidify_attribute_0 = "kept"
      return <p title={product.title.toUpperCase()}>{liquidify_attribute_0}</p>
    }
  `)
  assert.match(liquid, /assign liquidify_attribute_0 = "kept"/)
  assert.match(await engine.parseAndRender(liquid, { product: { title: 'hello' } }), /title="HELLO">\s*kept\s*<\/p>/)
})

test('snippet argument names retain the TSX component contract', async () => {
  const liquid = await compileProbe(`
    export default function Probe() {
      const headingText = product.title
      return <RenderSnippet slot="card" headingText={headingText} className="card" />
    }
  `)
  assert.match(liquid, /render 'card', headingText: heading_text, className: 'card'/)
})
