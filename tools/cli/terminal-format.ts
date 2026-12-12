import kleur from 'kleur'
import type { TerminalCapabilities } from '#cli/terminal-capabilities'

export type TerminalStatus = 'success' | 'error' | 'warning' | 'info'

const symbols = {
  success: ['✓', '+'],
  error: ['✕', '!'],
  warning: ['⚠', '!'],
  info: ['◇', '>'],
}
const tones = { success: kleur.green, error: kleur.red, warning: kleur.yellow, info: kleur.cyan }

export function statusLine(kind: TerminalStatus, text: string, capabilities: TerminalCapabilities): string {
  if (!capabilities.rich) return text
  return `  ${tones[kind](symbols[kind][capabilities.unicode ? 0 : 1])} ${text}`
}

export function bannerLines(version: string, capabilities: TerminalCapabilities): string[] {
  if (!capabilities.rich) return []
  const symbol = capabilities.unicode ? '◇' : '*'
  const heading = `  ${symbol} ${kleur.bold('liquidify')} ${kleur.gray(`v${version}`)}`
  if (capabilities.columns < 48)
    return ['', `  ${symbol} ${kleur.bold('liquidify')}`, `    ${kleur.gray(`v${version}`.slice(0, capabilities.columns - 4))}`, '']
  return [
    '',
    heading,
    kleur.gray(`    TSX ${capabilities.unicode ? '→' : '->'} Shopify Liquid`),
    kleur.gray(`    ${capabilities.unicode ? '─'.repeat(32) : '-'.repeat(32)}`),
    '',
  ]
}

export function helpText(text: string, capabilities: TerminalCapabilities): string {
  if (!capabilities.rich) return text
  return text
    .split('\n')
    .map((line) => {
      if (/^\s{2}(?:Usage|Commands|Options):$/.test(line)) return kleur.bold().cyan(line)
      return line.replace(/^(\s{4})([a-z][\w-]*|--[\w-]+)/, (_match, padding, command) => `${padding}${kleur.bold(command)}`)
    })
    .join('\n')
}
