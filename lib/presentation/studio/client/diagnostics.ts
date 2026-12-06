import type { Diagnostic } from '@core/entities/diagnostic'
import { diagnosticNextStep } from '@application/services/diagnostic-guidance'
import { element, get } from '@presentation/studio/client/dom'
import { groupStudioDiagnostics } from '@application/services/studio-review'

export function renderDiagnostics(diagnostics: Diagnostic[]): void {
  const cards = groupStudioDiagnostics(diagnostics).map((group) => {
    const section = element('details', '', 'diagnostic-group')
    section.open = true
    const first = group[0]
    section.append(
      element(
        'summary',
        `${first.code ?? first.severity} · ${first.phase ?? 'build'} · ${group.length} occurrence${group.length === 1 ? '' : 's'}`,
      ),
    )
    for (const diagnostic of group) {
      const card = element('article', '', 'diagnostic')
      card.append(element('strong', `${diagnostic.code ?? diagnostic.severity} · ${diagnostic.phase ?? 'build'}`))
      card.append(element('p', diagnostic.message))
      if (diagnostic.filePath) {
        const filePath = diagnostic.filePath
        const link = element('button', `${filePath}${diagnostic.location ? `:${diagnostic.location.line}` : ''}`, 'file-link')
        link.addEventListener('click', () =>
          document.dispatchEvent(new CustomEvent('studio:source', { detail: { filename: filePath, line: diagnostic.location?.line } })),
        )
        card.append(link)
      }
      if (diagnostic.codeFrame) card.append(element('p', diagnostic.codeFrame))
      card.append(element('p', `Next step: ${diagnosticNextStep(diagnostic)}`, 'diagnostic-next-step'))
      section.append(card)
    }
    return section
  })
  get('#diagnostics').replaceChildren(...cards)
}
