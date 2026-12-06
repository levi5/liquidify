#!/usr/bin/env node
import { parseCliArgs } from '#cli/args'
import { BuildReporter } from '#cli/build-reporter'
import { executeCliAction } from '#cli/actions'
import { TerminalUI } from '#cli/terminal-ui'
import { packageVersion } from '#cli/version'

export async function cli(argumentsList: string[] = process.argv.slice(2)): Promise<void> {
  try {
    const options = parseCliArgs(argumentsList)
    const informational = options.command === 'help' || options.command === 'version'
    if (!informational && !options.noBanner) new TerminalUI(options).banner(packageVersion())
    await executeCliAction(options)
  } catch (error) {
    new BuildReporter({
      json: argumentsList.includes('--json'),
      quiet: argumentsList.some((argument) => argument === '--quiet' || argument === '-q'),
    }).failure(error)
    process.exitCode = 1
  }
}

if (typeof require !== 'undefined' && require.main === module) void cli()
