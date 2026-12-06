import { element } from '@presentation/studio/client/dom'

export function outputInventory(filenames: string[]): HTMLElement {
  const root = element('details', '', 'inspection output-inventory')
  root.append(element('summary', `Output inventory · ${filenames.length} files`))
  const toolbar = element('div', '', 'filter-toolbar')
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Find generated files…'
  search.setAttribute('aria-label', 'Search output inventory')
  const type = element('select')
  type.setAttribute('aria-label', 'Output file type')
  for (const extension of ['', ...new Set(filenames.map((name) => name.split('.').pop() ?? '').sort())]) {
    const option = element('option', extension ? `.${extension}` : 'All file types')
    option.value = extension
    type.append(option)
  }
  const count = element('p', '', 'section-note')
  const list = element('div', '', 'inspection-rows')
  const render = () => {
    const matches = filenames.filter(
      (name) => name.toLowerCase().includes(search.value.toLowerCase()) && (!type.value || name.endsWith(`.${type.value}`)),
    )
    count.textContent = `${matches.length} of ${filenames.length} output paths · inventory only, not published files`
    list.replaceChildren(
      ...matches.map((filename) => {
        const row = element('div', '', 'inspection-row')
        row.append(element('code', filename))
        return row
      }),
    )
    if (!matches.length) list.append(element('p', 'No output files match.', 'section-note'))
  }
  search.addEventListener('input', render)
  type.addEventListener('change', render)
  toolbar.append(search, type)
  root.append(toolbar, count, list)
  render()
  return root
}
