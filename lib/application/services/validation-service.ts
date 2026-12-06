import { _match } from 'funcio'
import type { ParsedComponent } from '@core/entities/parsed-component'
import { ValidationError } from '@core/errors/validation-error'
import type { SchemaValidator } from '@application/services/schema-validation'

const JS_EXTENSIONS = ['.tsx', '.jsx', '.js', '.ts']

export class ValidationService {
  constructor(private readonly schemaValidator: SchemaValidator) {}

  public validate(component: ParsedComponent, filePath?: string): void {
    this.schemaValidator.validate(component.schema ?? {}, filePath)
    if (filePath !== undefined) this.validatePath(component, filePath)
  }

  private validatePath(component: ParsedComponent, filePath: string): void {
    const folder = this.folderOf(component, filePath)
    if (folder === '') return
    this.validateImplicitReturn(component, folder, filePath)
    this.validateMode(component, folder, filePath)
  }

  private validateImplicitReturn(component: ParsedComponent, folder: string, filePath: string): void {
    if (component.hasImplicitReturn && (folder === 'sections' || folder === 'snippets')) {
      throw new ValidationError(
        `Implicit return (arrow function without braces) is not allowed in ${folder}. Use an explicit block body with return: () => { return <...> }`,
        filePath,
      )
    }
  }

  private folderOf(component: ParsedComponent, filePath: string): string {
    const normalized = filePath.replace(/\\/g, '/')
    return _match(true)
      .with(normalized.includes('/sections/') || component.type === 'sections', () => 'sections')
      .with(normalized.includes('/snippets/') || component.type === 'snippets', () => 'snippets')
      .with(normalized.includes('/blocks/') || component.type === 'blocks', () => 'blocks')
      .with(true, () => '')
      .exec() as string
  }

  private validateMode(component: ParsedComponent, folder: string, filePath: string): void {
    if (component.mode === 'react') {
      throw new ValidationError(
        `React code is not allowed in "${folder}". Use 'use dom' for plain JavaScript or keep it as pure Liquid.`,
        filePath,
      )
    }
    this.validateJsLogic(component, folder, filePath)
  }

  private validateJsLogic(component: ParsedComponent, folder: string, filePath: string): void {
    if (this.isJsFile(filePath) && component.mode === 'liquid' && (component.hasUncoveredJs || component.hasJsLogic)) {
      throw new ValidationError(
        `Using JavaScript in "${folder}" requires the 'use dom' or 'use script' directive. (Logic detected in the function body or at the top level)`,
        filePath,
      )
    }
  }

  private isJsFile(filePath: string): boolean {
    return JS_EXTENSIONS.some((extension) => filePath.endsWith(extension))
  }
}
