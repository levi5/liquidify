import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { Liquid } from 'liquidjs'
import { makeLiquidifyBuilder } from '#dist/compiler.js'
import { SilentLogger } from '#dist/shared/logger.js'

const theme = path.resolve('resources/templates/theme')

export async function prepareExampleStore() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'liquidify-example-ui-'))
  for (const folder of ['assets', 'snippets', 'sections', 'layout', 'templates', 'config', 'locales'])
    await fs.cp(path.join(theme, folder), path.join(directory, folder), { recursive: true })
  const builder = makeLiquidifyBuilder(
    { cwd: theme, componentsDir: 'src/app', output: directory, force: true, react: { strictCsp: true } },
    { logger: new SilentLogger() },
  )
  try {
    await builder.build()
  } finally {
    await builder.dispose()
  }
  const stylesheets = []
  for (const folder of ['snippets', 'sections']) {
    for (const file of await fs.readdir(path.join(directory, folder))) {
      if (!file.endsWith('.liquid')) continue
      const filename = path.join(directory, folder, file)
      const source = await fs.readFile(filename, 'utf8')
      await fs.writeFile(filename, adaptShopifyTags(source, stylesheets))
    }
  }
  const engine = new Liquid({
    root: [path.join(directory, 'snippets'), path.join(directory, 'sections')],
    partials: path.join(directory, 'snippets'),
    extname: '.liquid',
    strictFilters: true,
  })
  const locale = JSON.parse(await fs.readFile(path.join(theme, 'locales/en.default.json'), 'utf8'))
  engine.registerFilter('t', (key, ...args) => {
    let value = key.split('.').reduce((current, part) => current?.[part], locale)
    if (value && typeof value === 'object') value = value.other ?? value.one
    if (typeof value !== 'string') throw new Error(`Missing example translation: ${key}`)
    for (const [name, replacement] of args.filter(Array.isArray)) value = value.replaceAll(`{{ ${name} }}`, String(replacement))
    return value
  })
  engine.registerFilter('asset_url', (name) => `/assets/${name}`)
  engine.registerFilter('stylesheet_tag', (url) => `<link rel="stylesheet" href="${url}">`)
  engine.registerFilter('script_tag', (url) => `<script src="${url}" defer></script>`)
  engine.registerFilter('image_url', (image) => (typeof image === 'string' ? image : image?.src))
  engine.registerFilter('money', (cents) => `$${(Number(cents) / 100).toFixed(2)}`)
  engine.registerFilter('default_errors', () => {
    throw new Error('Newsletter error rendering requires an explicit Shopify error fixture.')
  })
  engine.registerFilter('inline_asset_content', async (name) => fs.readFile(path.join(directory, 'assets', path.basename(name)), 'utf8'))
  engine.registerFilter('date', () => '2026')
  const settings = JSON.parse(await fs.readFile(path.join(theme, 'config/settings_data.json'), 'utf8')).current
  const images = ['liquidify-women.jpg', 'liquidify-men.jpg', 'liquidify-bag.jpg', 'liquidify-men-coat.jpg']
  const products = Array.from({ length: 8 }, (_, index) => ({
    id: index + 1,
    title: ['Everyday cotton shirt', 'Relaxed essential jacket', 'City shoulder bag', 'Everyday tailored coat'][index % 4],
    url: `/products/example-${index + 1}`,
    available: true,
    featured_image: { src: `/assets/${images[index % 4]}`, alt: 'Example store product' },
    images: [],
    price: 4990 + index * 1000,
    price_min: 4990 + index * 1000,
    price_max: 4990 + index * 1000,
    compare_at_price: 0,
    variants: [{ id: index + 1, title: 'Default Title', available: true }],
    metafields: { custom: { product_badges: { value: [] } } },
  }))
  const links = ['Women', 'Men', 'Accessories'].map((title) => ({ title, url: '/collections/all', links: [] }))
  const globals = {
    settings,
    shop: { name: 'Liquidify', currency: 'USD', email: 'store@example.test', policies: [] },
    request: { page_type: 'index', locale: { iso_code: 'en' } },
    routes: {
      root_url: '/',
      cart_url: '/cart',
      cart_add_url: '/cart/add',
      account_url: '/account',
      account_login_url: '/account/login',
      all_products_collection_url: '/collections/all',
      collections_url: '/collections',
      search_url: '/search',
      predictive_search_url: '/search/suggest',
    },
    cart: { currency: { iso_code: 'USD' }, item_count: 0, items: [] },
    linklists: { menu: { links }, footer: { links: [] } },
    collections: { all: { title: 'Everyday essentials', products } },
    product: {},
    form: {},
    canonical_url: 'http://127.0.0.1:4179/',
    page_title: 'Example store',
    current_page: 1,
    content_for_header: '',
  }
  async function renderSections(filename) {
    const definition = JSON.parse(await fs.readFile(path.join(theme, filename), 'utf8'))
    const rendered = []
    for (const id of definition.order) {
      const entry = definition.sections[id]
      const section = {
        ...entry,
        id,
        blocks: (entry.block_order ?? []).map((blockId) => ({ ...entry.blocks[blockId], id: blockId, shopify_attributes: '' })),
      }
      if (section.settings && typeof section.settings.collection === 'string' && globals.collections[section.settings.collection]) {
        section.settings.collection = globals.collections[section.settings.collection]
      }
      const html = await engine.renderFile(entry.type, { ...globals, section }, { globals })
      rendered.push(`<div id="shopify-section-${id}" class="shopify-section">${html}</div>`)
    }
    return rendered.join('\n')
  }
  const header = await renderSections('sections/header-group.json')
  const footer = await renderSections('sections/footer-group.json')
  const body = await renderSections('templates/index.json')
  const layout = (await fs.readFile(path.join(theme, 'layout/theme.liquid'), 'utf8'))
    .replace("{% sections 'header-group' %}", header)
    .replace("{% sections 'footer-group' %}", footer)
    .replace('</head>', `<style>${stylesheets.join('\n')}</style></head>`)
  const html = await engine.parseAndRender(layout, { ...globals, content_for_layout: body }, { globals })
  await fs.writeFile(path.join(directory, 'index.html'), html)
  return { directory, html }
}

function adaptShopifyTags(source, stylesheets) {
  return source
    .replace(/{%-?\s*schema\s*-?%}[\s\S]*?{%-?\s*endschema\s*-?%}/g, '')
    .replace(/{%-?\s*stylesheet\s*-?%}([\s\S]*?){%-?\s*endstylesheet\s*-?%}/g, (_, css) => {
      stylesheets.push(css)
      return ''
    })
    .replace(/{%-?\s*javascript\s*-?%}([\s\S]*?){%-?\s*endjavascript\s*-?%}/g, '<script>$1</script>')
    .replace(/{%-?\s*form\s+[^%]*%}/g, '<form id="FooterNewsletter" action="/contact" method="post">')
    .replace(/{%-?\s*endform\s*-?%}/g, '</form>')
}
