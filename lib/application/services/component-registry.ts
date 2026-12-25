import { _Array, _match } from 'funcio'
import path from 'node:path'
import type { ASTParser } from '@adapters/parsers/babel/ASTParser'
import { ValidationError } from '@core/errors/validation-error'
import type { IParser } from '@core/protocols/parser'
import type { IFileSystem } from '@core/protocols/file-system'
import type { ReactComponentConfig } from '@liquidify-types/liquid'
import { pascalToKebab } from '@shared/string'
import { ComponentAssetResolver } from '@application/services/asset-closure'
import { DOM_DIRECTIVE_PATTERN, REACT_DIRECTIVE_PATTERN } from '@shared/liquid-constants'
import { sha256Hex } from '@shared/liquid-helpers'
import type { BuildCache } from '@application/services/build-cache'
import type { ComponentDirectives } from '@core/protocols/project-compilation'
export type { ComponentDirectives } from '@core/protocols/project-compilation'

export interface ScannedComponent {
  name: string
  config: ReactComponentConfig
}

export class DirectiveScanner {
  private readonly cache = new Map<string, { source: string; directives: ComponentDirectives }>()

  constructor(private readonly astParser: ASTParser) {}

  public scan(source: string, filePath?: string): ComponentDirectives {
    const cached = filePath ? this.cache.get(filePath) : undefined
    if (cached?.source === source) return { ...cached.directives }
    const values = this.astParser.parse(source, filePath).program.directives.map((directive) => directive.value.value)
    const react = values.map((value) => value.match(REACT_DIRECTIVE_PATTERN)).find(Boolean)
    const rawId = react?.[1] as string | undefined
    const directives = {
      isReact: react !== undefined,
      isDom: values.some((value) => DOM_DIRECTIVE_PATTERN.test(value)),
      isSnippet: values.includes('use snippets'),
      isSections: values.includes('use sections'),
      rootId: _match(rawId === undefined)
        .with(true, () => '')
        .with(false, () => (rawId as string).replace(/^#/, ''))
        .exec() as string,
    }
    if (filePath) {
      if (this.cache.size >= 2048) this.cache.clear()
      this.cache.set(filePath, { source, directives })
    }
    return directives
  }
}

export class ComponentRegistry {
  private readonly entries = new Map<string, ScannedComponent | null>()
  private readonly assetResolver = new ComponentAssetResolver()

  constructor(
    private readonly parser: IParser,
    private readonly fileSystem: IFileSystem,
    private readonly scanner: DirectiveScanner,
    private readonly cache?: BuildCache,
  ) {}

  public async scan(files: string[], changed?: Set<string>): Promise<Map<string, ReactComponentConfig>> {
    const registry = new Map<string, ReactComponentConfig>()
    this.pruneCache(files)
    const owners = new Map<string, string>()
    await _Array.forEachAsync(files, async (file) => this.registerFile(registry, owners, path.resolve(file), changed))
    this.assetResolver.resolve(registry)
    return registry
  }

  private pruneCache(files: string[]): void {
    const active = new Set(files.map((file) => path.resolve(file)))
    Array.from(this.entries.keys())
      .filter((cached) => !active.has(cached))
      .forEach((stale) => {
        this.entries.delete(stale)
      })
    this.cache?.forget(active)
  }

  private async registerFile(
    registry: Map<string, ReactComponentConfig>,
    owners: Map<string, string>,
    filePath: string,
    changed?: Set<string>,
  ): Promise<void> {
    const entry = await this.refreshEntry(filePath, changed)
    this.entries.set(filePath, entry)
    _match(entry === null || entry === undefined)
      .with(true, () => undefined)
      .with(false, () => this.claim(registry, owners, filePath, entry as ScannedComponent))
      .exec()
  }

  private async refreshEntry(filePath: string, changed?: Set<string>): Promise<ScannedComponent | null> {
    return _match(!changed || changed.has(filePath) || !this.entries.has(filePath))
      .with(true, () => this.scanFile(filePath))
      .with(false, () => Promise.resolve(this.entries.get(filePath) ?? null))
      .exec() as Promise<ScannedComponent | null>
  }

  private claim(
    registry: Map<string, ReactComponentConfig>,
    owners: Map<string, string>,
    filePath: string,
    component: ScannedComponent,
  ): void {
    const key = pascalToKebab(component.name)
    const previous = owners.get(key)
    _match(previous === undefined)
      .with(true, () => this.adopt(registry, owners, key, filePath, component))
      .with(false, () => {
        throw new ValidationError(`Component name conflict: "${component.name}" is also defined in ${previous}.`, filePath)
      })
      .exec()
  }

  private adopt(
    registry: Map<string, ReactComponentConfig>,
    owners: Map<string, string>,
    key: string,
    filePath: string,
    component: ScannedComponent,
  ): void {
    owners.set(key, filePath)
    registry.set(component.name, {
      ...component.config,
      scriptAssets: [...(component.config.scriptAssets ?? [])],
      cssAssets: [...(component.config.cssAssets ?? [])],
    })
  }

  private async scanFile(filePath: string): Promise<ScannedComponent | null> {
    const source = this.fileSystem.readFileSync(filePath)
    const directives = this.scanner.scan(source, filePath)
    return _match(this.isScannable(filePath, directives))
      .with(true, () => this.cachedComponent(filePath, directives, source))
      .with(false, () => Promise.resolve(null))
      .exec() as Promise<ScannedComponent | null>
  }

  private async cachedComponent(filePath: string, directives: ComponentDirectives, source: string): Promise<ScannedComponent> {
    const digest = sha256Hex(source)
    const stored = this.cache?.component(filePath, digest)
    if (stored?.name !== undefined) return { name: stored.name, config: stored.config as ReactComponentConfig }
    const component = await this.parseComponent(filePath, directives, source)
    this.cache?.remember(filePath, { digest, name: component.name, config: component.config })
    return component
  }

  private isScannable(filePath: string, directives: ComponentDirectives): boolean {
    return _match(true)
      .with(!directives.isReact && !directives.isDom && !directives.isSnippet, () => false)
      .with(this.isBareTsOrJs(filePath, directives), () => false)
      .with(true, () => true)
      .exec() as boolean
  }

  private isBareTsOrJs(filePath: string, directives: ComponentDirectives): boolean {
    return _match(filePath.endsWith('.ts') || filePath.endsWith('.js'))
      .with(true, () => !directives.isDom && !directives.isSnippet)
      .with(false, () => false)
      .exec() as boolean
  }

  private async parseComponent(filePath: string, directives: ComponentDirectives, source?: string): Promise<ScannedComponent> {
    const parsed = await this.parser.parse(source ?? this.fileSystem.readFileSync(filePath), filePath)
    const componentName = _match(!parsed.name)
      .with(true, () => path.basename(filePath, path.extname(filePath)))
      .with(false, () => parsed.name as string)
      .exec() as string
    const scriptName = pascalToKebab(componentName)
    const script = _match(directives.isReact || directives.isDom)
      .with(true, () => `${scriptName}.js`)
      .with(false, () => '')
      .exec() as string
    return {
      name: componentName,
      config: {
        rootId: directives.rootId,
        script,
        scriptAssets: parsed.scriptAssets,
        cssAssets: parsed.cssAssets,
        hasCss: Boolean(parsed.cssAsset && parsed.cssAsset.trim()),
        mode: parsed.mode,
      },
    }
  }
}
