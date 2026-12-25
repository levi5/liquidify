# Engineering validation and follow-up

## Implemented boundaries

- Build lifecycle, pipeline, file pool, diagnostics and plugin hooks are separate
  application services. Watchers implement a core port; the builder imports no CLI
  implementation. The old CLI build module remains a compatibility reexport.
- Parser/bundler/registry/dependency contracts are injected into the pipeline.
- CLI commands, reports, session/config reload and initialization are separate files.
- Project preview delegates writes to an overlay rather than duplicating compilation.
- Atomic synchronous/asynchronous writing is isolated from the filesystem adapter.

## Performance work

Import syntax and directives are cached by filename and source content. Resolution
is refreshed so changed tsconfig aliases remain visible. Removed imports are pruned.
Change propagation uses reverse edges and one source digest per node, not repeated
concatenation/hashing of each entry's complete transitive source closure.
Statistics reuse discovered files and cached directives and run only when subscribed.
Output I/O uses asynchronous Node operations while retaining atomic replacement.

Run `pnpm benchmark:example` after installing dependencies. The benchmark compiles
the bundled example into an isolated temporary directory, then measures five
unchanged rebuilds. It reports cold time, warm median/samples and process RSS.
It does not deploy or change the example source.

A local sequential comparison against baseline `e42c4a0`, on Node 24.21.0:

| Metric | Baseline | Updated |
| --- | ---: | ---: |
| Initial build | 1789 ms | 1784 ms |
| Unchanged rebuild median | 391 ms | 133 ms |
| Process RSS after runs | 357 MiB | 303 MiB |

## Module resolution caching

Phase timings showed module resolution, not bundling, dominating unchanged
rebuilds: `dependencies` accounted for 160 ms of a 178 ms rebuild, with 997
`candidates` calls costing 105 ms and 733 `resolve` calls costing 77 ms, while
Babel parsed nothing. Every alias lookup reparsed `tsconfig.json`.

`ModuleResolver` now memoizes parsed tsconfig objects by file content, so a
changed configuration still reparses while repeated lookups do not. Relative and
absolute specifier candidate lists are memoized by specifier and importer
directory, which is pure path arithmetic and independent of configuration.
Alias candidates are recomputed per call so that an edited `paths` mapping takes
effect; a first attempt that also cached those lists returned stale aliases and
was caught by a regression test before shipping. Candidate caching never caches
file existence, so created and deleted files remain visible, and unreadable
configurations keep reporting the same validation error and file.

`ImportGraphBuilder` reuses the shared `ContentMemo` instead of its own
content-comparison map.

On Node 24.21.0, `pnpm benchmark:example` moved from a 150 ms to a 63 ms warm
rebuild median, with the `dependencies` phase at 24 ms. The cold build changed
from 1794 ms to 1684 ms, where `registry` (645 ms) and `compile` (621 ms) remain
the dominant phases. Persistent disk caching across processes and reusable
esbuild contexts are still not implemented.

## Persisted build analysis

A fresh process rebuilt all 71 example components even when the output was
already current, because planning state lived only in memory. Phase timings of
that repeated cold build were `dependencies` 285 ms, `registry` 634 ms and
`compile` 650 ms, where registry scanning is expensive because it parses and
bundles each island to collect its assets.

Source digests, import edges, entry lists, import specifiers and scanned
component metadata are now written to `node_modules/.cache/liquidify`, or the
system temporary directory when the project has no `node_modules`. Everything is
keyed by content digest and the file is rejected when the stored fingerprint,
library version, library build stamp or build options differ. Cache hits are
re-registered into the next snapshot; a first iteration lost them and alternated
between fast and slow runs.

On Node 24.21.0, repeating the example build in a new process went from 1712 ms
to 210 ms with nothing to rebuild, and a real content change in one component
rebuilt it and its dependent in 360 ms. Phases on a reused cache are
`dependencies` 87 ms, `registry` 77 ms and `compile` 0 ms.

The cache stores analysis, never generated output, and is only written by builds
that own the real filesystem: injected file systems, such as Studio previews and
`check`, and configured plugins disable it because a plugin can change output
without any source change. Deleted or hand-edited output is still detected by the
output manifest, which is covered by a regression test alongside corrupt cache
files, option changes and `cache: false`.

These are single-machine observations, not performance budgets or guarantees.
Cold-build performance did not meaningfully change in this sample.

## Validation

The ordinary suite includes the example's five build/regression scenarios and a
full CLI scenario: initialize the shipped theme, build it with its configured
statistics plugin, and check it without modifying the real manifest.

Regression coverage includes public build serialization/disposal, config/syntax
watch recovery, argument/JSON/quiet behavior, preview stale cleanup, plugin trust
boundaries, asynchronous atomic writes, schema types/limits and schema validation.
The earlier validation recorded 313 passing tests, clean typechecks and an audit
without known vulnerabilities. These are historical observations, not a guarantee
about a later dependency lockfile or source revision.
Shopify CLI invocation is contract-tested with a fixture executable; running real
Shopify Theme Check requires that CLI to be installed separately.

`pnpm test:example:theme-check` now copies the shipped theme into a temporary
directory, compiles its current TSX sources and invokes the installed Shopify CLI.
It copies the theme's `.theme-check.yml`, reports errors and warning counts, and
fails on either so the starter stays clean without hiding checks. CI installs the
verified CLI version and runs this additional gate.
The filter/starter follow-up removes generated `where_exp`, adds category image
dimensions, removes duplicate schema locale keys and supplies gift-card
translations in both shipped languages. Reusable snippets without an in-theme
consumer are listed explicitly under `OrphanedSnippet.ignore`.

Studio browser tests copy tracked starter files into a temporary workspace and
reuse installed dependencies. Existing generated files in a developer's checkout
therefore cannot change preview counts or visual baselines, and tests never need
to delete those files from the original project.

The separate `pnpm test:example:browser` scenario exercises the shipped theme's
current components (`ProductProvider`, `QuantitySelector`, `MiniCart` and the
composable Swiper islands) in both legacy and strict CSP modes. It checks
quantity updates, cart submission, success feedback, section replacement and
slider reinitialization.

The reliability follow-up adds differential Liquid rendering tests with
fast-check, event subscriber-count regressions, AST-based CSP validation and
example-store visual testing. See [example UI validation](example-ui-testing.md)
for the required real-example layout and screenshot workflow.
`pnpm test:example:installed` additionally packs the library, initializes the
shipped theme outside the workspace, installs its own dependencies, and runs
build, TypeScript validation and check without borrowing root node_modules.

Local follow-up validation on Node 24.21.0 recorded 322 passing ordinary tests,
passing library/runtime/theme typechecks, an independently installed theme build
and six responsive screenshot/layout tests. Both workspace and standalone web
frozen-lockfile installs succeed. Updating glob and its minimatch resolution
removed the known dependency audit findings at the time of validation.

The observability follow-up records 338 passing ordinary tests and the same six
passing example-store UI checks, without updating visual baselines. Inspection
reports, diagnostic metadata and explanation/profile CLI output are covered by
16 focused regression tests. Parser call validation and CLI report/help
formatting were extracted into small modules.

## React island stylesheets

`react.islandCss` adds an `asset` strategy that writes an island's imported CSS to
`assets/<island>.css` and links it with `stylesheet_tag` from the template that
loads the island's bundle, reusing the existing transitive script closure instead of
a separate graph. The default stays `inline-js`, so generated output is unchanged
unless the option is set; the byte-stable example snapshot passes without updating
its baseline.

Local validation on Node 24.21.0 recorded 442 passing ordinary tests (six of them
covering this option), passing library/runtime/theme typechecks, the independently
installed theme scenario, the example browser scenario in legacy and strict CSP
modes, and 36 passing Studio/example UI checks without updated screenshots.
Building the shipped theme in both strategies and running the installed Shopify
Theme Check reported 60 files inspected with no offenses in each.
Per-island extraction duplicates a rule shared by two islands into both files, in
the same way their shared JavaScript is already duplicated between bundles.

## Source mapping coverage

`compile()` previously discarded every mapping for a source containing the word
`import`. Emissions are attributed to the file whose parsing context produced
them, so the entry file's own ranges are reported while any other file's
emissions are excluded. Mappings still require the emitted text to occur exactly
once in the output, which is what makes a reported range sound.

Local validation on Node 24.21.0 after that change recorded 443 passing ordinary
tests (one new case compiling a source with a resolvable import), clean
lint/typechecks, the byte-stable example snapshot, 36 passing Studio/example UI
checks without updated screenshots, and no vulnerabilities in `pnpm audit`.

## Not completed by this iteration

These items require further implementation/validation and must not be described
as shipped:

- Reusable esbuild contexts for changing virtual React entries. Bundling still
  uses `build()` for every island, which is what a first build spends most of its
  time on. Persisted analysis now removes that cost from later processes, but a
  genuinely first build is unchanged.
- Complete TSX-to-Liquid source mapping and fine-grained parser/bundler profiling.
  Opt-in partial mappings exist for `compile()` and Studio project previews,
  including sources that declare imports, but ambiguous or preprocessed emissions
  are still omitted and CLI build diagnostics do not consume them. Bundled
  JavaScript keeps its ordinary maps. Project-level per-phase wall-clock timing is
  available through [build observability](build-observability.md).
- Plugin import-resolution/source-transform middleware; current hooks cover
  lifecycle and parsed-component generation.
- Complete Shopify schema conformance. Local checks now validate known setting
  types, range/select/radio defaults, duplicate IDs, preset references and limits;
  official Theme Check remains an additional validator.
- Verifying a real Shopify store.

Build limits and safe-path checks are safeguards, not a sandbox. Trusted plugins
retain host privileges. A separate process can race filesystem checks in a shared
writable workspace; use an isolated, trusted build directory.

Generated-output discovery excludes nested output folders and dependency/git
directories. Build refresh sentinels use unique names, preserving user-owned
`.refresh` files. GitHub Actions are pinned to verified commit SHAs; Dependabot
retains npm coverage for the root/web workspaces and updates action pins.

The subsequent source-style migration is described in [source conventions](code-style.md).
Library/theme/web imports use aliases, published JavaScript/declarations are
rewritten to relative paths, and the web production build also passes.
