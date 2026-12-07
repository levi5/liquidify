# Example store UI validation

UI validation must use the compiled example store in
`resources/templates/theme`, not the documentation site's simulated StoreDemo.

```sh
pnpm install --frozen-lockfile
sudo apt-get install -y fonts-noto-core fonts-liberation
pnpm exec playwright install chromium
pnpm test:example:ui
```

The fixture copies the shipped theme to a temporary directory, compiles its real
TSX components, renders its homepage, header/footer groups and snippets, and
serves its actual CSS, JavaScript and images on loopback. Source files are never
overwritten. Products, cart responses and translations are deterministic.

The suite checks mobile (390px), tablet (768px) and desktop (1440px):

- Page width, section ordering, usable hero dimensions and horizontal overflow.
- Real product carousel hydration and eight rendered slides.
- Broken images, failed requests and uncaught JavaScript errors.
- Cart drawer bounds, Escape dismissal and restored trigger focus.
- Full-page and open-cart screenshots against reviewed baselines.
- Studio's black interface and bundled site logo, standalone output, draft
  persistence, clipboard/export actions, build inspection, bounded file comparisons
  and local health checks against the real example theme.

The fixture servers use ports 4179 (storefront) and 4180 (Studio). Override them
without stopping another local session:

```sh
EXAMPLE_UI_PORT=4279 STUDIO_UI_PORT=4280 pnpm test:example:ui
```

Failures retain screenshots, visual diffs and Playwright traces under
`test-results/example-ui`. CI uploads these artifacts.

## Reviewing visual changes

```sh
pnpm test:example:ui:update
pnpm test:example:ui
```

Inspect every changed image in `tests/ui/snapshots` before accepting a baseline.
Updating snapshots is not a fix for overflow, missing assets or broken
interactions. Use Playwright's locked Chromium version on Linux for the checked-in
baselines. `CHROME_BIN` optionally selects another browser for local debugging,
but its screenshots may differ.

Linux screenshot runs use `tests/ui/fonts.conf` to resolve `system-ui` to Noto
Sans, matching the reviewed Studio baselines. Install the font packages above
before running or updating screenshots; Chromium's dependencies alone do not
provide Noto Sans. `FONTCONFIG_FILE` can override this configuration for debugging.

## Scope and limitations

LiquidJS renders the compiled Liquid with a small explicit Shopify adapter:
asset/image URLs, money, translations, section groups, forms and stylesheet/script
tags. Unknown filters fail instead of being silently ignored. Schema blocks are
removed only in the isolated test fixture; compiled production output is unchanged.

This validates the real example theme's local layout and runtime, not Shopify's
server implementation, live store data, checkout, authentication, or newsletter
submission. Real Theme Check and a Shopify development store remain separate
release gates. Other example pages and interactive states should extend this
suite, rather than create a parallel mock storefront.
