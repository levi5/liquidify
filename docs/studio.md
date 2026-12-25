# Liquidify Studio

Run `liquidify studio` in a theme directory, or select a config explicitly:

```sh
liquidify studio --config ./liquidify.config.json --port 4174
```

From this repository, use the actual example theme:

```sh
npm run build
npm run liquidify -- studio --config resources/templates/theme/liquidify.config.json
```

Open the printed `http://127.0.0.1:4174` URL. Use `--port 0` for an available
ephemeral port, `--json` for a machine-readable readiness message, and Ctrl+C
to stop the server.

## Live watch session

Studio can attach to a real watch build instead of waiting for manual runs:

```sh
liquidify build --watch --studio
liquidify build --watch --studio --studio-port 0
```

`--studio` requires `--watch` on a build that writes output; it is rejected for
`check`, `--dry-run` and the standalone `studio` command. `--json` adds a
`{"status":"studio","url":…}` line to the NDJSON stream.

The watch build keeps writing your theme and running your plugins. Studio's own
operations do not change: they still run in a separate in-memory worker with
plugins disabled and no file writes, which is why the badge reads
**READ ONLY · WATCH WRITES**.

The live strip above the action bar shows:

- The session state — connecting, live, building or attention — with the last
  event, such as the changed file or the duration of the last rebuild.
- **Watch activity**: the last 20 events, replayed from the server's last 50 on
  connect. Dropped older events are labelled.
- A stale notice when the theme is rebuilt on disk after the displayed result.
  It appears only when a result is on screen, not before the first run.
- **Re-run after each rebuild**, remembered per browser, and **Re-run now**.

Events carry counts only — files, rebuilt, skipped, outputs, error and warning
totals, duration and up to 50 output paths. Diagnostic messages and file
contents are never streamed; filenames and failure messages are truncated.

Auto re-run compiles the project **again** in the Studio worker; it does not
reuse the watch builder or read what the watch wrote. Expect two independent
compilations, and expect counts to differ from the terminal when your project
uses plugins, which Studio disables. Rebuild explanations still describe that
fresh Studio build, not the watch session's incremental decisions.

The stream is a Server-Sent Events response on `/api/events`, read with `fetch`
so the session token stays in a header. It requires the same token, Host and
Origin checks as every other API call, allows 8 concurrent connections, sends a
comment heartbeat every 15 seconds and drops a client that stops reading. When
the watch session stops, Studio says so and keeps working offline; it reconnects
up to five times after an unexpected disconnect.

## Operations

- **Theme inspector** is the default workspace. It discovers real theme sources,
  resolves local imports and builds generated output in memory. Unlike the
  standalone playground, it supports project imports, components and islands.
- **Compile TSX** accepts standalone Liquid-only TSX and displays generated
  Liquid, assets and diagnostics. Imports, custom JSX components and client
  directives are rejected in standalone mode. Project files load automatically;
  when there is no standalone draft, the first project source is selected.
  select a project TSX/JSX file to build the real project in memory with its
  imports instead. Project source is read-only in this view; edit it on disk and
  run again. The compiler-attributed Liquid output is shown when there is exactly
  one complete direct Liquid output. Project mappings are available only when
  the source and output previews are complete and match the build snapshot.
  Large source previews may be truncated; the build still reads the
  complete file. Generated scripts are displayed as text, never run.
- **Check project** compiles the selected theme in memory and displays output
  counts, diagnostics, phase timings and searchable rebuild explanations.
- **Preview changes** additionally lists planned create/update/delete operations.
  Filter by filename or operation, then expand an entry to compare before/after
  text with line numbers. The shared prefix/suffix stays unmarked; the changed
  middle region is highlighted (not a minimal line-by-line diff).
- **Project health** checks Node.js, source discovery, the output boundary,
  strict CSP and disabled plugins. These are local checks of the Studio session,
  not a replacement for Shopify Theme Check.

Each project operation creates a fresh builder. Rebuild explanations describe
that run, so `initial` reasons are expected; Studio's own operations are not an
incremental watch session, even when it is attached to one.

## Inspect a real component

1. Run **Theme inspector** and search for a component, stylesheet or local module.
2. **Source** shows read-only, numbered source and its classification.
3. **Generated** shows the component's exact Liquid/JS files and shared outputs,
   attributed by the compiler's generated manifest, not guessed filenames.
   For a dependency with no direct output, this shows affected components'
   outputs and explicitly labels the relationship as indirect.
4. **Impact** links direct dependencies, direct importers, transitive importers
   and potentially affected output paths. Select any linked file to navigate.
5. **Problems** shows diagnostics for that file; **Go to line** highlights the
   source location. Diagnostics above the workspace are grouped by code, phase
   and hint, retaining the individual messages and code frames.

Switch the explorer to **Generated outputs** to navigate in the opposite
direction: generated file → compiler contributors → source.
When compilation fails, the inspector retains discoverable sources and file
diagnostics. Parsing errors mark the dependency graph incomplete; an incomplete
impact list must not be treated as proof that a component is unused.

Dependency analysis reuses the compiler's static import/alias resolver. It does
not evaluate application code, infer dynamic import expressions, enumerate
Shopify template placements or prove that a component appears on a storefront.
External packages and files outside the selected project are not browsable.

## Review the next build

The inspector and project reports show:

- Planned creates, updates and deletions against the actual output on disk.
- Full UTF-8 byte changes for JS and CSS, even when text previews are truncated.
  These are raw output sizes, not gzip size, network traffic or runtime cost.
- Explicit unmanaged-overwrite, locally-modified-output and removal labels.
  Managed CSS/script aggregate regions are checked separately from surrounding
  user content, which the compiler preserves.
- Filterable, numbered before/after diffs. Internal build bookkeeping manifests
  are excluded from this list.
- An automatic comparison with the previous successful analysis in this browser
  session, using full-content hashes to detect changes beyond the text preview.
  Failed analyses do not replace the reference. Reloading starts a new session.

The inspector always **simulates** replacements in its in-memory filesystem so
conflicts do not hide generated output. Risk labels are still computed against
the original files and ownership manifest. This is not permission to overwrite
those files in a subsequent real build.

The automatic reference is not a deployed Shopify theme or a persisted successful
build. Changes against disk and changes against the session reference are
separate comparisons; the UI labels them accordingly.

## Workspace tools

### Liquid simulation

After compiling standalone TSX, place the cursor in a mapped expression to
highlight its generated Liquid, or click a mapped Liquid range to select its
source expression. Dynamic JSX attributes are highlighted as generated
attributes, not necessarily just the Liquid expression inside them. Mappings are deliberately partial: repeated/ambiguous
emissions are omitted and condition/loop mappings may cover only the opening
Liquid tag. Editing the source invalidates them. They do not trace execution.
The debugger's **Mapped expressions** list also lets you choose a mapping and
inspect the exact TSX/Liquid pair; at most 200 entries are listed.

In **Compile TSX**, compile a standalone component, then enter a JSON object in
**Liquid simulation** and select **Render with context**. Change the values and
render again to explore different cases. Editing the source invalidates the
compiled result until it is compiled again. Output is shown as text, never run
as HTML. The simulation runs in a disposable browser worker with a two-second
timeout; the context is not sent to the server or saved.
**Format JSON** validates and formats the current context without rendering it.

The bundled LiquidJS engine is a local approximation, not Shopify. Shopify tags,
filters, objects, snippets and platform behavior may be unsupported or differ;
unknown filters and tags report errors. This is not a TSX runtime comparison or
live breakpoint debugger. Verify results in a Shopify development theme.
LiquidJS is already a development dependency and is bundled only into the
Studio worker; it is not a new runtime dependency of the compiler.

After rendering, **Execution trace** replays up to 200 actual LiquidJS tag and
output events. Previous/Next shows the executed token, scope before and after,
and output produced by that event, and highlights its generated Liquid range.
Loop body events repeat for each iteration; non-executed branches do not produce
body events. Block events appear after their children, when the block completes.
Snapshots and event output are bounded; the original execution is not paused.
Shopify `schema`, `stylesheet`, and `javascript` blocks are skipped during local
rendering; their platform-managed behavior is not simulated.
The renderer adapter is isolated in `debug-trace.ts` because it wraps LiquidJS's
renderer API, which can change in future versions. It must be tested when
LiquidJS is upgraded.

The interaction follows the replay, variable timeline and output tracing ideas
described in the [DotLiquid debugger](https://dev.to/imdj/debug-dotliquid-templates-locally-with-the-vs-code-dotliquid-debugger-2eb3);
scope/source navigation draws on [Firefox's mapped scopes](https://firefox-source-docs.mozilla.org/devtools-user/debugger/using_the_debugger_map_scopes_feature/index.html).
Unlike those tools, this Studio trace does not yet provide breakpoints, stepping
through TSX, full Shopify semantics, or filter-by-filter values.

Studio uses a single black/dark appearance, independent of OS or previous browser
theme preferences. There is no light mode or theme selector. The logo is the same
asset used by the documentation site, bundled and served locally.
The compact navigation and side-by-side editor/output layout follow the
[VS Code workbench](https://code.visualstudio.com/docs/editing/userinterface)
rather than a dashboard of cards. Panes stack on smaller screens. Frontend assets
live in `tools/studio`.
The editor keeps a local draft keyed to the selected project/source directory.
Do not paste secrets into drafts. Browser storage is best-effort and may be
unavailable in private/restricted browsing.

Press **Ctrl+Enter** / **⌘+Enter** to run
the selected operation, or Tab in the editor to insert two spaces.

**Copy Liquid** copies standalone output; **Export JSON** downloads the current
operation report, including diagnostics, inspection and available preview text.
**Download .liquid** saves standalone compiler output. **Find in output**
highlights literal, case-insensitive matches (up to 1,000). Before searching, the
output toolbar shows line and UTF-8 byte counts. Downloads are user-requested
local files, not writes to the selected theme.

Open **Commands** or press **Ctrl+K / ⌘K** to search workspace actions.
Use arrow keys and Enter to choose a command; Escape closes the palette.

The sidebar retains the last eight completed runs in memory. Open a run to
restore its result and standalone source; historical project results are not
automatically refreshed. **Pin** a run as a baseline to compare it with subsequent
runs of the same operation. Standalone output highlights the changed region
(not a minimal line diff); project reports compare output paths, diagnostic counts
and elapsed time. Matching paths do not imply identical content. Elapsed time
includes worker startup and HTTP transport, so it is not a compiler benchmark.
History and its pinned baseline are cleared on reload or with **Clear**; they are
not persisted in browser storage. The independent automatic successful-analysis
reference lasts until reload.

Project reports include a searchable **Output inventory** with file-type filters.
It lists in-memory compiler output paths, not files published to Shopify.

**Check project** and **Preview changes** reject unmanaged conflicts by default. The explicit
“Simulate replacing unmanaged output files” checkbox allows previewing those
replacements without applying them. None of these operations writes generated
files, a manifest or configuration.

## Local security and limits

Studio binds only to IPv4 loopback, disables project plugins, forces strict CSP,
and serves only its predefined frontend assets. API calls require a random
session token; mutation requests also require the exact local Origin. Host and
Origin validation reject cross-origin access and DNS rebinding.

Requests are limited to 128 KiB. File comparison text is capped at 24,000
characters per side/file and 512,000 characters across file comparisons.
Source and generated-file inventories each have a separate 384,000-character
budget and 24,000-character per-file cap. Full byte sizes and generated-content
hashes are calculated before truncation. All truncated entries are marked,
including in exported reports. Generated HTML and scripts are inert text.

Source browsing is limited to 2,000 entries and 4,000 dependency candidates,
subject to stricter project build limits. Only discovered local JS/TS, CSS/SCSS
and JSON dependencies are browsable; symlinks, `node_modules`, `.git` and
out-of-project source reads are rejected or excluded. There is no arbitrary
file-read endpoint. Compiler execution still requires a trusted project, and
its normal dependency loading is not a security sandbox.

Operations run one at a time in cancellable
workers with a 30-second deadline and a 512 MiB old-generation heap limit.
Workers are a resource boundary, **not a sandbox**: only open trusted local
projects. Studio is not a hosted multi-user service or Shopify theme renderer.
Real Shopify Theme Check and development-store validation remain separate checks.

Responsive UI tests use the actual starter store in `resources/templates/theme`,
not the documentation demo. Run `pnpm test:example:ui` to verify both Studio and
the example storefront.
