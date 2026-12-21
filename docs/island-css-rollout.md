# React island CSS rollout

This records how `react.islandCss` is meant to change over time. It is a plan, not
a commitment to a release date.

## Current state

`inline-js` is the default. An island's imported CSS is bundled into its JavaScript
and applied at runtime. Generated output is unchanged for every existing project:
the byte-stable example snapshot passes without a new baseline, so upgrading to this
version breaks nothing and requires no migration.

`asset` is available as opt-in. See
[React island stylesheets](compiler-build.md#react-island-stylesheets) for behavior
and [engineering validation](engineering-validation.md) for what was verified.

## Why the default is not switched yet

The strategy is validated by the ordinary suite, by the example browser scenario in
both CSP modes, by the UI screenshots and by the installed Shopify Theme Check on the
shipped theme in both strategies. None of that is a real storefront. Theme editor
section reloads, app embeds, third-party scripts and a live CDN are not reproduced by
the local harness, and the default affects every project at once.

## Stages

1. **Available, not default (now).** `asset` ships behind the option. Feedback and
   bug reports are collected while `inline-js` keeps producing identical output.
2. **Validated on a real store.** Run the shipped theme with `asset` on an actual
   Shopify store: check first paint without a flash of unstyled content, stylesheet
   caching across navigations, section reload in the theme editor, and a policy
   without `style-src 'unsafe-inline'`.
3. **Default switched in a following alpha.** Only after stage 2, and only in an
   alpha release, never in a patch. The change is announced as output-affecting:
   generated `assets/*.css` files appear and bundles shrink, so themes under review
   see a diff.

## What stays true after the switch

`inline-js` remains supported rather than deprecated. A tiny island whose stylesheet
is a few hundred bytes is legitimately cheaper inside the bundle than as an extra
request, and a project pinned to that trade-off keeps it by setting the option
explicitly.

## Open question for stage 3

Per-island extraction duplicates a rule shared by two islands into both files, the
same way their shared JavaScript is already duplicated between bundles. Grouping
stylesheets per consuming template would remove that duplication but lose per-island
caching. That choice should be settled with real cache data from stage 2, not
assumed in advance.
