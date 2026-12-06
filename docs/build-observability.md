# Build observability

CLI and future developer tools consume the same public project-build result.
Observation does not write extra files or change compilation decisions.

```ts
const result = await builder.build()
console.log(result.inspection?.phases)
console.log(result.inspection?.rebuilds)
```

## Timings

`phases` is an ordered array of `{ phase, durationMs }`. Durations are wall-clock
measurements, not CPU time, and reset before every accepted build. `durationMs`
on the outer result also includes orchestration outside the measured phases.

| Phase | Boundary |
| --- | --- |
| `plugins:start` | Plugin setup/start hooks |
| `discovery` | Source file discovery |
| `dependencies` | Import graph, source hashes and incremental planning |
| `registry` | Component/island registry scan |
| `prepare` | Output manifest and missing-output detection |
| `runtime` | Cached/new shared runtime and staging |
| `compile` | Concurrent source reads, parsing, validation, bundling and staging |
| `publish` | Publishing the output transaction and refresh sentinel |
| `plugins:end` | Statistics and end hooks, only when subscribed |

These are project-level phases. `compile` does not separately measure Babel,
each file, or each esbuild bundle. Cached runtime preparation may take almost no
time. Failed operations retain a diagnostic phase; partial timings are not
currently returned as a failed build report.

## Why an entry rebuilt

`rebuilds` contains `{ filePath, kind, trigger? }` for rebuilt source entries:

| Kind | Meaning |
| --- | --- |
| `initial` | The entry has not been successfully built by this builder |
| `source-changed` | Its source changed since the last successful build |
| `dependency-changed` | A transitive dependency changed or disappeared |
| `imports-changed` | Resolution changed even though source text did not |
| `registry-changed` | The island registry invalidated an otherwise unchanged entry |
| `missing-output` | An unchanged entry needs a missing generated file restored |

For a dependency change, `trigger` identifies the original changed dependency.
Each entry reports one primary reason, not every path through a dependency graph.
Direct source changes take precedence over propagated causes. Cycles terminate.
Planning state advances only after a successful publish.

An unchanged rebuild has an empty `rebuilds` array. New CLI processes have new
in-memory caches, so running two separate CLI builds can report `initial` twice.
Use a persistent builder or watch mode to inspect incremental reasons.

```sh
liquidify --watch --explain --profile
liquidify check --json --no-plugins
liquidify --dry-run --explain
```

## Diagnostics

Compiler-produced diagnostics include `code`, `phase` and optional `hint`.
File/line/column/code frames remain available. Aggregate failures include
`related` diagnostics so clients need not parse an English summary.

| Code | Meaning |
| --- | --- |
| `LQ_SYNTAX_ERROR` | TSX parsing failed |
| `LQ_UNSUPPORTED_EXPRESSION` | A checked call cannot be translated safely |
| `LQ_CSP_INLINE_HANDLER` | A string JSX handler violates strict CSP |
| `LQ_INVALID_CONFIG` | Configuration reading, validation or plugin resolution failed |
| `LQ_VALIDATION_FAILED` | Other validation failure |
| `LQ_MULTIPLE_ERRORS` | More than one collected failure; inspect `related` |
| `LQ_ABORTED` | The operation was cancelled |
| `LQ_BUILD_WARNING` | A warning emitted by the build logger |
| `LQ_BUILD_FAILED` | Unexpected/unclassified build failure |

Specific identities are assigned at their source, never guessed from message
text. Existing third-party diagnostic objects may omit metadata; the TypeScript
fields remain optional for compatibility. Messages and hints are for people.
Codes and kinds are for integrations. More specific codes can be added later.
