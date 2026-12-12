import {
  isFunction,
  isIdentifier,
  isMemberExpression,
  isStringLiteral,
  isUnaryExpression,
  isNumericLiteral,
  isArrowFunctionExpression,
  isBinaryExpression,
  type CallExpression,
  type Node,
} from '@babel/types'
import type { ParsingContext } from '@core/entities/parsing-context'
import { ValidationError } from '@core/errors/validation-error'

export function unsupportedExpression(node: Node, message: string, context?: ParsingContext, hint?: string): ValidationError {
  const start = node.loc?.start
  return new ValidationError(message, context?.currentFilePath, start ? { line: start.line, column: start.column + 1 } : undefined, {
    code: 'LQ_UNSUPPORTED_EXPRESSION',
    phase: 'transform',
    hint: hint ?? 'Use a supported Liquid helper or move browser logic to a React/DOM component.',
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
  if (method === 'toFixed') {
    if (
      node.arguments.length > 1 ||
      (node.arguments.length === 1 &&
        (!isNumericLiteral(node.arguments[0]) ||
          !Number.isInteger(node.arguments[0].value) ||
          node.arguments[0].value > (isNumericLiteral(object) ? 100 : 20)))
    )
      throw unsupportedExpression(
        node,
        'Liquid .toFixed() requires a constant integer precision between 0 and 20 for dynamic values.',
        context,
        'For prices use money(value); otherwise format the value before passing it to Liquid or use a React/DOM component.',
      )
  }
  if (['slice', 'substring'].includes(method)) validateBounds(node, method, fail)
  if (method === 'split' && (node.arguments.length !== 1 || !isStringLiteral(node.arguments[0])))
    fail('Liquid .split() requires one literal string separator and does not support a JavaScript limit or regular expression.')
  if (['replace', 'replaceAll'].includes(method)) validateReplacement(node, method, fail)
  if (method === 'sort' && node.arguments.length && !sortComparator(node))
    throw unsupportedExpression(
      node,
      'Liquid supports only numeric property comparators such as (a, b) => a.price - b.price.',
      context,
      'Sort the data before passing it to Liquid, use a suitable Shopify sort filter, or move interactive sorting to React/DOM.',
    )
}

export function sortComparator(node: CallExpression): { property: string; descending: boolean } | undefined {
  if (node.arguments.length !== 1) return undefined
  const fn = node.arguments[0]
  if (!isArrowFunctionExpression(fn) || fn.async || fn.params.length !== 2) return undefined
  const [first, second] = fn.params
  if (!isIdentifier(first) || !isIdentifier(second) || first.name === second.name) return undefined
  if (!isBinaryExpression(fn.body, { operator: '-' })) return undefined
  const { left, right } = fn.body
  if (
    !isMemberExpression(left) ||
    !isMemberExpression(right) ||
    left.computed ||
    right.computed ||
    !isIdentifier(left.object) ||
    !isIdentifier(right.object) ||
    !isIdentifier(left.property) ||
    !isIdentifier(right.property) ||
    left.property.name !== right.property.name
  )
    return undefined
  if (left.object.name === first.name && right.object.name === second.name) return { property: left.property.name, descending: false }
  if (left.object.name === second.name && right.object.name === first.name) return { property: left.property.name, descending: true }
  return undefined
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
  if (
    node.arguments.some(
      (arg) =>
        (arg.type === 'NumericLiteral' && !Number.isSafeInteger(arg.value)) ||
        (isUnaryExpression(arg) && arg.argument.type === 'NumericLiteral' && !Number.isSafeInteger(arg.argument.value)),
    )
  )
    fail(`Liquid .${method}() requires integer bounds.`)
}

function validateReplacement(node: CallExpression, method: string, fail: (message: string) => never): void {
  const first = node.arguments[0]
  const literalPattern = first?.type === 'RegExpLiteral' ? literalRegexPattern(first.pattern) : undefined
  if (
    first?.type === 'RegExpLiteral' &&
    literalPattern !== undefined &&
    ((method === 'replace' && (first.flags === '' || first.flags === 'g')) || (method === 'replaceAll' && first.flags === 'g'))
  ) {
    validateLiteralRegexReplacement(node, method, literalPattern, first.flags, fail)
    return
  }
  if (first?.type === 'RegExpLiteral')
    fail(
      `Liquid .${method}() supports only literal regular expressions without flags, or with the "g" flag. Character classes, quantifiers, captures and other flags require JavaScript.`,
    )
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

function literalRegexPattern(pattern: string): string | undefined {
  let result = ''
  for (let index = 0; index < pattern.length; index++) {
    const character = pattern[index]
    if (character === '\\') {
      const escaped = pattern[++index]
      if (!escaped || !'^$\\.*+?()[]{}|/-'.includes(escaped)) return undefined
      result += escaped
    } else {
      if ('^$.*+?()[]{}|'.includes(character)) return undefined
      result += character
    }
  }
  return result || undefined
}

function validateLiteralRegexReplacement(
  node: CallExpression,
  method: string,
  pattern: string,
  flags: string,
  fail: (message: string) => never,
): void {
  const replacement = node.arguments[1]
  if (node.arguments.length !== 2 || !isStringLiteral(replacement) || /\$(?:[$&'`]|\d|<)/.test(replacement.value))
    fail(`Liquid .${method}() requires a literal replacement without JavaScript $ substitution patterns.`)
  node.arguments[0] = { type: 'StringLiteral', value: pattern }
  if (method === 'replace' && flags === 'g' && isMemberExpression(node.callee) && isIdentifier(node.callee.property))
    node.callee.property.name = 'replaceAll'
}
