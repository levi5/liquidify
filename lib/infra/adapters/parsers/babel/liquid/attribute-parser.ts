import { EventAttributeConverter } from '@adapters/parsers/babel/liquid/event-attribute-converter'
import {
  isArrowFunctionExpression,
  isExpression,
  isIdentifier,
  isJSXAttribute,
  isJSXExpressionContainer,
  isJSXIdentifier,
  isJSXNamespacedName,
  isJSXSpreadAttribute,
  isMemberExpression,
  isObjectExpression,
  isObjectProperty,
  isSpreadElement,
  isStringLiteral,
  isUnaryExpression,
  isBinaryExpression,
  isBooleanLiteral,
  isConditionalExpression,
  isLogicalExpression,
  type ArrowFunctionExpression,
  type JSXAttribute,
  type JSXExpressionContainer,
  type JSXNamespacedName,
  type JSXSpreadAttribute,
  type Expression,
  type Node,
  type ConditionalExpression,
  type LogicalExpression,
  type ObjectExpression,
} from '@babel/types'

import { HTMLAttributeConverter } from '@adapters/parsers/babel/html/attribute-parser'
import { _match } from 'funcio'
import type { ILiquidExpressionParser } from '@liquidify-types/liquid'
import type { ParsingContext } from '@core/entities/parsing-context'
import { ValidationError } from '@core/errors/validation-error'
import { pascalToKebab } from '@shared/string'
import { BOOLEAN_ATTRIBUTES as booleanAttributes } from '@shared/liquid-constants'
import { escapeAttributeTemplate, escapedOutput } from '@shared/html'
import { renderCondition } from '@adapters/parsers/babel/liquid/condition'
import { unsupportedExpression } from '@adapters/parsers/babel/liquid/call-validation'
import type { LiquidMappingCollector } from '@adapters/parsers/babel/liquid/source-mappings'

const COMPARISON_OPERATORS = new Set(['==', '===', '!=', '!==', '>', '<', '>=', '<='])

export class LiquidAttributeConverter {
  private readonly eventConverter: EventAttributeConverter

  constructor(
    private readonly expressionParser: ILiquidExpressionParser,
    componentName?: string,
    mode?: string,
    private readonly htmlAttributeConverter = new HTMLAttributeConverter(),
    private readonly mappings?: LiquidMappingCollector,
  ) {
    this.eventConverter = new EventAttributeConverter(expressionParser, componentName, mode)
  }

  public getAttributes(
    attributes: Array<JSXAttribute | JSXSpreadAttribute>,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    return attributes
      .map((attr) => this.convertAttributeGuarded(attr, renames, context))
      .filter(Boolean)
      .join('')
  }

  private convertAttributeGuarded(
    attribute: JSXAttribute | JSXSpreadAttribute,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const collector = context?.errorCollector
    try {
      const output = this.convertAttribute(attribute, renames, context)
      if (isJSXAttribute(attribute) && isJSXExpressionContainer(attribute.value) && isExpression(attribute.value.expression))
        this.mappings?.record(attribute.value.expression, output.trim(), context?.currentFilePath)
      return output
    } catch (error) {
      if (collector === undefined) throw error
      collector.add(error, context?.currentFilePath)
      return ''
    }
  }

  private convertAttribute(
    attribute: JSXAttribute | JSXSpreadAttribute,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    if (!isJSXAttribute(attribute)) return this.handleSpreadAttribute(attribute, context)
    const rawName = (attribute as JSXAttribute).name
    if (isJSXNamespacedName(rawName)) {
      return this.convertNamespacedAttribute(attribute as JSXAttribute, rawName, renames, context)
    }
    if (!isJSXIdentifier(rawName)) {
      throw new ValidationError(
        'Namespaced JSX attributes are not supported in Liquid output. Use data-* attributes instead.',
        context?.currentFilePath,
      )
    }
    return this.convertNamedAttribute(attribute as JSXAttribute, renames, context)
  }

  private convertNamespacedAttribute(
    attribute: JSXAttribute,
    rawName: JSXNamespacedName,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const dataName = `data-${rawName.namespace.name}-${rawName.name.name}`
    const renamed = { ...attribute, name: { type: 'JSXIdentifier', name: dataName } } as JSXAttribute
    return this.convertNamedAttribute(renamed, renames, context)
  }

  private handleSpreadAttribute(attribute: JSXAttribute | JSXSpreadAttribute, context?: ParsingContext): string {
    if (!isJSXSpreadAttribute(attribute)) return ''
    const argument = attribute.argument
    if (isObjectExpression(argument)) {
      return this.flattenSpreadObject(argument, context)
    }
    if (isIdentifier(argument) || isMemberExpression(argument)) {
      const spreadName = isIdentifier(argument) ? argument.name : 'props'
      throw unsupportedExpression(
        attribute,
        `JSX spread attributes ({...${spreadName}}) are not supported in Liquid output. List props explicitly (e.g. <div className={props.className} id={props.id}>).`,
        context,
        'List each JSX attribute explicitly instead of spreading a dynamic object.',
      )
    }
    throw unsupportedExpression(
      attribute,
      'JSX spread attributes are not supported in Liquid output. List props explicitly (e.g. <div className={props.className} id={props.id}>).',
      context,
      'List each JSX attribute explicitly instead of spreading a dynamic object.',
    )
  }

  private flattenSpreadObject(expression: ObjectExpression, context?: ParsingContext): string {
    return expression.properties
      .map((prop) => {
        if (isSpreadElement(prop)) {
          throw unsupportedExpression(
            prop,
            'Spread elements inside object expressions in JSX spread attributes are not supported.',
            context,
            'List each JSX attribute explicitly instead of spreading a dynamic object.',
          )
        }
        if (!isObjectProperty(prop) || prop.computed || (!isIdentifier(prop.key) && !isStringLiteral(prop.key)))
          throw unsupportedExpression(
            prop,
            'Computed keys and methods in JSX spread objects are not supported in Liquid output.',
            context,
            'Use explicit JSX attributes with static names.',
          )
        const key = _match(true)
          .with(isIdentifier(prop.key as Node), () => pascalToKebab((prop.key as { name: string }).name))
          .with(isStringLiteral(prop.key as Node), () => (prop.key as { value: string }).value)
          .with(true, () => '')
          .exec() as string
        if (key === '') return ''
        const value = prop.value as Expression
        const rendered = this.renderValue(value, undefined, context)
        return ` ${key}="${rendered}"`
      })
      .filter(Boolean)
      .join('')
  }

  private convertNamedAttribute(attribute: JSXAttribute, renames?: Record<string, string>, context?: ParsingContext): string {
    const attributeName = this.normalizeAttributeName(attribute, context)
    return _match(true)
      .with(!attributeName && !this.eventConverter.isDomMode(context), () => '')
      .with(!attribute.value, () => ` ${attributeName}`)
      .with(
        isStringLiteral(attribute.value),
        () => ` ${attributeName}="${escapeAttributeTemplate((attribute.value as { value: string }).value)}"`,
      )
      .with(isJSXExpressionContainer(attribute.value), () => this.handleExpressionAttribute(attribute, attributeName, renames, context))
      .with(true, () => '')
      .exec() as string
  }

  private handleExpressionAttribute(
    attribute: JSXAttribute,
    attributeName: string,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const expression = (attribute.value as JSXExpressionContainer).expression
    return _match(true)
      .with(!isExpression(expression), () => '')
      .with(this.isEventArrowFunction(attributeName, attribute), () =>
        this.eventConverter.convert(
          attribute as JSXAttribute & { value: JSXExpressionContainer & { expression: ArrowFunctionExpression } },
          attributeName,
          renames,
          context,
        ),
      )
      .with(attributeName === 'style', () => this.handleStyleValue(expression as Expression, renames, context))
      .with(booleanAttributes.has(attributeName), () =>
        this.renderBoolean(expression as Expression, ` ${attributeName}`, '', renames, context),
      )
      .with(true, () => this.handleDefaultExpression(attributeName, expression as Expression, renames, context))
      .exec() as string
  }

  private renderBoolean(
    expression: Expression,
    yes: string,
    no: string,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    return _match(true)
      .with(isBooleanLiteral(expression), () => ((expression as { value: boolean }).value ? yes : no))
      .with(isConditionalExpression(expression), () =>
        this.renderConditionalBoolean(expression as ConditionalExpression, yes, no, renames, context),
      )
      .with(true, () => this.renderConditionBoolean(expression, yes, no, renames, context))
      .exec() as string
  }

  private renderConditionalBoolean(
    expression: ConditionalExpression,
    yes: string,
    no: string,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    const consequent = this.renderBoolean(expression.consequent as Expression, yes, no, renames, context)
    const alternate = this.renderBoolean(expression.alternate as Expression, yes, no, renames, context)
    return this.conditionMarkup(expression.test, consequent, alternate, renames, context)
  }

  private renderConditionBoolean(
    expression: Expression,
    yes: string,
    no: string,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    return this.conditionMarkup(expression, yes, no, renames, context)
  }

  private conditionMarkup(test: Expression, yes: string, no: string, renames?: Record<string, string>, context?: ParsingContext): string {
    return renderCondition(test, yes, no, (node) => this.expressionParser.generateLiquidCode(node, true, renames, context))
  }

  private renderValue(expression: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const rendered = this.renderValueRaw(expression, renames, context)
    return this.hoistQuotedMarkup(rendered, context)
  }

  private renderValueRaw(expression: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(true)
      .with(isStringLiteral(expression), () => escapeAttributeTemplate((expression as { value: string }).value))
      .with(isConditionalExpression(expression), () => this.renderConditionalValue(expression as ConditionalExpression, renames, context))
      .with(isLogicalExpression(expression) && (expression as LogicalExpression).operator === '??', () =>
        this.renderNilCoalescing(expression as LogicalExpression, renames, context),
      )
      .with(isLogicalExpression(expression), () => this.renderLogicalFallback(expression as LogicalExpression, renames, context))
      .with(this.isBooleanExpression(expression), () => this.renderBoolean(expression, 'true', 'false', renames, context))
      .with(true, () => this.renderCodeValue(expression, renames, context))
      .exec() as string
  }

  private renderLogicalFallback(expression: LogicalExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const rawLeft = this.expressionParser.generateLiquidCode(expression.left, false, renames, context)
    const left = this.guardTestValue(rawLeft, context)
    const guard = `${left} == nil or ${left} == "" or ${left} == false or ${left} == 0`
    return _match(expression.operator === '||')
      .with(
        true,
        () =>
          `{% if ${guard} %}${this.renderValueRaw(expression.right as Expression, renames, context)}{% else %}${this.renderValueRaw(expression.left as Expression, renames, context)}{% endif %}`,
      )
      .with(false, () => `{% if ${guard} %}{% else %}${this.renderValueRaw(expression.right as Expression, renames, context)}{% endif %}`)
      .exec() as string
  }

  private guardTestValue(rawLeft: string, context?: ParsingContext): string {
    return _match(context !== undefined && this.hasTopLevelLogic(rawLeft))
      .with(true, () => {
        const parsed = context as ParsingContext
        const temp = parsed.allocateName('cond')
        parsed.addPendingAssign(`{% assign ${temp} = ${rawLeft} %}`)
        return temp
      })
      .with(false, () => rawLeft)
      .exec() as string
  }

  private hasTopLevelLogic(code: string): boolean {
    let single = false
    let double = false
    let template = false
    for (let cursor = 0; cursor < code.length - 4; cursor++) {
      const character = code[cursor]
      const escaped = code[cursor - 1] === '\\'
      if (!escaped && character === "'" && !double && !template) {
        single = !single
        continue
      }
      if (!escaped && character === '"' && !single && !template) {
        double = !double
        continue
      }
      if (!escaped && character === '`' && !single && !double) {
        template = !template
        continue
      }
      if (!single && !double && !template && (code.startsWith(' and ', cursor) || code.startsWith(' or ', cursor))) return true
    }
    return false
  }

  private renderConditionalValue(expression: ConditionalExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const yes = this.renderValue(expression.consequent as Expression, renames, context)
    const no = this.renderValue(expression.alternate as Expression, renames, context)
    return this.conditionMarkup(expression.test, yes, no, renames, context)
  }

  private renderNilCoalescing(expression: LogicalExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const left = this.expressionParser.generateLiquidCode(expression.left, false, renames, context)
    return `{% if ${left} != nil %}${this.renderValueRaw(expression.left as Expression, renames, context)}{% else %}${this.renderValueRaw(expression.right as Expression, renames, context)}{% endif %}`
  }

  private renderCodeValue(expression: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    const code = this.expressionParser.generateLiquidCode(expression, false, renames, context)
    if (code.includes('{%')) {
      throw new ValidationError(
        `Liquid block tags ({% ... %}) cannot live inside an attribute value "${code.slice(0, 60)}". Hoist the condition outside the tag.`,
        context?.currentFilePath,
      )
    }
    return this.renderAttributeCode(code, context)
  }

  private renderAttributeCode(code: string, context?: ParsingContext): string {
    const trimmed = code.trim()
    const alreadyEscaped = /\|\s*escape(?:_once)?\s*$/.test(trimmed)
    return _match(context !== undefined && this.hasDoubleQuote(trimmed))
      .with(true, () => {
        const temp = (context as ParsingContext).allocateName('attribute')
        ;(context as ParsingContext).addPendingAssign(`{% assign ${temp} = ${trimmed} %}`)
        return alreadyEscaped ? `{{ ${temp} }}` : `{{ ${temp} | escape }}`
      })
      .with(false, () => escapedOutput(trimmed))
      .exec() as string
  }

  private hoistQuotedMarkup(markup: string, context?: ParsingContext): string {
    return _match(context !== undefined && this.hasDoubleQuote(markup))
      .with(true, () => {
        const parsed = context as ParsingContext
        const temp = parsed.allocateName('attribute')
        parsed.addPendingAssign(`{% capture ${temp} %}${markup}{% endcapture %}`)
        return `{{ ${temp} }}`
      })
      .with(false, () => markup)
      .exec() as string
  }

  private hasDoubleQuote(code: string): boolean {
    let single = false
    let escaped = false
    for (const character of code) {
      if (escaped) {
        escaped = false
        continue
      }
      if (character === '\\') {
        escaped = true
        continue
      }
      if (character === "'") {
        single = !single
        continue
      }
      if (character === '"' && !single) return true
    }
    return false
  }

  private isBooleanExpression(node: Expression): boolean {
    return (
      isBooleanLiteral(node) ||
      (isUnaryExpression(node) && node.operator === '!') ||
      (isBinaryExpression(node) && COMPARISON_OPERATORS.has(node.operator))
    )
  }

  private handleStyleValue(expression: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(true)
      .with(isObjectExpression(expression), () => this.handleStyleObject(expression as ObjectExpression, renames, context))
      .with(isConditionalExpression(expression), () => this.handleStyleConditional(expression as ConditionalExpression, renames, context))
      .with(true, () => {
        const code = this.expressionParser.generateLiquidCode(expression, false, renames, context)
        if (code.includes('{%')) {
          throw new ValidationError(
            'Liquid block tags are not supported inside style="...". Hoist the condition outside the attribute.',
            context?.currentFilePath,
          )
        }
        return ` style="${this.renderAttributeCode(code, context)}"`
      })
      .exec() as string
  }

  private handleStyleConditional(expression: ConditionalExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const yes = this.renderStyleString(expression.consequent as Expression, renames, context)
    const no = this.renderStyleString(expression.alternate as Expression, renames, context)
    const markup = renderCondition(expression.test, yes, no, (node) =>
      this.expressionParser.generateLiquidCode(node, true, renames, context),
    )
    return ` style="${this.hoistQuotedMarkup(markup, context)}"`
  }

  private renderStyleString(expression: Expression, renames?: Record<string, string>, context?: ParsingContext): string {
    return _match(isStringLiteral(expression))
      .with(true, () => (expression as { value: string }).value)
      .with(isObjectExpression(expression), () => {
        const styles = (expression as ObjectExpression).properties
          .filter(isObjectProperty)
          .map((prop) => this.styleEntry(prop, renames, context))
          .filter(Boolean)
        return styles.join(' ')
      })
      .with(true, () => {
        const code = this.expressionParser.generateLiquidCode(expression, false, renames, context)
        if (code.includes('{%')) {
          throw new ValidationError(
            'Liquid block tags are not supported inside style="...". Hoist the condition outside the attribute.',
            context?.currentFilePath,
          )
        }
        return this.renderAttributeCode(code, context)
      })
      .exec() as string
  }

  private handleStyleObject(expression: ObjectExpression, renames?: Record<string, string>, context?: ParsingContext): string {
    const styles = expression.properties
      .filter(isObjectProperty)
      .map((prop) => this.styleEntry(prop, renames, context))
      .filter(Boolean)
    return styles.length === 0 ? '' : ` style="${styles.join(' ')}"`
  }

  private styleEntry(prop: { key: unknown; value: unknown }, renames?: Record<string, string>, context?: ParsingContext): string {
    const key = _match(true)
      .with(isIdentifier(prop.key as Node), () => pascalToKebab((prop.key as { name: string }).name))
      .with(isStringLiteral(prop.key as Node), () => (prop.key as { value: string }).value)
      .with(true, () => '')
      .exec() as string
    return _match(key === '')
      .with(true, () => '')
      .with(false, () => `${key}: ${this.renderValue(prop.value as Expression, renames, context)};`)
      .exec() as string
  }

  private handleDefaultExpression(
    attributeName: string,
    expression: Expression,
    renames?: Record<string, string>,
    context?: ParsingContext,
  ): string {
    return isEventName(attributeName) && isIdentifier(expression)
      ? this.referenceHandler(attributeName, (expression as { name: string }).name, renames, context)
      : ` ${attributeName}="${this.renderValue(expression, renames, context)}"`
  }

  private referenceHandler(attributeName: string, handlerName: string, renames?: Record<string, string>, context?: ParsingContext): string {
    const handler = this.eventConverter.convertReference(handlerName, attributeName, context)
    return _match(!handler)
      .with(
        true,
        () => ` ${attributeName}="${this.renderValue({ type: 'Identifier', name: handlerName } as Expression, renames, context)}"`,
      )
      .with(false, () => handler as string)
      .exec() as string
  }

  private isEventArrowFunction(
    attributeName: string,
    attribute: JSXAttribute,
  ): attribute is JSXAttribute & { value: JSXExpressionContainer & { expression: ArrowFunctionExpression } } {
    return (
      isEventName(attributeName) &&
      attribute.value !== null &&
      attribute.value !== undefined &&
      isJSXExpressionContainer(attribute.value) &&
      isArrowFunctionExpression(attribute.value.expression)
    )
  }

  private normalizeAttributeName(attribute: JSXAttribute, context?: ParsingContext): string {
    const name = (attribute.name as { name: string }).name
    const converted = this.htmlAttributeConverter.toHtmlAttribute(name, context?.inSvg === true)
    return _match(converted !== '' && converted.startsWith('on'))
      .with(true, () => converted.toLowerCase())
      .with(false, () => converted)
      .exec() as string
  }
}

const DOM_EVENTS = new Set([
  'onclick',
  'ondblclick',
  'onchange',
  'oninput',
  'onsubmit',
  'onfocus',
  'onblur',
  'onkeydown',
  'onkeyup',
  'onkeypress',
  'onmousedown',
  'onmouseup',
  'onmousemove',
  'onmouseover',
  'onmouseout',
  'onmouseenter',
  'onmouseleave',
  'ontouchstart',
  'ontouchend',
  'ontouchmove',
  'onscroll',
  'onload',
  'onerror',
  'onresize',
  'onselect',
  'oncheck',
])

function isEventName(name: string): boolean {
  return DOM_EVENTS.has(name.toLowerCase())
}
