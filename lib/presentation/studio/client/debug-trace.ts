import { Liquid } from 'liquidjs'

export interface TraceEvent {
  start: number
  end: number
  token: string
  before: string
  after: string
  output: string
}

interface Template {
  token: { begin: number; end: number; kind: number; input: string }
  render: (context: TraceContext, emitter: TraceEmitter) => unknown
}
interface TraceContext {
  getAll(): unknown
}
interface TraceEmitter {
  buffer?: unknown
}

function snapshot(value: unknown): string {
  const seen = new WeakSet<object>()
  try {
    const text =
      JSON.stringify(
        value,
        (_key, item: unknown) => {
          if (item && typeof item === 'object') {
            if (seen.has(item)) return '[circular]'
            seen.add(item)
          }
          return item
        },
        2,
      ) ?? 'null'
    return text.length > 6000 ? `${text.slice(0, 6000)}\n… truncated` : text
  } catch {
    return '[scope unavailable]'
  }
}

export function createTraceEngine(): { engine: Liquid; events: TraceEvent[]; truncated: () => boolean } {
  const unavailable = (): never => {
    throw new Error('Template loading is unavailable in the local simulator.')
  }
  const engine = new Liquid({
    strictFilters: true,
    strictVariables: false,
    dynamicPartials: false,
    relativeReference: false,
    fs: {
      exists: async () => unavailable(),
      existsSync: unavailable,
      readFile: async () => unavailable(),
      readFileSync: unavailable,
      resolve: unavailable,
    },
  })
  for (const name of ['schema', 'stylesheet', 'javascript']) {
    engine.registerTag(name, {
      parse(_token, remaining) {
        while (remaining.length) {
          const token = remaining.shift()
          if (token && 'name' in token && token.name === `end${name}`) return
        }
        throw new Error(`Missing end${name} tag.`)
      },
      render() {
        return ''
      },
    })
  }
  const events: TraceEvent[] = []
  let clipped = false
  const wrapped = new WeakSet<object>()
  const renderer = engine.renderer
  const original = renderer.renderTemplates.bind(renderer)
  renderer.renderTemplates = function* (templates, context, emitter) {
    for (const template of templates as unknown as Template[]) {
      if (wrapped.has(template)) continue
      wrapped.add(template)
      const render = template.render
      template.render = function* (ctx: TraceContext, out: TraceEmitter) {
        const token = template.token
        const record = token.kind === 4 || token.kind === 8
        const before = record && events.length < 200 ? snapshot(ctx.getAll()) : ''
        const outputStart = record && typeof out?.buffer === 'string' ? out.buffer.length : 0
        const result: unknown = yield render.call(this, ctx, out)
        if (record) {
          if (events.length >= 200) clipped = true
          else
            events.push({
              start: token.begin,
              end: token.end,
              token: token.input.slice(token.begin, token.end),
              before,
              after: snapshot(ctx.getAll()),
              output: (typeof out?.buffer === 'string' ? out.buffer.slice(outputStart) : typeof result === 'string' ? result : '').slice(
                0,
                2000,
              ),
            })
        }
        return result
      }
    }
    return yield* original(templates, context, emitter)
  }
  return { engine, events, truncated: () => clipped }
}
