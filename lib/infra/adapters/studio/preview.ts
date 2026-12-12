import path from 'node:path'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioProjectResult, StudioFileChange } from '@core/entities/studio'
import { PreviewFileSystem } from '@adapters/fs/preview-file-system'
import { NodeFileSystem } from '@adapters/fs/node-file-system'
import { makeLiquidifyBuilder } from '@main/factories/make-liquidify-builder'
import { SilentLogger } from '@shared/logger'
import { relativeStudioResult } from '@adapters/studio/project-result'
import { studioOutputMetadata } from '@adapters/studio/output-metadata'
import { LiquidMappingCollector } from '@adapters/parsers/babel/liquid/source-mappings'
import { preprocessLiquidDelimiters } from '@adapters/parsers/babel/preprocessing'
import { replaceLiquidPipes } from '@adapters/parsers/babel/preprocessing/replace-liquid-pipes'
import { sha256Hex } from '@shared/liquid-helpers'

export const STUDIO_FILE_PREVIEW_LIMIT = 24000
export const STUDIO_PREVIEW_BUDGET = 512000

export async function previewStudioProject(options: LiquidifyConfig): Promise<StudioProjectResult> {
  const root = options.cwd ?? process.cwd()
  const output = path.resolve(root, options.output)
  const overlay = new PreviewFileSystem(output)
  const reader = new NodeFileSystem(output)
  const mappings = new LiquidMappingCollector()
  const builder = makeLiquidifyBuilder(options, { fileSystem: overlay, logger: new SilentLogger(), liquidMappings: mappings })
  try {
    const result = await builder.build()
    const metadata = studioOutputMetadata(overlay, root, output, result.outputFiles)
    for (const item of metadata.outputs) {
      if (item.truncated || item.shared || !item.filename.endsWith('.liquid')) continue
      item.mappings = item.sources.flatMap((filename) => {
        const absolute = path.resolve(root, filename)
        const source = mappings.source(absolute)
        if (!source || preprocessLiquidDelimiters(source) !== source || replaceLiquidPipes(source) !== source) return []
        const ranges = mappings.resolve(source, item.content, absolute)
        return ranges.length ? [{ source: filename, sourceHash: sha256Hex(source), ranges }] : []
      })
    }
    let remaining = STUDIO_PREVIEW_BUDGET
    const planned = overlay.changes().filter((change) => path.basename(change.filename) !== '.liquidify-manifest.json')
    const changes: StudioFileChange[] = planned.map((change, index) => {
      reader.assertSafePath(change.filename, output)
      const before = change.operation === 'create' ? '' : reader.readFileSync(change.filename)
      const after = change.operation === 'delete' ? '' : overlay.readFileSync(change.filename)
      const limit = Math.min(STUDIO_FILE_PREVIEW_LIMIT, Math.floor(remaining / ((planned.length - index) * 2)))
      const oldText = before.slice(0, limit)
      const newText = after.slice(0, limit)
      remaining -= oldText.length + newText.length
      return {
        ...change,
        before: oldText,
        after: newText,
        truncated: before.length > limit || after.length > limit,
        beforeBytes: Buffer.byteLength(before),
        afterBytes: Buffer.byteLength(after),
        risk: metadata.risk(change.filename, before, change.operation),
      }
    })
    return relativeStudioResult({ ...result, changes, outputs: metadata.outputs }, root)
  } finally {
    await builder.dispose()
  }
}
