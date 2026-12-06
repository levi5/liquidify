import type { StudioResponse } from '@core/entities/studio'
import { element, get } from '@presentation/studio/client/dom'
import { comparisonLines } from '@presentation/studio/client/comparison-lines'
import { highlightFragment } from '@presentation/studio/client/highlight'

interface Run {
  id: number
  response: StudioResponse
  source?: string
  elapsed: number
}

const runs: Run[] = []
let baseline: Run | undefined
let current: Run | undefined
let sequence = 0

function liquid(run: Run): string | undefined {
  const data = run.response.data
  return data && 'liquid' in data ? data.liquid : undefined
}

function compare(): void {
  const root = get('#run-comparison')
  root.hidden = !baseline || !current
  root.replaceChildren()
  if (!baseline || !current) return
  const heading = element('div', '', 'panel-heading')
  heading.append(element('h2', `Baseline #${baseline.id} → Run #${current.id}`))
  const clear = element('button', 'Unpin baseline', 'secondary compact')
  clear.addEventListener('click', () => {
    baseline = undefined
    compare()
  })
  heading.append(clear)
  root.append(heading)
  if (baseline.response.operation !== current.response.operation) {
    root.append(element('p', 'Choose a run of the same operation to compare.', 'comparison-note'))
    return
  }
  root.append(
    element(
      'p',
      `Elapsed ${baseline.elapsed.toFixed(0)} → ${current.elapsed.toFixed(0)} ms · Diagnostics ${baseline.response.diagnostics.length} → ${current.response.diagnostics.length}. Elapsed time includes worker startup and transport.`,
      'comparison-note',
    ),
  )
  const before = liquid(baseline)
  const after = liquid(current)
  if (before !== undefined && after !== undefined) {
    const panes = element('div', '', 'comparison run-diff')
    const lines = comparisonLines(before, after)
    for (const side of ['before', 'after'] as const) {
      const pane = element('section')
      const code = element('pre', '', 'code-output')
      code.tabIndex = 0
      code.append(
        ...lines[side].map((line, index) => {
          const row = element('span', '', `diff-line${line.changed ? ` ${side}` : ''}`)
          row.dataset.line = String(index + 1)
          row.append(highlightFragment(line.text, 'liquid'))
          return row
        }),
      )
      pane.append(element('h3', side === 'before' ? 'Baseline' : 'Current run'), code)
      panes.append(pane)
    }
    root.append(
      element(
        'p',
        before === after ? 'Liquid output is identical.' : 'Changed region highlighted; not a minimal line diff.',
        'comparison-note',
      ),
      panes,
    )
  } else {
    const oldData = baseline.response.data
    const newData = current.response.data
    if (oldData && newData && 'outputFiles' in oldData && 'outputFiles' in newData) {
      const added = newData.outputFiles.filter((file) => !oldData.outputFiles.includes(file))
      const removed = oldData.outputFiles.filter((file) => !newData.outputFiles.includes(file))
      root.append(
        element(
          'p',
          `${added.length} output paths added · ${removed.length} removed. Matching paths may still have content changes.`,
          'comparison-note',
        ),
      )
      for (const [sign, paths] of [
        ['+', added],
        ['−', removed],
      ] as const)
        for (const filename of paths) root.append(element('pre', `${sign} ${filename}`, 'comparison-note'))
    }
  }
}

export function initializeHistory(
  restore: (response: StudioResponse, source?: string) => void,
): (response: StudioResponse, elapsed: number, source?: string) => void {
  const render = () => {
    get('#history-empty').hidden = runs.length > 0
    get('#run-history').replaceChildren(
      ...runs.map((run) => {
        const row = element('div', '', 'history-row')
        const open = element('button', '', 'history-run')
        open.setAttribute('aria-label', `Open run ${run.id}: ${run.response.operation}`)
        open.append(
          element('span', `#${run.id} ${run.response.operation}`),
          element('small', `${run.response.status} · ${run.response.diagnostics.length} diagnostics`),
        )
        open.addEventListener('click', () => {
          restore(run.response, run.source)
          current = run
          compare()
        })
        const pin = element('button', 'Pin', 'text-button')
        pin.setAttribute('aria-label', `Pin run ${run.id} as baseline`)
        pin.addEventListener('click', () => {
          baseline = run
          compare()
        })
        row.append(open, pin)
        return row
      }),
    )
  }
  get('#clear-history').addEventListener('click', () => {
    runs.length = 0
    baseline = undefined
    current = undefined
    render()
    compare()
  })
  return (response, elapsed, source) => {
    current = { id: ++sequence, response, elapsed, source }
    runs.unshift(current)
    if (runs.length > 8) {
      const removed = runs.pop()
      if (removed === baseline) baseline = undefined
    }
    render()
    compare()
  }
}

export function resetComparison(): void {
  get('#run-comparison').hidden = true
}
