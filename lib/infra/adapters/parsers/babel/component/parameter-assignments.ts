import generate from '@babel/generator'
import {
  isAssignmentPattern,
  isIdentifier,
  isObjectPattern,
  isObjectProperty,
  isStringLiteral,
  type Function as BabelFunction,
} from '@babel/types'

export function parameterAssignments(fn: BabelFunction): string[] {
  const parameter = fn.params[0]
  if (!isObjectPattern(parameter)) return []
  const assignments: string[] = []
  for (const prop of parameter.properties) {
    if (!isObjectProperty(prop) || prop.computed) continue
    const key = isIdentifier(prop.key) ? prop.key.name : isStringLiteral(prop.key) ? prop.key.value : ''
    const value = isAssignmentPattern(prop.value) ? prop.value.left : prop.value
    if (!isIdentifier(value) || key === '') continue
    const name = value.name
    if (key !== name) assignments.push(`{% assign ${name} = ${key} %}`)
    if (isAssignmentPattern(prop.value)) {
      const fallback = generate(prop.value.right).code
      assignments.push(`{% if ${name} == nil %}\n  {% assign ${name} = ${fallback} %}\n{% endif %}`)
    }
  }
  return assignments
}
