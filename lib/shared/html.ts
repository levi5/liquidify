import { _pipe } from 'funcio'

export function escapeHtml(value: string): string {
  return _pipe(
    String(value ?? ''),
    (current) => current.replace(/&/g, '&amp;'),
    (current) => current.replace(/</g, '&lt;'),
    (current) => current.replace(/>/g, '&gt;'),
    (current) => current.replace(/"/g, '&quot;'),
    (current) => current.replace(/'/g, '&#39;'),
  )
}

export function escapedOutput(code: string): string {
  const trimmed = code.trim()
  const hasEscape = /\|\s*escape(?:_once)?\s*$/.test(trimmed)
  const escaped = hasEscape ? trimmed : `${trimmed} | escape`
  return `{{ ${escaped} }}`
}

export function escapeAttributeTemplate(value: string): string {
  return value
    .split(/({{[\s\S]*?}}|{%[\s\S]*?%})/g)
    .map((part) => escapeTemplatePart(part))
    .join('')
}

function escapeTemplatePart(part: string): string {
  if (part.startsWith('{{')) return escapedOutput(part.slice(2, -2).trim())
  if (part.startsWith('{%')) return part
  return escapeHtml(part)
}

export function jsonForHtml(value: unknown): string {
  return _pipe(
    JSON.stringify(value) ?? 'null',
    (current) => current.replace(/</g, '\\u003c'),
    (current) => current.replace(/\u2028/g, '\\u2028'),
    (current) => current.replace(/\u2029/g, '\\u2029'),
  )
}

export function liquidJsonOutput(code: string): string {
  return `{{ ${code} | json | replace: '<', '\\u003c' }}`
}
