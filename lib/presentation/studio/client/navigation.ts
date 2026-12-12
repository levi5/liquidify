import type { StudioOperation, StudioSession } from '@core/entities/studio'
import { element, get } from '@presentation/studio/client/dom'

export function navigation(session: StudioSession, select: (operation: StudioOperation) => void): void {
  get('#project-name').textContent = session.project
  get('#components-path').textContent = session.components
  get('#output-path').textContent = session.output
  get('#operations').replaceChildren(
    ...session.operations.map((operation, index) => {
      const button = element('button', '', 'operation')
      button.setAttribute('aria-label', operation.title)
      button.dataset.operation = operation.id
      button.append(element('span', `0${index + 1}`, 'operation-number'), element('span', operation.title))
      button.addEventListener('click', () => select(operation.id))
      return button
    }),
  )
}

export function selectOperation(session: StudioSession, operation: StudioOperation): void {
  const description = session.operations.find(({ id }) => id === operation)!
  get('#operation-title').textContent = description.title
  get('#operation-description').textContent = description.description
  get('#source-panel').hidden = operation !== 'compile'
  get('#debug-panel').hidden = operation !== 'compile'
  get('#project-options').hidden = operation === 'compile' || operation === 'inspect'
  get('.output-toolbar').hidden = operation !== 'compile'
  get('#copy-output').hidden = operation !== 'compile'
  get('#download-liquid').hidden = operation !== 'compile'
  get('#result-title').textContent = operation === 'inspect' ? 'Theme map & build review' : 'Output'
  get('#empty-result h3').textContent =
    operation === 'inspect' ? 'Understand your theme, before changing it.' : 'From source to storefront.'
  get('#empty-result p').textContent =
    operation === 'inspect'
      ? 'Run the inspector to explore real components, trace dependencies and review generated output without changing your theme.'
      : 'Compile a snippet to inspect its Liquid. Or check your theme for diagnostics and output changes.'
  get('#workspace').dataset.view = operation
  get('#force-option').hidden = operation === 'doctor'
  get('#project-options h2').textContent = operation === 'doctor' ? 'Your local project, checked.' : 'A safe look at your next build.'
  get('#project-options .editor-note').hidden = operation === 'doctor'
  get('#project-note').textContent =
    operation === 'doctor'
      ? 'Local environment checks only. Shopify Theme Check and development-store validation remain separate release checks.'
      : 'The actual project is compiled in an isolated worker. Output changes remain in memory.'
  for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-operation]')))
    button.setAttribute('aria-pressed', String(button.dataset.operation === operation))
}
