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

## Operations

- **Theme inspector** is the default workspace. It discovers real theme sources,
  resolves local imports and builds generated output in memory. Unlike the
  standalone playground, it supports project imports, components and islands.
- **Compile TSX** accepts standalone Liquid-only TSX and displays generated
  Liquid, assets and diagnostics. Imports, custom JSX components and client
  directives are rejected. Generated scripts are displayed as text, never run.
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
that run, so `initial` reasons are expected; Studio is not an incremental watch
session.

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

Load a badge, price or collection-loop example from the editor toolbar. Replacing
an edited draft asks for confirmation. Press **Ctrl+Enter** / **⌘+Enter** to run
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
