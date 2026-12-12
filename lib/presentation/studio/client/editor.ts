import { get } from '@presentation/studio/client/dom'
import { highlightInto } from '@presentation/studio/client/highlight'
import { storedPreference, savePreference } from '@presentation/studio/client/preferences'

export function initializeEditor(project: string, run: () => void): void {
  const source = get<HTMLTextAreaElement>('#source')
  const highlight = get('#source-highlight')
  const key = `draft:${project}`
  source.value = storedPreference(key) ?? ''
  const save = () => {
    if (source.readOnly) return
    get('#draft-state').textContent = savePreference(key, source.value) ? 'Draft saved locally' : 'Draft not saved · storage unavailable'
  }
  const paint = () => {
    highlightInto(highlight, source.value, 'tsx')
    highlight.scrollTop = source.scrollTop
    highlight.scrollLeft = source.scrollLeft
  }
  const position = () => {
    const preceding = source.value.slice(0, source.selectionStart).split('\n')
    get('#cursor-position').textContent = `Ln ${preceding.length}, Col ${preceding[preceding.length - 1].length + 1}`
    get('#line-numbers').textContent = source.value
      .split('\n')
      .map((_, index) => index + 1)
      .join('\n')
    get('#line-numbers').scrollTop = source.scrollTop
  }
  source.addEventListener('input', () => {
    paint()
    position()
  })
  source.addEventListener('click', position)
  source.addEventListener('keyup', position)
  source.addEventListener('scroll', () => {
    get('#line-numbers').scrollTop = source.scrollTop
    highlight.scrollTop = source.scrollTop
    highlight.scrollLeft = source.scrollLeft
  })
  paint()
  position()
  source.addEventListener('input', save)
  save()
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !document.querySelector('dialog[open]')) {
      event.preventDefault()
      run()
    }
  })
  source.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    source.setRangeText('  ', source.selectionStart, source.selectionEnd, 'end')
    source.dispatchEvent(new Event('input'))
    save()
    paint()
    position()
  })
}
