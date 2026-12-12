import { isFunction, isIdentifier, isMemberExpression, isStringLiteral, isUnaryExpression, type CallExpression } from '@babel/types'
import type { ParsingContext } from '@core/entities/parsing-context'
import { ValidationError } from '@core/errors/validation-error'

export function unsupportedExpression(node: CallExpression, message: string, context?: ParsingContext): ValidationError {
  const start = node.loc?.start
  return new ValidationError(message, context?.currentFilePath, start ? { line: start.line, column: start.column + 1 } : undefined, {
    code: 'LQ_UNSUPPORTED_EXPRESSION',
    phase: 'transform',
    hint: 'Use a supported Liquid helper or move browser logic to a React/DOM component.',
  })
}

export function validateLiquidCall(node: CallExpression, context?: ParsingContext): void {
  if (node.arguments.some((arg) => arg.type === 'SpreadElement'))
    throw unsupportedExpression(node, 'Spread arguments are not supported in Liquid calls.', context)
  if (
    isIdentifier(node.callee) &&
    [
      'String',
      'Number',
      'markdownify',
      'handleize',
      'downcase',
      'upcase',
      'strip',
      'strip_html',
      'money',
      'money_without_currency',
    ].includes(node.callee.name)
  )
    validateArgumentCount(node, 1, 1, context)
  if (!isMemberExpression(node.callee) || !isIdentifier(node.callee.property)) return
  const method = node.callee.property.name
  const object = node.callee.object
  const unaryStatic =
    (isIdentifier(object, { name: 'Math' }) && ['floor', 'ceil', 'round', 'abs'].includes(method)) ||
    (isIdentifier(object, { name: 'JSON' }) && method === 'stringify')
  if (unaryStatic) validateArgumentCount(node, 1, 1, context)
  if (
    !unaryStatic &&
    [
      'toString',
      'toLowerCase',
      'toUpperCase',
      'trim',
      'reverse',
      'upcase',
      'downcase',
      'stripHtml',
      'urlEncode',
      'first',
      'last',
      'size',
      'uniq',
      'compact',
      'sum',
      'floor',
      'ceil',
      'round',
      'abs',
    ].includes(method)
  )
    validateArgumentCount(node, 0, 0, context)
  if (['some', 'every', 'find'].includes(method) && node.arguments.length > 1) validateArgumentCount(node, 1, 1, context)
  if (['includes', 'startsWith', 'endsWith', 'prepend', 'remove'].includes(method)) validateArgumentCount(node, 1, 1, context)
  if (['join', 'truncate', 'truncatewords', 'at'].includes(method)) validateArgumentCount(node, 0, 1, context)
  const fail = (message: string): never => {
    throw unsupportedExpression(node, message, context)
  }
  if (method === 'toFixed') fail('JavaScript .toFixed() is not supported in Liquid output. Use a Shopify money filter for prices.')
  if (['slice', 'substring'].includes(method)) validateBounds(node, method, fail)
  if (method === 'substring' && node.arguments.some((arg) => arg.type !== 'NumericLiteral'))
    fail('Liquid .substring() requires constant non-negative integer bounds. Use .slice() for dynamic bounds.')
  if (method === 'split' && (node.arguments.length !== 1 || !isStringLiteral(node.arguments[0])))
    fail('Liquid .split() requires one literal string separator and does not support a JavaScript limit or regular expression.')
  if (['replace', 'replaceAll'].includes(method)) validateReplacement(node, method, fail)
  if (method === 'sort' && node.arguments.length)
    fail('JavaScript .sort() comparators are not supported in Liquid output. Use a Liquid sort filter with a property name.')
}

export function validateArgumentCount(node: CallExpression, min: number, max: number, context?: ParsingContext): void {
  if (node.arguments.length < min || node.arguments.length > max || node.arguments.some((arg) => arg.type === 'SpreadElement'))
    throw unsupportedExpression(
      node,
      `Liquid call requires ${min === max ? `exactly ${min}` : `${min} to ${max}`} plain argument(s); extra arguments and spreads are not supported.`,
      context,
    )
}

function validateBounds(node: CallExpression, method: string, fail: (message: string) => never): void {
  if (node.arguments.length > 2 || node.arguments.some((arg) => arg.type === 'SpreadElement'))
    fail(`Liquid .${method}() supports at most two plain arguments.`)
  if (node.arguments.some((arg) => isUnaryExpression(arg) && arg.operator === '-'))
    fail(`Negative .${method}() indices are not supported in Liquid output. Use explicit non-negative bounds.`)
  if (node.arguments.some((arg) => arg.type === 'NumericLiteral' && !Number.isSafeInteger(arg.value)))
    fail(`Liquid .${method}() requires integer bounds.`)
}

function validateReplacement(node: CallExpression, method: string, fail: (message: string) => never): void {
  if (
    node.arguments.length !== 2 ||
    node.arguments.some((arg) => arg.type === 'SpreadElement' || arg.type === 'RegExpLiteral' || isFunction(arg))
  )
    fail(
      `Liquid .${method}() requires a string search value and a string replacement; callbacks and regular expressions are not supported.`,
    )
  const [search, replacement] = node.arguments
  if (!isStringLiteral(search) || search.value === '') fail(`Liquid .${method}() requires a non-empty literal string search value.`)
  if (!isStringLiteral(replacement) || /\$(?:[$&'`]|\d|<)/.test(replacement.value))
    fail(`Liquid .${method}() requires a literal replacement without JavaScript $ substitution patterns.`)
}
