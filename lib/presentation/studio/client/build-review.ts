import type { StudioProjectResult, StudioResponse } from '@core/entities/studio'
import type { StudioOutputFile } from '@core/entities/studio-inspection'
import { assetSizeDeltas, compareStudioOutputs } from '@application/services/studio-review'
import { element } from '@presentation/studio/client/dom'
import { renderChanges } from '@presentation/studio/client/changes'

let lastSuccessful: StudioOutputFile[] | undefined
const comparisons = new WeakMap<StudioProjectResult, ReturnType<typeof compareStudioOutputs> | undefined>()

export function observeBuildReview(response: StudioResponse): ReturnType<typeof compareStudioOutputs> | undefined {
  const data = response.data
  const project = data && ('nodes' in data ? data.project : 'outputFiles' in data ? data : undefined)
  if (!project?.outputs || response.status !== 'success') return
  const comparison = lastSuccessful ? compareStudioOutputs(lastSuccessful, project.outputs) : undefined
  comparisons.set(project, comparison)
  lastSuccessful = project.outputs
  return comparison
}

export function buildReview(project: StudioProjectResult, withChanges: boolean): HTMLElement {
  const root = element('section', '', 'build-review')
  root.append(
    element('h2', 'Build review'),
    element('p', 'Against current files on disk. Nothing has been written or published.', 'section-note'),
  )
  const summary = element('div', '', 'review-metrics')
  for (const operation of ['create', 'update', 'delete'] as const) {
    const count = project.changes.filter((change) => change.operation === operation).length
    summary.append(element('span', `${count} ${operation}`))
  }
  for (const delta of assetSizeDeltas(project.changes)) {
    const bytes = delta.after - delta.before
    summary.append(
      element('span', `${delta.extension.toUpperCase()} ${bytes >= 0 ? '+' : '−'}${Math.abs(bytes).toLocaleString('en-US')} B`),
    )
  }
  root.append(summary)
  const risks = project.changes.filter((change) => change.risk)
  const warnings = element('details', '', 'review-risks')
  warnings.append(element('summary', `${risks.length} overwrite or removal risks`))
  for (const change of risks) {
    const label =
      change.risk === 'unmanaged' ? 'Unmanaged overwrite' : change.risk === 'modified' ? 'Locally modified output' : 'File removal'
    const row = element('p', '', 'review-risk')
    row.append(element('strong', label), element('code', change.filename))
    warnings.append(row)
  }
  if (risks.length) root.append(warnings)
  if (!risks.length) root.append(element('p', 'No overwrite or removal risks detected in this plan.', 'section-note'))
  const comparison = comparisons.get(project)
  const baseline = element('details', '', 'review-baseline')
  baseline.append(element('summary', 'Compare with last successful analysis'))
  baseline.append(
    element(
      'p',
      comparison
        ? `${comparison.added.length} added · ${comparison.changed.length} content changes · ${comparison.removed.length} removed. Compared by full-content hash, not the truncated preview.`
        : 'This is the first successful analysis in this browser session. Run again after changing your theme to compare.',
      'section-note',
    ),
  )
  if (comparison)
    for (const [label, files] of Object.entries(comparison))
      for (const filename of files) baseline.append(element('p', `${label} · ${filename}`, 'comparison-note'))
  baseline.append(
    element(
      'p',
      'Session reference only, not a Shopify deployment or an incremental rebuild. Failed analyses do not replace it.',
      'section-note',
    ),
  )
  root.append(baseline)
  if (withChanges) root.append(renderChanges(project.changes))
  return root
}
