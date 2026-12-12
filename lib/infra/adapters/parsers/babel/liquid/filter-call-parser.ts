import {
  isArrowFunctionExpression,
  isBlockStatement,
  isCallExpression,
  isIdentifier,
  isMemberExpression,
  isReturnStatement,
  type ArrowFunctionExpression,
  type CallExpression,
  type Expression,
  type Node,
} from '@babel/types'
import { unsupportedExpression, validateArgumentCount } from '@adapters/parsers/babel/liquid/call-validation'
import { renderCondition } from '@adapters/parsers/babel/liquid/condition'
import { ParsingContext } from '@core/entities/parsing-context'

export class FilterCallParser {
  constructor(
    private readonly generateLiquidCode: (
      node: unknown,
      inCondition?: boolean,
      renames?: Record<string, string>,
      context?: ParsingContext,
    ) => string,
  ) {}

  public isFilterCall(init: unknown): boolean {
    return (
      isCallExpression(init as Node) &&
      isMemberExpression((init as CallExpression).callee) &&
      isIdentifier(((init as CallExpression).callee as { property: Node }).property) &&
      ['filter', 'find'].includes(((init as CallExpression).callee as { property: { name: string } }).property.name)
    )
  }

  public parseFilterAssign(idName: string, init: unknown, renames?: Record<string, string>, context?: ParsingContext): string[] {
    return [`{% assign ${idName} = ${this.generateLiquidCode(init, false, renames, context)} %}`]
  }

  public renderFilter(call: CallExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    validateArgumentCount(call, 1, 1, context)
    const callback = call.arguments[0]
    if (!isArrowFunctionExpression(callback) || callback.async || callback.params.length !== 1 || !isIdentifier(callback.params[0]))
      throw unsupportedExpression(
        call,
        'Liquid .filter() requires a synchronous inline arrow predicate with one identifier parameter.',
        context,
      )
    const predicate = this.predicateBody(call, callback, context)
    const parameter = callback.params[0].name
    if (context === undefined) throw unsupportedExpression(call, 'Liquid .filter() requires a parsing context.', context)
    const source = this.generateLiquidCode((call.callee as { object: Expression }).object, false, renames, context)
    const array = context.allocateName('filter_source')
    const result = context.allocateName('filtered')
    const item = context.allocateName('filter_item')
    const index = context.allocateName('filter_index')
    const entry = context.allocateName('filter_entry')
    const predicateContext = ParsingContext.derive(context, { pendingAssigns: new Set(), processedNodes: new Set() })
    const append = `{% assign ${entry} = ${array} | slice: ${index}, 1 %}{% assign ${result} = ${result} | concat: ${entry} %}`
    const condition = renderCondition(predicate, append, '', (leaf) =>
      this.generateLiquidCode(leaf, true, { ...renames, [parameter]: item }, predicateContext),
    )
    context.addPendingAssign(
      `{% assign ${array} = ${source} %}\n{% assign ${result} = '' | split: ',' %}\n{% for ${item} in ${array} %}\n{% assign ${index} = forloop.index0 %}\n${predicateContext.getPendingAssigns()}${condition}\n{% endfor %}`,
    )
    return result
  }

  private predicateBody(call: CallExpression, callback: ArrowFunctionExpression, context?: ParsingContext): Expression {
    if (!isBlockStatement(callback.body)) return callback.body
    const [statement] = callback.body.body
    if (callback.body.body.length === 1 && isReturnStatement(statement) && statement.argument) return statement.argument
    throw unsupportedExpression(call, 'Liquid .filter() predicate blocks must contain exactly one return with a value.', context)
  }
}
