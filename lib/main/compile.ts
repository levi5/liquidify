import path from 'node:path'
import type { CompileOptions, CompileResult } from '@core/entities/compile-result'
import { SilentLogger } from '@shared/logger'
import { NodeFileSystem } from '@adapters/fs/node-file-system'
import { EsbuildCompiler } from '@adapters/compilers/esbuild/esbuild-compiler'
import { makeComponentParser } from '@main/factories/make-component-parser'
import { ValidationService } from '@application/services/validation-service'
import { SchemaValidator } from '@application/services/schema-validation'
import { buildLiquidContent } from '@adapters/generators/liquid/liquid-content'
import { toSafeFileName } from '@shared/string'
import { errorDiagnostic } from '@application/services/diagnostics'
import { DEFAULT_BUILD_LIMITS } from '@core/entities/build-limits'
import { LiquidMappingCollector } from '@adapters/parsers/babel/liquid/source-mappings'
import { preprocessLiquidDelimiters } from '@adapters/parsers/babel/preprocessing'
import { replaceLiquidPipes } from '@adapters/parsers/babel/preprocessing/replace-liquid-pipes'

export async function compile(source: string, options: CompileOptions = {}): Promise<CompileResult> {
  const projectRoot = path.resolve(options.cwd ?? process.cwd())
  const filename = options.filename ? path.resolve(projectRoot, options.filename) : undefined
  const result: CompileResult = { assets: [], diagnostics: [] }
  try {
    options.signal?.throwIfAborted()
    if (Buffer.byteLength(source, 'utf8') > DEFAULT_BUILD_LIMITS.maxSourceBytes)
      throw new Error('Source exceeds the default maxSourceBytes limit.')
    if (!source.trim()) return result
    const mappingCollector =
      options.liquidMappings &&
      !/\bimport\b/.test(source) &&
      preprocessLiquidDelimiters(source) === source &&
      replaceLiquidPipes(source) === source
        ? new LiquidMappingCollector()
        : undefined
    const { parser } = makeComponentParser({
      projectRoot,
      fileSystem: new NodeFileSystem(),
      compiler: new EsbuildCompiler({ mode: options.mode, sourcemap: options.sourcemap }),
      logger: options.logger ?? new SilentLogger(),
      react: options.react,
      liquidMappings: mappingCollector,
    })
    const component = await parser.parse(source, filename)
    new ValidationService(new SchemaValidator()).validate(component, filename)
    options.signal?.throwIfAborted()
    if (!component.name) return result
    result.name = component.name
    const basename = toSafeFileName(component.name)
    const scriptOnly = component.mode === 'react' || (!component.type && (component.mode === 'dom' || component.mode === 'dom:global'))
    if (!scriptOnly) result.liquid = buildLiquidContent(component, basename)
    if (options.liquidMappings)
      result.liquidMappings = mappingCollector && result.liquid ? mappingCollector.resolve(source, result.liquid) : []
    if (component.hasScript && component.script) result.assets.push({ filename: `${basename}.js`, content: component.script })
    if (component.cssAsset) result.assets.push({ filename: `${basename}.css`, content: component.cssAsset })
    if (component.globalCss) result.assets.push({ filename: 'global.css', content: component.globalCss })
  } catch (error) {
    result.diagnostics.push(errorDiagnostic(error, source))
  }
  return result
}
