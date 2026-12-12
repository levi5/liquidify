import type { ParsedCliArgs } from '#cli/args'
import { startStudio } from '#dist/presentation/studio/server.js'
import { TerminalUI } from '#cli/terminal-ui'

export async function runStudio(options: ParsedCliArgs): Promise<void> {
  const terminal = new TerminalUI(options)
  terminal.start('Starting your local workspace…')
  const studio = await startStudio({ cwd: process.cwd(), configPath: options.configPath, port: options.port }).finally(() =>
    terminal.stop(),
  )
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
  const shutdown = () => {
    void studio.close().catch((error: unknown) => console.error(String(error)))
  }
  for (const signal of signals) process.once(signal, shutdown)
  if (options.json) console.log(JSON.stringify({ status: 'ready', url: studio.url, plugins: false, writes: false }))
  if (!options.json && !options.quiet) {
    console.log(terminal.line('success', `Liquidify Studio: ${studio.url}`))
    console.log(
      terminal.capabilities.rich ? '    Read-only · plugins disabled · Ctrl+C to stop\n' : 'Read-only · plugins disabled · Ctrl+C to stop',
    )
  }
  try {
    await studio.closed
  } finally {
    for (const signal of signals) process.removeListener(signal, shutdown)
  }
}
