# JavaScript expressions in Liquid output

Liquidify supports a subset of JavaScript in Liquid sections and snippets. A
successful parse must not silently discard unsupported call arguments. Calls
without a known translation now produce a diagnostic instead of emitting a raw
JavaScript call into Liquid. React/DOM browser logic is a separate target.

## String operations

- `.slice(start)` explicitly supplies a length to Liquid, preserving the tail
  instead of Liquid's default single-character slice.
- `.slice(start, end)` uses a length of `end - start`.
- Bounds must be integers; negative literal indices are rejected. Dynamic bounds
  are supported for the existing non-negative range workflow.
- `.substring()` supports constant non-negative integer bounds, swapping reversed
  bounds as JavaScript does. Use `.slice()` for dynamic bounds.
- `.replace(search, replacement)` uses `replace_first`.
- `.replaceAll(search, replacement)` uses `replace`.
- Replacement operations require a non-empty literal search string and a literal
  replacement. Regular expressions, callbacks, dynamic replacements and JavaScript
  `$` substitution patterns are rejected.
- `.split()` requires one literal separator. Implicit separators, limits and
  regular expressions are rejected.
- JavaScript sort comparators and `.toFixed()` are not supported. Prefer explicit
  Liquid sorting and Shopify money helpers.
- `Math.max()` and `Math.min()` accept exactly two plain arguments. Additional
  arguments and spreads fail rather than being ignored.

These restrictions describe the supported subset, not universal JavaScript/Liquid
equivalence. Unicode indexing, dynamic negative bounds, type coercion and other
engine differences still require care. The differential tests exercise supported
string cases by compiling TSX, rendering the generated Liquid and comparing the
result with JavaScript, rather than only snapshotting generated code.
