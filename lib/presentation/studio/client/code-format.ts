import type { CodeLanguage } from '@presentation/studio/client/highlight'

const INDENT_UNIT = '  '

export function formatJson(code: string): string {
  try {
    return `${JSON.stringify(JSON.parse(code), null, 2)}\n`
  } catch {
    return code
  }
}

export function formatCss(code: string): string {
  const source = code.replace(/\r\n?/g, '\n')
  const lines = source.split('\n')
  const output: string[] = []
  let depth = 0

  const indent = (level: number) => INDENT_UNIT.repeat(Math.max(0, level))

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      output.push('')
      continue
    }
    if (trimmed.startsWith('/*') || trimmed.startsWith('//')) {
      output.push(`${indent(depth)}${trimmed}`)
      continue
    }
    const openIndex = trimmed.indexOf('{')
    const closeIndex = trimmed.lastIndexOf('}')
    if (openIndex !== -1 && closeIndex !== -1 && closeIndex > openIndex) {
      const selector = trimmed.slice(0, openIndex).trim()
      const body = trimmed.slice(openIndex + 1, closeIndex)
      if (selector) {
        output.push(`${indent(depth)}${selector} {`)
        depth += 1
      }
      for (const declaration of body.split(';').map((part) => part.trim()).filter((part) => part.length > 0)) {
        output.push(`${indent(depth)}${declaration};`)
      }
      output.push(`${indent(Math.max(0, depth - 1))}}`)
      depth = Math.max(0, depth - 1)
      continue
    }
    if (openIndex !== -1) {
      const selector = trimmed.slice(0, openIndex).trim()
      output.push(`${indent(depth)}${selector} {`)
      depth += 1
      continue
    }
    if (trimmed.startsWith('}')) {
      const closes = (trimmed.match(/}/g) ?? []).length
      const closing = trimmed.slice(0, closes).trim()
      for (let index = 0; index < closes; index += 1) {
        output.push(`${indent(Math.max(0, depth - closes + index))}}`)
      }
      depth = Math.max(0, depth - closes)
      continue
    }
    output.push(`${indent(depth)}${trimmed}`)
  }

  const formatted = output.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()
  return `${formatted}\n`
}

export function formatLiquid(code: string): string {
  const lines = code.replace(/\r\n?/g, '\n').split('\n')
  const output: string[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    const schemaStart = /^\s*\{%-?\s*schema\s*-?%\}\s*$/.test(line)
    const schemaEnd = /^\s*\{%-?\s*endschema\s*-?%\}\s*$/.test(line)
    if (schemaStart && index + 1 < lines.length && !schemaEnd) {
      output.push(line)
      let bodyStart = index + 1
      let bodyEnd = bodyStart
      while (bodyEnd < lines.length && !/^\s*\{%-?\s*endschema\s*-?%\}\s*$/.test(lines[bodyEnd])) bodyEnd += 1
      output.push(...formatJson(lines.slice(bodyStart, bodyEnd).join('\n')).split('\n'))
      if (bodyEnd < lines.length) output.push(lines[bodyEnd])
      index = bodyEnd + 1
      continue
    }
    output.push(line)
    index += 1
  }
  return output.join('\n')
}

export function formatCode(code: string, language: CodeLanguage): string {
  if (language === 'json') return formatJson(code)
  if (language === 'css') return formatCss(code)
  if (language === 'liquid') return formatLiquid(code)
  return code
}
