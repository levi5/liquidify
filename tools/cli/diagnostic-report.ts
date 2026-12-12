import fs from 'node:fs'
import type { Diagnostic } from '#dist/core/entities/diagnostic.js'
import { sourceCodeFrame } from '#dist/shared/source-code-frame.js'

export function diagnosticReport(diagnostic: Diagnostic): string[] {
  const identity = diagnostic.code ? `[${diagnostic.code}] ` : ''
  const lines = [`${identity}${diagnostic.message}`]
  if (diagnostic.phase) lines.push(`  Phase: ${diagnostic.phase}`)
  if (diagnostic.hint) lines.push(`  Hint: ${diagnostic.hint}`)
  if (!diagnostic.filePath) return lines
  const location = diagnostic.location ? `:${diagnostic.location.line}:${diagnostic.location.column}` : ''
  lines.push(`  ${diagnostic.filePath}${location}`)
  const frame = diagnostic.codeFrame ?? readCodeFrame(diagnostic)
  if (frame) lines.push(frame)
  return lines
}

function readCodeFrame(diagnostic: Diagnostic): string | undefined {
  if (!diagnostic.filePath || !diagnostic.location) return undefined
  try {
    const descriptor = fs.openSync(diagnostic.filePath, 'r')
    try {
      if (fs.fstatSync(descriptor).size > 1024 * 1024) return undefined
      return sourceCodeFrame(fs.readFileSync(descriptor, 'utf8'), diagnostic.location)
    } finally {
      fs.closeSync(descriptor)
    }
  } catch {
    return undefined
  }
}
