import { createTraceEngine, type TraceEvent } from '@presentation/studio/client/debug-trace'
const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<{ liquid: string; context: Record<string, unknown> }>) => void) | null
  postMessage: (message: { output?: string; error?: string; events?: TraceEvent[]; truncated?: boolean }) => void
}

const trustedOrigins = new Set(
  [
    typeof globalThis.location?.origin === 'string' ? globalThis.location.origin : undefined,
    'null',
  ].filter((origin): origin is string => Boolean(origin)),
)

scope.onmessage = (event) => {
  const origin = typeof event.origin === 'string' ? event.origin : ''
  if (!trustedOrigins.has(origin)) {
    return
  }

  const trace = createTraceEngine()
  void trace.engine.parseAndRender(event.data.liquid, event.data.context).then(
    (output) => scope.postMessage({ output, events: trace.events, truncated: trace.truncated() }),
    (error: unknown) => scope.postMessage({ error: error instanceof Error ? error.message : String(error) }),
  )
}
