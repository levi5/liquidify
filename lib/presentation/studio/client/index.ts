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

let operation: StudioOperation = 'inspect'
let inspectionReport: StudioResponse | undefined
let project: StudioSession
let controller: AbortController | undefined
let running = false
initializeReportActions()
const recordRun = initializeHistory((response, source) => {
  if (running) return
  select(response.operation)
  if (source !== undefined) {
    get<HTMLTextAreaElement>('#source').value = source
    get('#source').dispatchEvent(new Event('input'))
  }
  renderResult(response)
  setReport(response)
  get('#status').textContent = 'Historical result restored. Run again to check the current project.'
})

function busy(active: boolean): void {
  running = active
  get('#workspace').setAttribute('aria-busy', String(active))
  for (const input of Array.from(
    document.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      '#operations button, #execute, #source, #example, #force, #run-history button, #clear-history',
    ),
  ))
    input.disabled = active
  get<HTMLButtonElement>('#cancel').disabled = !active
}

function select(next: StudioOperation): void {
  operation = next
  selectOperation(project, next)
  get('#status').textContent = 'Ready when you are.'
  get('#diagnostics').replaceChildren()
  get('#empty-result').hidden = false
  get('#code-output').hidden = true
  get('#project-result').hidden = true
  get('#asset-output').replaceChildren()
  get('#result-state').textContent = 'AWAITING INPUT'
  setReport()
  resetComparison()
}

async function run(): Promise<void> {
  if (running || !project) return
  busy(true)
  setReport()
  get('#status').textContent = 'Working in an isolated worker…'
  controller = new AbortController()
  const started = performance.now()
  const source = operation === 'compile' ? get<HTMLTextAreaElement>('#source').value : undefined
  try {
    const result = await execute(
      {
        operation,
        ...(operation === 'compile'
          ? { source }
          : operation === 'doctor' || operation === 'inspect'
            ? {}
            : { force: get<HTMLInputElement>('#force').checked }),
      },
      controller.signal,
    )
    observeBuildReview(result)
    if (result.data && 'nodes' in result.data) inspectionReport = result
    renderResult(result)
    setReport(result)
    recordRun(result, performance.now() - started, source)
    get('#status').textContent = resultMessage(result)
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
    get('#execute').addEventListener('click', () => {
      void run()
    })
    get('#cancel').addEventListener('click', () => controller?.abort())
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
