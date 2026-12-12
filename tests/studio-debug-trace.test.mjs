import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTraceEngine } from '#dist/presentation/studio/client/debug-trace.js'

test('trace records real assignment, branch, loop scopes and output without changing rendering', async () => {
  const template = '{% assign count = 2 %}{% if show %}{% for item in items %}{{ item }}{% endfor %}{% endif %}{{ count }}'
  const trace = createTraceEngine()
  assert.equal(await trace.engine.parseAndRender(template, { show: true, items: ['A', 'B'] }), 'AB2')
  const assign = trace.events.find((event) => event.token.includes('assign'))
  assert.equal(JSON.parse(assign.after).count, 2)
  const outputs = trace.events.filter((event) => event.token === '{{ item }}')
  assert.deepEqual(
    outputs.map((event) => JSON.parse(event.before).item),
    ['A', 'B'],
  )
  assert.deepEqual(
    outputs.map((event) => event.output),
    ['A', 'B'],
  )
  assert.equal(
    trace.events.some((event) => template.slice(event.start, event.end) !== event.token),
    false,
  )
  const falseBranch = createTraceEngine()
  await falseBranch.engine.parseAndRender(template, { show: false, items: ['A'] })
  assert.equal(
    falseBranch.events.some((event) => event.token === '{{ item }}'),
    false,
  )
})

test('trace is bounded while renderer completes and partial loading is blocked', async () => {
  const trace = createTraceEngine()
  assert.equal((await trace.engine.parseAndRender('{% for x in (1..250) %}{{ x }}{% endfor %}')).includes('250'), true)
  assert.equal(trace.events.length, 200)
  assert.equal(trace.truncated(), true)
  await assert.rejects(createTraceEngine().engine.parseAndRender("{% render 'unsafe' %}"), /unavailable/)
})

test('Shopify metadata blocks are skipped without hiding unsupported runtime tags', async () => {
  const trace = createTraceEngine()
  assert.equal(
    await trace.engine.parseAndRender(
      '<p>{{ product.title }}</p>{% stylesheet %}p{color:red}{% endstylesheet %}{% schema %}{"name":"x"}{% endschema %}',
      { product: { title: 'Sale' } },
    ),
    '<p>Sale</p>',
  )
  await assert.rejects(createTraceEngine().engine.parseAndRender('{% stylesheet %}broken'), /endstylesheet/)
  await assert.rejects(createTraceEngine().engine.parseAndRender('{% mystery %}'), /mystery/)
})
