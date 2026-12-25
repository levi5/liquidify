import { _try } from 'funcio'
import {
  traverseFast,
  isStringLiteral,
  isImportDeclaration,
  isExportNamedDeclaration,
  isExportAllDeclaration,
  isCallExpression,
  type Node,
  type CallExpression,
} from '@babel/types'
import type { ASTParser } from '@adapters/parsers/babel/ASTParser'
import type { ModuleResolver } from '@adapters/fs/module-resolver'
import type { IFileSystem } from '@core/protocols/file-system'
import { LiquidifyError } from '@core/errors/liquidify-error'
import { DEFAULT_BUILD_LIMITS, type BuildLimits } from '@core/entities/build-limits'
import { ContentMemo } from '@shared/content-memo'
import { sha256Hex } from '@shared/liquid-helpers'
import type { BuildCache } from '@application/services/build-cache'

export interface ImportGraph {
  sources: Map<string, string>
  edges: Map<string, Set<string>>
}

const MISSING_SOURCE = '<missing>'

export class ImportGraphBuilder {
  private readonly importCache = new ContentMemo<string[]>()
  private dependencyDepth = 0

  constructor(
    private readonly fs: IFileSystem,
    private readonly resolver: ModuleResolver,
    private readonly astParser: ASTParser,
    private readonly limits: BuildLimits = DEFAULT_BUILD_LIMITS,
    private readonly cache?: BuildCache,
  ) {}

  public build(files: string[], dependencies: Set<string>): ImportGraph {
    const graph: ImportGraph = { sources: new Map(), edges: new Map() }
    files.forEach((file) => {
      this.visit(file, graph, dependencies)
    })
    this.importCache.prune((filename) => graph.sources.has(filename))
    return graph
  }

  private visit(file: string, graph: ImportGraph, dependencies: Set<string>): void {
    if (!graph.edges.has(file)) this.collect(file, graph, dependencies)
  }

  private collect(file: string, graph: ImportGraph, dependencies: Set<string>): void {
    const exceedsCount =
      dependencies.size > this.limits.maxDependencies || (!dependencies.has(file) && dependencies.size >= this.limits.maxDependencies)
    if (exceedsCount || this.dependencyDepth >= this.limits.maxDependencyDepth) {
      throw new LiquidifyError('Dependency graph exceeds configured build limits.', file)
    }
    const imports = new Set<string>()
    graph.edges.set(file, imports)
    dependencies.add(file)
    this.dependencyDepth++
    try {
      if (this.fs.existsSync(file)) {
        this.collectExisting(file, graph, dependencies, imports)
      } else {
        graph.sources.set(file, MISSING_SOURCE)
      }
    } finally {
      this.dependencyDepth--
    }
  }

  private collectExisting(file: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    const source = this.fs.readFileSync(file)
    if (Buffer.byteLength(source, 'utf8') > this.limits.maxSourceBytes) {
      throw new LiquidifyError('Source exceeds the configured maxSourceBytes limit.', file)
    }
    graph.sources.set(file, source)
    this.resolver
      .configFiles(file, (config) => dependencies.add(config))
      .filter((config) => config !== file)
      .forEach((config) => {
        imports.add(config)
        this.visit(config, graph, dependencies)
      })
    if (/\.s?css$/.test(file)) {
      this.collectCssImports(file, source, graph, dependencies, imports)
    } else {
      this.collectJsImports(file, source, graph, dependencies, imports)
    }
  }

  private collectJsImports(file: string, source: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    if (/\.[jt]sx?$/.test(file)) this.collectAstImports(file, source, graph, dependencies, imports)
  }

  private collectAstImports(file: string, source: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    const specifiers = this.importCache.get(file, source, () => this.storedSpecifiers(file, source))
    for (const specifier of specifiers) this.addImport(specifier, file, graph, dependencies, imports)
  }

  private storedSpecifiers(file: string, source: string): string[] {
    if (this.cache === undefined) return this.parseSpecifiers(file, source)
    const digest = sha256Hex(source)
    const stored = this.cache.specifiers(file, digest)
    if (stored !== undefined) return stored
    const parsed = this.parseSpecifiers(file, source)
    this.cache.rememberSpecifiers(file, digest, parsed)
    return parsed
  }

  private parseSpecifiers(file: string, source: string): string[] {
    const ast = _try
      .sync(() => this.astParser.parse(source, file))
      .match({
        right: (value) => value,
        left: (error) => {
          if (error instanceof LiquidifyError) throw error
          throw new LiquidifyError(`Failed to parse imports in ${file}: ${error instanceof Error ? error.message : String(error)}`, file)
        },
      })
    const specifiers: string[] = []
    traverseFast(ast, (node: Node) => {
      const specifier = this.staticSourceOf(node)
      if (specifier !== undefined) specifiers.push(specifier)
    })
    return specifiers
  }

  private staticSourceOf(node: Node): string | undefined {
    if (isImportDeclaration(node) || isExportNamedDeclaration(node) || isExportAllDeclaration(node)) return this.declarationSource(node)
    if (isCallExpression(node)) return this.callSource(node)
    return undefined
  }

  private declarationSource(node: Node): string | undefined {
    const value = (node as { source?: { value?: unknown } }).source?.value
    return typeof value === 'string' ? (value as string) : undefined
  }

  private callSource(node: Node): string | undefined {
    const call = node as CallExpression
    const firstArg =
      Array.isArray(call.arguments) && isStringLiteral(call.arguments[0]) ? (call.arguments[0] as { value: string }).value : undefined
    return firstArg !== undefined && this.isImportOrRequire(call) ? firstArg : undefined
  }

  private isImportOrRequire(call: CallExpression): boolean {
    if (call.callee.type === 'Import') return true
    if (call.callee.type === 'Identifier') return (call.callee as { name?: string }).name === 'require'
    return false
  }

  private collectCssImports(file: string, source: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    this.cssSpecifiers(source).forEach((specifier) => {
      this.addImport(specifier, file, graph, dependencies, imports)
    })
  }

  private cssSpecifiers(source: string): string[] {
    const quoted = Array.from(source.matchAll(/@(?:import|use|forward)\s+(?:url\()?['"]([^'"]+)['"]/g), (match) => match[1])
    const bare = Array.from(source.matchAll(/@import\s+(?:url\()?([^'"\s;]+)/g), (match) => match[1].replace(/['"];?$/, ''))
    return [...quoted, ...bare]
  }

  private addImport(specifier: string, file: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    const resolved = this.resolver.resolve(specifier, file)
    if (resolved === null) {
      this.trackUnresolved(specifier, file, graph, dependencies, imports)
      return
    }
    this.trackResolved(resolved, file, graph, dependencies, imports)
  }

  private trackResolved(resolved: string, _file: string, graph: ImportGraph, _dependencies: Set<string>, imports: Set<string>): void {
    imports.add(resolved)
    this.visit(resolved, graph, _dependencies)
  }

  private trackUnresolved(specifier: string, file: string, graph: ImportGraph, dependencies: Set<string>, imports: Set<string>): void {
    const candidates = this.resolver.candidates(specifier, file)
    if (!specifier.startsWith('.') && candidates.length === 0) return
    for (const candidate of candidates) {
      if (!dependencies.has(candidate) && dependencies.size >= this.limits.maxDependencies) {
        throw new LiquidifyError('Dependency graph exceeds configured build limits.', file)
      }
      imports.add(candidate)
      dependencies.add(candidate)
      graph.sources.set(candidate, MISSING_SOURCE)
    }
  }
}
