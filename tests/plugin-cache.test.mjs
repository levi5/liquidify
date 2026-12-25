import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeLiquidifyBuilder } from '#dist/index.js'
import { SilentLogger } from '#dist/shared/logger.js'

function project(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const componentsDir = path.join(root, 'src/components')
  const output = path.join(root, 'out')
  fs.mkdirSync(componentsDir, { recursive: true })
  fs.writeFileSync(path.join(componentsDir, 'Card.tsx'), '"use snippets"\nexport default function Card(){return <div class="card">x</div>}')
  fs.writeFileSync(
    path.join(componentsDir, 'Badge.tsx'),
    '"use snippets"\nexport default function Badge(){return <span class="badge">y</span>}',
  )
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return { root, componentsDir, output }
}

async function buildOnce(t, { componentsDir, output, plugins }) {
  const builder = makeLiquidifyBuilder({ componentsDir, output, plugins }, { logger: new SilentLogger() })
  t.after(async () => {
    await builder.dispose().catch(() => undefined)
  })
  return await builder.build()
}

function observational(seen) {
  return {
    name: 'observer',
    setup(context) {
      context.onBuildEnd((stats) => seen.push(stats.total))
    },
  }
}

function mutating(seen, cacheable) {
  return {
    name: 'mutator',
    cacheable,
    setup(context) {
      context.onGenerate((component) => {
        seen.push(component.name)
        component.css = `${component.css ?? ''}.plugin{color:red}`
      })
    },
  }
}

describe('Build cache and plugins', { timeout: 120000 }, () => {
  it('reuses the cache for a plugin that only observes the build', async (t) => {
    const { componentsDir, output } = project(t, 'liquidify-plugin-cache-observer-')
    const seen = []
    const first = await buildOnce(t, { componentsDir, output, plugins: [observational(seen)] })
    assert.equal(first.rebuilt.length, 2)
    const second = await buildOnce(t, { componentsDir, output, plugins: [observational(seen)] })
    assert.equal(second.rebuilt.length, 0, 'an observational plugin must not force a full rebuild')
    assert.deepEqual(seen, [2, 2], 'statistics cover every discovered file, cached or not')
  })

  it('keeps the cache off for a plugin that can change generated output', async (t) => {
    const { componentsDir, output } = project(t, 'liquidify-plugin-cache-mutator-')
    const seen = []
    await buildOnce(t, { componentsDir, output, plugins: [mutating(seen)] })
    const second = await buildOnce(t, { componentsDir, output, plugins: [mutating(seen)] })
    assert.equal(second.rebuilt.length, 2, 'onGenerate must run again for every component')
    assert.equal(seen.length, 4)
    assert.match(fs.readFileSync(path.join(output, 'snippets/card.liquid'), 'utf8'), /\.plugin\{color:red\}/)
  })

  it('reuses the cache when a mutating plugin declares itself cacheable', async (t) => {
    const { componentsDir, output } = project(t, 'liquidify-plugin-cache-declared-')
    const seen = []
    await buildOnce(t, { componentsDir, output, plugins: [mutating(seen, true)] })
    const second = await buildOnce(t, { componentsDir, output, plugins: [mutating(seen, true)] })
    assert.equal(second.rebuilt.length, 0)
    assert.equal(seen.length, 2, 'cached files are skipped, which is what the declaration allows')
  })

  it('discards the cache when the plugin implementation changes', async (t) => {
    const { componentsDir, output } = project(t, 'liquidify-plugin-cache-changed-')
    const seen = []
    await buildOnce(t, {
      componentsDir,
      output,
      plugins: [{ name: 'mutator', cacheable: true, setup: (context) => context.onGenerate((component) => seen.push(component.name)) }],
    })
    const second = await buildOnce(t, {
      componentsDir,
      output,
      plugins: [
        {
          name: 'mutator',
          cacheable: true,
          setup: (context) =>
            context.onGenerate((component) => {
              seen.push(component.name)
              component.css = '.changed{color:blue}'
            }),
        },
      ],
    })
    assert.equal(second.rebuilt.length, 2, 'a different plugin body must invalidate the cached analysis')
    assert.match(fs.readFileSync(path.join(output, 'snippets/card.liquid'), 'utf8'), /\.changed\{color:blue\}/)
  })
})
