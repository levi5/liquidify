import { _Maybe } from 'funcio'
import type { InlineComponentNode } from '@liquidify-types/component'
import type { ErrorCollector } from '@core/errors/error-collector'
import { liquidVariableName } from '@shared/liquid-variable-name'

const orDefault = <T>(value: T | undefined, fallback: T): T => _Maybe.of(value).getOrElse(fallback) as T

export interface ParsingContextData {
  blocksSchema?: { type: string }[]
  scriptAssets?: Set<string>
  cssAssets?: Set<string>
  renames?: Record<string, string>
  pendingAssigns?: Set<string>
  processedNodes?: Set<string>
  currentFilePath?: string
  componentName?: string
  mode?: string
  inlineComponents?: Map<string, InlineComponentNode>
  outputContext?: 'text' | 'raw' | 'json'
  inSvg?: boolean
  errorCollector?: ErrorCollector

  sequenceRef?: { value: number }
  reservedNames?: Set<string>
}

export class ParsingContext {
  public blocksSchema: { type: string }[] = []
  public scriptAssets: Set<string> = new Set()
  public cssAssets: Set<string> = new Set()
  public renames: Record<string, string> = {}
  public pendingAssigns: Set<string> = new Set()
  public processedNodes: Set<string> = new Set()
  public currentFilePath?: string
  public componentName?: string
  public mode?: string
  public inlineComponents?: Map<string, InlineComponentNode>
  public outputContext: 'text' | 'raw' | 'json' = 'text'
  public inSvg = false
  public errorCollector?: ErrorCollector
  private sequenceRef: { value: number } = { value: 0 }
  private reservedNames: Set<string> = new Set()

  constructor(data: ParsingContextData = {}) {
    this.blocksSchema = orDefault(data.blocksSchema, [])
    this.scriptAssets = orDefault(data.scriptAssets, new Set())
    this.cssAssets = orDefault(data.cssAssets, new Set())
    this.renames = orDefault(data.renames, {})
    this.pendingAssigns = orDefault(data.pendingAssigns, new Set())
    this.processedNodes = orDefault(data.processedNodes, new Set())
    this.currentFilePath = orDefault(data.currentFilePath, undefined)
    this.componentName = orDefault(data.componentName, undefined)
    this.mode = orDefault(data.mode, undefined)
    this.inlineComponents = orDefault(data.inlineComponents, undefined)
    this.outputContext = orDefault(data.outputContext, 'text')
    this.inSvg = orDefault(data.inSvg, false)
    this.errorCollector = orDefault(data.errorCollector, undefined)
    this.sequenceRef = orDefault(data.sequenceRef, { value: 0 })
    this.reservedNames = orDefault(data.reservedNames, new Set())
  }

  public static derive(context: ParsingContext | undefined, patch: ParsingContextData): ParsingContext {
    return new ParsingContext({
      blocksSchema: patch.blocksSchema ?? context?.blocksSchema ?? [],
      scriptAssets: patch.scriptAssets ?? context?.scriptAssets ?? new Set(),
      cssAssets: patch.cssAssets ?? context?.cssAssets ?? new Set(),
      renames: { ...orDefault(context?.renames, {}), ...orDefault(patch.renames, {}) },
      pendingAssigns: patch.pendingAssigns ?? context?.pendingAssigns ?? new Set(),
      processedNodes: patch.processedNodes ?? context?.processedNodes ?? new Set(),
      currentFilePath: orDefault(patch.currentFilePath ?? context?.currentFilePath, undefined),
      componentName: orDefault(patch.componentName ?? context?.componentName, undefined),
      mode: orDefault(patch.mode ?? context?.mode, undefined),
      inlineComponents: patch.inlineComponents ?? context?.inlineComponents,
      outputContext: orDefault(patch.outputContext ?? context?.outputContext, 'text'),
      inSvg: orDefault(patch.inSvg ?? context?.inSvg, false),
      errorCollector: patch.errorCollector ?? context?.errorCollector,
      sequenceRef: patch.sequenceRef ?? context?.sequenceRef ?? { value: 0 },
      reservedNames: patch.reservedNames ?? context?.reservedNames ?? new Set(),
    })
  }

  public allocateName(prefix: string): string {
    const safePrefix = liquidVariableName(String(prefix ?? 'slot'))
    let allocated: string
    do {
      allocated = `liquidify_${safePrefix}_${this.sequenceRef.value++}`
    } while (this.reservedNames.has(allocated))
    this.reservedNames.add(allocated)
    return allocated
  }

  public addScriptAsset(asset: string): void {
    this.scriptAssets.add(asset)
  }

  public addCssAsset(asset: string): void {
    this.cssAssets.add(asset)
  }

  public addBlockSchema(block: { type: string }): void {
    this.blocksSchema.push(block)
  }

  public addPendingAssign(assign: string): void {
    this.pendingAssigns.add(assign)
  }

  public peekPendingAssigns(): string {
    if (this.pendingAssigns.size === 0) return ''
    return `${Array.from(this.pendingAssigns).join('\n')}\n`
  }

  public getPendingAssigns(): string {
    return _Maybe
      .of(this.peekPendingAssigns())
      .map((pending) => this.drain(pending))
      .getOrElse('')
  }

  private drain(pending: string): string {
    this.pendingAssigns.clear()
    return pending
  }
}
