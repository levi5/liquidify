import { createTraceEngine, type TraceEvent } from '@presentation/studio/client/debug-trace'
const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<{ liquid: string; context: Record<string, unknown> }>) => void) | null
  postMessage: (message: { output?: string; error?: string; events?: TraceEvent[]; truncated?: boolean }) => void
}

scope.onmessage = (event) => {
  // A dedicated worker only receives messages from its owning document, where
  // the event carries an empty origin and a null source.
  if (event.origin !== '' || event.source !== null) return
  const trace = createTraceEngine()
  void trace.engine.parseAndRender(event.data.liquid, event.data.context).then(
    (output) => scope.postMessage({ output, events: trace.events, truncated: trace.truncated() }),
    (error: unknown) => scope.postMessage({ error: error instanceof Error ? error.message : String(error) }),
  )
}
