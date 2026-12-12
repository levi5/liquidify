import { element } from '@presentation/studio/client/dom'
import { formatCode } from '@presentation/studio/client/code-format'
import { highlightLines, languageForFile, type CodeLanguage } from '@presentation/studio/client/highlight'

export function inspectorCode(content: string, truncated: boolean, line?: number, language?: CodeLanguage): HTMLElement {
  const root = element('div')
  const resolvedLanguage = language ?? languageForFile('', content)
  const source = truncated ? content : formatCode(content, resolvedLanguage)
  if (line && line > content.split('\n').length)
    root.append(
      element('p', `Line ${line} is outside the bounded content preview. See the diagnostic code frame for context.`, 'section-note'),
    )
  if (truncated)
    root.append(element('p', 'Preview truncated by the per-file or response budget. Sizes and hashes use full content.', 'section-note'))
  const code = element('pre', '', 'code-output inspector-code')
  code.tabIndex = 0
  code.setAttribute('aria-label', 'Inspected file content')
  code.append(...highlightLines(source, resolvedLanguage, (index) => `diff-line${line === index ? ' source-location' : ''}`))
  root.append(code)
  return root
}
