import type { StudioResponse } from '@core/entities/studio'
import type { LiquidSourceMapping } from '@core/entities/compile-result'
import { get } from '@presentation/studio/client/dom'
import { highlightInto, highlightRangeInto } from '@presentation/studio/client/highlight'

let mappings: LiquidSourceMapping[] = []
let liquid = ''
let sourceSnapshot = ''

export function setSourceMappings(result?: StudioResponse): void {
  const data =
    result?.operation === 'compile' && result.status === 'success' && result.data && 'assets' in result.data ? result.data : undefined
  mappings = data?.liquidMappings ?? []
  liquid = data?.liquid ?? ''
  sourceSnapshot = get<HTMLTextAreaElement>('#source').value
  const status = get('#mapping-status')
  status.hidden = !data
  status.textContent = mappings.length
    ? `${mappings.length} mapped expressions. Select TSX or click Liquid to navigate; unmapped transformations have no link.`
    : 'No exact expression mappings available for this output.'
  const list = get('#mapping-list')
  list.replaceChildren()
  get('#mapping-pair').hidden = true
  get('#mapping-count').textContent = mappings.length ? `(${mappings.length})` : '(none)'
  for (const mapping of mappings.slice(0, 200)) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'secondary compact'
    const line = sourceSnapshot.slice(0, mapping.source.start).split('\n').length
    const excerpt = sourceSnapshot.slice(mapping.source.start, mapping.source.end).replace(/\s+/g, ' ')
    button.textContent = `L${line} · ${excerpt.length > 80 ? `${excerpt.slice(0, 77)}…` : excerpt}`
    button.title = excerpt
    button.addEventListener('click', () => {
      const source = get<HTMLTextAreaElement>('#source')
      if (source.value !== sourceSnapshot) return
      source.focus({ preventScroll: true })
      source.setSelectionRange(mapping.source.start, mapping.source.end)
      show(mapping)
    })
    list.append(button)
  }
  if (mappings.length > 200) list.append(document.createTextNode('Only the first 200 mappings are listed.'))
}

function smallest(position: number, side: 'source' | 'liquid'): LiquidSourceMapping | undefined {
  return mappings
    .filter((entry) => position >= entry[side].start && position < entry[side].end)
    .sort((a, b) => a[side].end - a[side].start - (b[side].end - b[side].start))[0]
}

function show(mapping: LiquidSourceMapping): void {
  const output = get('#code-output')
  const mark = highlightRangeInto(output, liquid, 'liquid', mapping.liquid.start, mapping.liquid.end)
  const source = get<HTMLTextAreaElement>('#source')
  const overlay = get('#source-highlight')
  highlightRangeInto(overlay, sourceSnapshot, 'tsx', mapping.source.start, mapping.source.end)
  overlay.scrollTop = source.scrollTop
  overlay.scrollLeft = source.scrollLeft
  get('#mapping-source').textContent = sourceSnapshot.slice(mapping.source.start, mapping.source.end)
  get('#mapping-liquid').textContent = liquid.slice(mapping.liquid.start, mapping.liquid.end)
  get('#mapping-pair').hidden = false
  get<HTMLInputElement>('#find-output').value = ''
  const bounds = mark.getBoundingClientRect()
  const viewport = output.getBoundingClientRect()
  if (bounds.top < viewport.top) output.scrollTop -= viewport.top - bounds.top
  else if (bounds.bottom > viewport.bottom) output.scrollTop += bounds.bottom - viewport.bottom
}

export function showLiquidTrace(start: number, end: number): void {
  if (!liquid || start < 0 || end > liquid.length || start >= end) return
  const mapping = smallest(start, 'liquid')
  if (mapping) {
    show(mapping)
    return
  }
  highlightRangeInto(get('#code-output'), liquid, 'liquid', start, end)
  get('#mapping-pair').hidden = true
}

export function initializeSourceMappings(): void {
  const source = get<HTMLTextAreaElement>('#source')
  source.addEventListener('input', () => {
    mappings = []
    get('#mapping-list').replaceChildren()
    get('#mapping-count').textContent = '(recompile)'
    get('#mapping-pair').hidden = true
    if (get('#code-output').querySelector('.mapping-highlight')) highlightInto(get('#code-output'), liquid, 'liquid')
    get('#mapping-status').textContent = 'Source changed. Compile again to update mappings.'
  })
  for (const event of ['click', 'keyup'])
    source.addEventListener(event, () => {
      if (source.value !== sourceSnapshot) return
      const mapping = smallest(source.selectionStart, 'source')
      if (mapping) show(mapping)
      else if (get('#code-output').querySelector('.mapping-highlight')) {
        highlightInto(get('#code-output'), liquid, 'liquid')
        highlightInto(get('#source-highlight'), source.value, 'tsx')
        get('#mapping-pair').hidden = true
      }
    })
  get('#code-output').addEventListener('click', () => {
    if (!mappings.length || source.value !== sourceSnapshot) return
    const selection = window.getSelection()
    const output = get('#code-output')
    if (!selection?.anchorNode || !output.contains(selection.anchorNode)) return
    const before = document.createRange()
    before.selectNodeContents(output)
    before.setEnd(selection.anchorNode, selection.anchorOffset)
    const mapping = smallest(before.toString().length, 'liquid')
    if (!mapping) return
    source.focus({ preventScroll: true })
    source.setSelectionRange(mapping.source.start, mapping.source.end)
    show(mapping)
  })
}
