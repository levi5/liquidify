import type { ParsedCliArgs } from '#cli/args'
import type { ProjectBuildResult } from '#dist/core/entities/build-result.js'
import type { OutputChange } from '#dist/infra/adapters/fs/preview-file-system.js'
import { errorDiagnostic } from '#dist/application/services/diagnostics.js'
import { diagnosticReport } from '#cli/diagnostic-report'
import { buildDetails } from '#cli/build-details'
import { TerminalUI } from '#cli/terminal-ui'

export class BuildReporter {
  private readonly terminal: TerminalUI

  constructor(
    private readonly options: Partial<Pick<ParsedCliArgs, 'json' | 'quiet' | 'command' | 'dryRun' | 'profile' | 'verbose' | 'explain'>>,
  ) {
    this.terminal = new TerminalUI(options)
  }

  start(text = 'Compiling your theme…'): void {
    this.terminal.start(text)
  }

  stop(): void {
    this.terminal.stop()
  }

  studioReady(url: string): void {
    this.stop()
    if (this.options.json) {
      console.log(JSON.stringify({ status: 'studio', url, live: true, writes: true }))
      return
    }
    if (this.options.quiet) return
    console.log(this.terminal.line('success', `Liquidify Studio: ${url}`))
    if (this.terminal.capabilities.rich) console.log('    Live watch session · Studio operations stay read-only\n')
  }

  watching(): void {
    if (this.terminal.capabilities.rich) console.log(this.terminal.line('info', 'Watching for changes · Ctrl+C to stop'))
  }

  success(result: ProjectBuildResult & { changes?: OutputChange[] }): void {
    this.stop()
    if (this.options.json) {
      console.log(JSON.stringify({ status: 'success', ...result }))
      return
    }
    if (this.options.quiet) return
    for (const diagnostic of result.diagnostics)
      console.error(
        this.terminal.line(diagnostic.severity === 'error' ? 'error' : 'warning', `${diagnostic.severity}: ${diagnostic.message}`),
      )
    const action = this.options.command === 'check' ? 'Check' : this.options.dryRun ? 'Preview' : 'Build'
    console.log(this.terminal.line('success', `${action} completed: ${result.rebuilt.length} rebuilt, ${result.skipped.length} unchanged.`))
    if (this.terminal.capabilities.rich) console.log(`    ${result.outputFiles.length} outputs · ${result.durationMs.toFixed(0)} ms\n`)
    for (const line of buildDetails(result, this.options)) console.log(line)
    if (this.options.verbose) {
      for (const filename of result.rebuilt) console.log(`Compiled: ${filename}`)
      for (const filename of result.skipped) console.log(`Unchanged: ${filename}`)
    }
    if (this.options.dryRun) {
      for (const change of result.changes ?? []) console.log(`${change.operation}: ${change.filename}`)
    }
  }

  failure(error: unknown): void {
    this.stop()
    const diagnostic = errorDiagnostic(error)
    if (this.options.json) {
      console.log(JSON.stringify({ status: 'error', diagnostics: [diagnostic] }))
      return
    }
    for (const [index, line] of diagnosticReport(diagnostic).entries())
      console.error(index === 0 ? this.terminal.line('error', line) : line)
  }
}
