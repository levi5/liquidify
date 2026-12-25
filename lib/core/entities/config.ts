import type { LiquidifyPlugin } from '@core/protocols/plugin'
import type { BuildLimits } from '@core/entities/build-limits'

export const ISLAND_CSS_STRATEGIES = ['inline-js', 'asset'] as const

export type IslandCssStrategy = (typeof ISLAND_CSS_STRATEGIES)[number]

export interface LiquidifyConfig {
  componentsDir: string
  output: string
  react?: { strictCsp?: boolean; islandCss?: IslandCssStrategy }
  force?: boolean
  plugins?: LiquidifyPlugin[]
  cwd?: string
  concurrency?: number
  limits?: Partial<BuildLimits>
  mode?: 'development' | 'production'
  sourcemap?: boolean
  cache?: boolean
}

export const DEFAULT_CONFIG: LiquidifyConfig = {
  componentsDir: 'src/components',
  output: 'liquidify',
  react: { strictCsp: true },
}
