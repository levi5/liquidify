import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { StyleOutput, StyleSource, StyleTransform } from '@core/protocols/style-transform'
import { ValidationError } from '@core/errors/validation-error'

interface SassCompileResult {
  css: string
  loadedUrls?: URL[]
}

interface SassModule {
  compileString(source: string, options: Record<string, unknown>): SassCompileResult
}

interface SassException {
  sassMessage?: string
  message?: string
  span?: { start?: { line?: number; column?: number } }
}

const SASS_EXTENSIONS = ['.scss', '.sass']
const SASS_SPECIFIER = 'sass'

export function createSassTransform(projectRoot: string): StyleTransform {
  let cached: SassModule | undefined
  return {
    name: 'sass',
    extensions: SASS_EXTENSIONS,
    transform: (input: StyleSource): StyleOutput => {
      cached ??= loadSass(projectRoot, input.filename)
      return compile(cached, input)
    },
  }
}

function loadSass(projectRoot: string, filename: string): SassModule {
  const resolver = createRequire(path.join(projectRoot, 'package.json'))
  const loaded = attempt(() => resolver(SASS_SPECIFIER))
  if (loaded !== undefined) return loaded
  throw new ValidationError(
    `Compiling ${path.basename(filename)} requires the "sass" package, which is not installed in this project.`,
    filename,
    undefined,
    {
      code: 'LQ_INVALID_CONFIG',
      phase: 'configuration',
      hint: 'Install it with "npm install --save-dev sass", or import a plain .css file instead.',
    },
  )
}

function attempt(load: () => unknown): SassModule | undefined {
  try {
    const loaded = load() as { default?: SassModule } & SassModule
    const candidate = typeof loaded?.compileString === 'function' ? loaded : loaded?.default
    return typeof candidate?.compileString === 'function' ? candidate : undefined
  } catch {
    return undefined
  }
}

function compile(sass: SassModule, input: StyleSource): StyleOutput {
  try {
    const result = sass.compileString(input.source, {
      syntax: input.filename.toLowerCase().endsWith('.sass') ? 'indented' : 'scss',
      loadPaths: [path.dirname(input.filename)],
      url: pathToFileURL(input.filename),
      style: 'expanded',
      sourceMap: false,
    })
    return { css: result.css, dependencies: loadedFiles(result, input.filename) }
  } catch (error) {
    throw styleError(error as SassException, input.filename)
  }
}

function loadedFiles(result: SassCompileResult, filename: string): string[] {
  const loaded = result.loadedUrls ?? []
  return loaded
    .filter((url) => url.protocol === 'file:')
    .map((url) => fileURLToPath(url))
    .filter((file) => file !== filename)
}

function styleError(error: SassException, filename: string): ValidationError {
  const start = error.span?.start
  const location = start?.line === undefined ? undefined : { line: start.line + 1, column: (start.column ?? 0) + 1 }
  return new ValidationError(
    `Sass failed to compile ${path.basename(filename)}: ${error.sassMessage ?? error.message ?? 'unknown error'}`,
    filename,
    location,
    {
      code: 'LQ_SYNTAX_ERROR',
      phase: 'compile',
      hint: 'Fix the reported Sass syntax. Liquidify compiles the file before writing CSS, so invalid Sass never reaches the theme.',
    },
  )
}
