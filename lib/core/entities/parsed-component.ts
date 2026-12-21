import type { ComponentMode } from '@liquidify-types/component'

export interface ParsedComponent {
  name: string
  html: string
  script: string
  liquidAssignments: string[]
  type?: 'sections' | 'blocks' | 'snippets'
  hasScript: boolean
  schema: Record<string, unknown>
  blocksSchema: { type: string }[]
  scriptAssets?: string[]
  mode?: ComponentMode
  css?: string
  cssAsset?: string
  cssAssets?: string[]
  globalCss?: string
  hasUncoveredJs?: boolean
  hasJsLogic?: boolean
  hasImplicitReturn?: boolean
}
