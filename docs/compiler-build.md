# Compilation, imports and watch

## Incremental build

After the first `builder.build()`, the same instance reuses the runtime and recompiles components whose content or dependencies changed. Tracking covers local imports and reexports, dynamic imports with a literal path, `require()` with a literal path, and CSS/SCSS imports. Dependencies outside the components folder are also watched. Changes to the component registry may require rebuilding every component to refresh references and scripts.

Resolution does not follow dynamically computed paths nor changes in packages installed in `node_modules`.

## Build cache on disk

A new builder instance reads a cache written by earlier runs, so a separate
process skips import parsing and component scanning for sources whose content is
unchanged, and compiles nothing when no source changed. The cache stores analysis
only: source digests, import edges and scanned component metadata. It never
stores generated Liquid or JavaScript, which continue to come from the output
manifest.

It lives in `node_modules/.cache/liquidify` when the project has a `node_modules`
directory, and in the system temporary directory otherwise. Entries are keyed by
content digest and the whole file is discarded when the library version or build
options change, so changed sources, changed options and a newer library always
recompile. A missing, unreadable or corrupt cache file is ignored and the build
proceeds normally. Deleted or hand-edited output files are still detected by the
output manifest and regenerated, even when the cache reports no source change.

Because mtime is not consulted, touching a file without changing its content
does not recompile it. The directory keeps at most 32 snapshots and drops the
least recently written ones, so repeated option changes do not grow without
bound.

The cache is written only by builds that own the real filesystem. Builds that
receive an injected file system, such as Studio previews and `check`, neither
read nor write it. Set `"cache": false` in the configuration to disable it
everywhere.

Plugins no longer disable the cache by being present. The fingerprint includes
every configured plugin's name and the source of its `setup` function, so
editing a plugin discards the cached analysis. What matters then is the hooks it
registers:

| Plugin | Cache |
| --- | --- |
| Registers only `onBuildStart`, `onBuildEnd`, `onBuildError` or `onDispose` | Used. The hooks run on every build and `onBuildEnd` statistics still cover every discovered file, cached or not. |
| Registers `onGenerate` | Not used, because a cached file is never generated again and the hook would not run for it. |
| Registers `onGenerate` and declares `cacheable: true` | Used. Declare it only when the hook is a pure function of the component it receives and skipping it for an unchanged file is correct. |

A theme whose only plugin reports statistics therefore keeps incremental builds
across processes.

## Internal files and the Shopify CLI

Liquidify writes two internal files inside the theme: the output manifest and a
short-lived `.liquidify-refresh-*.tmp` that nudges watchers. The Shopify CLI
rejects names it does not recognise, so a build creates `.shopifyignore` when
the theme has none and appends only the patterns it is missing, leaving every
user entry untouched. A theme created by `liquidify init` already ships the
complete file, and builds on an injected file system write nothing.

Generated directories are created empty. Nothing is placed inside them to keep
them in git, because the Shopify CLI refuses to serve or push a theme holding a
`.gitkeep`.

`tsconfig.json` files found during a failed build stay on watch, including missing inherited files. Fixing or creating those files triggers a new compilation attempt.

To stop the watcher and wait for the observers to close:

```ts
await builder.dispose()
```

`disposeSync()` starts best-effort asynchronous cleanup for compatibility. Prefer
`await builder.dispose()` to wait for accepted builds and plugin cleanup.

See [the compiler API](compiler-api.md), [CLI workflows](cli-workflows.md) and
[engineering validation and remaining work](engineering-validation.md).

## Sass and the style pipeline

Imported `.scss` and `.sass` files are compiled before the CSS reaches either
output path: the aggregated theme CSS read from a component's imports, and the
stylesheet bundled into a `"use react"` island. Both go through one style
pipeline, so a single file produces the same CSS in a snippet and in an island.

Compilation requires the `sass` package in the project. It is an optional peer
dependency, so install it only when the theme uses Sass:

```sh
npm install --save-dev sass
```

Without it, an imported `.scss` fails with `LQ_INVALID_CONFIG` and a hint to
install the package or import plain CSS. A Sass syntax error fails with
`LQ_SYNTAX_ERROR`, the file, the line and a code frame. Plain `.css` imports
never enter the pipeline and are copied as they are.

`@use`, `@forward` and `@import` resolve relative to the importing stylesheet,
including the leading-underscore partial convention: `@use 'vars'` finds
`_vars.scss`. Those partials are tracked in the dependency graph, so editing one
rebuilds every component that reaches it, in watch mode and in incremental
builds. Partial names resolve only for stylesheet importers; JavaScript and TSX
imports keep their own resolution.

The pipeline composes ordered transforms and applies the ones that match the
file extension, passing the output of each as the input of the next, so a future
transform (a plugin hook, PostCSS) can be appended without changing either call
site.

## React island stylesheets

`react.islandCss` selects where the CSS imported by a `"use react"` component ends up.

| Value | Output |
| --- | --- |
| `inline-js` (default) | The CSS is bundled into the island's JavaScript and applied at runtime through `window.__react_css_inject__`. |
| `asset` | The CSS is written to `assets/<island>.css` and the consuming section, block or snippet links it with `{{ '<island>.css' \| asset_url \| stylesheet_tag }}`. |

```json
{
  "react": { "islandCss": "asset" }
}
```

With `asset`, the tag is emitted before the markup, so the stylesheet is requested
before the island renders instead of after its script executes. The browser can
cache it separately from the bundle, and the strategy does not depend on
`style-src 'unsafe-inline'`.

Which stylesheets a template links is derived from the island bundles it already
loads: the same transitive closure that emits `<script>` tags. A section that
renders an island through a snippet therefore links the island's CSS from the
snippet that renders it. Nested islands bundled into a parent contribute their CSS
to the parent's file, so a rule shared by two islands is written into both files,
exactly as shared JavaScript is duplicated between bundles today.

The default is not expected to stay `inline-js` forever; see
[island CSS rollout](island-css-rollout.md) for the staged plan.

Removing the CSS import, or the component, deletes the generated `.css` through the
ordinary manifest cleanup. An island whose bundle is not referenced by any template
does not get a stylesheet tag either; with `inline-js` its CSS would have travelled
inside a bundle nothing loads, so in both strategies such a component applies no
styles.

## Generated outputs and cleanup

Each completed build records the generated files in `.liquidify-manifest.json`, inside the output folder. Keep this file locally between builds; it must not be published to the theme nor versioned.

A manifest with invalid JSON, entries, hashes or paths aborts the build with a diagnostic identifying the manifest, before processing its registered outputs.

When a component is removed or renamed, the next build deletes old outputs registered in the manifest. A file is only deleted if its content still matches the generated version. Manually edited files and unregistered files are preserved. Cleanup also works after restarting the compiler.

Global scripts and shared CSS use sections delimited by `liquidify:start` and `liquidify:end` comments. Content outside those sections is preserved. Do not edit the managed sections by hand.

Old files created before the manifest was adopted are not deleted automatically. Old global references without the delimiters are also preserved; remove obsolete references once when migrating.

Component and runtime output writes are deferred until every selected component has compiled and passed validation. Compilation errors preserve the previous outputs. Write failures trigger a best-effort rollback, including the runtime and manifest. Each file is replaced atomically using a temporary file in the same directory; a process crash can still interrupt the multi-file commit. This is not a crash-safe filesystem transaction.

`assets/react-runtime.js` is tracked by its hash in the manifest. Unmanaged or manually modified runtimes are not overwritten unless `force` is enabled. An identical pre-existing runtime can be adopted without `force`.

The Node filesystem adapter rejects symbolic links at the output root and anywhere below it, including files, aggregate outputs and the manifest. Use real directories for generated output. These checks are not a sandbox against another process concurrently replacing directory entries; build in a workspace writable only by trusted users.

## Trusted plugins

Local and npm plugins execute with the same filesystem, network and process privileges as the compiler. The TypeScript loader is not a sandbox and imposes no execution timeout. Never build an untrusted config or load an untrusted plugin outside an isolated environment. TypeScript plugin imports resolve relative to the plugin file. Relative JavaScript/CommonJS dependencies work through Node's `require`; dependent TypeScript files need a compatible loader or must be precompiled.

`--no-plugins` disables loading before code execution. Local plugin references
must be simple names within `.plugins`; symlink escapes and filesystem path
references are rejected. npm references must be package names, optionally scoped.

## React island props and escaping

Static props preserve booleans, nulls, numbers (including negative numbers), objects and arrays. `undefined` is serialized as JSON `null`. Liquid variables and supported Liquid helper calls such as `t(...)` are serialized with the JSON filter and script-safe escaping. Unsupported expressions produce a diagnostic instead of silently becoming `true`. Object and array literals must contain static values.

The hydration hint accepts `eager`, `eager={true}` or `eager={false}`. Dynamic values are rejected.

JSON serialization is not HTML escaping. Values rendered in HTML text or attributes still need a final `escape`/`escape_once` filter, even after `json`. Raw HTML APIs remain explicit trust boundaries and must never receive unsanitized user content.

## Data and schema imports

The Liquid parser and the schema extractor share resolution of:

- Relative paths, `.ts`, `.tsx`, `.js`, `.jsx` extensions and `index` files.
- `compilerOptions.paths` aliases and `baseUrl` from the nearest `tsconfig.json`.
- Config inheritance via `extends` with a relative path.
- Named exports, default exports, named reexports and `export *`.
- Static objects and arrays, local identifiers, spreads and `as const`.

Cycles between imports and reexports produce a diagnostic. Static data resolution does not execute functions nor replace the JavaScript bundler. Tsconfig inheritance by package name and namespace exports are not part of this support.

Without `baseUrl`, `paths` targets are relative to the config declaring those aliases. An explicit `baseUrl`, including an inherited one, defines the base used by aliases.

## Expressions and diagnostics

Strings keep their literal punctuation and operators. Nested arithmetic uses temporary variables when needed to preserve evaluation order. Conditions combining `&&` and `||` become nested Liquid conditions.

`.find()` in expressions accepts an inline arrow function with a single simple parameter and an expression body or a block with a single `return`, e.g. `items.find(item => item.available)` or `items.find(item => { return item.available })`. Function references such as `items.find(predicate)` and callbacks with multiple statements are rejected with an explanatory message.

Syntax errors and `.find()` diagnostics include `filePath` and `location` with 1-based line and column. The CLI prints those positions when available. Colliding component names and reserved output files also raise errors instead of silently overwriting.
