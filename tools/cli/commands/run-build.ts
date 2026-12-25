import type { ParsedCliArgs } from '#cli/args'
import { BuildReporter } from '#cli/build-reporter'
import { loadConfig } from '#dist/infra/adapters/config/config-loader.js'
import { previewProject } from '#dist/main/preview.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { BuildSession } from '#cli/build-session'
import { StudioLiveChannel } from '#dist/presentation/studio/live.js'

export async function runBuild(options: ParsedCliArgs): Promise<void> {
  const reporter = new BuildReporter(options)
  if (options.command === 'check' || options.dryRun) {
    reporter.start(options.command === 'check' ? 'Checking your project without writing files…' : 'Planning output changes…')
    try {
      const configuration = loadConfig(process.cwd(), options.configPath, { plugins: !options.noPlugins })
      if (options.force) configuration.force = true
      if (options.concurrency !== undefined) configuration.concurrency = options.concurrency
      if (options.mode) configuration.mode = options.mode
      if (options.sourcemap) configuration.sourcemap = true
      reporter.success(await previewProject(configuration, {}, { logger: new SilentLogger() }))
    } finally {
      reporter.stop()
    }
    return
  }
  const channel = options.studio ? new StudioLiveChannel() : undefined
  const studio = channel
    ? await (await import('#dist/presentation/studio/server.js')).startStudio({
        cwd: process.cwd(),
        configPath: options.configPath,
        port: options.studioPort,
        live: channel,
        mode: options.mode,
      })
    : undefined
  if (studio) reporter.studioReady(studio.url)
  const session = new BuildSession(options, reporter, channel)
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
  const shutdown = async (): Promise<void> => {
    channel?.close()
    await session.dispose()
    await studio?.close()
    for (const signal of signals) process.removeListener(signal, handleSignal)
  }
  const handleSignal = (): void => {
    void shutdown().catch((error) => {
      reporter.failure(error)
      process.exitCode = 1
    })
  }
  if (options.watch) {
    for (const signal of signals) process.once(signal, handleSignal)
  }
  try {
    await session.start()
  } finally {
    if (!options.watch) await shutdown()
  }
}
