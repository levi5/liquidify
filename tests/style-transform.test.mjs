import { describe, it, test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { StylePipeline } from '#dist/application/services/style-pipeline.js'
import { createSassTransform } from '#dist/infra/adapters/styles/sass-transform.js'
import { ModuleResolver } from '#dist/infra/adapters/fs/module-resolver.js'
import { NodeFileSystem } from '#dist/infra/adapters/fs/node-file-system.js'
import { makeLiquidifyBuilder } from '#dist/index.js'

const repository = process.cwd()

function project(t, prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const componentsDir = path.join(root, 'src/components')
  const output = path.join(root, 'out')
  fs.mkdirSync(componentsDir, { recursive: true })
  fs.symlinkSync(path.join(repository, 'node_modules'), path.join(root, 'node_modules'), 'junction')
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'style-fixture', private: true }))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const write = (file, text) => {
    const destination = path.join(root, file)
    fs.mkdirSync(path.dirname(destination), { recursive: true })
    fs.writeFileSync(destination, text)
  }
  return { root, componentsDir, output, write }
}

describe('Style transform pipeline', () => {
  it('applies matching transforms in order and accumulates their dependencies', () => {
    const upper = {
      name: 'upper',
      extensions: ['.scss'],
      transform: ({ source }) => ({ css: source.toUpperCase(), dependencies: ['/a.scss'] }),
    }
    const suffix = {
      name: 'suffix',
      extensions: ['.SCSS', '.sass'],
      transform: ({ source }) => ({ css: `${source}/* done */`, dependencies: ['/b.scss'] }),
    }
    const pipeline = new StylePipeline([upper, suffix])
    assert.deepEqual(pipeline.extensions, ['.scss', '.sass'])
    assert.equal(pipeline.handles('/theme/a.scss'), true)
    assert.equal(pipeline.handles('/theme/a.SASS'), true)
    assert.equal(pipeline.handles('/theme/a.css'), false)
    assert.deepEqual(pipeline.transform({ filename: '/theme/a.scss', source: 'a{}' }), {
      css: 'A{}/* done */',
      dependencies: ['/a.scss', '/b.scss'],
    })
  })

  it('returns plain CSS untouched when no transform matches', () => {
    const pipeline = new StylePipeline([createSassTransform(repository)])
    assert.equal(pipeline.handles('/theme/a.css'), false)
    assert.deepEqual(pipeline.transform({ filename: '/theme/a.css', source: '.a{color:red}' }), {
      css: '.a{color:red}',
      dependencies: [],
    })
  })

  it('compiles Sass and reports loaded partials as dependencies', (t) => {
    const { root, write } = project(t, 'liquidify-sass-unit-')
    write('src/components/_vars.scss', '$brand: #0a0;')
    write('src/components/card.scss', "@use 'vars' as v;\n.card { color: v.$brand; &:hover { opacity: .5; } }")
    const transform = createSassTransform(root)
    const result = transform.transform({
      filename: path.join(root, 'src/components/card.scss'),
      source: fs.readFileSync(path.join(root, 'src/components/card.scss'), 'utf8'),
    })
    assert.match(result.css, /\.card \{\n {2}color: #0a0;\n\}/)
    assert.match(result.css, /\.card:hover \{\n {2}opacity: 0\.5;\n\}/)
    assert.deepEqual(
      result.dependencies.map((file) => path.basename(file)),
      ['_vars.scss'],
    )
  })

  it('reports Sass syntax errors with code, phase and location', (t) => {
    const { root, write } = project(t, 'liquidify-sass-error-')
    write('src/components/bad.scss', '.card {\n  color: red\n')
    const transform = createSassTransform(root)
    try {
      transform.transform({ filename: path.join(root, 'src/components/bad.scss'), source: '.card {\n  color: red\n' })
      assert.fail('expected a Sass failure')
    } catch (error) {
      assert.match(error.message, /Sass failed to compile bad\.scss/)
      assert.equal(error.code, 'LQ_SYNTAX_ERROR')
      assert.equal(error.phase, 'compile')
      assert.equal(typeof error.location?.line, 'number')
    }
  })

  it('asks for the sass package when the project does not provide it', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'liquidify-sass-missing-'))
    t.after(() => fs.rmSync(root, { recursive: true, force: true }))
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'no-sass', private: true }))
    const transform = createSassTransform(root)
    try {
      transform.transform({ filename: path.join(root, 'a.scss'), source: '.a { color: red; }' })
      assert.fail('expected a missing dependency failure')
    } catch (error) {
      assert.match(error.message, /requires the "sass" package/)
      assert.equal(error.code, 'LQ_INVALID_CONFIG')
      assert.match(error.hint, /npm install --save-dev sass/)
    }
  })
})

test('Sass partial names resolve only for style importers', () => {
  const resolver = new ModuleResolver(new NodeFileSystem())
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'liquidify-sass-resolve-'))
  try {
    fs.writeFileSync(path.join(root, '_vars.scss'), '$a: 1;')
    fs.writeFileSync(path.join(root, 'entry.scss'), "@use 'vars';")
    fs.writeFileSync(path.join(root, 'Entry.tsx'), 'export default () => null')
    assert.equal(resolver.resolve('vars', path.join(root, 'entry.scss')), path.join(root, '_vars.scss'))
    assert.equal(resolver.resolve('./vars', path.join(root, 'entry.scss')), path.join(root, '_vars.scss'))
    assert.equal(resolver.resolve('vars', path.join(root, 'Entry.tsx')), null)
    assert.equal(resolver.resolve('sass:color', path.join(root, 'entry.scss')), null)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

describe('Sass in a real build', () => {
  it('compiles Sass for Liquid output, islands and rebuilds when a partial changes', async (t) => {
    const { componentsDir, output, write } = project(t, 'liquidify-sass-build-')
    write('src/components/_vars.scss', '$brand: #0a0;\n$space: 8px;')
    write(
      'src/components/card.scss',
      "@use 'vars' as v;\n.card {\n  color: v.$brand;\n  padding: v.$space * 2;\n  .card__title { font-weight: 700; }\n}",
    )
    write(
      'src/components/Card.tsx',
      '"use snippets"\nimport "./card.scss"\nexport default function Card(){return <div class="card"><p class="card__title">x</p></div>}',
    )
    write(
      'src/components/Widget.tsx',
      '"use react"\nimport "./card.scss"\nexport default function Widget(){return <div className="card">island</div>}',
    )
    const builder = makeLiquidifyBuilder({ componentsDir, output, cache: false })
    t.after(() => builder.disposeSync())
    await builder.build()

    const css = fs.readFileSync(path.join(output, 'assets/global.css'), 'utf8')
    assert.match(css, /\.card \{/)
    assert.match(css, /color: #0a0/)
    assert.match(css, /padding: 16px/)
    assert.match(css, /\.card \.card__title/)
    assert.doesNotMatch(css, /\$brand|@use/)

    const island = fs.readFileSync(path.join(output, 'assets/widget.js'), 'utf8')
    assert.match(island, /\.card\{color:#0a0;padding:16px\}/)
    assert.doesNotMatch(island, /\$brand/)

    write('src/components/_vars.scss', '$brand: #00f;\n$space: 8px;')
    const next = makeLiquidifyBuilder({ componentsDir, output, cache: false })
    t.after(() => next.disposeSync())
    const result = await next.build()
    assert.deepEqual(result.rebuilt.map((file) => path.basename(file)).sort(), ['Card.tsx', 'Widget.tsx'])
    assert.match(fs.readFileSync(path.join(output, 'assets/global.css'), 'utf8'), /color: #00f/)
    assert.match(fs.readFileSync(path.join(output, 'assets/widget.js'), 'utf8'), /color:#00f/)
  })
})
