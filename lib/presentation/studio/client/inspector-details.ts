import type { StudioOutputFile } from '@core/entities/studio-inspection'
import type { Diagnostic } from '@core/entities/diagnostic'
import type { StudioConversion } from '@application/services/studio-conversion'
import { diagnosticNextStep } from '@application/services/diagnostic-guidance'
import { element } from '@presentation/studio/client/dom'
import { inspectorCode } from '@presentation/studio/client/inspector-code'
import { languageForFile } from '@presentation/studio/client/highlight'

export function conversionBanner(conversion: StudioConversion, open: (filename: string) => void): HTMLElement {
  const section = element('section', '', 'conversion-banner')
  section.append(element('strong', `Conversion · ${conversion.target}`), element('span', conversion.detail, 'section-note'))
  if (conversion.outputs.length) {
    const links = element('div', '', 'conversion-outputs')
    for (const filename of conversion.outputs) {
      const button = element('button', filename, 'file-link')
      button.addEventListener('click', () => open(filename))
      links.append(button)
    }
    section.append(links)
  }
  return section
}

export function sourceLinks(title: string, filenames: string[], empty: string, select: (filename: string) => void): HTMLElement {
  const section = element('section', '', 'inspector-links')
  section.append(element('h3', `${title} · ${filenames.length}`))
  if (!filenames.length) section.append(element('p', empty, 'section-note'))
  for (const filename of filenames) {
    const button = element('button', filename, 'file-link')
    button.addEventListener('click', () => select(filename))
    section.append(button)
  }
  return section
}

export function generatedFiles(outputs: StudioOutputFile[], direct: boolean, available: boolean): HTMLElement {
  const content = element('section')
  content.append(
    element(
      'p',
      direct
        ? 'Outputs recorded for this component in the generated build manifest. Shared bundles may have other contributors.'
        : 'No direct output: showing outputs of components that depend on this source. This is indirect dependency impact.',
      'section-note',
    ),
  )
  if (!outputs.length)
    content.append(
      element(
        'p',
        available
          ? 'No standalone file is emitted for this source. See the conversion summary for the bundles that include it.'
          : 'Fix the build errors to inspect generated outputs.',
        'section-note',
      ),
    )
  for (const output of outputs) {
    const item = element('details', '', 'generated-file')
    item.append(element('summary', `${output.filename} · ${output.bytes.toLocaleString('en-US')} B${output.shared ? ' · shared' : ''}`))
    item.addEventListener('toggle', () => {
      if (item.open && !item.querySelector('pre'))
        item.append(inspectorCode(output.content, output.truncated, undefined, languageForFile(output.filename, output.content)))
    })
    content.append(item)
  }
  return content
}

export function sourceProblems(diagnostics: Diagnostic[], navigate: (line: number) => void): HTMLElement {
  const content = element('section')
  if (!diagnostics.length) content.append(element('p', 'No diagnostics attributed to this file.', 'section-note'))
  for (const diagnostic of diagnostics) {
    const card = element('article', '', 'diagnostic')
    card.append(
      element('strong', `${diagnostic.code ?? diagnostic.severity} · ${diagnostic.phase ?? 'build'}`),
      element('p', diagnostic.message),
      element('p', `Next step: ${diagnosticNextStep(diagnostic)}`, 'diagnostic-next-step'),
    )
    if (diagnostic.location) {
      const button = element('button', `Go to line ${diagnostic.location.line}`, 'secondary compact')
      button.addEventListener('click', () => navigate(diagnostic.location!.line))
      card.append(button)
    }
    if (diagnostic.codeFrame) card.append(element('pre', diagnostic.codeFrame, 'code-output'))
    content.append(card)
  }
  return content
}
