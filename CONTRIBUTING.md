# Contributing

Before opening or updating a pull request, run the same dependency installation,
lint, and type checks used by CI:

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
```

Run `pnpm format` to fix formatting issues, then run `pnpm lint` again. CI also
runs tests and additional example checks.

The workspace shares the root `pnpm-lock.yaml`. If dependency updates produce a
broken or outdated lockfile, run `pnpm install --no-frozen-lockfile` from the
repository root, review and commit the resulting lockfile, and verify it with
`pnpm install --frozen-lockfile`. Do not disable the frozen-lockfile check in CI.
