import path from 'node:path'
import type { StudioOutputFile, StudioInspectionResult } from '@core/entities/studio-inspection'
import type { StudioFileChange } from '@core/entities/studio'
import type { PreviewFileSystem } from '@adapters/fs/preview-file-system'
import { NodeFileSystem } from '@adapters/fs/node-file-system'
import { sha256Hex } from '@shared/liquid-helpers'

interface Manifest {
  entries: Record<string, { files: Record<string, string>; scripts: string[]; css: string }>
  runtime?: string
}

function aggregateRisk(relative: string, before: string, previous: Manifest): StudioFileChange['risk'] {
  const css = relative === 'assets/global.css'
  const start = css ? '/* liquidify:start */' : '{% comment %}liquidify:start{% endcomment %}'
  const end = css ? '/* liquidify:end */' : '{% comment %}liquidify:end{% endcomment %}'
  const begin = before.indexOf(start)
  if (begin < 0) return undefined
  const finish = before.indexOf(end, begin + start.length)
  if (finish < 0) return 'modified'
  const entries = Object.entries(previous.entries)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, entry]) => entry)
  const parts = css
    ? entries.map((entry) => entry.css.trim()).filter(Boolean)
    : entries.flatMap((entry) => entry.scripts).map((script) => `<script src="{{ '${script}' | asset_url }}" defer></script>`)
  const expected = `${start}\n${[...new Set(parts)].join('\n')}\n${end}`
  if (!parts.length) return 'unmanaged'
  return before.slice(begin, finish + end.length) === expected ? undefined : 'modified'
}

export function studioOutputMetadata(overlay: PreviewFileSystem, root: string, output: string, files: string[]) {
  const reader = new NodeFileSystem(output)
  const manifestPath = path.join(output, '.liquidify-manifest.json')
  reader.assertSafePath(manifestPath, output)
  const manifest = JSON.parse(overlay.readFileSync(manifestPath)) as Manifest
  const previous: Manifest = reader.existsSync(manifestPath) ? (JSON.parse(reader.readFileSync(manifestPath)) as Manifest) : { entries: {} }
  const previousHashes = new Map(Object.values(previous.entries).flatMap((entry) => Object.entries(entry.files)))
  if (previous.runtime) previousHashes.set('assets/react-runtime.js', previous.runtime)
  const owners = new Map<string, Set<string>>()
  const shared = new Set(['assets/react-runtime.js', 'assets/global.css', 'snippets/script-global.liquid'])
  for (const [source, entry] of Object.entries(manifest.entries)) {
    const contributed = [...Object.keys(entry.files)]
    if (entry.css.trim()) contributed.push('assets/global.css')
    if (entry.scripts.length) contributed.push('snippets/script-global.liquid')
    for (const filename of contributed) {
      if (!owners.has(filename)) owners.set(filename, new Set())
      owners.get(filename)!.add(path.relative(root, source))
    }
  }
  let remaining = 384000
  const outputs: StudioOutputFile[] = files.map((filename, index) => {
    reader.assertSafePath(filename, output)
    const source = overlay.readFileSync(filename)
    const limit = Math.min(24000, Math.floor(remaining / (files.length - index)))
    const content = source.slice(0, limit)
    remaining -= content.length
    const relative = path.relative(output, filename)
    return {
      filename: path.relative(root, filename),
      sources: [...(owners.get(relative) ?? [])].sort(),
      shared: shared.has(relative),
      bytes: Buffer.byteLength(source),
      hash: sha256Hex(source),
      content,
      truncated: content.length < source.length,
    }
  })
  const risk = (filename: string, before: string, operation: StudioFileChange['operation']): StudioFileChange['risk'] => {
    if (operation === 'delete') return 'delete'
    if (operation === 'create') return undefined
    const relative = path.relative(output, filename)
    if (shared.has(relative) && relative !== 'assets/react-runtime.js') return aggregateRisk(relative, before, previous)
    const previousHash = previousHashes.get(relative)
    if (!previousHash) return 'unmanaged'
    return previousHash === sha256Hex(before) ? undefined : 'modified'
  }
  return { outputs, risk }
}

export function inspectionDiagnostics(result: StudioInspectionResult): StudioInspectionResult['diagnostics'] {
  const risks = result.project?.changes.filter((change) => change.risk === 'unmanaged' || change.risk === 'modified') ?? []
  if (!risks.length) return result.diagnostics
  return [
    ...result.diagnostics,
    {
      severity: 'warning',
      code: 'LQ_BUILD_WARNING',
      phase: 'publish',
      message: `${risks.length} output files would replace unmanaged or locally modified content. Inspector simulated replacements in memory; a normal build may require force.`,
      hint: 'Review the risk labels and before/after content before running a real build.',
    },
  ]
}
