import type { StudioOperation, StudioSession, StudioResponse } from '@core/entities/studio'
import { session, execute } from '@presentation/studio/client/api'
import { get } from '@presentation/studio/client/dom'
import { navigation, selectOperation } from '@presentation/studio/client/navigation'
import { renderResult, resultMessage } from '@presentation/studio/client/result'
import { initializeEditor } from '@presentation/studio/client/editor'
import { initializeReportActions, setReport } from '@presentation/studio/client/report-actions'
import { initializeCommands } from '@presentation/studio/client/commands'
import { initializeHistory, resetComparison } from '@presentation/studio/client/run-history'
import { observeBuildReview } from '@presentation/studio/client/build-review'
import { openInspectorSource } from '@presentation/studio/client/theme-inspector'
import { initializeDebug, setDebugResult } from '@presentation/studio/client/debug'
import { clearStale, initializeLive } from '@presentation/studio/client/live'
import { initializeSourceMappings, setSourceMappings } from '@presentation/studio/client/source-mapping'
import {
  changeProjectSource,
  projectCompileMessage,
  projectCompileResponse,
  projectSourceSelected,
  setProjectInspection,
} from '@presentation/studio/client/project-source'

let operation: StudioOperation = 'inspect'
let inspectionReport: StudioResponse | undefined
let project: StudioSession
let controller: AbortController | undefined
let running = false
let produced = false
initializeReportActions()
initializeDebug()
initializeSourceMappings()
const recordRun = initializeHistory((response, source) => {
  if (running) return
  select(response.operation)
  if (source !== undefined) {
    get<HTMLTextAreaElement>('#source').value = source
    get('#source').dispatchEvent(new Event('input'))
  }
  renderResult(response)
  setDebugResult(response)
  setSourceMappings(response)
  setReport(response)
  get('#status').textContent = 'Historical result restored. Run again to check the current project.'
})

function busy(active: boolean): void {
  running = active
  get('#workspace').setAttribute('aria-busy', String(active))
  for (const input of Array.from(
    document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      '#operations button, #execute, #source, #force, #run-history button, #clear-history, #load-project-sources',
    ),
  ))
    input.disabled = active
  get<HTMLButtonElement>('#cancel').disabled = !active
  get<HTMLSelectElement>('#project-source').disabled = active || get<HTMLSelectElement>('#project-source').options.length < 2
}

function select(next: StudioOperation): void {
  operation = next
  produced = false
  selectOperation(project, next)
  get('#status').textContent = 'Ready when you are.'
  get('#diagnostics').replaceChildren()
  get('#empty-result').hidden = false
  get('#code-output').hidden = true
  get('#project-result').hidden = true
  get('#asset-output').replaceChildren()
  get('#result-state').textContent = 'AWAITING INPUT'
  setReport()
  setDebugResult()
  setSourceMappings()
  resetComparison()
  if (next === 'compile' && !inspectionReport) loadProjectSources()
}

function loadProjectSources(): void {
  if (running) return
  busy(true)
  controller = new AbortController()
  get('#status').textContent = 'Discovering project files and compiling in memory…'
  void execute({ operation: 'inspect' }, controller.signal)
    .then((response) => {
      if (!response.data || !('nodes' in response.data)) throw new Error('Project sources could not be discovered.')
      inspectionReport = response
      setProjectInspection(response)
      const picker = get<HTMLSelectElement>('#project-source')
      if (!projectSourceSelected() && !get<HTMLTextAreaElement>('#source').value.trim() && picker.options.length > 1) {
        picker.selectedIndex = 1
        picker.dispatchEvent(new Event('change'))
      }
      get('#status').textContent = projectSourceSelected()
        ? 'Project files loaded. Choose a file and run to build it with project imports.'
        : 'Project files loaded. Select a TSX file; run to build it with project imports.'
    })
    .catch((error: unknown) => {
      get('#status').textContent = error instanceof Error && error.name === 'AbortError' ? 'Operation cancelled.' : String(error)
    })
    .finally(() => {
      controller = undefined
      busy(false)
    })
}

async function run(): Promise<void> {
  if (running || !project) return
  busy(true)
  clearStale()
  setReport()
  setDebugResult()
  setSourceMappings()
  get('#status').textContent = 'Working in an isolated worker…'
  controller = new AbortController()
  const started = performance.now()
  const source = operation === 'compile' ? get<HTMLTextAreaElement>('#source').value : undefined
  const projectCompile = operation === 'compile' && projectSourceSelected()
  try {
    const response = await execute(
      {
        operation: projectCompile ? 'inspect' : operation,
        ...(operation === 'compile' && !projectCompile
          ? { source }
          : operation === 'doctor' || operation === 'inspect' || projectCompile
            ? {}
            : { force: get<HTMLInputElement>('#force').checked }),
      },
      controller.signal,
    )
    observeBuildReview(response)
    if (response.data && 'nodes' in response.data) {
      inspectionReport = response
      setProjectInspection(response)
    }
    const result = projectCompile ? projectCompileResponse(response) : response
    renderResult(result)
    setDebugResult(result)
    setSourceMappings(result)
    setReport(result)
    produced = true
    if (!projectCompile) recordRun(result, performance.now() - started, source)
    get('#status').textContent = projectCompile ? projectCompileMessage(result) : resultMessage(result)
  } catch (error) {
    get('#status').textContent = error instanceof Error && error.name === 'AbortError' ? 'Operation cancelled.' : String(error)
  } finally {
    controller = undefined
    busy(false)
  }
}

busy(true)
void session()
  .then((value) => {
    project = value
    initializeEditor(value.workspaceId, () => {
      void run()
    })
    navigation(project, select)
    initializeCommands(
      project,
      (next) => {
        if (!running) select(next)
      },
      () => {
        void run()
      },
    )
    select('inspect')
    busy(false)
    initializeLive(project, {
      rerun: () => {
        void run()
      },
      isRunning: () => running,
      hasResult: () => produced,
    })
    get('#execute').addEventListener('click', () => {
      void run()
    })
    get('#cancel').addEventListener('click', () => controller?.abort())
    get('#project-source').addEventListener('change', () => {
      changeProjectSource()
      setReport()
      setDebugResult()
      setSourceMappings()
      get('#code-output').hidden = true
      get('#asset-output').replaceChildren()
      get('#empty-result').hidden = false
      get('#status').textContent = projectSourceSelected()
        ? 'Project source loaded. Run operation to build the project.'
        : 'Standalone editor restored.'
    })
    get('#load-project-sources').addEventListener('click', loadProjectSources)
    document.addEventListener('studio:source', (event) => {
      if (running) return
      const target = (event as CustomEvent<{ filename: string; line?: number }>).detail
      if (!inspectionReport) {
        get('#status').textContent = 'Run Theme inspector first to navigate project diagnostics.'
        return
      }
      select('inspect')
      renderResult(inspectionReport)
      setReport(inspectionReport)
      get('#status').textContent = openInspectorSource(target.filename, target.line)
        ? 'Showing source from the last inspector analysis. Run again to refresh.'
        : 'This file is not in the local inspector snapshot.'
    })
  })
  .catch((error: unknown) => {
    get('#status').textContent = `Unable to connect: ${String(error)}`
  })
