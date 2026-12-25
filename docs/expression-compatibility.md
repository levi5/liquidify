# JavaScript expressions in Liquid output

Liquidify supports a subset of JavaScript in Liquid sections and snippets. A
successful parse must not silently discard unsupported call arguments. Calls
without a known translation now produce a diagnostic instead of emitting a raw
JavaScript call into Liquid. React/DOM browser logic is a separate target.

## Boolean values

Comparisons (`==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=`) and negation
(`!`) use Liquid conditional tags when rendered. Assignments and helper arguments
materialize their result in a temporary boolean variable rather than emitting a
comparison inside `assign` or `{{ ... }}`. Filtered comparison operands are
assigned before the condition. This preserves the supported boolean result, not
JavaScript's full cross-type coercion rules.

## Write TSX, not Liquid strings

Use normal supported JavaScript expressions for ordinary logic and string
operations. Use imported, typed helpers for Shopify-specific formatting:

```tsx
import { t, money, date, structuredData, defaultErrors, raw } from 'liquidify'

<h1>{product.title.toUpperCase()}</h1>
<p>{money(product.price)}</p>
<button aria-label={t('header.open_menu')}>{t('header.open_menu')}</button>
<span>{date('now', '%Y')}</span>
<script type="application/ld+json">{structuredData(product)}</script>
<div role="alert">{raw(defaultErrors(form.errors))}</div>
```

The compiler generates the Liquid syntax; authors do not need to write pipes,
tags or `{{ ... }}` for these operations. Shopify-specific helpers are not a
promise of equivalent browser-side execution. `structuredData()` and
`defaultErrors()` require Shopify rendering and throw if executed as ordinary
JavaScript. HTML output remains escaped by default; `raw()` explicitly opts into
trusted HTML, such as Shopify's generated form errors.

### Literal strings and optional escape hatches

JSX string expressions and constant template literals containing `|` are literal
text, including in attributes. They are no longer inferred to be Liquid filters.
For example, `{"AC | DC"}` renders `AC | DC`.

Migrate existing implicit filter strings to a normal expression or typed helper:

```tsx
// Before: implicit filter string
{"product.title | upcase"}

// After: ordinary TSX
{product.title.toUpperCase()}
```

Explicit `{{ ... }}` and `{% ... %}` strings remain deliberate Liquid escape
hatches. Attribute output still receives HTML escaping. The legacy unquoted
single-brace filter syntax with filter arguments remains supported through
preprocessing; new TSX should prefer supported helper calls.

### Imported constants

An imported binding used as a value in Liquid output is replaced by its exported
value when that value is a string, number or boolean and the module resolves
statically, so `{LABEL}` renders `Sale` instead of the undefined Liquid variable
`LABEL`. Callee, property and JSX name positions are untouched, so imported
helpers keep their filter translation. Imports that resolve to objects or arrays,
or that cannot be resolved statically, still reach the output as a Liquid
variable name; pass those as props or render their properties individually.
React island props keep their own resolution, which serializes static objects.

## String operations

- `.slice(start)` explicitly supplies a length to Liquid, preserving the tail
  instead of Liquid's default single-character slice.
- `.slice(start, end)` uses a length of `end - start`.
- Bounds must be integers. Negative literal and dynamic indices count from the end
  and are clamped to the collection size. Dynamic non-integer values and JavaScript
  coercion are not guaranteed.
- `.substring()` supports constant and dynamic integer bounds, clamping negative
  values to zero and swapping reversed bounds.
  Dynamic non-integer values and JavaScript coercion are not guaranteed.
- `.replace(search, replacement)` uses `replace_first`.
- `.replaceAll(search, replacement)` uses `replace`.
- Replacement operations accept a non-empty literal search string or a regular
  expression containing only literal characters (including escaped punctuation,
  with no flags or `g`) and a literal replacement.
  Other regular expressions, callbacks, dynamic replacements and JavaScript `$`
  substitution patterns are rejected. `replaceAll` requires `g` for regexes.
- `.split()` requires one literal separator. Implicit separators, limits and
  regular expressions are rejected.
- `.at(index)` selects one array element or string character, including negative
  indices that count from the end. An omitted index means `0`; an out-of-range
  index renders empty, as JSX does for `undefined`.
- `.startsWith()` and `.endsWith()` accept one string argument, including dynamic
  values. They compare the matching prefix or suffix with Liquid `slice` and
  `size`, so empty searches behave like JavaScript and a longer search is false.
- `.includes()` in output or assignments materializes a real boolean instead of
  emitting `contains` as a value. It preserves substring checks for strings and
  membership for arrays of primitive values; JavaScript object identity cannot be
  represented in Liquid.
- `.map(...).join(...)` compiles to a Liquid loop that appends each mapped scalar
  with the requested separator. Callback indices, `slice(...)` ranges, block
  callbacks and an omitted separator (`","`, as in JavaScript) are supported.
  JSX callback values are rejected because joining rendered elements has no
  equivalent string result.
- Array literals of scalar values can be rendered directly, concatenated like JSX
  children, joined with `.join(...)`, checked with `.includes(...)` and indexed
  with a constant `.at(...)`. Holes, spreads and nested object or array literals
  are rejected, and other literal contexts require a real variable or array prop
  because Liquid has no general array-literal syntax.
- Object literals cannot be used as output and `json()`/`raw()` reject literal
  objects and arrays. Pass a Liquid value or render individual properties instead.
- `.toFixed()` accepts a constant precision up to 20 on dynamic numeric values.
  It uses Liquid rounding and pads trailing zeros; floating-point edge cases,
  negative zero and very large numbers can differ from JavaScript. Literal
  numeric calls are evaluated at compile time.
- `.sort((a, b) => a.price - b.price)` and the reversed comparator compile to
  Liquid `sort` (and `reverse` for descending order). Properties must contain
  comparable numbers. Unlike JavaScript, Liquid filters do not mutate the
  original array; do not rely on the side effect. Other comparators are rejected.
- `Math.max()` and `Math.min()` accept one or more plain numeric arguments. Zero
  arguments and spreads fail rather than being ignored; JavaScript's `NaN` and
  cross-type coercion semantics are not guaranteed.

These restrictions describe the supported subset, not universal JavaScript/Liquid
equivalence. Unicode indexing, dynamic negative bounds, type coercion and other
engine differences still require care. The differential tests exercise supported
string cases by compiling TSX, rendering the generated Liquid and comparing the
result with JavaScript, rather than only snapshotting generated code.

## Array predicates and call arguments

- `.some()` accepts a synchronous inline arrow with exactly one identifier
  parameter. Its body must be an expression or a block containing only one
  `return` with a value. Async callbacks, destructuring, index/array parameters
  and additional statements are rejected rather than partially compiled.
- Predicate calculations run inside each iteration, including nested `.some()`
  loops. Conditions treat `nil`, `false`, `0` and `""` as falsy.
- `.every()` uses the same predicate rules as `.some()` and returns `true` for an
  empty array, matching JavaScript short-circuit semantics.
- `.some()`, `.every()` and `.find()` do not accept `thisArg`; `.includes()`,
  `.startsWith()` and `.endsWith()` do not accept a start position. `.toString(radix)`,
  JSON serialization options and extra arguments to unary Math operations are
  rejected.
- Calls cannot use spread arguments. Supported methods and helpers validate
  argument counts instead of silently dropping extras. Helper option objects
  reject spreads, methods and computed keys instead of omitting them.

### Filtered arrays

`.filter()` uses normal TSX predicates, including chained filters and
`.filter(...).slice(...).map(...)`. Predicates accept one identifier parameter and
either an expression or a block with a single return. Calculations depending on
the item run inside the loop. Unsupported callbacks and extra arguments produce
located diagnostics.

The compiler builds a Liquid array with standard `for`, `if`, `slice` and `concat`
operations, preserving object values, order and duplicate entries without
`where_exp`. The source array is retained separately, so reassigning a filtered
variable does not destroy the input during iteration. `.find()` assignments use
the same supported predicate semantics as `.find()` expressions rather than
unsupported expression filters.

## Liquid variable names

The Shopify Theme Check recommends `snake_case` for Liquid variables. The compiler
normalizes local TSX bindings and generated temporaries to `snake_case` in the
emitted Liquid, for example `className` becomes `class_name`. HTML attributes,
object properties, string literals and `RenderSnippet` prop names keep their
original spelling, so existing TSX and component contracts do not change. Name
collisions are resolved with a numeric suffix instead of overwriting an existing
binding.

Destructured component props keep their public names. When a prop is renamed while
destructuring (`({ headingText: title })`) or declares a default, the compiler
emits explicit Liquid assignments at the top of the component, for example
`{% assign title = headingText %}`. Generated bundle guards start with an explicit
`false` assignment, which keeps Theme Check's `UndefinedObject` check satisfied
without altering the rendered page.

Generated loops inherit Shopify's iteration and collection-access limits. Use
pagination where necessary; compilation does not make all shop products available
in a single Liquid request.
