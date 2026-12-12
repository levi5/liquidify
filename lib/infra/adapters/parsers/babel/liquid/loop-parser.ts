import type { LiquidVariableParser } from '@adapters/parsers/babel/liquid/variable-parser'
import {
  type Expression,
  type Node,
  type LVal,
  type VariableDeclaration,
  isCallExpression,
  isMemberExpression,
  isIdentifier,
  type CallExpression,
  type MemberExpression,
  isArrowFunctionExpression,
  identifier,
  variableDeclarator,
  type ArrowFunctionExpression,
  type BlockStatement,
  isBlockStatement,
  type ReturnStatement,
  isReturnStatement,
  isOptionalCallExpression,
  isOptionalMemberExpression,
  type OptionalCallExpression,
  isVariableDeclaration,
  isIfStatement,
  isJSXElement,
  isJSXFragment,
} from '@babel/types'
import { _match } from 'funcio'
import { ValidationError } from '@core/errors/validation-error'
import { ParsingContext } from '@core/entities/parsing-context'
import { hoistLogicalOperators } from '@adapters/parsers/babel/liquid/pipe-guard'
import { unsupportedExpression } from '@adapters/parsers/babel/liquid/call-validation'

export class LiquidLoopParser {
  public renderBody?: (body: unknown, renames?: Record<string, string>, context?: ParsingContext) => string

  constructor(
    private readonly jsxToHtml: (node: unknown, renames?: Record<string, string>, context?: ParsingContext) => string,
    private liquidVariableParser: LiquidVariableParser,
  ) {}

  public isMapCallExpression(expr: Expression): boolean {
    return _match(isCallExpression(expr) || isOptionalCallExpression(expr))
      .with(true, () => this.isMapOrFilter(expr as CallExpression | OptionalCallExpression))
      .with(false, () => false)
      .exec() as boolean
  }

  private isMapOrFilter(expr: CallExpression | OptionalCallExpression): boolean {
    return _match(this.methodName(expr.callee))
      .with('map', () => true)
      .with(this.methodName(expr.callee), () => false)
      .exec() as boolean
  }

  private methodName(callee: CallExpression['callee'] | OptionalCallExpression['callee']): string {
    return _match(isMemberExpression(callee) || isOptionalMemberExpression(callee))
      .with(true, () => this.propertyName((callee as { property: unknown }).property))
      .with(false, () => '')
      .exec() as string
  }

  private propertyName(property: unknown): string {
    return _match(isIdentifier(property as Node))
      .with(true, () => (property as { name: string }).name)
      .with(false, () => '')
      .exec() as string
  }

  public transformMap(expr: CallExpression | OptionalCallExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(this.methodName(expr.callee))
      .with('map', () => this.renderMap(expr, expr.callee as MemberExpression, renames, context))
      .with(this.methodName(expr.callee), () => '')
      .exec() as string
  }

  public renderMapJoin(expr: CallExpression, join: CallExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const callee = expr.callee as MemberExpression
    const callback = expr.arguments[0]
    if (context === undefined) throw new ValidationError('Liquid .map().join() requires a parsing context.')
    const location = expr.loc?.start ? { line: expr.loc.start.line, column: expr.loc.start.column + 1 } : undefined
    const fail = (message: string): never => {
      throw new ValidationError(message, context.currentFilePath, location, { code: 'LQ_UNSUPPORTED_EXPRESSION', phase: 'transform' })
    }
    if (!isArrowFunctionExpression(callback) || callback.params.length === 0 || !isIdentifier(callback.params[0]))
      fail('Liquid .map().join() requires an inline arrow callback such as items.map(item => item.title).join(", ").')
    const fn = callback as ArrowFunctionExpression
    const itemName = this.paramNameOf(fn.params, 0, 'item')
    const localRenames = { ...renames, ...this.indexRenames(fn) }
    const slice = this.sliceSuffix(callee, renames, context)
    const arrayTarget = this.extractArrayTarget(callee)
    const arrayCode = this.liquidVariableParser.generateLiquidCode(arrayTarget as Node, false, renames, context)
    if (arrayCode === '') fail('Liquid .map().join() requires an array target such as items.map(...).join(...).')
    const returnNode = this.extractReturnNode(fn)
    if (returnNode === null) fail('Liquid .map().join() requires a callback that returns a value.')
    if (isJSXElement(returnNode) || isJSXFragment(returnNode))
      fail('Liquid .map().join() requires a scalar callback value. Render JSX with .map() directly instead of joining elements.')
    const separatorNode = join.arguments[0]
    const rawSeparatorCode = separatorNode
      ? this.liquidVariableParser.generateLiquidCode(separatorNode as Node, false, renames, context)
      : '","'
    const separatorCode = hoistLogicalOperators(rawSeparatorCode, 'map_join_separator_value', context)
    const result = context.allocateName('map_join')
    const part = context.allocateName('map_join_item')
    const separator = context.allocateName('map_join_separator')
    const iterationContext = ParsingContext.derive(context, { pendingAssigns: new Set(), processedNodes: new Set() })
    const rawValueCode = this.liquidVariableParser.generateLiquidCode(returnNode as Node, false, localRenames, iterationContext)
    const valueCode = hoistLogicalOperators(rawValueCode, 'map_join_value', iterationContext)
    const valueAssigns = iterationContext.getPendingAssigns()
    const assignments = this.mapAssignments(fn, iterationContext)
    context.addPendingAssign(
      `{% assign ${result} = "" %}\n{% assign ${separator} = ${separatorCode} %}\n{% for ${itemName} in ${arrayCode}${slice} %}\n${assignments}${valueAssigns}{% assign ${part} = ${valueCode} %}\n{% if forloop.first %}{% assign ${result} = ${part} %}{% else %}{% assign ${result} = ${result} | append: ${separator} | append: ${part} %}{% endif %}\n{% endfor %}`,
    )
    return result
  }

  private paramNameOf(params: ArrowFunctionExpression['params'], index: number, fallback: string): string {
    const param = params[index]
    return _match(param !== undefined && isIdentifier(param))
      .with(true, () => (param as { name: string }).name)
      .with(false, () => fallback)
      .exec() as string
  }

  private renderMap(
    expr: CallExpression | OptionalCallExpression,
    callee: MemberExpression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const callback = expr.arguments[0]
    return _match(!isArrowFunctionExpression(callback as Node) || (callback as { params: unknown[] }).params.length === 0)
      .with(true, () => {
        throw unsupportedExpression(
          expr,
          'Liquid .map() requires an inline arrow callback such as items.map(item => item.title).',
          context,
          'Replace the callback reference with an inline arrow function.',
        )
      })
      .with(false, () => this.renderValidMap(callee, callback as ArrowFunctionExpression, renames, context))
      .exec() as string
  }

  private renderValidMap(
    callee: MemberExpression,
    callback: ArrowFunctionExpression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const itemName = this.paramNameOf(callback.params, 0, 'item')
    const localRenames = { ...renames, ...this.indexRenames(callback) }
    const slice = this.sliceSuffix(callee, renames, context)
    const arrayTarget = this.extractArrayTarget(callee)
    const arrayCode = this.liquidVariableParser.generateLiquidCode(arrayTarget as Node, false, renames, context)
    const pending = context?.getPendingAssigns() ?? ''
    if (arrayCode === '' && context?.errorCollector?.hasErrors) return ''
    return _match(arrayCode === '')
      .with(true, () => {
        throw new ValidationError('Liquid .map() requires an array target (e.g. items.map(...)).')
      })
      .with(false, () => {
        const assignments = this.mapAssignments(callback, context)
        const body = this.mapBody(callback, localRenames, context)
        return `${pending}{% for ${itemName} in ${arrayCode}${slice} %}${assignments}${body}{% endfor %}`
      })
      .exec() as string
  }

  private mapBody(callback: ArrowFunctionExpression, localRenames: Record<string, string>, context?: ParsingContext): string {
    const returnNode = this.extractReturnNode(callback)
    return _match(returnNode === null)
      .with(true, () => '')
      .with(false, () => this.jsxToHtml(returnNode as Node, localRenames, context))
      .exec() as string
  }

  private extractArrayTarget(callee: MemberExpression): unknown {
    const object = (callee as { object?: unknown }).object
    return _match(this.isSliceCall(object))
      .with(true, () => ((object as CallExpression).callee as MemberExpression).object)
      .with(false, () => object)
      .exec()
  }

  private isSliceCall(object: unknown): boolean {
    const callee = (object as { callee?: unknown }).callee
    return (
      isCallExpression(object as Node) &&
      isMemberExpression(callee as Node) &&
      isIdentifier((callee as { property?: unknown }).property as Node) &&
      ((callee as { property: { name: string } }).property as { name: string }).name === 'slice'
    )
  }

  private indexRenames(callback: ArrowFunctionExpression): Record<string, string> {
    const param = callback.params[1]
    return _match(param !== undefined && isIdentifier(param))
      .with(true, () => ({ [(param as { name: string }).name]: 'forloop.index0' }))
      .with(false, () => ({}))
      .exec() as Record<string, string>
  }

  private sliceSuffix(callee: MemberExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const object = (callee as { object?: unknown }).object
    return _match(this.isSliceCall(object))
      .with(true, () => this.sliceRange(object as { arguments?: unknown[] }, renames, context))
      .with(false, () => '')
      .exec() as string
  }

  private sliceRange(object: { arguments?: unknown[] }, renames?: Record<string, string>, context?: ParsingContext): string {
    const args = object.arguments ?? []
    const startNum = this.readNumeric(args[0])
    const endNum = this.readNumeric(args[1])
    const startArg = args[0]
    const endArg = args[1]
    if (endNum !== null && startNum !== null && endNum <= startNum) return ' limit: 0'
    const limit =
      endNum !== null && startNum !== null
        ? ` limit: ${endNum - startNum}`
        : this.dynamicLimit(endArg, startNum, startArg, renames, context)
    const offset =
      startNum !== null && startNum > 0
        ? ` offset: ${startNum}`
        : startArg && startNum !== 0
          ? ` offset: ${this.liquidVariableParser.generateLiquidCode(startArg as Node, true, undefined, context)}`
          : ''
    return `${limit}${offset}`
  }

  private dynamicLimit(
    endArg: unknown,
    startNum: number | null,
    startArg: unknown,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    return _match(true)
      .with(endArg === null || endArg === undefined, () => (startNum !== null && startNum > 0 ? ` limit: 9999` : ''))
      .with(startNum !== null && startNum > 0, () => {
        const endCode = this.liquidVariableParser.generateLiquidCode(endArg as Node, true, renames, context)
        return _match(context === undefined)
          .with(true, () => ` limit: ${endCode} | minus: ${startNum}`)
          .with(false, () => {
            const parsed = context as ParsingContext
            const temp = parsed.allocateName('limit')
            parsed.addPendingAssign(`{% assign ${temp} = ${endCode} | minus: ${startNum} %}`)
            return ` limit: ${temp}`
          })
          .exec() as string
      })
      .with(startArg !== null && startArg !== undefined, () => {
        const endCode = this.liquidVariableParser.generateLiquidCode(endArg as Node, true, renames, context)
        const startCode = this.liquidVariableParser.generateLiquidCode(startArg as Node, true, renames, context)
        return _match(context === undefined)
          .with(true, () => ` limit: ${endCode} | minus: ${startCode}`)
          .with(false, () => {
            const parsed = context as ParsingContext
            const temp = parsed.allocateName('limit')
            parsed.addPendingAssign(`{% assign ${temp} = ${endCode} | minus: ${startCode} %}`)
            return ` limit: ${temp}`
          })
          .exec() as string
      })
      .with(true, () => ` limit: ${this.liquidVariableParser.generateLiquidCode(endArg as Node, true, renames, context)}`)
      .exec() as string
  }

  private readNumeric(arg: unknown): number | null {
    const num =
      arg !== null && arg !== undefined && typeof arg === 'object' && 'value' in (arg as Record<string, unknown>)
        ? Number((arg as { value: unknown }).value)
        : NaN
    return Number.isFinite(num) && Number.isInteger(num) && num >= 0 ? num : null
  }

  private mapAssignments(callback: ArrowFunctionExpression, context?: ParsingContext): string {
    return _match(isBlockStatement(callback.body))
      .with(true, () => this.blockAssignments(callback, context))
      .with(false, () => this.destructureAssign(callback, context))
      .exec() as string
  }

  private blockAssignments(callback: ArrowFunctionExpression, context?: ParsingContext): string {
    const lines = ((callback.body as BlockStatement).body ?? []).flatMap((stmt) => this.statementLines(stmt, context))
    const body = lines.filter(Boolean).join('\n')
    const tailed = _match(body !== '')
      .with(true, () => `${body}\n`)
      .with(false, () => '')
      .exec() as string
    return `${this.destructureAssign(callback, context)}${tailed}`
  }

  private statementLines(stmt: BlockStatement['body'][number], context?: ParsingContext): string {
    return _match(true)
      .with(isVariableDeclaration(stmt), () =>
        (stmt as VariableDeclaration).declarations
          .map((decl) => this.liquidVariableParser.parseVariableDeclaration(decl, undefined, context).join('\n'))
          .join('\n'),
      )
      .with(isIfStatement(stmt), () => this.liquidVariableParser.parseIfStatement(stmt, undefined, undefined, context).join('\n'))
      .with(true, () => '')
      .exec() as string
  }

  private destructureAssign(callback: ArrowFunctionExpression, context?: ParsingContext): string {
    const param = callback.params[0]
    if (param === undefined || isIdentifier(param)) return ''
    return this.destructureLine(param as LVal, this.paramNameOf(callback.params, 0, 'item'), context)
  }

  private destructureLine(param: LVal, itemName: string, context?: ParsingContext): string {
    const fakeDeclarator = variableDeclarator(param, identifier(itemName))
    return `${this.liquidVariableParser.parseVariableDeclaration(fakeDeclarator, undefined, context).join('\n')}\n`
  }

  private extractReturnNode(fn: ArrowFunctionExpression): Node | null {
    return _match(isBlockStatement(fn.body))
      .with(true, () => this.blockReturnNode(fn.body as BlockStatement))
      .with(false, () => fn.body as Node)
      .exec() as Node | null
  }

  private blockReturnNode(body: BlockStatement): Node | null {
    const argument = body.body
      .filter((stmt): stmt is ReturnStatement => isReturnStatement(stmt))
      .map((stmt) => stmt.argument)
      .find((arg) => arg !== null && arg !== undefined)
    return (argument ?? null) as Node | null
  }
}
