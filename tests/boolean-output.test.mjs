import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'
import { stripHtmlAndWhitespace } from '#tests/helpers/html.mjs'

const engine = new Liquid({ strictFilters: true })

async function compileProbe(body) {
  const result = await compile(`"use snippets"; export default function Probe() { ${body} }`, { filename: 'Probe.tsx' })
  assert.deepEqual(result.diagnostics, [])
  return result.liquid
}

async function renderExpression(expression, product) {
  const liquid = await compileProbe(`return <p>{${expression}}</p>`)
  assert.doesNotMatch(liquid, /{{[^}]* (?:==|!=|>=|<=|>|<) /)
  const html = await engine.parseAndRender(liquid, { product })
  return html.replace(/^\s*<p>\s*|\s*<\/p>\s*$/g, '').trim()
}

test('comparison output renders boolean values using conditional tags', async () => {
  for (const price of [0, 2, 5]) {
    const product = { price }
    for (const operator of ['>', '<', '>=', '<=', '===', '!==', '==', '!=']) {
      const expected = {
        '>': price > 2,
        '<': price < 2,
        '>=': price >= 2,
        '<=': price <= 2,
        '===': price === 2,
        '!==': price !== 2,
        '==': price === 2,
        '!=': price !== 2,
      }[operator]
      assert.equal(await renderExpression(`product.price ${operator} 2`, product), String(expected))
    }
  }
})

test('negated output preserves comparisons, mixed conditions and JavaScript falsy values', async () => {
  for (const price of [null, false, 0, '', 2, 5]) {
    const product = { price, available: true }
    assert.equal(await renderExpression('!product.price', product), String(!price))
    assert.equal(await renderExpression('!!product.price', product), String(!!price))
    assert.equal(await renderExpression('!(product.price > 2)', product), String(!(price > 2)))
    assert.equal(await renderExpression('!(product.price > 2 && product.available)', product), String(!(price > 2 && product.available)))
  }
})

test('comparison operands hoist filters before evaluating the condition', async () => {
  assert.equal(await renderExpression('product.price + 1 > 2', { price: 2 }), 'true')
  assert.equal(await renderExpression('product.title.toLowerCase() === "a"', { title: 'A' }), 'true')
  assert.equal(await renderExpression('product.title.trim() !== "a"', { title: ' a ' }), 'false')
})

test('boolean assignments and helper arguments never assign a comparison directly', async () => {
  const liquid = await compileProbe(`
    const expensive = product.price > 2
    const unavailable = !(product.price > 2)
    return <p>{json(expensive)}:{json(unavailable)}:{json(product.price > 2)}</p>
  `)
  assert.doesNotMatch(liquid, /{% assign [^%]* (?:==|!=|>=|<=|>|<) /)
  assert.doesNotMatch(liquid, /{{[^}]* (?:==|!=|>=|<=|>|<) /)
  for (const price of [1, 5]) {
    const html = await engine.parseAndRender(liquid, { product: { price } })
    assert.equal(stripHtmlAndWhitespace(html), `${price > 2}:${!(price > 2)}:${price > 2}`)
  }
})

test('pipes in JSX string expressions remain literal text and attribute values', async () => {
  const liquid = await compileProbe('return <p title={"AC | DC & friends"}>{"AC | DC & friends"}</p>')
  assert.doesNotMatch(liquid, /{{/)
  assert.match(liquid, /title="AC \| DC &amp; friends"/)
  assert.match(liquid, />\s*AC \| DC &amp; friends\s*<\/p>/)
})

test('constant template literals preserve pipes in output, assignments and attributes', async () => {
  const liquid = await compileProbe('const label = `AC | DC`; return <p title={`AC | DC`}>{`AC | DC`}:{label}</p>')
  const html = await engine.parseAndRender(liquid)
  assert.match(html, /title="AC \| DC"/)
  assert.match(html, />\s*AC \| DC:AC \| DC\s*<\/p>/)
})

test('explicit Liquid strings remain supported after removing implicit pipe expressions', async () => {
  const liquid = await compileProbe('return <p title={"{{ product.title | upcase }}"}>{"{{ product.title | upcase }}"}</p>')
  const html = await engine.parseAndRender(liquid, { product: { title: 'example' } })
  assert.match(html, /title="EXAMPLE"/)
  assert.match(html, />\s*EXAMPLE\s*<\/p>/)
})

test('comparison-like text inside a string is not treated as a boolean condition', async () => {
  assert.equal(await renderExpression('!("a > b")', {}), 'false')
  assert.equal(await renderExpression('!("x contains y")', {}), 'false')
})

test('negated comparisons remain valid in conditional markup and attributes', async () => {
  const liquid = await compileProbe('return <p data-small={!(product.price > 2)}>{!(product.price > 2) ? "small" : "large"}</p>')
  assert.doesNotMatch(liquid, /{% if [^%]*> 2 == /)
  for (const price of [1, 5]) {
    const html = await engine.parseAndRender(liquid, { product: { price } })
    assert.match(html, new RegExp(`data-small="${price <= 2}"`))
    assert.match(html, new RegExp(`>\\s*${price <= 2 ? 'small' : 'large'}\\s*</p>`))
  }
})
