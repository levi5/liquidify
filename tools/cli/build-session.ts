import path from 'node:path'
import { once } from 'node:events'
import chokidar, { type FSWatcher } from 'chokidar'
import { summarizeBuild, type StudioLiveChannel } from '#dist/presentation/studio/live.js'
import { loadConfig, configWatchPaths } from '#dist/infra/adapters/config/config-loader.js'
import { makeLiquidifyBuilder } from '#dist/main/factories/make-liquidify-builder.js'
import type { LiquidifyBuilder } from '#dist/application/services/liquidify-builder.js'
import { SilentLogger } from '#dist/shared/logger.js'
import type { ParsedCliArgs } from '#cli/args'
import type { BuildReporter } from '#cli/build-reporter'

function failureMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class BuildSession {
  private builder?: LiquidifyBuilder
  private configurationWatcher?: FSWatcher
  private pending: Promise<void> = Promise.resolve()
  private timer?: NodeJS.Timeout
  private closing = false

  constructor(
    private readonly options: ParsedCliArgs,
    private readonly reporter: BuildReporter,
    private readonly live?: StudioLiveChannel,
  ) {}

  async start(): Promise<void> {
    if (this.options.watch) {
      this.configurationWatcher = chokidar.watch(configWatchPaths(process.cwd(), this.options.configPath), { ignoreInitial: true })
      for (const event of ['add', 'change', 'unlink'] as const) {
        this.configurationWatcher.on(event, () => {
          if (this.timer) clearTimeout(this.timer)
          this.timer = setTimeout(() => {
            void this.enqueueReload()
          }, 200)
        })
      }
      this.configurationWatcher.on('error', (error) => this.reporter.failure(error))
      await once(this.configurationWatcher, 'ready')
    }
    await this.enqueueReload()
  }

  async dispose(): Promise<void> {
    this.reporter.stop()
    this.closing = true
    if (this.timer) clearTimeout(this.timer)
    await this.configurationWatcher?.close()
    await this.pending
    try {
      await this.builder?.dispose()
    } finally {
      this.reporter.stop()
    }
  }

  private publishBuilderEvents(builder: LiquidifyBuilder): void {
    const channel = this.live
    if (!channel) return
    const relative = (filename: string) => path.relative(process.cwd(), filename) || filename
    builder.on('file:change', (filename) => void channel.publish({ type: 'file:change', filename: relative(filename) }))
    builder.on('watch:ready', () => void channel.publish({ type: 'watch:ready' }))
    builder.on('build:start', () => void channel.publish({ type: 'build:start' }))
    builder.on('build:end', (result) => {
      channel.publish({
        type: 'build:end',
        summary: summarizeBuild(result),
        outputs: result.outputFiles.map(relative),
        outputsTruncated: false,
      })
    })
    builder.on('build:failed', (error) => void channel.publish({ type: 'build:failed', message: failureMessage(error) }))
    builder.on('error', (error) => void channel.publish({ type: 'build:failed', message: failureMessage(error) }))
  }

  private enqueueReload(): Promise<void> {
    this.pending = this.pending
      .then(() => this.reload())
      .catch((error: unknown) => {
        this.reporter.failure(error)
        this.live?.publish({ type: 'build:failed', message: failureMessage(error) })
        if (!this.options.watch) process.exitCode = 1
      })
    return this.pending
  }

  private async reload(): Promise<void> {
    if (this.closing) return
    const configuration = loadConfig(process.cwd(), this.options.configPath, { plugins: !this.options.noPlugins })
    if (this.options.force) configuration.force = true
    if (this.options.concurrency !== undefined) configuration.concurrency = this.options.concurrency
    if (this.options.mode) configuration.mode = this.options.mode
    if (this.options.sourcemap) configuration.sourcemap = true
    const replacement = makeLiquidifyBuilder(configuration, { logger: new SilentLogger() })
    await this.builder?.dispose()
    this.builder = replacement
    if (this.closing) return
    replacement.on('build:start', () => this.reporter.start())
    replacement.on('build:end', (result) => {
      this.reporter.success(result)
      if (this.options.watch) this.reporter.watching()
    })
    replacement.on('error', (error) => this.reporter.failure(error))
    this.publishBuilderEvents(replacement)
    if (this.options.watch) {
      replacement.watch()
      await once(replacement, 'watch:ready')
    }
    try {
      await replacement.build()
    } catch {
      if (!this.options.watch) process.exitCode = 1
    }
  }
}
