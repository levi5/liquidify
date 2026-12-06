import type { StudioProjectResult } from '@core/entities/studio'
import { element, get } from '@presentation/studio/client/dom'
import { renderInspection } from '@presentation/studio/client/inspection'
import { outputInventory } from '@presentation/studio/client/output-inventory'
import { buildReview } from '@presentation/studio/client/build-review'

export function renderProjectResult(result: StudioProjectResult, preview: boolean): void {
  const root = get('#project-result')
  const summary = element('div', '', 'summary')
  for (const [value, label] of [
    [result.rebuilt.length, 'rebuilt'],
    [result.skipped.length, 'unchanged'],
    [result.outputFiles.length, 'outputs'],
  ]) {
    const item = element('span', ` ${label}`)
    item.prepend(element('strong', String(value)))
    summary.append(item)
  }
  const timings = element('div', '', 'timings')
  for (const { phase, durationMs } of result.inspection?.phases ?? []) {
    const row = element('div', '', 'timing')
    row.append(element('span', phase), element('code', `${durationMs.toFixed(1)} ms`))
    timings.append(row)
  }
  root.replaceChildren(summary, timings, renderInspection(result), outputInventory(result.outputFiles))
  root.append(buildReview(result, preview))
}
