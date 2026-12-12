import type { StudioResponse } from '@core/entities/studio'
import { get } from '@presentation/studio/client/dom'
import type { TraceEvent } from '@presentation/studio/client/debug-trace'
import { showLiquidTrace } from '@presentation/studio/client/source-mapping'

const MAX_CONTEXT = 100_000
const TIMEOUT_MS = 2000
let liquid: string | undefined
let worker: Worker | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let events: TraceEvent[] = []
let traceIndex = 0
let traceTruncated = false

function clearTrace(): void {
  events = []
  get('#trace-panel').hidden = true
}

function showTrace(): void {
  const entry = events[traceIndex]
  if (!entry) return
  get('#trace-panel').hidden = false
  get('#trace-position').textContent = `${traceIndex + 1} / ${events.length}${traceTruncated ? ' · limited to 200' : ''}`
  get<HTMLButtonElement>('#trace-prev').disabled = traceIndex === 0
  get<HTMLButtonElement>('#trace-next').disabled = traceIndex === events.length - 1
  get('#trace-token').textContent = entry.token
  get('#trace-before').textContent = entry.before
  get('#trace-after').textContent = entry.after
  get('#trace-output').textContent = entry.output || '(no output)'
  showLiquidTrace(entry.start, entry.end)
}

function stop(): void {
  worker?.terminate()
  worker = undefined
  if (timer !== undefined) clearTimeout(timer)
  timer = undefined
}

export function setDebugResult(result?: StudioResponse): void {
  stop()
  clearTrace()
  liquid =
    result?.operation === 'compile' && result.status === 'success' && result.data && 'assets' in result.data
      ? result.data.liquid
      : undefined
  get<HTMLButtonElement>('#debug-run').disabled = liquid === undefined
  get('#debug-output').textContent = ''
  get('#debug-status').textContent =
    liquid === undefined ? 'Compile TSX first, then render with your context.' : 'Ready to render the compiled Liquid locally.'
}

export function initializeDebug(): void {
  get('#source').addEventListener('input', () => setDebugResult())
  get('#debug-context').addEventListener('input', () => {
    stop()
    clearTrace()
    get('#debug-context').removeAttribute('aria-invalid')
    get('#debug-output').textContent = ''
    get('#debug-status').textContent = 'Context changed. Render again to update the output.'
  })
  get('#trace-prev').addEventListener('click', () => {
    if (traceIndex > 0) {
      traceIndex--
      showTrace()
    }
  })
  get('#trace-next').addEventListener('click', () => {
    if (traceIndex + 1 < events.length) {
      traceIndex++
      showTrace()
    }
  })
  get('#debug-format').addEventListener('click', () => {
    const input = get<HTMLTextAreaElement>('#debug-context')
    try {
      if (input.value.length > MAX_CONTEXT) throw new Error('Context exceeds 100,000 characters.')
      const value: unknown = JSON.parse(input.value)
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Context must be a JSON object.')
      input.value = JSON.stringify(value, null, 2)
      input.dispatchEvent(new Event('input'))
      get('#debug-status').textContent = 'JSON formatted. Render again to update the output.'
    } catch (error) {
      input.setAttribute('aria-invalid', 'true')
      get('#debug-status').textContent = `Invalid context: ${error instanceof Error ? error.message : String(error)}`
    }
  })
  get('#debug-run').addEventListener('click', () => {
    if (liquid === undefined) return
    stop()
    clearTrace()
    const status = get('#debug-status')
    const output = get('#debug-output')
    output.textContent = ''
    let context: unknown
    try {
      const input = get<HTMLTextAreaElement>('#debug-context').value
      if (input.length > MAX_CONTEXT) throw new Error('Context exceeds 100,000 characters.')
      context = JSON.parse(input)
      if (!context || typeof context !== 'object' || Array.isArray(context)) throw new Error('Context must be a JSON object.')
    } catch (error) {
      get('#debug-context').setAttribute('aria-invalid', 'true')
      status.textContent = `Invalid context: ${error instanceof Error ? error.message : String(error)}`
      return
    }
    status.textContent = 'Rendering locally…'
    try {
      worker = new Worker('/debug-worker.js')
      worker.onmessage = (event: MessageEvent<{ output?: string; error?: string; events?: TraceEvent[]; truncated?: boolean }>) => {
        stop()
        status.textContent = event.data.error
          ? `Simulation failed: ${event.data.error}`
          : 'Rendered locally with LiquidJS; verify on Shopify.'
        output.textContent = event.data.output ?? ''
        events = event.data.events ?? []
        traceTruncated = event.data.truncated ?? false
        traceIndex = 0
        if (events.length) showTrace()
      }
      worker.onerror = () => {
        stop()
        status.textContent = 'Unable to run the local Liquid simulator.'
      }
      timer = setTimeout(() => {
        stop()
        status.textContent = 'Simulation stopped after 2 seconds.'
      }, TIMEOUT_MS)
      worker.postMessage({ liquid, context })
    } catch (error) {
      stop()
      status.textContent = `Unable to start simulation: ${error instanceof Error ? error.message : String(error)}`
    }
  })
}
