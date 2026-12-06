import type { StudioProjectResult } from '@core/entities/studio'
import { element } from '@presentation/studio/client/dom'

export function renderInspection(result: StudioProjectResult): HTMLElement {
  const details = element('details', '', 'inspection')
  details.append(element('summary', `Build inspection · ${result.inspection?.rebuilds.length ?? 0} rebuild explanations`))
  details.append(
    element(
      'p',
      'Each run uses a fresh read-only builder. Initial reasons are expected; this is not an incremental watch session.',
      'section-note',
    ),
  )
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Find a source file or rebuild reason…'
  search.setAttribute('aria-label', 'Filter rebuild explanations')
  const rows = element('div', '', 'inspection-rows')
  const reasons = result.inspection?.rebuilds ?? []
  const render = () => {
    const query = search.value.toLowerCase()
    const matches = reasons.filter((reason) => `${reason.filePath} ${reason.kind} ${reason.trigger ?? ''}`.toLowerCase().includes(query))
    rows.replaceChildren(
      ...matches.map((reason) => {
        const row = element('div', '', 'inspection-row')
        row.append(element('code', reason.filePath), element('span', reason.kind, 'reason-badge'))
        if (reason.trigger) row.append(element('small', `Triggered by ${reason.trigger}`))
        return row
      }),
    )
    if (!matches.length) rows.append(element('p', 'No matching rebuild explanations.', 'section-note'))
  }
  search.addEventListener('input', render)
  render()
  details.append(search, rows)
  return details
}
