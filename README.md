# Liquidify 🚀

> **Status:** Alpha — `v1.1.0-alpha.6`

**Liquidify** is an advanced compiler that transforms **JSX/TSX** components into **Shopify Liquid** code, powered by Babel and esbuild. Write your Shopify theme sections and snippets using React-like syntax and let Liquidify compile them into production-ready `.liquid` files.

---

[![Sponsor](https://img.shields.io/badge/Sponsor-GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/levi5)

## ✨ Features

- ⚛️ Write Shopify sections and snippets using **TSX/JSX** syntax
- 🔄 **Directives-based** system (`"use react"`, `"use dom"`, `"use snippets"`) to control compilation behavior
- 🏝️ **React Islands** — embed interactive React components inside Liquid templates
- 📄 **Liquid-native components** — `DynamicBlock`, `RenderSnippet`, `RenderSvg`, `PaginateByLiquid`, `FormBlock`
- 👀 **Watch mode** for real-time compilation during development
- 🔎 **Local Studio** with a black/dark interface, build inspection, file comparisons and project health checks — [usage](docs/studio.md)
- 📡 **Live watch session** — run `liquidify build --watch --studio` to follow real rebuilds in Studio as they happen
- 🎨 **Sass support** — `.scss`/`.sass` imports are compiled for both theme CSS and island bundles (install `sass`, an optional peer dependency)
- ⚡ **esbuild** for blazing-fast JS bundling
- 🔧 Zero-config setup with sensible defaults

---

## 📦 Installation

```bash
npm install liquidify
# or
pnpm add liquidify
# or
yarn add liquidify
```

---

## 🚀 Quick Start

### 1. Initialize a new theme template (Recommended)

Generate a complete Shopify theme structure with the Liquidify starter theme:

```bash
npx liquidify init [project-name]
# or initialize in the current folder:
npx liquidify init
```

This creates:

- The full Liquidify starter theme (250+ files)
- Shopify theme folders (`layout/`, `templates/`, `sections/`, `snippets/`, `assets/`, `config/`, `locales/`)
- Default Shopify files (`theme.liquid`, `index.json`, `settings_schema.json`, `css-variables.liquid`)
- Liquidify components (sections, snippets, React islands)
- `liquidify.config.json` and `tsconfig.json` pre-configured
- English and Brazilian Portuguese locales

---

### 2. Or configure an existing project manually

Create a `liquidify.config.json` at the root of your Shopify theme project:

```json
{
  "componentsDir": "src/components",
  "output": "liquidify"
}
```

> Use `"output": "."` when the config lives at your Shopify theme root and compiled files should be written in place.

| Option          | Default          | Description                                  |
|-----------------|------------------|----------------------------------------------|
| `componentsDir` | `src/components` | Directory where your TSX/JSX components live |
| `output`        | `liquidify`      | Output directory (your Shopify theme root)   |
| `force`         | `false`          | Overwrite unmanaged output files             |
| `react`         | `{strictCsp:true}` | React runtime options (`strictCsp`, `islandCss`) |
| `cache`         | `true`           | Reuse the on-disk analysis cache between processes |

---

### 3. Run the compiler

```bash
# Build once
npx liquidify

# Watch mode (rebuilds on file changes)
npx liquidify --watch
# or alias:
npx liquidx --watch

# Use an explicit config file, skip the banner, or print the version
npx liquidify --config ./liquidify.config.json
npx liquidify --no-banner
npx liquidify --version

# Validate or preview without changing theme output
npx liquidify check --json --no-plugins
npx liquidify --dry-run
npx liquidify doctor

# Generate a component or validate compiled Liquid with installed Shopify CLI
npx liquidify generate section ProductHero
npx liquidify generate block PriceBadge
npx liquidify theme-check
```

---

## 🧩 Directives

Directives are string literals placed at the top of your component file to tell Liquidify how to compile it.

### Compilation mode

| Directive         | Output                           | Description                                       |
|-------------------|----------------------------------|---------------------------------------------------|
| `"use react"`     | Liquid + React Island JS bundle  | Interactive React component embedded in Liquid    |
| `"use react(#id)"`| Liquid + React Island JS bundle  | Same, with an explicit island root id             |
| `"use dom"`       | Liquid + plain JS bundle         | Vanilla JS component compiled via esbuild         |
| `"use dom:global"`| Liquid + plain JS bundle         | Vanilla JS evaluated in global scope              |
| `"use script"`    | Plain JS bundle only             | Script-only file (no Liquid output)               |

### Shopify theme folder

These select the destination folder inside the theme. Without one, the component is
compiled into `sections/`. They combine with `"use dom"`/`"use script"`, but not with
`"use react"`: React code is rejected in `sections/`, `blocks/` and `snippets/`, so
islands live in their own source folder (for example `src/components/islands/`) and
are rendered from a section.

| Directive        | Output folder | Description                                     |
|------------------|---------------|-------------------------------------------------|
| `"use sections"` | `sections/`   | Shopify section (default)                        |
| `"use blocks"`   | `blocks/`     | Shopify theme block                              |
| `"use snippets"` | `snippets/`   | Reusable Liquid snippet (no JS)                  |

---

## 📝 Usage Examples

### Liquid Section with React Island

```tsx
"use react"

export default function ProductCard() {
  const title = "{{ product.title }}"
  const price = "{{ product.price | money }}"

  return (
    <div className="product-card">
      <h2>{title}</h2>
      <p>{price}</p>
    </div>
  )
}
```

### Liquid Snippet

```tsx
"use snippets"

interface Props {
  heading: string
}

export default function SectionHeader({ heading }: Props) {
  return <h1 className="section-title">{heading}</h1>
}
```

### Vanilla JS Component

```tsx
"use dom"

export default function MobileMenu() {
  return (
    <nav id="mobile-menu">
      <button>Menu</button>
    </nav>
  )
}
```

---

## 🧱 Built-in Components

Import these from `liquidify` to use Liquid-native features inside your TSX:

```tsx
import {
  DynamicBlock,
  RenderSnippet,
  RenderSvg,
  PaginateByLiquid,
  FormBlock,
} from 'liquidify'
```

| Component           | Description                                                    |
|---------------------|----------------------------------------------------------------|
| `DynamicBlock`      | Renders a Liquid dynamic block (`{% content_for "blocks" %}`) |
| `RenderSnippet`     | Renders a Liquid snippet (`{% render 'snippet' %}`)           |
| `RenderSvg`         | Inlines an SVG via Liquid (`{% render 'icon-name' %}`)        |
| `PaginateByLiquid`  | Wraps content in a Liquid `{% paginate %}` block              |
| `FormBlock`         | Renders a Shopify `{% form %}` tag                            |
| `Raw`               | Outputs raw Liquid without escaping                            |
| `Fallback`          | Renders fallback content when a condition fails               |
| `UnlessBlock`       | Inverse of `if` block (`{% unless condition %}...{% endunless %}`) |
| `CaptureBlock`      | Captures output into a variable (`{% capture var %}...{% endcapture %}`) |
| `TablerowByLiquid`  | Iterates over an array in Liquid (`{% tablerow %}...{% endtablerow %}`) |
| `StylesheetBlock`   | Injects a CSS stylesheet into the page                        |
| `JavascriptBlock`   | Injects a JavaScript script into the page                     |

---

## React events and the Shopify theme editor

Strict CSP mode is enabled by default. See [event examples and Shopify section lifecycle](docs/react-events.md) for JSX handlers, registered Liquid actions, native DOM listeners, and cleanup when sections reload in the theme editor.

See [incremental compilation, output cleanup and import resolution](docs/compiler-build.md) for build and watch behavior.
See [expression compatibility](docs/expression-compatibility.md) for supported
JavaScript-to-Liquid translations and [example-store UI testing](docs/example-ui-testing.md)
for responsive layout and visual regression validation.

## ⚙️ Programmatic API

See [compiler API and plugins](docs/compiler-api.md), [CLI workflows](docs/cli-workflows.md)
and [validation results and remaining work](docs/engineering-validation.md).

The `liquidify/compiler` entry point also exports `compile()` for in-memory
compilation, `previewProject()` for safe output previews, and
`generateSchemaTypes()` for settings/block declarations.

You can use Liquidify programmatically in your own scripts:

```ts
import { makeLiquidifyBuilder } from 'liquidify'

const builder = makeLiquidifyBuilder({
  componentsDir: 'src/components',
  output: '.',
})

builder.on('build:start', () => console.log('Building...'))
builder.on('build:end', () => console.log('Done!'))
builder.on('error', (err) => console.error(err.message))

await builder.build()

// Optional: watch for file changes
builder.watch()
```

---

## 📁 Project Structure

```txt
your-shopify-theme/
├── src/
│   └── components/
│       ├── ProductCard.tsx     # "use react"
│       ├── MobileMenu.tsx      # "use dom"
│       └── SectionHeader.tsx   # "use snippets"
├── sections/                   # ← generated .liquid files
├── snippets/                   # ← generated .liquid files
├── assets/                     # ← generated .js bundles
└── liquidify.config.json
```

---

## 🛠️ CLI Reference

```txt
Usage:
  liquidify [options]
  liquidify init [directory] [options]

Commands:
  init [dir]      Initialize a new Shopify + Liquidify project template (default: .)
  build           Compile the project (default command)
  check           Validate compilation without writing files
  studio          Explore compiler operations in a read-only local UI
  doctor          Diagnose environment and project configuration
  theme-check     Run installed Shopify Theme Check on compiled output
  generate <kind> <name>  Create a section, block, snippet or island

Options:
  --template, -t  Accepted and normalized to the only template that ships: theme
  --watch, -w     Watch for file changes and rebuild automatically
  --force, -f     Force overwrite existing files during build or init
  --config <path> Use an explicit config file instead of auto-discovery
  --no-banner     Skip the startup banner (also disabled with --quiet, CI=1 or NO_COLOR=1)
  --quiet, -q     Minimal output (implies --no-banner)
  --json          Emit machine-readable JSON (NDJSON in watch mode)
  --dry-run       Preview output changes without writing files
  --no-plugins    Do not load or execute project plugins
  --concurrency <number>  Maximum concurrent files (1-64)
  --verbose       Show compiled and skipped file paths
  --profile       Show total and per-phase build time
  --explain       Explain why source entries were rebuilt
  --port <number> Studio port (default: 4174)
  --studio        Open Studio attached to a watch build (requires --watch)
  --studio-port <number>  Port for the attached Studio (default: 4174)
  --mode <name>   development or production (default: production)
  --sourcemap     Include inline JavaScript sourcemaps
  --version, -V   Show version
  --help, -h      Show help

Binaries: liquidify, liquidify-watch, liquidx, liquidx-watch
```

---

## 📜 License

Proprietary - all rights reserved. See LICENSE file.
