import path from 'node:path'
import { statSync } from 'node:fs'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioSourceFile } from '@core/entities/studio-inspection'
import type { Diagnostic } from '@core/entities/diagnostic'
import { resolveBuildLimits } from '@core/entities/build-limits'
import { NodeFileSystem } from '@adapters/fs/node-file-system'
import { ModuleResolver } from '@adapters/fs/module-resolver'
import { discoverProjectFiles } from '@adapters/fs/discover-project-files'
import { ASTParser } from '@adapters/parsers/babel/ASTParser'
import { ImportGraphBuilder, type ImportGraph } from '@application/services/import-graph-builder'
import { DirectiveScanner } from '@application/services/component-registry'
import { errorDiagnostic } from '@application/services/diagnostics'

export const STUDIO_SOURCE_BUDGET = 384000
export const STUDIO_SOURCE_LIMIT = 24000

class StudioSourceReader extends NodeFileSystem {
  constructor(
    private readonly root: string,
    private readonly maxBytes: number,
  ) {
    super()
  }

  private allowed(filename: string): boolean {
    const relative = path.relative(this.root, path.resolve(filename))
    return (
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative) &&
      !relative.split(path.sep).some((part) => ['node_modules', '.git'].includes(part)) &&
      /\.(?:[jt]sx?|s?css|json)$/.test(filename)
    )
  }

  override existsSync(filename: string): boolean {
    return this.allowed(filename) && super.existsSync(filename)
  }

  override readFileSync(filename: string): string {
    if (!this.allowed(filename)) throw new Error('Inspector source is outside the supported local source boundary.')
    this.assertSafePath(filename, this.root)
    if (statSync(filename).size > this.maxBytes) throw new Error('Inspector source exceeds maxSourceBytes.')
    return super.readFileSync(filename)
  }
}

function kind(filename: string, source: string, scanner: DirectiveScanner): StudioSourceFile['kind'] {
  if (/\.s?css$/.test(filename)) return 'stylesheet'
  if (/\.json$/.test(filename)) return 'configuration'
  try {
    const directives = scanner.scan(source, filename)
    if (directives.isReact) return 'island'
    if (directives.isSections) return 'section'
    if (directives.isSnippet) return 'snippet'
    if (directives.isDom) return 'script'
  } catch {}
  return 'module'
}

export async function studioSourceGraph(options: LiquidifyConfig) {
  const root = path.resolve(options.cwd ?? process.cwd())
  const limits = resolveBuildLimits(options.limits)
  const reader = new StudioSourceReader(root, limits.maxSourceBytes)
  const components = path.resolve(root, options.componentsDir)
  reader.assertSafePath(components, root)
  const files = await discoverProjectFiles(components, path.resolve(root, options.output))
  if (files.length > Math.min(limits.maxFiles, 2000)) throw new Error('Inspector supports at most 2,000 source entries.')
  const parser = new ASTParser()
  const builder = new ImportGraphBuilder(reader, new ModuleResolver(reader), parser, {
    ...limits,
    maxDependencies: Math.min(limits.maxDependencies, 4000),
  })
  const graph: ImportGraph = { sources: new Map(), edges: new Map() }
  const diagnostics: Diagnostic[] = []
  let graphComplete = true
  try {
    const collected = builder.build(files, new Set())
    graph.sources = collected.sources
    graph.edges = collected.edges
  } catch (error) {
    graphComplete = false
    diagnostics.push(errorDiagnostic(error))
    for (const filename of files) {
      try {
        const collected = builder.build([filename], new Set())
        for (const [name, source] of collected.sources) graph.sources.set(name, source)
        for (const [name, edges] of collected.edges) graph.edges.set(name, edges)
        if (graph.sources.size > 4000) throw new Error('Inspector dependency limit exceeded.')
      } catch {
        if (reader.existsSync(filename)) graph.sources.set(filename, reader.readFileSync(filename))
      }
      if (graph.sources.size > 4000) throw new Error('Inspector dependency limit exceeded.')
    }
  }
  const entries = new Set(files)
  const sources = [...graph.sources]
    .filter(([filename, source]) => source !== '<missing>' && reader.existsSync(filename))
    .sort(([a], [b]) => a.localeCompare(b))
  const included = new Set(sources.map(([filename]) => filename))
  const scanner = new DirectiveScanner(parser)
  let remaining = STUDIO_SOURCE_BUDGET
  const nodes: StudioSourceFile[] = sources.map(([filename, source], index) => {
    const limit = Math.min(STUDIO_SOURCE_LIMIT, Math.floor(remaining / (sources.length - index)))
    const content = source.slice(0, limit)
    remaining -= content.length
    return {
      filename: path.relative(root, filename),
      kind: kind(filename, source, scanner),
      entry: entries.has(filename),
      dependencies: [...(graph.edges.get(filename) ?? [])]
        .filter((name) => included.has(name))
        .map((name) => path.relative(root, name))
        .sort(),
      content,
      bytes: Buffer.byteLength(source),
      truncated: content.length < source.length,
    }
  })
  return { nodes, graphComplete, diagnostics }
}
