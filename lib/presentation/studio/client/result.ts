import { _match } from 'funcio'
import type { StudioResponse } from '@core/entities/studio'
import { element, get } from '@presentation/studio/client/dom'
import { highlightInto, languageForFile } from '@presentation/studio/client/highlight'
import { renderDiagnostics } from '@presentation/studio/client/diagnostics'
import { formatCode } from '@presentation/studio/client/code-format'
import { renderProjectResult } from '@presentation/studio/client/project-result'
import { themeInspector } from '@presentation/studio/client/theme-inspector'

export function renderResult(result: StudioResponse): void {
  renderDiagnostics(result.diagnostics)
  get('#empty-result').hidden = true
  get('#code-output').hidden = true
  get('#project-result').hidden = true
  get('#asset-output').replaceChildren()
  get('#result-state').textContent = result.status === 'success' ? 'COMPLETE · NO FILES WRITTEN' : 'NEEDS ATTENTION'
  const data = result.data
  if (!data) return
  if ('nodes' in data) {
    get('#project-result').hidden = false
    get('#project-result').replaceChildren(themeInspector(data))
    return
  }
  if ('checks' in data) {
    const checks = data.checks.map((check) => {
      const row = element('article', '', `health-check ${check.success ? 'passed' : 'failed'}`)
      row.append(element('span', check.success ? 'PASS' : 'FAIL', 'reason-badge'), element('h3', check.name), element('p', check.detail))
      return row
    })
    get('#project-result').hidden = false
    get('#project-result').replaceChildren(...checks)
    return
  }
  if ('assets' in data) {
    const output = get('#code-output')
    output.hidden = false
    highlightInto(
      output,
      data.liquidMappings ? (data.liquid ?? 'No Liquid output.') : formatCode(data.liquid ?? 'No Liquid output.', 'liquid'),
      'liquid',
    )
    for (const asset of data.assets) {
      const details = element('details')
      const content = element('pre', '', 'code-output')
      const language = languageForFile(asset.filename, asset.content)
      highlightInto(content, formatCode(asset.content, language), language)
      details.append(element('summary', asset.filename), content)
      get('#asset-output').append(details)
    }
    return
  }
  get('#project-result').hidden = false
  renderProjectResult(data, result.operation === 'preview')
}

export function resultMessage(result: StudioResponse): string {
  return _match(result.status)
    .with('success', () => 'Operation complete. Your files are unchanged.')
    .with('error', () => 'The compiler found an issue. Review the diagnostics below.')
    .exec()
}
