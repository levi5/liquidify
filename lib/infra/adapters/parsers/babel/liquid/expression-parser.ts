import { isBooleanExpression, isComparisonExpression, renderCondition } from '@adapters/parsers/babel/liquid/condition'
import { hoistPipedArg, hoistLogicalOperators } from '@adapters/parsers/babel/liquid/pipe-guard'
import { ValidationError } from '@core/errors/validation-error'
import { TemplateLiteralParser } from '@adapters/parsers/babel/liquid/template-literal-parser'
import generate from '@babel/generator'
import type { Compiler } from '@core/protocols/compiler'
import type { ImportResolver } from '@adapters/parsers/babel/liquid/import-resolver'
import type { LiquidLoopParser } from '@adapters/parsers/babel/liquid/loop-parser'
import {
  cloneNode,
  traverseFast,
  VISITOR_KEYS,
  isFunction,
  isNode,
  type Node,
  isBinaryExpression,
  isMemberExpression,
  isIdentifier,
  stringLiteral,
  isTemplateLiteral,
  isStringLiteral,
  isCallExpression,
  type CallExpression,
  type LogicalExpression,
  type TemplateLiteral,
  type Expression,
  type BinaryExpression,
  type UnaryExpression,
  isParenthesizedExpression,
  identifier,
  isArrowFunctionExpression,
  type ArrowFunctionExpression,
  isUnaryExpression,
  isNullLiteral,
  isLogicalExpression,
  isBooleanLiteral,
  isObjectExpression,
  isArrayExpression,
  isNumericLiteral,
  type ArrayExpression,
} from '@babel/types'
import { _match, _try } from 'funcio'
import { escapeHtml, escapedOutput, liquidJsonOutput } from '@shared/html'
import { HelperCallParser } from '@adapters/parsers/babel/liquid/helper-call-parser'
import { FilterCallParser } from '@adapters/parsers/babel/liquid/filter-call-parser'
import { sortComparator, unsupportedExpression, validateLiquidCall } from '@adapters/parsers/babel/liquid/call-validation'
import { ImportedConstantResolver, isValuePosition } from '@adapters/parsers/babel/liquid/imported-constant'
import type { ParsingContext } from '@core/entities/parsing-context'

const LIQUID_FILTERS = new Set(['markdownify', 'handleize', 'downcase', 'upcase', 'strip', 'strip_html', 'money', 'money_without_currency'])

const SHOPIFY_GLOBAL_FILTERS = new Set([
  'date',
  't',
  'translate',
  'asset_url',
  'stylesheet_tag',
  'script_tag',
  'image_url',
  'image_tag',
  'img_url',
  'link_to',
  'money_with_currency',
  'money_without_trailing_zeros',
  'weight_with_unit',
  'at_least',
  'at_most',
  'sum',
  'compact',
  'uniq',
  'default_errors',
  'format_address',
])

const CLASSNAMES_FNS = new Set(['classNames', 'classnames', 'clsx'])

const BROWSER_LOCATION_MEMBERS: Record<string, string> = {
  pathname: 'request.path',
  origin: 'request.origin',
  host: 'request.host',
  hostname: 'request.host',
}

const BROWSER_LOCATION_ROOTS = new Set(['window', 'document', 'globalThis'])

const STRING_LIKE_METHODS = new Set([
  'toString',
  'join',
  'toLowerCase',
  'toUpperCase',
  'trim',
  'markdownify',
  'handleize',
  'strip',
  'strip_html',
  'money',
  'money_without_currency',
])

const TRANSPILE_CACHE_LIMIT = 1000

export class ExpressionParser {
  private readonly templateParser = new TemplateLiteralParser((node, renames, context) =>
    this.generateLiquidCode(node, false, renames, context),
  )
  private readonly transpileCache = new Map<string, string>()
  private readonly helperCallParser: HelperCallParser
  private readonly filterCallParser: FilterCallParser
  private readonly importedConstants: ImportedConstantResolver

  constructor(
    private readonly compiler: Compiler,
    private readonly importResolver: ImportResolver,
    private readonly loopParser: LiquidLoopParser,
  ) {
    this.importedConstants = new ImportedConstantResolver(importResolver)
    this.helperCallParser = new HelperCallParser((node, inCondition, renames, context) =>
      this.generateLiquidCode(node as Node, inCondition, renames, context),
    )
    this.filterCallParser = new FilterCallParser((node, inCondition, renames, context) =>
      this.generateLiquidCode(node as Node, inCondition, renames, context),
    )
  }

  public clearTranspileCache(): void {
    this.transpileCache.clear()
  }

  public get transpileCacheSize(): number {
    return this.transpileCache.size
  }

  public getPendingAssigns(context?: ParsingContext): string {
    return _match(context === undefined)
      .with(true, () => '')
      .with(false, () => (context as ParsingContext).getPendingAssigns())
      .exec() as string
  }

  public generateLiquidCode(node: Node, inCondition = false, renames?: Record<string, string>, context?: ParsingContext): string {
    const collector = context?.errorCollector
    if (collector === undefined) return this.generate(node, inCondition, renames, context)
    try {
      return this.generate(node, inCondition, renames, context)
    } catch (error) {
      collector.add(error, context?.currentFilePath)
      return ''
    }
  }

  public generateJavaScript(node: Node, renames?: Record<string, string>, context?: ParsingContext): string {
    const collector = context?.errorCollector
    if (collector === undefined) return this.generateJs(node, renames, context)
    try {
      return this.generateJs(node, renames, context)
    } catch (error) {
      collector.add(error, context?.currentFilePath)
      return ''
    }
  }

  private generateJs(node: Node, renames?: Record<string, string>, context?: ParsingContext): string {
    const cloned = cloneNode(node, true)
    this.normalizeTree(cloned, false, renames, context, true)
    const raw = generate(cloned).code
    return this.postprocess(this.transpileWithCache(raw))
  }

  private generate(node: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(isTemplateLiteral(node))
      .with(true, () => this.templateParser.parse(node as TemplateLiteral, context, renames))
      .with(false, () => this.generateNodeCode(node, inCondition, renames, context))
      .exec() as string
  }

  private generateNodeCode(node: Node, inCondition = false, renames?: Record<string, string>, context?: ParsingContext): string {
    if (!inCondition && isBooleanExpression(node)) return this.stabilizedCondition(node, renames, context)
    if (inCondition && isComparisonExpression(node)) return this.comparisonCode(node as BinaryExpression, renames, context)
    if (inCondition && isUnaryExpression(node) && node.operator === '!' && !this.isSimpleNegation(node))
      return this.stabilizedCondition(node, renames, context)
    return _match(inCondition && this.hasMixedOperators(node))
      .with(true, () => this.stabilizedCondition(node, renames, context))
      .with(false, () => this.transpileNode(node, inCondition, renames, context))
      .exec() as string
  }

  private comparisonCode(node: BinaryExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const left = hoistPipedArg(this.generateLiquidCode(node.left, false, renames, context), 'comparison', context)
    const right = hoistPipedArg(this.generateLiquidCode(node.right, false, renames, context), 'comparison', context)
    const operator = node.operator === '===' ? '==' : node.operator === '!==' ? '!=' : node.operator
    return `${left} ${operator} ${right}`
  }

  private isSimpleNegation(node: UnaryExpression): boolean {
    return !isBooleanExpression(node.argument) && !isLogicalExpression(node.argument)
  }

  private transpileNode(node: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): string {
    const cloned = cloneNode(node, true)
    this.importedConstants.substitute(cloned, context)
    this.normalizeTree(cloned, inCondition, renames, context, false)
    const raw = generate(cloned).code
    const transpiled = this.transpileWithCache(raw)
    return this.postprocess(transpiled)
  }

  private normalizeTree(node: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext, inJs = false): void {
    const nestedJs = inJs || isFunction(node)
    this.normalizeNode(node, inCondition, renames, context, nestedJs)

    if (isIdentifier(node) || isStringLiteral(node)) return
    for (const key of VISITOR_KEYS[node.type] ?? []) {
      const child = (node as unknown as Record<string, unknown>)[key]
      const children = Array.isArray(child) ? child : [child]
      for (const entry of children) {
        if (!isNode(entry)) continue
        if (!nestedJs && isValuePosition(node, key)) this.importedConstants.substitute(entry, context)
        this.normalizeTree(entry, inCondition, renames, context, nestedJs)
      }
    }
  }

  private transpileWithCache(raw: string): string {
    const cached = this.transpileCache.get(raw)
    if (cached !== undefined) return cached
    const transpiled = _try
      .sync(() => this.compiler.transpileSync(raw, { loader: 'ts', format: 'esm', minify: false }))
      .match({
        right: (result) => {
          const code = result.code.replace(/;\n$/, '').trim()
          return code === '' ? raw : code
        },
        left: () => raw,
      })
    if (this.transpileCache.size >= TRANSPILE_CACHE_LIMIT) {
      const oldest = this.transpileCache.keys().next()
      if (!oldest.done) this.transpileCache.delete(oldest.value)
    }
    this.transpileCache.set(raw, transpiled)
    return transpiled
  }

  private normalizeNode(n: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext, inJs = false): void {
    this.guardArrayLiteral(n, inJs, context)
    this.applyRename(n, renames)
    this.foldOptional(n)
    this.stripConditionParens(n, inCondition)
    this.normalizeCall(n, inCondition, renames, context, inJs)
    this.normalizeLogical(n, inCondition, renames, context, inJs)
    this.normalizeUnary(n, renames, context)
    this.normalizeBinary(n, renames, context)
    this.normalizeMember(n, inJs)
  }

  private guardArrayLiteral(n: Node, inJs: boolean, context?: ParsingContext): void {
    if (inJs || !isArrayExpression(n)) return
    throw new ValidationError(
      'Array literals are only supported as direct output, with .join() or with .includes(). Assign the values to a variable or pass an array prop.',
      this.filePathOf(context),
      this.errorLocation(n as unknown as CallExpression),
    )
  }

  private stripConditionParens(n: Node, inCondition: boolean): void {
    _match(inCondition && (n as { extra?: { parenthesized?: boolean } }).extra?.parenthesized === true)
      .with(true, () => {
        delete (n as { extra?: unknown }).extra
      })
      .with(false, () => undefined)
      .exec()
  }

  private applyRename(n: Node, renames?: Record<string, string>): void {
    _match(isIdentifier(n) && Boolean(renames?.[(n as { name: string }).name]))
      .with(true, () => {
        ;(n as { name: string }).name = (renames as Record<string, string>)[(n as { name: string }).name]
      })
      .with(false, () => undefined)
      .exec()
  }

  private foldOptional(n: Node): void {
    _match(n.type)
      .with('OptionalMemberExpression', () => Object.assign(n, { type: 'MemberExpression' }))
      .with('OptionalCallExpression', () => Object.assign(n, { type: 'CallExpression' }))
      .with(n.type, () => this.foldParenthesized(n))
      .exec()
  }

  private foldParenthesized(n: Node): void {
    _match(isParenthesizedExpression(n))
      .with(true, () => {
        const inner = (n as { expression: Node }).expression
        delete (n as { extra?: unknown }).extra
        Object.assign(n, cloneNode(inner, true))
      })
      .with(false, () => undefined)
      .exec()
  }

  private normalizeLogical(n: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext, inJs = false): void {
    if (inJs) return
    if ((n as { type?: string }).type === 'Identifier') return
    if (!isLogicalExpression(n)) return
    const op = (n as LogicalExpression).operator
    if (!(op === '??' || ((op === '&&' || op === '||') && !inCondition))) return
    const processed = context?.processedNodes

    const marker = n as Node & { __liquidifyNormalized?: string }
    if (marker.__liquidifyNormalized === op) return
    if (processed !== undefined) {
      const nn = n as unknown as { start?: number; end?: number; operator?: string }
      if (nn.start !== undefined && nn.end !== undefined) {
        const key = `${nn.start}:${nn.end}:${nn.operator}`
        if (processed.has(key)) return
        processed.add(key)
      }
    }
    marker.__liquidifyNormalized = op
    this.rewriteLogicValue(n as LogicalExpression, renames, context)
  }

  private rewriteLogicValue(n: LogicalExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    _match(context === undefined)
      .with(true, () => {
        throw new ValidationError(
          `Logical operator "${n.operator}" in output position requires a parsing context to hoist the fallback. Hoist it into a variable with an explicit {% if %} guard instead.`,
          this.filePathOf(context),
        )
      })
      .with(false, () => undefined)
      .exec()
    const parsed = context as ParsingContext
    const parts = this.logicParts(n).map((part) => this.generateLiquidCode(part as Expression, false, renames, context))
    const temp = parsed.allocateName('logic')
    const [head, ...tail] = parts
    parsed.addPendingAssign(`{% assign ${temp} = ${head} %}`)
    tail.forEach((code) => {
      const guard = this.logicGuard(n.operator, temp, code)
      parsed.addPendingAssign(guard)
    })
    Object.assign(n, identifier(temp))
  }

  private logicParts(n: LogicalExpression): Expression[] {
    const parts: Expression[] = []
    let current: Expression = n as unknown as Expression
    while (isLogicalExpression(current) && (current as LogicalExpression).operator === n.operator) {
      parts.unshift((current as LogicalExpression).right as Expression)
      current = (current as LogicalExpression).left as Expression
    }
    parts.unshift(current)
    return parts
  }

  private logicGuard(operator: string, temp: string, code: string): string {
    return _match(operator)
      .with('??', () => `{% if ${temp} == nil %}{% assign ${temp} = ${code} %}{% endif %}`)
      .with(
        '&&',
        () =>
          `{% if ${temp} == nil or ${temp} == "" or ${temp} == false or ${temp} == 0 %}{% else %}{% assign ${temp} = ${code} %}{% endif %}`,
      )
      .with(
        '||',
        () => `{% if ${temp} == nil or ${temp} == "" or ${temp} == false or ${temp} == 0 %}{% assign ${temp} = ${code} %}{% endif %}`,
      )
      .with(
        operator,
        () => `{% if ${temp} == nil or ${temp} == "" or ${temp} == false or ${temp} == 0 %}{% assign ${temp} = ${code} %}{% endif %}`,
      )
      .exec() as string
  }

  private normalizeCall(n: Node, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext, inJs = false): void {
    if (inJs && isCallExpression(n) && isMemberExpression(n.callee) && isIdentifier(n.callee.property, { name: 'filter' })) return
    if (!inJs && isCallExpression(n)) validateLiquidCall(n, context)
    _match(isCallExpression(n))
      .with(true, () => this.rewriteCall(n as CallExpression, inCondition, renames, context))
      .with(false, () => undefined)
      .exec()
    if (!inJs && isCallExpression(n) && !this.isConsoleCall(n) && !this.hasLegacyLiquidMethod(n))
      throw unsupportedExpression(
        n,
        `Unsupported JavaScript call "${generate(n.callee).code}" in Liquid output. Use a supported Liquid helper or move browser logic to a React/DOM component.`,
        context,
      )
  }

  private hasLegacyLiquidMethod(node: CallExpression): boolean {
    if (!isMemberExpression(node.callee) || !isIdentifier(node.callee.property)) return false
    const method = node.callee.property.name
    return STRING_LIKE_METHODS.has(method) || ['includes', 'moneyWithoutCurrency', 'money_without_currency'].includes(method)
  }

  private rewriteCall(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    if (this.helperCallParser.rewriteHelperCall(n, inCondition, renames, context)) return
    _match(true)
      .with(isIdentifier(n.callee, { name: 'String' }), () => this.rewriteGlobalFilter(n, 'append: ""', inCondition, renames, context))
      .with(isIdentifier(n.callee, { name: 'Number' }), () => this.rewriteGlobalFilter(n, 'plus: 0', inCondition, renames, context))
      .with(isIdentifier(n.callee) && LIQUID_FILTERS.has((n.callee as { name: string }).name), () =>
        this.rewriteGlobalFilter(n, (n.callee as { name: string }).name, inCondition, renames, context),
      )
      .with(isIdentifier(n.callee) && SHOPIFY_GLOBAL_FILTERS.has((n.callee as { name: string }).name), () =>
        this.rewriteShopifyGlobal(n, (n.callee as { name: string }).name, inCondition, renames, context),
      )
      .with(isIdentifier(n.callee) && CLASSNAMES_FNS.has((n.callee as { name: string }).name), () =>
        this.rewriteClassNames(n, inCondition, renames, context),
      )
      .with(isMemberExpression(n.callee) && isIdentifier((n.callee as { property: unknown }).property as Node), () =>
        this.rewriteMethod(n, inCondition, renames, context),
      )
      .with(true, () => undefined)
      .exec()
  }

  private rewriteShopifyGlobal(
    n: CallExpression,
    name: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const args = n.arguments
      .filter((arg) => hasNodeType(arg) && (arg as { type?: string }).type !== 'SpreadElement')
      .map((arg) => this.generateLiquidCode(arg as Expression, inCondition, renames, context))
    _match(args.length === 0)
      .with(true, () => {
        throw new ValidationError(
          `Liquid filter "${name}" requires at least one argument.`,
          this.filePathOf(context),
          this.errorLocation(n),
        )
      })
      .with(false, () => {
        const [first, ...rest] = args
        const filter = name === 'translate' ? 't' : name
        const suffix = rest.length > 0 ? `: ${rest.join(', ')}` : ''
        Object.assign(n, identifier(`${first} | ${filter}${suffix}`))
      })
      .exec()
  }

  private rewriteGlobalFilter(
    n: CallExpression,
    filter: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const arg = n.arguments[0]
    _match(!hasNodeType(arg) || (arg as { type?: string }).type === 'SpreadElement')
      .with(true, () => {
        throw new ValidationError(
          `Liquid filter "${filter}" requires a value argument (spread is not supported).`,
          this.filePathOf(context),
          this.errorLocation(n),
        )
      })
      .with(false, () =>
        Object.assign(n, identifier(`${this.generateLiquidCode(arg as Expression, inCondition, renames, context)} | ${filter}`)),
      )
      .exec()
  }

  private rewriteClassNames(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    _match(true)
      .with(n.arguments.length === 1, () => this.rewriteSingleClassName(n, n.arguments[0], inCondition, renames, context))
      .with(n.arguments.length > 1, () => this.rewriteJoinedClassNames(n, n.arguments, inCondition, renames, context))
      .with(true, () => undefined)
      .exec()
  }

  private rewriteSingleClassName(
    n: CallExpression,
    arg: CallExpression['arguments'][number],
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    _match(hasNodeType(arg))
      .with(true, () => Object.assign(n, identifier(this.generateLiquidCode(arg as Expression, inCondition, renames, context))))
      .with(false, () => undefined)
      .exec()
  }

  private rewriteJoinedClassNames(
    n: CallExpression,
    args: CallExpression['arguments'],
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const parts = args.filter((arg) => hasNodeType(arg) && (arg as { type?: string }).type !== 'SpreadElement')
    _match(parts.length === 0)
      .with(true, () => {
        throw new ValidationError('clsx()/classNames() requires at least one argument.', this.filePathOf(context), this.errorLocation(n))
      })
      .with(false, () => {
        const joined = parts
          .map((arg) => {
            const code = this.generateLiquidCode(arg as Expression, inCondition, renames, context)
            return code.includes(' | ') ? `(${code})` : code
          })
          .join(' | append: " " | append: ')
        Object.assign(n, identifier(joined))
      })
      .exec()
  }

  private rewriteMethod(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const callee = n.callee as { property?: unknown }
    _match(!isMemberExpression(n.callee) || !isIdentifier(callee.property as Node))
      .with(true, () => undefined)
      .with(false, () => this.rewriteKnownMethod(n, (callee.property as { name: string }).name, inCondition, renames, context))
      .exec()
  }

  private rewriteKnownMethod(
    n: CallExpression,
    methodName: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    _match(methodName)
      .with('toString', () =>
        Object.assign(
          n,
          identifier(`${this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)} | append: ""`),
        ),
      )
      .with('toFixed', () => {
        const object = (n.callee as { object: Expression }).object
        const digits = (n.arguments[0] as { value: number } | undefined)?.value ?? 0
        if (isNumericLiteral(object)) {
          Object.assign(n, stringLiteral(object.value.toFixed(digits)))
          return
        }
        if (!context) throw unsupportedExpression(n, 'Dynamic .toFixed() requires a parsing context.', context)
        const value = this.generateLiquidCode(object, false, renames, context)
        const rounded = context.allocateName('fixed_rounded')
        const result = context.allocateName('fixed')
        if (digits === 0) {
          context.addPendingAssign(`{% assign ${result} = ${value} | round: 0 | append: "" %}`)
        } else {
          const parts = context.allocateName('fixed_parts')
          const fraction = context.allocateName('fixed_fraction')
          context.addPendingAssign(
            `{% assign ${rounded} = ${value} | round: ${digits} | append: "" %}\n{% assign ${parts} = ${rounded} | split: "." %}\n{% assign ${fraction} = "" %}\n{% if ${rounded} contains "." %}{% assign ${fraction} = ${parts} | last %}{% endif %}\n{% assign ${fraction} = ${fraction} | append: "00000000000000000000" | slice: 0, ${digits} %}\n{% assign ${result} = ${parts} | first | append: "." | append: ${fraction} %}`,
          )
        }
        Object.assign(n, identifier(result))
      })
      .with('join', () => this.rewriteJoin(n, inCondition, renames, context))
      .with('toLowerCase', () => this.rewriteStringFilter(n, 'downcase', inCondition, context))
      .with('toUpperCase', () => this.rewriteStringFilter(n, 'upcase', inCondition, context))
      .with('trim', () => this.rewriteStringFilter(n, 'strip', inCondition, context))
      .with('find', () => this.rewriteFind(n, renames, context))
      .with('filter', () => Object.assign(n, identifier(this.filterCallParser.renderFilter(n, renames, context))))
      .with('some', () => this.rewriteSome(n, renames, context))
      .with('every', () => this.rewriteEvery(n, renames, context))
      .with('includes', () => this.rewriteIncludesValue(n, inCondition, renames, context))
      .with('startsWith', () => this.rewriteStringBoundary(n, 'startsWith', renames, context))
      .with('endsWith', () => this.rewriteStringBoundary(n, 'endsWith', renames, context))
      .with('split', () => this.rewriteSplit(n, inCondition, renames, context))
      .with('slice', () => this.rewriteSlice(n, inCondition, renames, context))
      .with('at', () => this.rewriteAt(n, renames, context))
      .with('concat', () => this.rewriteConcat(n, inCondition, renames, context))
      .with('reverse', () => this.rewriteNoArgFilter(n, 'reverse', inCondition, renames, context))
      .with('sort', () => {
        const comparator = sortComparator(n)
        if (!comparator) return this.rewriteNoArgFilter(n, 'sort', inCondition, renames, context)
        const object = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
        Object.assign(n, identifier(`${object} | sort: "${comparator.property}"${comparator.descending ? ' | reverse' : ''}`))
      })
      .with('replace', () => this.rewriteReplace(n, inCondition, renames, context))
      .with('replaceAll', () => this.rewriteReplace(n, inCondition, renames, context))
      .with('substring', () => this.rewriteSubstring(n, inCondition, renames, context))
      .with('truncate', () => this.rewriteSingleArgFilter(n, 'truncate', '50', inCondition, renames, context))
      .with('truncatewords', () => this.rewriteSingleArgFilter(n, 'truncatewords', '15', inCondition, renames, context))
      .with('prepend', () => this.rewriteSingleArgFilter(n, 'prepend', '""', inCondition, renames, context))
      .with('remove', () => this.rewriteSingleArgFilter(n, 'remove', '""', inCondition, renames, context))
      .with('upcase', () => this.rewriteNoArgFilter(n, 'upcase', inCondition, renames, context))
      .with('downcase', () => this.rewriteNoArgFilter(n, 'downcase', inCondition, renames, context))
      .with('stripHtml', () => this.rewriteNoArgFilter(n, 'strip_html', inCondition, renames, context))
      .with('urlEncode', () => this.rewriteNoArgFilter(n, 'url_encode', inCondition, renames, context))
      .with('first', () => this.rewriteNoArgFilter(n, 'first', inCondition, renames, context))
      .with('last', () => this.rewriteNoArgFilter(n, 'last', inCondition, renames, context))
      .with('size', () => this.rewriteNoArgFilter(n, 'size', inCondition, renames, context))
      .with('uniq', () => this.rewriteNoArgFilter(n, 'uniq', inCondition, renames, context))
      .with('compact', () => this.rewriteNoArgFilter(n, 'compact', inCondition, renames, context))
      .with('sum', () => this.rewriteNoArgFilter(n, 'sum', inCondition, renames, context))
      .with('floor', () => this.rewriteMathFilter(n, 'floor', inCondition, renames, context))
      .with('ceil', () => this.rewriteMathFilter(n, 'ceil', inCondition, renames, context))
      .with('round', () => this.rewriteMathFilter(n, 'round', inCondition, renames, context))
      .with('abs', () => this.rewriteMathFilter(n, 'abs', inCondition, renames, context))
      .with('max', () => this.rewriteMathBinary(n, 'at_least', inCondition, renames, context))
      .with('min', () => this.rewriteMathBinary(n, 'at_most', inCondition, renames, context))
      .with('stringify', () => this.rewriteJson(n, inCondition, renames, context))
      .with('keys', () => this.rewriteObjectKeys(n, context))
      .with(methodName, () => undefined)
      .exec()
  }

  private rewriteSplit(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    const argCode = _match(n.arguments.length > 0)
      .with(true, () => this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context))
      .with(false, () => '" "')
      .exec() as string
    Object.assign(n, identifier(`${objectCode} | split: ${argCode}`))
  }

  private rewriteSlice(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    if (n.arguments.some((arg) => !isNumericLiteral(arg))) {
      if (context === undefined) throw unsupportedExpression(n, 'Dynamic or negative .slice() bounds require a parsing context.', context)
      const size = context.allocateName('slice_size')
      const start = context.allocateName('slice_start')
      const end = context.allocateName('slice_end')
      const length = context.allocateName('slice_length')
      const bound = (name: string, arg: CallExpression['arguments'][number] | undefined, fallback: string): string => {
        if (!arg) return `{% assign ${name} = ${fallback} %}`
        const code = this.generateLiquidCode(arg as Expression, false, renames, context)
        return `{% assign ${name} = ${code} %}\n{% if ${name} < 0 %}{% assign ${name} = ${size} | plus: ${name} %}{% endif %}\n{% assign ${name} = ${name} | at_least: 0 | at_most: ${size} %}`
      }
      const startCode = bound(start, n.arguments[0], '0')
      const endCode = bound(end, n.arguments[1], size)
      context.addPendingAssign(
        `{% assign ${size} = ${objectCode} | size %}\n${startCode}\n${endCode}\n{% assign ${length} = ${end} | minus: ${start} | at_least: 0 %}`,
      )
      Object.assign(n, identifier(`${objectCode} | slice: ${start}, ${length}`))
      return
    }
    const startNode = n.arguments[0] as Expression | undefined
    const endNode = n.arguments[1] as Expression | undefined
    const start = startNode ? this.generateLiquidCode(startNode, inCondition, renames, context) : '0'
    _match(endNode === undefined)
      .with(true, () => {
        const size = hoistPipedArg(`${objectCode} | size`, 'slice_size', context)
        Object.assign(n, identifier(`${objectCode} | slice: ${start}, ${size}`))
      })
      .with(false, () =>
        this.rewriteSliceRange(n, objectCode, start, startNode as Expression, endNode as Expression, inCondition, renames, context),
      )
      .exec()
  }

  private rewriteAt(n: CallExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    if (context === undefined) throw unsupportedExpression(n, 'Liquid .at() requires a parsing context.', context)
    const objectNode = (n.callee as { object: Expression }).object
    if (isArrayExpression(objectNode)) {
      const constant = this.constantIndex(n.arguments[0])
      if (constant === null || !Number.isInteger(constant))
        throw unsupportedExpression(n, 'Liquid .at() on an array literal requires a constant integer index.', context)
      const codes = this.parseArrayItems(objectNode, renames, context)
      const position = constant < 0 ? codes.length + constant : constant
      const result = context.allocateName('at')
      context.addPendingAssign(`{% assign ${result} = ${codes[position] ?? 'nil'} %}`)
      Object.assign(n, identifier(result))
      return
    }
    const objectCode = this.generateLiquidCode(objectNode, false, renames, context)
    const indexNode = n.arguments[0] as Expression | undefined
    const indexCode = _match(indexNode === undefined)
      .with(true, () => '0')
      .with(false, () => this.generateLiquidCode(indexNode as Expression, false, renames, context))
      .exec() as string
    const index = hoistPipedArg(indexCode, 'at_index', context)
    const result = context.allocateName('at')
    context.addPendingAssign(`{% assign ${result} = ${objectCode} | slice: ${index}, 1 | first %}`)
    Object.assign(n, identifier(result))
  }

  private constantIndex(node?: CallExpression['arguments'][number]): number | null {
    if (node === undefined) return 0
    if (isNumericLiteral(node)) return node.value
    if (isUnaryExpression(node) && node.operator === '-' && isNumericLiteral(node.argument)) return -node.argument.value
    return null
  }

  private rewriteSubstring(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    if (n.arguments.some((arg) => !isNumericLiteral(arg))) {
      if (context === undefined) throw unsupportedExpression(n, 'Dynamic .substring() requires a parsing context.', context)
      const object = this.generateLiquidCode((n.callee as { object: Expression }).object, false, renames, context)
      const startCode = this.generateLiquidCode(n.arguments[0] as Expression, false, renames, context)
      if (!n.arguments[1]) {
        const start = context.allocateName('substring_start')
        const size = context.allocateName('substring_size')
        context.addPendingAssign(`{% assign ${start} = ${startCode} | at_least: 0 %}\n{% assign ${size} = ${object} | size %}`)
        Object.assign(n, identifier(`${object} | slice: ${start}, ${size}`))
        return
      }
      const endCode = this.generateLiquidCode(n.arguments[1] as Expression, false, renames, context)
      const start = context.allocateName('substring_start')
      const end = context.allocateName('substring_end')
      const length = context.allocateName('substring_length')
      const result = context.allocateName('substring')
      context.addPendingAssign(
        `{% assign ${start} = ${startCode} | at_least: 0 %}\n{% assign ${end} = ${endCode} | at_least: 0 %}\n{% if ${start} > ${end} %}{% assign ${length} = ${start} | minus: ${end} %}{% assign ${result} = ${object} | slice: ${end}, ${length} %}{% else %}{% assign ${length} = ${end} | minus: ${start} %}{% assign ${result} = ${object} | slice: ${start}, ${length} %}{% endif %}`,
      )
      Object.assign(n, identifier(result))
      return
    }
    const bounds = n.arguments.map((arg) => (arg as { value: number }).value)
    if (bounds.some((value) => !Number.isSafeInteger(value) || value < 0))
      throw new ValidationError(
        'Liquid .substring() requires constant non-negative integer bounds.',
        this.filePathOf(context),
        this.errorLocation(n),
      )
    if (bounds.length === 2 && bounds[0] > bounds[1]) [n.arguments[0], n.arguments[1]] = [n.arguments[1], n.arguments[0]]
    this.rewriteSlice(n, inCondition, renames, context)
  }

  private rewriteSliceRange(
    n: CallExpression,
    objectCode: string,
    start: string,
    startNode: Expression,
    endNode: Expression,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const startNum = startNode.type === 'NumericLiteral' ? (startNode as { value: number }).value : null
    const endNum = endNode.type === 'NumericLiteral' ? (endNode as { value: number }).value : null
    _match(startNum !== null && endNum !== null)
      .with(true, () => this.rewriteStaticSlice(n, objectCode, startNum as number, endNum as number))
      .with(false, () => {
        const end = this.generateLiquidCode(endNode, inCondition, renames, context)
        _match(startNum === 0)
          .with(true, () => Object.assign(n, identifier(`${objectCode} | slice: 0, ${end}`)))
          .with(false, () => this.rewriteDynamicSlice(n, objectCode, start, end, context))
          .exec()
      })
      .exec()
  }

  private rewriteDynamicSlice(n: CallExpression, objectCode: string, start: string, end: string, context?: ParsingContext): void {
    _match(context !== undefined)
      .with(true, () => {
        const temp = (context as ParsingContext).allocateName('slice')
        ;(context as ParsingContext).addPendingAssign(`{% assign ${temp} = ${end} | minus: ${start} %}`)
        Object.assign(n, identifier(`${objectCode} | slice: ${start}, ${temp}`))
      })
      .with(false, () => Object.assign(n, identifier(`${objectCode} | slice: ${start}, ${end}`)))
      .exec()
  }

  private rewriteStaticSlice(n: CallExpression, objectCode: string, startNum: number, endNum: number): void {
    _match(endNum <= startNum)
      .with(true, () => Object.assign(n, identifier('empty')))
      .with(false, () => Object.assign(n, identifier(`${objectCode} | slice: ${startNum}, ${endNum - startNum}`)))
      .exec()
  }

  private rewriteConcat(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    const argCode = _match(n.arguments.length > 0)
      .with(true, () =>
        hoistPipedArg(this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context), 'concat', context),
      )
      .with(false, () => 'empty')
      .exec() as string
    Object.assign(n, identifier(`${objectCode} | concat: ${argCode}`))
  }

  private rewriteNoArgFilter(
    n: CallExpression,
    filter: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    Object.assign(n, identifier(`${objectCode} | ${filter}`))
  }

  private rewriteReplace(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    const from = _match(n.arguments.length > 0)
      .with(true, () =>
        hoistPipedArg(this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context), 'replace', context),
      )
      .with(false, () => '""')
      .exec() as string
    const to = _match(n.arguments.length > 1)
      .with(
        true,
        () =>
          `, ${hoistPipedArg(this.generateLiquidCode(n.arguments[1] as Expression, inCondition, renames, context), 'replace', context)}`,
      )
      .with(false, () => '')
      .exec() as string
    const method = (n.callee as { property: { name: string } }).property.name
    Object.assign(n, identifier(`${objectCode} | ${method === 'replace' ? 'replace_first' : 'replace'}: ${from}${to}`))
  }

  private rewriteSingleArgFilter(
    n: CallExpression,
    filter: string,
    fallback: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, inCondition, renames, context)
    const argCode = _match(n.arguments.length > 0)
      .with(true, () =>
        hoistPipedArg(this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context), filter, context),
      )
      .with(false, () => fallback)
      .exec() as string
    Object.assign(n, identifier(`${objectCode} | ${filter}: ${argCode}`))
  }

  private rewriteMathFilter(
    n: CallExpression,
    filter: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const target = _match(isMemberExpression(n.callee) && (n.callee as { object: unknown }).object !== undefined)
      .with(true, () => this.mathTarget(n, inCondition, renames, context))
      .with(false, () => '')
      .exec() as string
    _match(target === '')
      .with(true, () => undefined)
      .with(false, () => Object.assign(n, identifier(`${target} | ${filter}`)))
      .exec()
  }

  private mathTarget(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): string {
    const callee = n.callee as { object: Expression }
    const obj = callee.object
    const isMathCall = isIdentifier(obj) && (obj as { name: string }).name === 'Math'
    return _match(true)
      .with(isMathCall && n.arguments.length === 0, () => {
        throw new ValidationError(
          'Math method requires an argument (e.g. Math.floor(price)).',
          this.filePathOf(context),
          this.errorLocation(n),
        )
      })
      .with(isMathCall && n.arguments.length > 0, () =>
        this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context),
      )
      .with(true, () => this.generateLiquidCode(obj, inCondition, renames, context))
      .exec() as string
  }

  private rewriteMathBinary(
    n: CallExpression,
    filter: string,
    inCondition: boolean,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    const callee = n.callee as { object: Expression }
    const obj = callee.object
    const isMath = isIdentifier(obj) && (obj as { name: string }).name === 'Math'
    const hasSpread = n.arguments.some((a) => (a as { type?: string }).type === 'SpreadElement')
    _match(true)
      .with(!isMath, () => undefined)
      .with(n.arguments.length < 1 || hasSpread, () => {
        throw unsupportedExpression(n, 'Math.max/min require at least one plain argument in Liquid output.', context)
      })
      .with(true, () => {
        const first = this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context)
        const result = n.arguments.slice(1).reduce<string>((code, argument) => {
          const next = hoistPipedArg(this.generateLiquidCode(argument as Expression, inCondition, renames, context), 'math', context)
          return `${code} | ${filter}: ${next}`
        }, first)
        Object.assign(n, identifier(result))
      })
      .exec()
  }

  private rewriteJson(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const callee = n.callee as { object: Expression }
    const obj = callee.object
    const prop = (n.callee as { property?: { name?: string } }).property?.name
    const isJsonParse = isIdentifier(obj) && (obj as { name: string }).name === 'JSON' && prop === 'parse'
    const isJsonStringify = isIdentifier(obj) && (obj as { name: string }).name === 'JSON' && n.arguments.length > 0
    _match(true)
      .with(isJsonParse, () => {
        const arg = this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context)
        Object.assign(n, identifier(`${arg} | parse_json`))
      })
      .with(isJsonStringify, () => {
        const arg = this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context)
        Object.assign(n, identifier(`${arg} | json`))
      })
      .with(true, () => undefined)
      .exec()
  }

  private rewriteObjectKeys(n: CallExpression, context?: ParsingContext): void {
    const callee = n.callee as { object: Expression }
    const obj = callee.object
    _match(isIdentifier(obj) && (obj as { name: string }).name === 'Object')
      .with(true, () => {
        throw new ValidationError(
          'Object.keys() has no direct Liquid filter. Use `{% for pair in obj %}{{ pair[0] }}{% endfor %}` to iterate keys, or pass keys as an array prop.',
          this.filePathOf(context),
          this.errorLocation(n),
        )
      })
      .with(false, () => undefined)
      .exec()
  }

  private rewriteJoin(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const object = (n.callee as { object: Expression }).object
    if (isCallExpression(object) && this.loopParser.isMapCallExpression(object)) {
      Object.assign(n, identifier(this.loopParser.renderMapJoin(object, n, renames, context)))
      return
    }
    if (isArrayExpression(object)) {
      const codes = this.parseArrayItems(object, renames, context)
      const separator = _match(n.arguments.length > 0)
        .with(true, () =>
          hoistPipedArg(this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context), 'join_separator', context),
        )
        .with(false, () => '","')
        .exec() as string
      const joined =
        codes.length === 0
          ? '""'
          : codes.slice(1).reduce((code, part) => `${code} | append: ${separator} | append: ${part}`, codes[0] as string)
      Object.assign(n, identifier(joined))
      return
    }
    const objectCode = this.generateLiquidCode(object, inCondition, renames, context)
    const argCode = _match(n.arguments.length > 0)
      .with(true, () =>
        hoistLogicalOperators(this.generateLiquidCode(n.arguments[0] as Expression, inCondition, renames, context), 'join', context),
      )
      .with(false, () => '","')
      .exec() as string
    Object.assign(n, identifier(`${objectCode} | join: ${argCode}`))
  }

  private rewriteStringFilter(n: CallExpression, filter: string, inCondition: boolean, context?: ParsingContext): void {
    _match(inCondition)
      .with(true, () => this.hoistStringFilter(n, filter, context))
      .with(false, () => undefined)
      .exec()
  }

  private hoistStringFilter(n: CallExpression, filter: string, context?: ParsingContext): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, false, undefined, context)
    _match(context === undefined)
      .with(true, () => Object.assign(n, identifier(`${objectCode} | ${filter}`)))
      .with(false, () => this.assignStringFilter(n, objectCode, filter, context as ParsingContext))
      .exec()
  }

  private assignStringFilter(n: CallExpression, objectCode: string, filter: string, context: ParsingContext): void {
    const sanitized = objectCode.replace(/[^a-zA-Z0-9_]/g, '_')
    const safe = /^[0-9]/.test(sanitized) ? `v_${sanitized}` : sanitized || 'v'
    const varName = `${safe}_${filter}`
    context.addPendingAssign(`{% assign ${varName} = ${objectCode} | ${filter} %}`)
    Object.assign(n, identifier(varName))
  }

  private rewriteFind(n: CallExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    const callback = n.arguments[0]
    _match(this.isValidFindPredicate(callback))
      .with(true, () => this.buildFindLoop(n, callback as ArrowFunctionExpression, renames, context))
      .with(false, () => {
        throw new ValidationError(
          'Liquid .find() requires an inline arrow predicate such as items.find(item => item.available).',
          this.filePathOf(context),
          this.errorLocation(n),
        )
      })
      .exec()
  }

  private isValidFindPredicate(callback: CallExpression['arguments'][number]): boolean {
    return _match(isArrowFunctionExpression(callback as Node))
      .with(
        true,
        () =>
          this.hasSingleIdentifierParam(callback as ArrowFunctionExpression) &&
          this.hasReadablePredicate(callback as ArrowFunctionExpression),
      )
      .with(false, () => false)
      .exec() as boolean
  }

  private hasReadablePredicate(callback: ArrowFunctionExpression): boolean {
    return _match(callback.body.type)
      .with('BlockStatement', () => this.hasSingleReturn(callback))
      .with(callback.body.type, () => true)
      .exec() as boolean
  }

  private hasSingleReturn(callback: ArrowFunctionExpression): boolean {
    const body = callback.body as { body?: Array<{ type?: string; argument?: unknown }> }
    const statements = body.body ?? []
    return (
      statements.length === 1 &&
      statements[0].type === 'ReturnStatement' &&
      statements[0].argument !== null &&
      statements[0].argument !== undefined
    )
  }

  private hasSingleIdentifierParam(callback: ArrowFunctionExpression): boolean {
    return !callback.async && callback.params.length === 1 && isIdentifier(callback.params[0])
  }

  private findPredicateBody(callback: ArrowFunctionExpression): Expression {
    return _match(callback.body.type === 'BlockStatement')
      .with(true, () => (callback.body as { body: Array<{ argument: Expression }> }).body[0].argument as Expression)
      .with(false, () => callback.body as Expression)
      .exec() as Expression
  }

  private buildFindLoop(
    n: CallExpression,
    callback: ArrowFunctionExpression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    _match(context === undefined)
      .with(true, () => {
        throw new ValidationError('Liquid .find() requires a parsing context.', undefined)
      })
      .with(false, () => this.emitFindLoop(n, callback, renames, context as ParsingContext))
      .exec()
  }

  private emitFindLoop(
    n: CallExpression,
    callback: ArrowFunctionExpression,
    renames: Record<string, string> | undefined,
    context: ParsingContext,
  ): void {
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, false, renames, context)
    const parameter = (callback.params[0] as { name: string }).name
    const itemName = context.allocateName('find_item')
    const varName = context.allocateName('found')
    const precedingAssigns = context.getPendingAssigns()
    const condition = renderCondition(this.findPredicateBody(callback), `{% assign ${varName} = ${itemName} %}{% break %}`, '', (leaf) =>
      this.generateLiquidCode(leaf, true, { ...renames, [parameter]: itemName }, context),
    )
    const predicateAssigns = context.getPendingAssigns()
    _match(precedingAssigns !== '')
      .with(true, () => context.addPendingAssign(precedingAssigns.trimEnd()))
      .with(false, () => undefined)
      .exec()
    context.addPendingAssign(
      `{% assign ${varName} = nil %}\n{% for ${itemName} in ${objectCode} %}\n${predicateAssigns}${condition}\n{% endfor %}`,
    )
    Object.assign(n, identifier(varName))
  }

  private rewriteSome(n: CallExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    const callback = n.arguments[0]
    _match(!this.isValidFindPredicate(callback))
      .with(true, () => {
        throw unsupportedExpression(
          n,
          'Liquid .some() requires a synchronous inline arrow predicate with one identifier parameter and an expression or a single return statement.',
          context,
        )
      })
      .with(false, () => this.emitSomeLoop(n, callback as ArrowFunctionExpression, renames, context))
      .exec()
  }

  private emitSomeLoop(
    n: CallExpression,
    callback: ArrowFunctionExpression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    if (context === undefined) throw unsupportedExpression(n, 'Liquid .some() requires a parsing context.', context)
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, false, renames, context)
    const parameter = (callback.params[0] as { name: string }).name
    const itemName = context.allocateName('some_item')
    const varName = context.allocateName('some')
    const precedingAssigns = context.getPendingAssigns()
    const predicateRenames = { ...renames, [parameter]: itemName }
    const condition = renderCondition(this.findPredicateBody(callback), `{% assign ${varName} = true %}{% break %}`, '', (leaf) =>
      this.generateLiquidCode(leaf, true, predicateRenames, context),
    )
    const predicateAssigns = context.getPendingAssigns()
    if (precedingAssigns !== '') context.addPendingAssign(precedingAssigns.trimEnd())
    context.addPendingAssign(
      `{% assign ${varName} = false %}\n{% for ${itemName} in ${objectCode} %}\n${predicateAssigns}${condition}\n{% endfor %}`,
    )
    Object.assign(n, identifier(varName))
  }

  private rewriteEvery(n: CallExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    const callback = n.arguments[0]
    _match(!this.isValidFindPredicate(callback))
      .with(true, () => {
        throw unsupportedExpression(
          n,
          'Liquid .every() requires a synchronous inline arrow predicate with one identifier parameter and an expression or a single return statement.',
          context,
        )
      })
      .with(false, () => this.emitEveryLoop(n, callback as ArrowFunctionExpression, renames, context))
      .exec()
  }

  private emitEveryLoop(
    n: CallExpression,
    callback: ArrowFunctionExpression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    if (context === undefined) throw unsupportedExpression(n, 'Liquid .every() requires a parsing context.', context)
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, false, renames, context)
    const parameter = (callback.params[0] as { name: string }).name
    const itemName = context.allocateName('every_item')
    const varName = context.allocateName('every')
    const precedingAssigns = context.getPendingAssigns()
    const predicateRenames = { ...renames, [parameter]: itemName }
    const condition = renderCondition(this.findPredicateBody(callback), '', `{% assign ${varName} = false %}{% break %}`, (leaf) =>
      this.generateLiquidCode(leaf, true, predicateRenames, context),
    )
    const predicateAssigns = context.getPendingAssigns()
    if (precedingAssigns !== '') context.addPendingAssign(precedingAssigns.trimEnd())
    context.addPendingAssign(
      `{% assign ${varName} = true %}\n{% for ${itemName} in ${objectCode} %}\n${predicateAssigns}${condition}\n{% endfor %}`,
    )
    Object.assign(n, identifier(varName))
  }

  private rewriteIncludesValue(n: CallExpression, inCondition: boolean, renames?: Record<string, string>, context?: ParsingContext): void {
    const objectNode = (n.callee as { object: Expression }).object
    if (inCondition && !isArrayExpression(objectNode)) return
    if (context === undefined) throw unsupportedExpression(n, 'Liquid .includes() output requires a parsing context.', context)
    const searchCode = this.generateLiquidCode(n.arguments[0] as Expression, false, renames, context)
    const search = hoistPipedArg(searchCode, 'includes_search', context)
    const varName = context.allocateName('includes')
    const condition = _match(isArrayExpression(objectNode))
      .with(true, () => {
        const items = this.parseArrayItems(objectNode as ArrayExpression, renames, context)
        return items.map((item) => `${search} == ${item}`).join(' or ')
      })
      .with(false, () => {
        const objectCode = this.generateLiquidCode(objectNode, false, renames, context)
        const object = hoistPipedArg(objectCode, 'includes_object', context)
        return `${object} contains ${search}`
      })
      .exec() as string
    context.addPendingAssign(
      _match(condition === '')
        .with(true, () => `{% assign ${varName} = false %}`)
        .with(false, () => `{% assign ${varName} = false %}\n{% if ${condition} %}{% assign ${varName} = true %}{% endif %}`)
        .exec() as string,
    )
    Object.assign(n, identifier(varName))
  }

  private rewriteStringBoundary(
    n: CallExpression,
    method: 'startsWith' | 'endsWith',
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): void {
    if (context === undefined) throw unsupportedExpression(n, `Liquid .${method}() requires a parsing context.`, context)
    const objectCode = this.generateLiquidCode((n.callee as { object: Expression }).object, false, renames, context)
    const searchCode = this.generateLiquidCode(n.arguments[0] as Expression, false, renames, context)
    const text = hoistPipedArg(objectCode, 'boundary_text', context)
    const search = hoistPipedArg(searchCode, 'boundary_search', context)
    const result = context.allocateName(method === 'startsWith' ? 'starts_with' : 'ends_with')
    const searchSize = context.allocateName('boundary_search_size')
    const textSize = context.allocateName('boundary_text_size')
    const offset = context.allocateName('boundary_offset')
    const slice = context.allocateName('boundary_slice')
    const comparison = _match(method)
      .with(
        'startsWith',
        () =>
          `{% assign ${slice} = ${text} | slice: 0, ${searchSize} %}\n{% if ${slice} == ${search} %}{% assign ${result} = true %}{% endif %}`,
      )
      .with(method, () =>
        [
          `{% assign ${textSize} = ${text} | size %}`,
          `{% if ${searchSize} <= ${textSize} %}`,
          `{% assign ${offset} = ${textSize} | minus: ${searchSize} %}`,
          `{% assign ${slice} = ${text} | slice: ${offset}, ${searchSize} %}`,
          `{% if ${slice} == ${search} %}{% assign ${result} = true %}{% endif %}`,
          '{% endif %}',
        ].join('\n'),
      )
      .exec() as string
    context.addPendingAssign(`{% assign ${result} = false %}\n{% assign ${searchSize} = ${search} | size %}\n${comparison}`)
    Object.assign(n, identifier(result))
  }

  private normalizeUnary(n: Node, renames?: Record<string, string>, context?: ParsingContext): void {
    _match(isUnaryExpression(n) && (n as UnaryExpression).operator === '!')
      .with(true, () => this.negateNode(n as UnaryExpression, renames, context))
      .with(false, () => this.normalizeTypeof(n, context))
      .exec()
  }

  private normalizeTypeof(n: Node, context?: ParsingContext): void {
    _match(isUnaryExpression(n) && (n as UnaryExpression).operator === 'typeof')
      .with(true, () => {
        throw new ValidationError(
          'typeof has no Liquid equivalent. Use nil checks (x == nil), string comparisons, or pass type information as props instead.',
          this.filePathOf(context),
          this.errorLocation(n as unknown as CallExpression),
        )
      })
      .with(false, () => undefined)
      .exec()
  }

  private negateNode(n: UnaryExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    const code = this.generateLiquidCode(n.argument as Expression, true, renames, context).trim()
    _match(context !== undefined && !/^[a-zA-Z0-9_.[\]"']+$/.test(code))
      .with(true, () => {
        const temp = (context as ParsingContext).allocateName('not')
        ;(context as ParsingContext).addPendingAssign(`{% assign ${temp} = ${code} %}`)
        Object.assign(n, identifier(`${temp} == nil or ${temp} == false or ${temp} == 0 or ${temp} == ""`))
      })
      .with(false, () => Object.assign(n, identifier(`${code} == nil or ${code} == false or ${code} == 0 or ${code} == ""`)))
      .exec()
  }

  private normalizeBinary(n: Node, renames?: Record<string, string>, context?: ParsingContext): void {
    _match(isBinaryExpression(n))
      .with(true, () => this.rewriteBinary(n as BinaryExpression, renames, context))
      .with(false, () => undefined)
      .exec()
  }

  private rewriteBinary(n: BinaryExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    _match(n.operator === 'instanceof')
      .with(true, () => {
        throw new ValidationError(
          'instanceof has no Liquid equivalent. Pass type information as props or use string comparison instead.',
          this.filePathOf(context),
          this.errorLocation(n as unknown as CallExpression),
        )
      })
      .with(false, () => undefined)
      .exec()
    _match(n.operator)
      .with('===', () => {
        n.operator = '=='
      })
      .with('!==', () => {
        n.operator = '!='
      })
      .with('+', () => this.rewritePlus(n, renames, context))
      .with('-', () => this.rewriteArithmetic(n, 'minus', renames, context))
      .with('*', () => this.rewriteArithmetic(n, 'times', renames, context))
      .with('/', () => this.rewriteArithmetic(n, 'divided_by', renames, context))
      .with('%', () => this.rewriteArithmetic(n, 'modulo', renames, context))
      .with(n.operator, () => undefined)
      .exec()
  }

  private rewritePlus(n: BinaryExpression, renames?: Record<string, string>, context?: ParsingContext): void {
    const leftCode = this.generateLiquidCode(n.left, false, renames, context)
    const rightCode = this.generateLiquidCode(n.right, false, renames, context)
    _match(this.isStringConcat(n.left, n.right, leftCode))
      .with(true, () => {
        const right = hoistPipedArg(rightCode, 'append', context)
        Object.assign(n, identifier(`${leftCode} | append: ${right}`))
      })
      .with(false, () => this.rewriteArithmetic(n, 'plus', renames, context))
      .exec()
  }

  private isStringConcat(left: BinaryExpression['left'], right: BinaryExpression['left'], leftCode: string): boolean {
    return _match(true)
      .with(isStringLiteral(left) || isStringLiteral(right), () => true)
      .with(this.isLikelyString(left) || this.isLikelyString(right), () => true)
      .with(this.hasTopLevelAppend(leftCode), () => true)
      .with(true, () => false)
      .exec() as boolean
  }

  private hasTopLevelAppend(code: string): boolean {
    let single = false
    let double = false
    for (let cursor = 0; cursor < code.length - 12; cursor++) {
      const character = code[cursor]
      if (character === "'" && !double) {
        single = !single
        continue
      }
      if (character === '"' && !single) {
        double = !double
        continue
      }
      if (!single && !double && code.startsWith(' | append: ', cursor)) return true
    }
    return false
  }

  private isLikelyString(node: BinaryExpression['left']): boolean {
    return _match(true)
      .with(isTemplateLiteral(node), () => true)
      .with(isCallExpression(node), () => STRING_LIKE_METHODS.has(this.methodNameOf(node as CallExpression)))
      .with(true, () => false)
      .exec() as boolean
  }

  private methodNameOf(node: CallExpression): string {
    return _match(isMemberExpression(node.callee) && isIdentifier((node.callee as { property: unknown }).property as Node))
      .with(true, () => ((node.callee as { property: { name: string } }).property as { name: string }).name)
      .with(false, () => '')
      .exec() as string
  }

  private rewriteArithmetic(n: BinaryExpression, filter: string, renames?: Record<string, string>, context?: ParsingContext): void {
    const left = this.generateLiquidCode(n.left, false, renames, context)
    const rightCode = this.generateLiquidCode(n.right, false, renames, context)
    const right = _match(this.hasTopLevelPipe(rightCode))
      .with(true, () => this.hoistArithmetic(rightCode, context))
      .with(false, () => rightCode)
      .exec() as string
    Object.assign(n, identifier(`${left} | ${filter}: ${right}`))
  }

  private hasTopLevelPipe(code: string): boolean {
    let single = false
    let double = false
    for (let cursor = 0; cursor < code.length - 2; cursor++) {
      const character = code[cursor]
      if (character === "'" && !double) {
        single = !single
        continue
      }
      if (character === '"' && !single) {
        double = !double
        continue
      }
      if (!single && !double && character === ' ' && code[cursor + 1] === '|' && code[cursor + 2] === ' ') return true
    }
    return false
  }

  private hoistArithmetic(rightCode: string, context?: ParsingContext): string {
    return _match(context === undefined)
      .with(true, () => {
        throw new ValidationError('Nested arithmetic requires a parsing context.')
      })
      .with(false, () => this.reserveArithmetic(rightCode, context as ParsingContext))
      .exec() as string
  }

  private reserveArithmetic(rightCode: string, context: ParsingContext): string {
    const temporary = context.allocateName('arithmetic')
    context.addPendingAssign(`{% assign ${temporary} = ${rightCode} %}`)
    return temporary
  }

  private normalizeMember(n: Node, inJs = false): void {
    _match(isMemberExpression(n))
      .with(true, () => this.normalizeMemberExpression(n, inJs))
      .with(false, () => undefined)
      .exec()
  }

  private normalizeMemberExpression(n: Node, inJs = false): void {
    const m = n as { property?: unknown; computed?: boolean }
    const prop = m.property as Node | undefined
    const isLength =
      (isIdentifier(prop as Node, { name: 'length' }) && !m.computed) ||
      (prop?.type === 'StringLiteral' && (prop as { value: string }).value === 'length')
    _match(true)
      .with(this.isCssModuleReference(n), () => Object.assign(n, stringLiteral(this.cssModuleName(n))))
      .with(!inJs && this.isBrowserLocationReference(n), () => Object.assign(n, identifier(this.browserLocationCode(n))))
      .with(isMemberExpression(n) && isLength, () => {
        ;(n as { property: { name: string } }).property = identifier('size') as unknown as { name: string }
        ;(n as { computed: boolean }).computed = false
      })
      .with(true, () => undefined)
      .exec()
  }

  private isBrowserLocationReference(n: Node): boolean {
    return this.browserLocationProperty(n) !== null
  }

  private browserLocationProperty(n: Node): string | null {
    const member = n as { object?: Node; property?: Node; computed?: boolean }
    const property = this.staticMemberName(member.property, member.computed === true)
    if (property === null || BROWSER_LOCATION_MEMBERS[property] === undefined) return null
    const object = member.object as Node | undefined
    if (object === undefined) return null
    if (isIdentifier(object, { name: 'location' })) return property
    if (!isMemberExpression(object)) return null
    const parent = object as { object?: Node; property?: Node; computed?: boolean }
    const parentProperty = this.staticMemberName(parent.property, parent.computed === true)
    return parentProperty === 'location' &&
      isIdentifier(parent.object as Node) &&
      BROWSER_LOCATION_ROOTS.has((parent.object as { name: string }).name)
      ? property
      : null
  }

  private staticMemberName(property: Node | undefined, computed: boolean): string | null {
    if (property === undefined) return null
    if (!computed && isIdentifier(property)) return (property as { name: string }).name
    if (isStringLiteral(property)) return (property as { value: string }).value
    return null
  }

  private browserLocationCode(n: Node): string {
    return BROWSER_LOCATION_MEMBERS[this.browserLocationProperty(n) as string]
  }

  private isCssModuleReference(n: Node): boolean {
    const object = (n as { object?: unknown }).object
    const property = (n as { property?: unknown }).property
    return (
      isIdentifier(object as Node) &&
      this.importResolver.getCssModules().has((object as { name: string }).name) &&
      (isIdentifier(property as Node) || isStringLiteral(property as Node))
    )
  }

  private cssModuleName(n: Node): string {
    const property = (n as { property: { name?: string; value?: string } }).property
    return _match(true)
      .with(isIdentifier(property as Node), () => (property as { name: string }).name)
      .with(isStringLiteral(property as Node), () => (property as { value: string }).value)
      .with(true, () => {
        throw new ValidationError('CSS module access requires a static key (e.g. styles.button).')
      })
      .exec() as string
  }

  private postprocess(code: string): string {
    const literals: string[] = []
    const protectedCode = code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (literal) => this.protectLiteral(literal, literals))
    return _pipeReplacements(protectedCode, literals)
  }

  private protectLiteral(literal: string, literals: string[]): string {
    literals.push(literal)
    return `__LIQUIDIFY_LITERAL_${literals.length - 1}__`
  }

  private hasMixedOperators(node: Node): boolean {
    const operators = new Set<string>()
    let hasNegation = false
    traverseFast(node, (child) => {
      _match(isLogicalExpression(child))
        .with(true, () => operators.add((child as LogicalExpression).operator))
        .with(false, () => undefined)
        .exec()
      _match(isUnaryExpression(child) && (child as UnaryExpression).operator === '!')
        .with(true, () => {
          hasNegation = true
        })
        .with(false, () => undefined)
        .exec()
    })
    return (operators.has('&&') && operators.has('||')) || (hasNegation && operators.has('&&'))
  }

  private stabilizedCondition(node: Node, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(context === undefined)
      .with(true, () => {
        throw new ValidationError('Mixed Liquid conditions require a parsing context.')
      })
      .with(false, () => this.stabilizeMixed(node, renames, context as ParsingContext))
      .exec() as string
  }

  private stabilizeMixed(node: Node, renames: Record<string, string> | undefined, context: ParsingContext): string {
    const temporary = context.allocateName('condition')
    const markup = renderCondition(node, `{% assign ${temporary} = true %}`, `{% assign ${temporary} = false %}`, (leaf) =>
      this.generateLiquidCode(leaf, true, renames, context),
    )
    context.addPendingAssign(markup)
    return temporary
  }

  public parseExpression(expr: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const collector = context?.errorCollector
    if (collector === undefined) return this.parseExpressionNodes(expr, renames, context)
    try {
      return this.parseExpressionNodes(expr, renames, context)
    } catch (error) {
      collector.add(error, context?.currentFilePath)
      return ''
    }
  }

  private parseExpressionNodes(expr: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const helper = this.helperCallParser.parseHelperExpression(expr, renames, context)
    return _match(true)
      .with(helper !== null, () => helper as string)
      .with(isNullLiteral(expr), () => `${this.getPendingAssigns(context)}${this.renderOutput('nil', context)}`)
      .with(isBooleanLiteral(expr), () => {
        const lit = (expr as { value: boolean }).value ? 'true' : 'false'
        return `${this.getPendingAssigns(context)}${this.renderOutput(lit, context)}`
      })
      .with(isStringLiteral(expr), () => this.parseStringLiteral(expr as { value: string }, context))
      .with(isTemplateLiteral(expr) && (expr as TemplateLiteral).expressions.length === 0, () =>
        this.parseConstantTemplate(expr as TemplateLiteral, context),
      )
      .with(isObjectExpression(expr), () => {
        throw new ValidationError(
          'Object literals cannot be rendered as Liquid output. Render individual properties or use a Liquid helper.',
          this.filePathOf(context),
          this.errorLocation(expr as unknown as CallExpression),
        )
      })
      .with(isArrayExpression(expr), () => this.parseArrayLiteral(expr as ArrayExpression, renames, context))
      .with(this.loopParser.isMapCallExpression(expr), () => this.loopParser.transformMap(expr as CallExpression, renames, context))
      .with(this.isConsoleCall(expr), () => `<script>${this.generateLiquidCode(expr, false, renames, context)}</script>`)
      .with(isBooleanExpression(expr), () => this.renderBooleanOutput(expr, renames, context))
      .with(isLogicalExpression(expr) && (expr as LogicalExpression).operator === '??', () =>
        this.parseNilCoalescing(expr as LogicalExpression, renames, context),
      )
      .with(true, () => this.parseDefault(expr, renames, context))
      .exec() as string
  }

  private isConsoleCall(expr: Expression): boolean {
    return (
      isCallExpression(expr) &&
      isMemberExpression((expr as CallExpression).callee) &&
      isIdentifier(((expr as CallExpression).callee as { object: unknown }).object as Node, { name: 'console' })
    )
  }

  private renderBooleanOutput(expr: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const markup = renderCondition(expr, 'true', 'false', (node) => this.generateLiquidCode(node, true, renames, context))
    return `${this.getPendingAssigns(context)}${markup}`
  }

  private parseStringLiteral(expr: { value: string }, context?: ParsingContext): string {
    return _match(true)
      .with(expr.value.includes('{{') || expr.value.includes('{%'), () => expr.value)
      .with(this.outputContextOf(context) === 'raw', () => expr.value)
      .with(true, () => escapeHtml(expr.value))
      .exec() as string
  }

  private parseConstantTemplate(expr: TemplateLiteral, context?: ParsingContext): string {
    const quasi = expr.quasis[0].value
    return this.parseStringLiteral({ value: quasi.cooked ?? quasi.raw }, context)
  }

  private parseArrayLiteral(expr: ArrayExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const codes = this.parseArrayItems(expr, renames, context)
    if (codes.length === 0) return ''
    const joined = codes.slice(1).reduce((code, part) => `${code} | append: ${part}`, codes[0] as string)
    return `${this.getPendingAssigns(context)}${this.renderOutput(joined, context)}`
  }

  private parseArrayItems(expr: ArrayExpression, renames?: Record<string, string>, context?: ParsingContext): string[] {
    const elements = expr.elements
    const values = elements.filter((element): element is Expression => element !== null && element.type !== 'SpreadElement')
    if (values.length !== elements.length)
      throw new ValidationError(
        'Array literals with holes or spread elements cannot be rendered as Liquid output.',
        this.filePathOf(context),
        this.errorLocation(expr as unknown as CallExpression),
      )
    return values.map((element) => {
      if (isObjectExpression(element) || isArrayExpression(element))
        throw new ValidationError(
          'Nested object or array literals cannot be rendered as Liquid output.',
          this.filePathOf(context),
          this.errorLocation(element as unknown as CallExpression),
        )
      return hoistPipedArg(this.generateLiquidCode(element, false, renames, context), 'array_item', context)
    })
  }

  private parseNilCoalescing(expr: LogicalExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const left = this.generateLiquidCode(expr.left, false, renames, context)
    const right = this.generateLiquidCode(expr.right, false, renames, context)
    const assigns = this.getPendingAssigns(context)
    return `${assigns}{% if ${left} != nil %}${this.renderOutput(left, context)}{% else %}${this.renderOutput(right, context)}{% endif %}`
  }

  private parseDefault(expr: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const code = this.generateLiquidCode(expr, false, renames, context)
    return `${this.getPendingAssigns(context)}${this.renderOutput(code, context)}`
  }

  private renderOutput(code: string, context?: ParsingContext): string {
    return _match(this.isSnippetChildren(code) && this.outputContextOf(context) !== 'json')
      .with(true, () => `{{ ${code} }}`)
      .with(false, () =>
        _match(this.outputContextOf(context))
          .with('json', () => liquidJsonOutput(code))
          .with('raw', () => `{{ ${code} }}`)
          .with(this.outputContextOf(context), () => escapedOutput(code))
          .exec(),
      )
      .exec() as string
  }

  private isSnippetChildren(code: string): boolean {
    return /^\s*children\s*$/.test(code)
  }

  private outputContextOf(context?: ParsingContext): string {
    return _match(context === undefined || context.outputContext === undefined)
      .with(true, () => 'text')
      .with(false, () => (context as ParsingContext).outputContext as string)
      .exec() as string
  }

  private filePathOf(context?: ParsingContext): string | undefined {
    return _match(context === undefined)
      .with(true, () => undefined)
      .with(false, () => (context as ParsingContext).currentFilePath)
      .exec() as string | undefined
  }

  private errorLocation(n: CallExpression): { line: number; column: number } | undefined {
    const loc = (n as { loc?: { start: { line: number; column: number } } }).loc
    return _match(loc === undefined)
      .with(true, () => undefined)
      .with(false, () => ({
        line: (loc as { start: { line: number } }).start.line,
        column: (loc as { start: { column: number } }).start.column + 1,
      }))
      .exec() as { line: number; column: number } | undefined
  }
}

function hasNodeType(arg: unknown): boolean {
  return typeof arg === 'object' && arg !== null && 'type' in arg
}

function _pipeReplacements(protectedCode: string, literals: string[]): string {
  const replaced = [
    [/\s*===\s*/g, ' == '],
    [/\s*!==\s*/g, ' != '],
    [/\s*&&\s*/g, ' and '],
    [/\s*\|\|\s*/g, ' or '],
    [/\?\./g, '.'],
    [/\.toLowerCase\s*\(\)/g, ' | downcase'],
    [/\.toUpperCase\s*\(\)/g, ' | upcase'],
    [/\.trim\s*\(\)/g, ' | strip'],
    [/\.markdownify\s*\(\)/g, ' | markdownify'],
    [/\.handleize\s*\(\)/g, ' | handleize'],
    [/\.stripHtml\s*\(\)/g, ' | strip_html'],
    [/\.strip_html\s*\(\)/g, ' | strip_html'],
    [/\.money\s*\(\)/g, ' | money'],
    [/\.moneyWithoutCurrency\s*\(\)/g, ' | money_without_currency'],
    [/\.money_without_currency\s*\(\)/g, ' | money_without_currency'],
  ].reduce((code, [pattern, replacement]) => code.replace(pattern as RegExp, replacement as string), protectedCode)
  return replaceIncludesBalanced(replaced)
    .replace(/__LIQUIDIFY_LITERAL_(\d+)__/g, (_, index) => literals[Number(index)])
    .trim()
}

const INCLUDES_NEEDLE = '.includes'

function replaceIncludesBalanced(code: string): string {
  return replaceNextIncludes(code, 0, '')
}

function replaceNextIncludes(code: string, from: number, out: string): string {
  const idx = code.indexOf(INCLUDES_NEEDLE, from)
  return _match(idx === -1)
    .with(true, () => `${out}${code.slice(from)}`)
    .with(false, () => replaceIncludesAt(code, from, idx, out))
    .exec() as string
}

function replaceIncludesAt(code: string, from: number, idx: number, out: string): string {
  const open = skipIncludesWhitespace(code, idx + INCLUDES_NEEDLE.length)
  return _match(code[open] !== '(')
    .with(true, () => replaceNextIncludes(code, open, `${out}${code.slice(from, open)}`))
    .with(false, () => closeIncludesCall(code, from, idx, open, out))
    .exec() as string
}

function skipIncludesWhitespace(code: string, at: number): number {
  return _match(at < code.length && /\s/.test(code[at] ?? ''))
    .with(true, () => skipIncludesWhitespace(code, at + 1))
    .with(false, () => at)
    .exec() as number
}

function closeIncludesCall(code: string, from: number, idx: number, open: number, out: string): string {
  const close = findClosingParen(code, open + 1, 1)
  return _match(close === -1)
    .with(true, () => `${out}${code.slice(from)}`)
    .with(false, () =>
      replaceNextIncludes(code, close + 1, `${out}${code.slice(from, idx)} contains ${code.slice(open + 1, close).trim()}`),
    )
    .exec() as string
}

function findClosingParen(code: string, at: number, depth: number): number {
  return _match(true)
    .with(at >= code.length, () => -1)
    .with(code[at] === '(', () => findClosingParen(code, at + 1, depth + 1))
    .with(code[at] === ')', () => (depth === 1 ? at : findClosingParen(code, at + 1, depth - 1)))
    .with(true, () => findClosingParen(code, at + 1, depth))
    .exec() as number
}
