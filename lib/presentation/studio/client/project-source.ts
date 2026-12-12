import type { StudioResponse } from '@core/entities/studio'
import type { StudioInspectionResult } from '@core/entities/studio-inspection'
import { get } from '@presentation/studio/client/dom'

let inspection: StudioInspectionResult | undefined
let selected = ''
let standalone = ''

export function projectSourceSelected(): boolean {
  return Boolean(selected)
}

export function setProjectInspection(result: StudioResponse): void {
  if (!result.data || !('nodes' in result.data)) return
  inspection = result.data
  const select = get<HTMLSelectElement>('#project-source')
  select.replaceChildren(new Option('Standalone editor', ''))
  for (const node of inspection.nodes.filter((item) => /\.(tsx|jsx)$/i.test(item.filename))) {
    const option = new Option(`${node.filename}${node.truncated ? ' (preview truncated)' : ''}`, node.filename)
    select.add(option)
  }
  select.disabled = false
  if (selected && !inspection.nodes.some((node) => node.filename === selected)) {
    select.value = ''
    changeProjectSource()
  } else select.value = selected
}

export function changeProjectSource(): void {
  const next = get<HTMLSelectElement>('#project-source').value
  if (next === selected) return
  const editor = get<HTMLTextAreaElement>('#source')
  if (!selected && next) standalone = editor.value
  selected = next
  editor.readOnly = Boolean(next)
  get('#source-title .file-label').textContent = next || 'StudioPreview.tsx'
  const node = inspection?.nodes.find((item) => item.filename === next)
  editor.value = next ? (node?.content ?? '') : standalone
  editor.dispatchEvent(new Event('input'))
  get('#project-source-note').textContent = next
    ? `${node?.truncated ? 'Source preview is truncated. ' : ''}Project file is read-only here. Run operation builds the complete files on disk, including imports, without writing output.`
    : 'Standalone editor restored. Project mode reads files from disk and builds with imports.'
}

export function projectCompileResponse(response: StudioResponse): StudioResponse {
  setProjectInspection(response)
  const node = inspection?.nodes.find((item) => item.filename === selected)
  if (node) {
    const editor = get<HTMLTextAreaElement>('#source')
    editor.value = node.content
    editor.dispatchEvent(new Event('input'))
    get('#project-source-note').textContent =
      `${node.truncated ? 'Source preview is truncated. ' : ''}Project file is read-only here. The build uses complete files on disk, including imports.`
  }
  const outputs = inspection?.project?.outputs?.filter((output) => output.sources.includes(selected) && !output.shared) ?? []
  const liquids = outputs.filter((output) => output.filename.endsWith('.liquid'))
  const exact = liquids.length === 1 && !liquids[0].truncated
  const diagnostics = response.diagnostics.filter(
    (diagnostic) => !(diagnostic.code === 'LQ_BUILD_WARNING' && diagnostic.phase === 'publish'),
  )
  return {
    version: 1,
    operation: 'compile',
    status: response.status === 'success' && exact ? 'success' : 'error',
    diagnostics,
    ...(exact
      ? {
          data: {
            liquid: liquids[0].content,
            liquidMappings: liquids[0].mappings?.find((mapping) => mapping.source === selected)?.ranges ?? [],
            assets: outputs
              .filter((output) => !output.filename.endsWith('.liquid') && !output.truncated)
              .map((output) => ({ filename: output.filename, content: output.content })),
            diagnostics,
          },
        }
      : {}),
  }
}

export function projectCompileMessage(result: StudioResponse): string {
  if (result.status === 'success') return 'Project built in memory from disk. Showing this file’s generated Liquid and available mappings.'
  return 'Project build failed or this file has no single complete Liquid output. Review diagnostics or Theme inspector.'
}
