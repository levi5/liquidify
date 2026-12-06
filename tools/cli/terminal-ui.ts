import ora, { type Options, type Ora } from 'ora'
import { terminalCapabilities, currentTerminal, type TerminalEnvironment } from '#cli/terminal-capabilities'
import { bannerLines, helpText, statusLine, type TerminalStatus } from '#cli/terminal-format'

type Progress = Pick<Ora, 'text' | 'start' | 'stop'>

export class TerminalUI {
  readonly capabilities
  private spinner?: Progress

  constructor(
    options: { json?: boolean; quiet?: boolean } = {},
    terminal: TerminalEnvironment = currentTerminal(),
    private readonly createSpinner: (options: Options) => Progress = ora,
  ) {
    this.capabilities = terminalCapabilities(options, terminal)
  }

  banner(version: string): void {
    for (const line of bannerLines(version, this.capabilities)) console.log(line)
  }

  help(text: string): void {
    console.log(helpText(text, this.capabilities))
  }

  line(kind: TerminalStatus, text: string): string {
    return statusLine(kind, text, this.capabilities)
  }

  start(text: string): void {
    if (!this.capabilities.animate) return
    if (this.spinner) {
      this.spinner.text = text
      return
    }
    this.spinner = this.createSpinner({
      text,
      stream: process.stderr,
      color: 'cyan',
      spinner: this.capabilities.unicode ? 'dots' : 'line',
      isEnabled: true,
      hideCursor: false,
      discardStdin: false,
    })
    this.spinner.start()
  }

  stop(): void {
    this.spinner?.stop()
    this.spinner = undefined
  }
}
