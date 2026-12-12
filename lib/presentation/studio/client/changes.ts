import type { StudioFileChange } from '@core/entities/studio'
import { element } from '@presentation/studio/client/dom'
import { comparisonLines } from '@presentation/studio/client/comparison-lines'
import { highlightFragment, languageForFile } from '@presentation/studio/client/highlight'

export function renderChanges(changes: StudioFileChange[]): HTMLElement {
  const root = element('section', '', 'changes')
  const heading = element('h2', `${changes.length} planned file changes`)
  const toolbar = element('div', '', 'filter-toolbar')
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Find an output file…'
  search.setAttribute('aria-label', 'Filter output files')
  const kind = element('select')
  kind.setAttribute('aria-label', 'Filter change type')
  for (const value of ['all', 'create', 'update', 'delete']) {
    const option = element('option', value === 'all' ? 'All changes' : value)
    option.value = value
    kind.append(option)
  }
  const count = element('p', '', 'section-note')
  const list = element('div', '', 'change-list')
  const render = () => {
    const matches = changes.filter(
      (change) =>
        change.filename.toLowerCase().includes(search.value.toLowerCase()) && (kind.value === 'all' || change.operation === kind.value),
    )
    count.textContent = `${matches.length} of ${changes.length} files · expand a file to compare`
    list.replaceChildren(...matches.map(changeCard))
    if (!matches.length)
      list.append(element('p', changes.length ? 'No files match these filters.' : 'No output changes are needed.', 'section-note'))
  }
  search.addEventListener('input', render)
  kind.addEventListener('change', render)
  toolbar.append(search, kind)
  root.append(heading, toolbar, count, list)
  render()
  return root
}

function changeCard(change: StudioFileChange): HTMLElement {
  const details = element('details', '', 'change')
  const summary = element('summary')
  summary.append(element('span', change.operation, `change-kind ${change.operation}`), element('code', change.filename))
  if (change.risk) summary.append(element('span', change.risk, 'risk-badge'))
  if (change.beforeBytes !== undefined && change.afterBytes !== undefined)
    summary.append(
      element('span', `${change.beforeBytes.toLocaleString('en-US')} → ${change.afterBytes.toLocaleString('en-US')} B`, 'change-bytes'),
    )
  details.append(summary)
  details.addEventListener('toggle', () => {
    if (!details.open || details.querySelector('.comparison')) return
    const comparison = element('div', '', 'comparison')
    const lines = comparisonLines(change.before ?? '', change.after ?? '')
    for (const side of ['before', 'after'] as const) {
      const label = side === 'before' ? 'Before' : 'After'
      const content = change[side]
      const pane = element('section')
      const code = element('pre', '', 'code-output')
      if (!content) {
        const absent = (side === 'before' && change.operation === 'create') || (side === 'after' && change.operation === 'delete')
        code.textContent = content === undefined ? 'Content unavailable.' : absent ? '(file does not exist)' : '(empty file)'
      } else {
        const language = languageForFile(change.filename, content)
        code.replaceChildren(
          ...lines[side].map((line, index) => {
            const row = element('span', '', line.changed ? `diff-line ${side}` : 'diff-line')
            row.dataset.line = String(index + 1)
            row.append(highlightFragment(line.text, language))
            return row
          }),
        )
      }
      code.tabIndex = 0
      code.setAttribute('aria-label', `${label}: ${change.filename}`)
      pane.append(element('h3', label), code)
      comparison.append(pane)
    }
    details.append(comparison)
    if (change.truncated)
      details.append(
        element(
          'p',
          'Preview truncated by the per-file or total content limit. Export also contains only this bounded preview.',
          'section-note',
        ),
      )
  })
  return details
}
