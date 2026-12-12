import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'

test('RenderSnippet hoists filtered props before render and preserves their rendered values', async () => {
  const result = await compile(
    `"use snippets";
    export default function Probe() {
      const uid = section.id
      return <RenderSnippet slot="carousel" elementId={\`banner-hero-\${uid}\`} heading={section.settings.heading.toUpperCase()} literal={"AC | DC"} />
    }`,
    { filename: 'Probe.tsx' },
  )
  assert.deepEqual(result.diagnostics, [])
  const render = result.liquid.match(/{% render [\s\S]*?%}/)?.[0]
  assert.ok(render)
  assert.doesNotMatch(render, /\| append:|\| upcase/)
  assert.match(result.liquid, /{% assign \w+ = "banner-hero-" \| append: uid %}/)
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'liquidify-snippet-'))
  try {
    await fs.writeFile(path.join(directory, 'carousel.liquid'), '{{ elementId }}:{{ heading }}:{{ literal }}')
    const engine = new Liquid({ root: directory, extname: '.liquid', strictFilters: true })
    const output = await engine.parseAndRender(result.liquid, { section: { id: '123', settings: { heading: 'hello' } } })
    assert.equal(output.trim(), 'banner-hero-123:HELLO:AC | DC')
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})
