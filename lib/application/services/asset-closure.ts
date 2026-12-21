import { _match } from 'funcio'
import type { ReactComponentConfig } from '@liquidify-types/liquid'
import { stylesheetForScript } from '@shared/island-assets'

export interface AssetClosure {
  scripts: Set<string>
  css: Set<string>
}

export class ComponentAssetResolver {
  public resolve(registry: Map<string, ReactComponentConfig>): void {
    _match(this.propagateOnce(registry))
      .with(true, () => this.resolve(registry))
      .with(false, () => undefined)
      .exec()
  }

  private propagateOnce(registry: Map<string, ReactComponentConfig>): boolean {
    const scriptToComponent = this.scriptIndex(registry)
    return Array.from(registry.values())
      .map((config) => this.propagateInto(config, registry, scriptToComponent))
      .some((grew) => grew)
  }

  private scriptIndex(registry: Map<string, ReactComponentConfig>): Map<string, string> {
    const index = new Map<string, string>()
    registry.forEach((config, name) => {
      _match(!config.script)
        .with(true, () => undefined)
        .with(false, () => index.set(config.script as string, name))
        .exec()
    })
    return index
  }

  private propagateInto(
    config: ReactComponentConfig,
    registry: Map<string, ReactComponentConfig>,
    scriptToComponent: Map<string, string>,
  ): boolean {
    const expanded = this.transitiveAssets(config, registry, scriptToComponent)
    return _match(this.grew(config, expanded))
      .with(true, () => {
        config.scriptAssets = Array.from(expanded.scripts)
        config.cssAssets = Array.from(expanded.css)
        return true
      })
      .with(false, () => false)
      .exec() as boolean
  }

  private grew(config: ReactComponentConfig, expanded: AssetClosure): boolean {
    const scriptsGrew = expanded.scripts.size > new Set(config.scriptAssets ?? []).size
    const cssGrew = expanded.css.size > new Set(config.cssAssets ?? []).size
    return scriptsGrew || cssGrew
  }

  private transitiveAssets(
    config: ReactComponentConfig,
    registry: Map<string, ReactComponentConfig>,
    scriptToComponent: Map<string, string>,
  ): AssetClosure {
    const collected: AssetClosure = { scripts: new Set(config.scriptAssets ?? []), css: new Set(config.cssAssets ?? []) }
    ;(config.scriptAssets ?? []).forEach((asset) => {
      this.absorbAsset(asset, registry, scriptToComponent, collected)
    })
    return collected
  }

  private absorbAsset(
    asset: string,
    registry: Map<string, ReactComponentConfig>,
    scriptToComponent: Map<string, string>,
    collected: AssetClosure,
  ): void {
    const depName = scriptToComponent.get(asset)
    const dep = _match(depName === undefined)
      .with(true, () => undefined)
      .with(false, () => registry.get(depName as string))
      .exec() as ReactComponentConfig | undefined
    _match(dep === undefined)
      .with(true, () => undefined)
      .with(false, () => this.absorbConfig(dep as ReactComponentConfig, collected))
      .exec()
  }

  private absorbConfig(dep: ReactComponentConfig, collected: AssetClosure): void {
    this.absorbScripts(dep, collected)
    this.absorbStylesheets(dep, collected)
  }

  private absorbScripts(dep: ReactComponentConfig, collected: AssetClosure): void {
    _match(!dep.script)
      .with(true, () => undefined)
      .with(false, () => collected.scripts.add(dep.script as string))
      .exec()
    ;(dep.scriptAssets ?? []).forEach((asset) => {
      collected.scripts.add(asset)
    })
  }

  private absorbStylesheets(dep: ReactComponentConfig, collected: AssetClosure): void {
    _match(dep.hasCss === true && Boolean(dep.script))
      .with(true, () => collected.css.add(stylesheetForScript(dep.script as string)))
      .with(false, () => undefined)
      .exec()
    ;(dep.cssAssets ?? []).forEach((asset) => {
      collected.css.add(asset)
    })
  }
}
