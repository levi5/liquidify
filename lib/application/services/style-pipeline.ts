import path from 'node:path'
import type { StyleOutput, StyleSource, StyleTransform, StyleTransformer } from '@core/protocols/style-transform'

export class StylePipeline implements StyleTransformer {
  private readonly transforms: StyleTransform[]

  constructor(transforms: StyleTransform[] = []) {
    this.transforms = [...transforms]
  }

  get extensions(): string[] {
    return [...new Set(this.transforms.flatMap((transform) => transform.extensions.map((extension) => extension.toLowerCase())))]
  }

  handles(filename: string): boolean {
    return this.matching(filename).length > 0
  }

  transform(input: StyleSource): StyleOutput {
    return this.matching(input.filename).reduce<StyleOutput>(
      (current, transform) => {
        const result = transform.transform({ filename: input.filename, source: current.css })
        return { css: result.css, dependencies: [...current.dependencies, ...result.dependencies] }
      },
      { css: input.source, dependencies: [] },
    )
  }

  private matching(filename: string): StyleTransform[] {
    const extension = path.extname(filename).toLowerCase()
    return this.transforms.filter((transform) => transform.extensions.some((candidate) => candidate.toLowerCase() === extension))
  }
}
