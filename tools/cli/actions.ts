import { formatHelp, type ParsedCliArgs, type CliCommand } from '#cli/args'
import { TerminalUI } from '#cli/terminal-ui'
import { packageVersion } from '#cli/version'

type CommandAction = (options: ParsedCliArgs) => Promise<void>

async function runCompilation(options: ParsedCliArgs): Promise<void> {
  const { runBuild } = await import('#cli/commands/run-build')
  await runBuild(options)
}

const actions: Record<CliCommand, CommandAction> = {
  help: async (options) => {
    new TerminalUI(options).help(formatHelp())
  },
  version: async (options) => {
    const version = packageVersion()
    console.log(options.json ? JSON.stringify({ version }) : `liquidify ${version}`)
  },
  init: async (options) => {
    const { parseInitArgs, runInit } = await import('#cli/commands/init')
    const initialization = parseInitArgs(options.initArgs)
    const terminal = new TerminalUI(options)
    terminal.start('Preparing your Shopify theme…')
    try {
      await runInit(initialization.targetDir, initialization.template, initialization.force || options.force, {
        ...options,
        quiet: options.quiet || terminal.capabilities.rich,
      })
    } finally {
      terminal.stop()
    }
    if (terminal.capabilities.rich) {
      console.log(terminal.line('success', `Theme ready: ${initialization.targetDir}`))
      console.log('    Inside that directory: npm install · npm run dev')
      console.log('    Preview: shopify theme dev\n')
    }
  },
  doctor: async (options) => {
    const { runDoctor } = await import('#cli/commands/doctor')
    await runDoctor(options)
  },
  'theme-check': async (options) => {
    const { runThemeCheck } = await import('#cli/commands/theme-check')
    await runThemeCheck(options)
  },
  generate: async (options) => {
    const { runGenerate } = await import('#cli/commands/generate')
    await runGenerate(options)
  },
  build: runCompilation,
  check: runCompilation,
  studio: async (options) => {
    const { runStudio } = await import('#cli/commands/studio')
    await runStudio(options)
  },
}

export function executeCliAction(options: ParsedCliArgs): Promise<void> {
  return actions[options.command](options)
}
