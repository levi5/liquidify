import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { makeParser } from '#tests/helpers.mjs'
import { Liquid } from 'liquidjs'
import { compile } from '#dist/compiler.js'
import { structuredData, defaultErrors } from '#dist/index.js'

describe('TSX-first helpers (no Liquid-in-strings)', () => {
  it('raw() outputs without escape', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { raw } from 'liquidify'
export default function Article() {
  return <div>{raw(article.content)}</div>
}`,
      '/theme/src/components/snippets/Article.tsx',
    )
    assert.ok(component.html.includes('{{ article.content }}'))
    assert.ok(!component.html.includes('| escape'))
  })

  it('<Raw html={...} /> outputs without escape', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { Raw } from 'liquidify'
export default function Article() {
  return <Raw html={article.content} />
}`,
      '/theme/src/components/snippets/ArticleRaw.tsx',
    )
    assert.ok(component.html.includes('{{ article.content }}'))
  })

  it('t() maps to | t filter', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { t } from 'liquidify'
export default function Search() {
  return <p>{t('search.placeholder')}</p>
}`,
      '/theme/src/components/snippets/SearchT.tsx',
    )
    assert.ok(component.html.includes('| t'))
  })

  it('t() with params object maps to named args', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { t } from 'liquidify'
export default function Count() {
  return <span>{t('collection.products_count', { count: collection.products_count })}</span>
}`,
      '/theme/src/components/snippets/CountT.tsx',
    )
    assert.ok(component.html.includes('| t:'))
    assert.ok(component.html.includes('count:'))
  })

  it('imageUrl() with number maps to width', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { imageUrl } from 'liquidify'
export default function Card() {
  return <img src={imageUrl(product.featured_image, 700)} />
}`,
      '/theme/src/components/snippets/CardImg.tsx',
    )
    assert.ok(component.html.includes('image_url: width: 700'))
  })

  it('imageUrl() with options object maps pairs', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { imageUrl } from 'liquidify'
export default function Card() {
  return <img src={imageUrl(product.featured_image, { width: 700, height: 880 })} />
}`,
      '/theme/src/components/snippets/CardImgOpts.tsx',
    )
    assert.ok(component.html.includes('image_url:'))
    assert.ok(component.html.includes('width: 700'))
    assert.ok(component.html.includes('height: 880'))
  })

  it('TSX ternary in attribute compiles to {% if %} (no liquid string)', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
export default function Rec() {
  return <div data-recommendations-state={recommendations.performed && recommendations.products_count > 0 ? 'loaded' : 'fallback'} />
}`,
      '/theme/src/components/snippets/RecState.tsx',
    )
    assert.ok(!component.html.includes('&&'))
    assert.ok(
      component.html.includes(
        '{% if recommendations.performed != nil and recommendations.performed != false and recommendations.performed != 0 and recommendations.performed != "" %}',
      ),
    )
    assert.ok(component.html.includes('{% if recommendations.products_count > 0 %}loaded'))
  })

  it('json() outputs | json without escape', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { json } from 'liquidify'
export default function Data() {
  return <script type="application/json">{json(product)}</script>
}`,
      '/theme/src/components/snippets/DataJson.tsx',
    )
    assert.ok(component.html.includes('| json'))
  })

  it('ordinary string methods compile and render without Liquid syntax in TSX', async () => {
    const result = await compile(
      `'use snippets'
export default function Title() {
  return <h1 title={product.title.toUpperCase()}>{product.title.toUpperCase()}</h1>
}`,
      { filename: 'Title.tsx' },
    )
    assert.deepEqual(result.diagnostics, [])
    const html = await new Liquid({ strictFilters: true }).parseAndRender(result.liquid, { product: { title: 'a & b' } })
    assert.match(html, /title="A &amp; B"/)
    assert.match(html, />\s*A &amp; B\s*<\/h1>/)
  })

  it('typed Shopify helpers produce structured data and explicitly trusted error HTML', async () => {
    const parser = makeParser()
    const component = await parser.parse(
      `'use snippets'
import { structuredData, defaultErrors, raw } from 'liquidify'
export default function Product() {
  return <>
    <script type="application/ld+json">{structuredData(product)}</script>
    <p>{defaultErrors(form.errors)}</p>
    <div role="alert">{raw(defaultErrors(form.errors))}</div>
  </>
}`,
      '/theme/src/components/snippets/Product.tsx',
    )
    assert.match(component.html, /{{ product \| structured_data }}/)
    assert.match(component.html, /{{ form.errors \| default_errors \| escape }}/)
    assert.match(component.html, /role="alert">{{ form.errors \| default_errors }}/)
    const engine = new Liquid({ strictFilters: true })
    engine.registerFilter('structured_data', (product) => JSON.stringify({ name: product.title }))
    engine.registerFilter('default_errors', () => '<ul><li>Invalid email</li></ul>')
    const html = await engine.parseAndRender(component.html, { product: { title: 'Example' }, form: { errors: {} } })
    assert.match(html, /<script type="application\/ld\+json">{"name":"Example"}<\/script>/)
    assert.match(html, /<p>&lt;ul&gt;&lt;li&gt;Invalid email&lt;\/li&gt;&lt;\/ul&gt;<\/p>/)
    assert.match(html, /<div role="alert"><ul><li>Invalid email<\/li><\/ul><\/div>/)
  })

  it('Shopify value helpers reject missing, extra and spread arguments', async () => {
    for (const expression of [
      'structuredData()',
      'structuredData(product, product)',
      'structuredData(...product)',
      'defaultErrors()',
      'defaultErrors(form.errors, product)',
      'defaultErrors(...product)',
    ]) {
      const result = await compile(`'use snippets'; export default function Probe() { return <p>{${expression}}</p> }`, {
        filename: 'Probe.tsx',
      })
      assert.equal(result.liquid, undefined, expression)
      assert.ok(
        result.diagnostics.some((diagnostic) => diagnostic.code === 'LQ_UNSUPPORTED_EXPRESSION'),
        expression,
      )
    }
  })

  it('Shopify-only helpers do not pretend to execute Shopify filters in JavaScript', () => {
    assert.throws(() => structuredData({ title: 'Example' }), /requires Shopify Liquid rendering/)
    assert.throws(() => defaultErrors({ email: 'invalid' }), /requires Shopify Liquid rendering/)
  })
})
