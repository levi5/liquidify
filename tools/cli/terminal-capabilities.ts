export interface TerminalEnvironment {
  stdoutTTY: boolean
  stderrTTY: boolean
  columns: number
  environment: NodeJS.ProcessEnv
}

export interface TerminalCapabilities {
  rich: boolean
  animate: boolean
  unicode: boolean
  columns: number
}

export function terminalCapabilities(options: { json?: boolean; quiet?: boolean }, terminal: TerminalEnvironment): TerminalCapabilities {
  const env = terminal.environment
  const rich =
    terminal.stdoutTTY && terminal.stderrTTY && !options.json && !options.quiet && !env.CI && !('NO_COLOR' in env) && env.TERM !== 'dumb'
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || ''
  return {
    rich: Boolean(rich),
    animate: Boolean(rich) && !('NO_ANIMATION' in env),
    unicode: !/^(?:C|POSIX)$/i.test(locale),
    columns: Math.max(20, terminal.columns || 80),
  }
}

export function currentTerminal(): TerminalEnvironment {
  return {
    stdoutTTY: Boolean(process.stdout.isTTY),
    stderrTTY: Boolean(process.stderr.isTTY),
    columns: process.stdout.columns || 80,
    environment: process.env,
  }
}
