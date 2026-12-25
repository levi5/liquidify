export interface StyleSource {
  filename: string
  source: string
}

export interface StyleOutput {
  css: string
  dependencies: string[]
}

export interface StyleTransform {
  name: string
  extensions: string[]
  transform(input: StyleSource): StyleOutput
}

export interface StyleTransformer {
  extensions: string[]
  handles(filename: string): boolean
  transform(input: StyleSource): StyleOutput
}
