import type { StudioInspectionResult, StudioSourceFile, StudioOutputFile } from '@core/entities/studio-inspection'
import { studioImpact } from '@application/services/studio-impact'
import { studioConversion } from '@application/services/studio-conversion'
import { element } from '@presentation/studio/client/dom'
import { inspectorCode } from '@presentation/studio/client/inspector-code'
import { languageForFile } from '@presentation/studio/client/highlight'
import { buildReview } from '@presentation/studio/client/build-review'
import { groupStudioDiagnostics } from '@application/services/studio-review'
import { sourceLinks, generatedFiles, sourceProblems, conversionBanner } from '@presentation/studio/client/inspector-details'

let openSource: ((filename: string, line?: number) => boolean) | undefined

export function openInspectorSource(filename: string, line?: number): boolean {
  return openSource?.(filename, line) ?? false
}

export function themeInspector(data: StudioInspectionResult): HTMLElement {
  const root = element('section', '', 'theme-inspector')
  const generated = data.project?.outputs ?? []
  const outputsByExtension = (extension: string) => generated.filter((output) => output.filename.endsWith(extension)).length
  const overview = element('div', '', 'review-metrics')
  overview.append(
    element('span', `${data.nodes.filter((node) => node.entry).length} source entries`),
    element('span', `${data.nodes.filter((node) => node.kind === 'section').length} sections`),
    element('span', `${data.nodes.filter((node) => node.kind === 'island').length} islands`),
    element('span', `${generated.length} generated files`),
    element('span', `${outputsByExtension('.liquid')} liquid · ${outputsByExtension('.js')} js · ${outputsByExtension('.css')} css`),
  )
  root.append(
    overview,
    element(
      'p',
      'Local static imports and shared compiler outputs. Import relationships are not proof of storefront placement. External packages and paths outside this project are excluded.',
      'section-note',
    ),
  )
  if (!data.graphComplete)
    root.append(
      element(
        'p',
        'Dependency analysis is incomplete. Some files could not be parsed; impact lists may be missing relationships.',
        'diagnostic',
      ),
    )
  if (!data.project)
    root.append(
      element(
        'p',
        'Build failed. Sources remain available; generated files are unavailable for this run. Review Problems for the cause.',
        'diagnostic',
      ),
    )
  const layout = element('div', '', 'inspector-layout')
  const explorer = element('aside', '', 'inspector-explorer')
  const mode = element('select')
  mode.setAttribute('aria-label', 'Explorer mode')
  for (const value of ['sources', 'outputs']) {
    const option = element('option', value === 'sources' ? 'Project sources' : 'Generated outputs')
    option.value = value
    mode.append(option)
  }
  const search = element('input')
  search.type = 'search'
  search.placeholder = 'Find a file…'
  search.setAttribute('aria-label', 'Find theme file')
  const filter = element('select')
  filter.setAttribute('aria-label', 'Source kind')
  for (const value of ['all', 'section', 'snippet', 'island', 'script', 'stylesheet', 'module', 'configuration']) {
    const option = element('option', value === 'all' ? 'All source types' : value)
    option.value = value
    filter.append(option)
  }
  const count = element('p', '', 'section-note')
  const list = element('div', '', 'inspector-files')
  explorer.append(mode, search, filter, count, list)
  const detail = element('article', '', 'inspector-detail')
  let selected = ''
  let tab = 'source'
  const outputs = data.project?.outputs ?? []
  const links = (title: string, filenames: string[], empty: string) => sourceLinks(title, filenames, empty, selectSource)
  const showOutput = (output: StudioOutputFile) => {
    selected = output.filename
    mode.value = 'outputs'
    if (!selected.toLowerCase().includes(search.value.toLowerCase())) search.value = ''
    const heading = element('div', '', 'inspector-heading')
    heading.append(
      element('h2', output.filename),
      element('span', `${output.bytes.toLocaleString('en-US')} B${output.shared ? ' · shared output' : ''}`, 'file-label'),
    )
    detail.replaceChildren(
      heading,
      links('Compiler contributors', output.sources, 'Shared compiler runtime; no single component owns this output.'),
      inspectorCode(output.content, output.truncated, undefined, languageForFile(output.filename, output.content)),
    )
    renderList()
  }
  const showSource = (node: StudioSourceFile, line?: number) => {
    selected = node.filename
    const impact = studioImpact(data.nodes, node.filename)
    const related = new Set([node.filename, ...impact.affected])
    const direct = outputs.filter((output) => output.sources.includes(node.filename))
    const relatedOutputs = direct.length ? direct : outputs.filter((output) => output.sources.some((source) => related.has(source)))
    const conversion = studioConversion(node, outputs, related, Boolean(data.project))
    const groups = groupStudioDiagnostics(data.diagnostics)
      .flat()
      .filter((diagnostic) => diagnostic.filePath === node.filename)
    const heading = element('div', '', 'inspector-heading')
    heading.append(element('h2', node.filename), element('span', `${node.kind} · ${node.bytes.toLocaleString('en-US')} B`, 'file-label'))
    const tabs = element('div', '', 'inspector-tabs')
    tabs.setAttribute('role', 'group')
    tabs.setAttribute('aria-label', 'Inspect component')
    const content = element('div', '', 'inspector-content')
    for (const [id, title] of [
      ['source', 'Source'],
      ['generated', `Generated (${relatedOutputs.length})`],
      ['impact', `Impact (${impact.affected.length})`],
      ['problems', `Problems (${groups.length})`],
    ]) {
      const button = element('button', title, 'inspector-tab')
      button.setAttribute('aria-pressed', String(tab === id))
      button.addEventListener('click', () => {
        tab = id
        showSource(node)
      })
      tabs.append(button)
    }
    if (tab === 'source') content.append(inspectorCode(node.content, node.truncated, line, languageForFile(node.filename, node.content)))
    if (tab === 'generated') content.append(generatedFiles(relatedOutputs, direct.length > 0, Boolean(data.project)))
    if (tab === 'impact') {
      const affectedOutputs = outputs
        .filter((output) => output.sources.some((source) => related.has(source)))
        .map((output) => output.filename)
      const impactGrid = element('div', '', 'inspector-grid')
      impactGrid.append(
        links('Direct dependencies', node.dependencies, 'No local static dependencies.'),
        links('Imported by', impact.importers, 'No local static importer was found. This does not prove this file is unused.'),
        links('Transitive impact', impact.affected, 'No other local source depends on this file.'),
      )
      content.append(impactGrid)
      const paths = element('section', '', 'inspector-links')
      paths.append(
        element('h3', `Potentially affected outputs · ${affectedOutputs.length}`),
        element('p', 'Dependency reachability, not a guarantee that output content will change.', 'section-note'),
      )
      for (const filename of affectedOutputs) {
        const button = element('button', filename, 'file-link')
        button.addEventListener('click', () => showOutput(outputs.find((output) => output.filename === filename)!))
        paths.append(button)
      }
      content.append(paths)
    }
    if (tab === 'problems') content.append(sourceProblems(groups, (line) => selectSource(node.filename, line)))
    detail.replaceChildren(
      heading,
      conversionBanner(conversion, (filename) => {
        const output = outputs.find((item) => item.filename === filename)
        if (output) showOutput(output)
      }),
      tabs,
      content,
    )
    renderList()
  }
  function selectSource(filename: string, line?: number): boolean {
    const node = data.nodes.find((item) => item.filename === filename)
    if (!node) return false
    mode.value = 'sources'
    if (!filename.toLowerCase().includes(search.value.toLowerCase())) search.value = ''
    if (filter.value !== 'all' && filter.value !== node.kind) filter.value = 'all'
    tab = 'source'
    showSource(node, line)
    detail.querySelector('.source-location')?.scrollIntoView({ block: 'nearest' })
    return true
  }
  function renderList(): void {
    filter.hidden = mode.value === 'outputs'
    const items = mode.value === 'outputs' ? outputs : data.nodes.filter((node) => filter.value === 'all' || node.kind === filter.value)
    const matches = items.filter((item) => item.filename.toLowerCase().includes(search.value.toLowerCase()))
    count.textContent = `${matches.length} of ${items.length} files`
    list.replaceChildren(
      ...matches.map((item) => {
        const button = element('button', '', 'inspector-file')
        button.setAttribute('aria-pressed', String(item.filename === selected))
        button.append(element('span', item.filename.split('/').pop() ?? item.filename), element('small', item.filename))
        button.addEventListener('click', () => ('dependencies' in item ? selectSource(item.filename) : showOutput(item)))
        return button
      }),
    )
    if (!matches.length) list.append(element('p', 'No files match these filters.', 'section-note'))
  }
  search.addEventListener('input', renderList)
  filter.addEventListener('change', renderList)
  mode.addEventListener('change', renderList)
  layout.append(explorer, detail)
  root.append(layout)
  openSource = selectSource
  if (data.nodes.length) selectSource(data.nodes.find((node) => node.kind === 'section')?.filename ?? data.nodes[0].filename)
  else {
    renderList()
    detail.append(element('p', 'No project sources discovered.', 'section-note'))
  }
  if (data.project) root.append(buildReview(data.project, true))
  return root
}
