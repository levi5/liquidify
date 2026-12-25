import { _match, _try } from 'funcio'
import { booleanLiteral, isIdentifier, numericLiteral, stringLiteral, type Node } from '@babel/types'
import type { ParsingContext } from '@core/entities/parsing-context'

export interface ImportedValueReader {
  getImports(): Map<string, { source: string; specifierName: string }>
  getCssModules(): { has(name: string): boolean }
  resolveExternalVariable(source: string, specifier: string, filePath: string): unknown
}

const NON_VALUE_KEYS: Record<string, string[]> = {
  CallExpression: ['callee'],
  NewExpression: ['callee'],
  MemberExpression: ['property'],
  OptionalCallExpression: ['callee'],
  OptionalMemberExpression: ['property'],
  ObjectProperty: ['key'],
  ObjectMethod: ['key'],
  ClassMethod: ['key'],
  JSXAttribute: ['name'],
  JSXOpeningElement: ['name'],
  JSXClosingElement: ['name'],
  JSXMemberExpression: ['property'],
  LabeledStatement: ['label'],
}

export function isValuePosition(parent: Node, key: string): boolean {
  return !(NON_VALUE_KEYS[parent.type] ?? []).includes(key)
}

function scalarLiteral(value: unknown): Node | undefined {
  return _match(typeof value)
    .with('string', () => stringLiteral(value as string))
    .with('number', () => (Number.isFinite(value as number) ? numericLiteral(value as number) : undefined))
    .with('boolean', () => booleanLiteral(value as boolean))
    .with(typeof value, () => undefined)
    .exec() as Node | undefined
}

export class ImportedConstantResolver {
  constructor(private readonly imports: ImportedValueReader) {}

  public substitute(node: Node, context?: ParsingContext): void {
    if (!isIdentifier(node)) return
    const name = (node as { name: string }).name
    const imported = this.imports.getImports().get(name)
    const filePath = context?.currentFilePath
    if (imported === undefined || filePath === undefined || this.imports.getCssModules().has(name)) return
    const literal = scalarLiteral(this.valueOf(imported.source, imported.specifierName, filePath))
    if (literal === undefined) return
    delete (node as { name?: unknown }).name
    Object.assign(node, literal)
  }

  private valueOf(source: string, specifier: string, filePath: string): unknown {
    return _try
      .sync(() => this.imports.resolveExternalVariable(source, specifier, filePath))
      .match({ right: (value) => value, left: () => undefined })
  }
}
