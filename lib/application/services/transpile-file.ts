import type { IParser } from '@core/protocols/parser'
import type { IGenerator } from '@core/protocols/generator'
import type { ParsedComponent } from '@core/entities/parsed-component'
import type { ValidationService } from '@application/services/validation-service'
import type { PluginRunner } from '@application/services/plugin-runner'

export type TranspileStatus = 'ok' | 'skipped-empty' | 'skipped-unnamed'

export class TranspileFileUseCase {
  get outputFiles(): string[] {
    return this.generator.outputFiles ?? []
  }

  constructor(
    private readonly parser: IParser,
    private readonly generator: IGenerator,
    private readonly validator: ValidationService,
    private readonly plugins?: PluginRunner,
  ) {}

  async beginBuild(files: string[], changed: Set<string>): Promise<void> {
    await this.generator.beginBuild?.(files, changed)
  }

  async finishBuild(): Promise<void> {
    await this.generator.finishBuild?.()
  }

  async abortBuild(): Promise<void> {
    await this.generator.abortBuild?.()
  }

  async stageRuntime(content: string): Promise<void> {
    await this.generator.stageRuntime?.(content)
  }

  async execute(source: string, filePath?: string): Promise<TranspileStatus> {
    if (source.trim() === '') return Promise.resolve<TranspileStatus>('skipped-empty')
    return this.transpile(source, filePath)
  }

  private async transpile(source: string, filePath?: string): Promise<TranspileStatus> {
    const component = await this.parser.parse(source, filePath)
    if (!component.name) return Promise.resolve<TranspileStatus>('skipped-unnamed')
    return this.validateAndGenerate(component, filePath)
  }

  private async validateAndGenerate(component: ParsedComponent, filePath?: string): Promise<TranspileStatus> {
    await this.plugins?.generate(component, filePath)
    this.validator.validate(component, filePath)
    await this.generator.generate(component, filePath)
    return 'ok'
  }
}
