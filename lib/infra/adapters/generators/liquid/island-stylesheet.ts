import { _match } from 'funcio'
import { join } from 'node:path'
import type { ParsedComponent } from '@core/entities/parsed-component'

export interface IslandStylesheetTarget {
  assetsDir: string
  outputDir: string
  assertSafePath?: (file: string, root: string) => void
  exists: (file: string) => Promise<boolean>
  write: (file: string, content: string, sourcePath?: string) => Promise<void>
  report: (file: string) => Promise<void>
}

export class IslandStylesheetWriter {
  constructor(private readonly target: IslandStylesheetTarget) {}

  public async write(component: ParsedComponent, fileName: string, sourcePath?: string): Promise<void> {
    const css = component.cssAsset ?? ''
    await _match(css.trim() === '')
      .with(true, () => undefined)
      .with(false, () => this.writeStylesheet(css, fileName, sourcePath))
      .exec()
  }

  private async writeStylesheet(css: string, fileName: string, sourcePath?: string): Promise<void> {
    const cssPath = join(this.target.assetsDir, `${fileName}.css`)
    this.target.assertSafePath?.(cssPath, this.target.outputDir)
    const isNewFile = !(await this.target.exists(cssPath))
    await this.target.write(cssPath, css, sourcePath)
    await _match(isNewFile)
      .with(true, () => this.target.report(cssPath))
      .with(false, () => undefined)
      .exec()
  }
}
