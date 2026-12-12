import type { StudioResponse } from '@core/entities/studio'
import { get } from '@presentation/studio/client/dom'
import { formatCode } from '@presentation/studio/client/code-format'
import { highlightInto } from '@presentation/studio/client/highlight'

let current: StudioResponse | undefined

export function setReport(report?: StudioResponse): void {
  current = report
  get<HTMLButtonElement>('#export-report').disabled = !report
  get<HTMLButtonElement>('#copy-output').disabled = !report?.data || !('liquid' in report.data) || !report.data.liquid
  const data = report?.data
  const liquid = data && 'liquid' in data ? data.liquid : undefined
  get<HTMLButtonElement>('#download-liquid').disabled = !liquid
  const search = get<HTMLInputElement>('#find-output')
  search.disabled = !liquid
  search.value = ''
  get('#output-metrics').textContent = liquid
    ? `${liquid.split('\n').length} lines · ${new TextEncoder().encode(liquid).length} bytes`
    : 'LIQUID'
}

function download(content: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function initializeReportActions(): void {
  get('#download-liquid').addEventListener('click', () => {
    const data = current?.data
    if (data && 'liquid' in data && data.liquid) download(data.liquid, 'studio-preview.liquid', 'text/plain')
  })
  get<HTMLInputElement>('#find-output').addEventListener('input', (event) => {
    const data = current?.data
    if (!data || !('liquid' in data) || !data.liquid) return
    const query = (event.currentTarget as HTMLInputElement).value
    const output = get('#code-output')
    const source = data.liquidMappings ? data.liquid : formatCode(data.liquid, 'liquid')
    let matches = 0
    if (query) {
      const normalized = source.toLowerCase()
      let index = normalized.indexOf(query.toLowerCase())
      while (index >= 0 && matches < 1000) {
        matches++
        index = normalized.indexOf(query.toLowerCase(), index + query.length)
      }
    }
    highlightInto(output, source, 'liquid', query)
    get('#output-metrics').textContent = query ? `${matches}${matches === 1000 ? '+' : ''} matches` : `${source.split('\n').length} lines`
  })
  get('#copy-output').addEventListener('click', () => {
    const data = current?.data
    if (!data || !('liquid' in data) || !data.liquid) return
    void navigator.clipboard
      .writeText(data.liquid)
      .then(() => {
        get('#status').textContent = 'Liquid copied to clipboard.'
      })
      .catch(() => {
        get('#status').textContent = 'Clipboard unavailable. Select and copy the generated output instead.'
      })
  })
  get('#export-report').addEventListener('click', () => {
    if (!current) return
    download(JSON.stringify(current, null, 2), `liquidify-${current.operation}.json`, 'application/json')
    get('#status').textContent = 'Report exported. Your project files are unchanged.'
  })
}
