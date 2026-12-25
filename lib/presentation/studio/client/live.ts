import type { StudioSession } from '@core/entities/studio'
import type { StudioLiveEvent, StudioLiveSnapshot, StudioLiveStatus } from '@core/entities/studio-live'
import { stream } from '@presentation/studio/client/api'
import { element, get } from '@presentation/studio/client/dom'
import { savePreference, storedPreference } from '@presentation/studio/client/preferences'

interface LiveHandlers {
  rerun(): void
  isRunning(): boolean
  hasResult(): boolean
}

const ACTIVITY_LIMIT = 20
const RERUN_DELAY = 250
const RETRY_DELAY = 2000
const RETRY_LIMIT = 5
const AUTO_RUN_KEY = 'live-auto-run'

const activity: string[] = []
let handlers: LiveHandlers
let pendingRerun: number | undefined
let retry: number | undefined
let attempts = 0
let ended = false
let stale = false
let current: StudioLiveStatus = 'starting'

export function initializeLive(project: StudioSession, callbacks: LiveHandlers): void {
  if (!project.live?.attached) return
  handlers = callbacks
  const auto = get<HTMLInputElement>('#live-auto')
  auto.checked = storedPreference(AUTO_RUN_KEY) !== 'off'
  auto.addEventListener('change', () => {
    savePreference(AUTO_RUN_KEY, auto.checked ? 'on' : 'off')
    if (auto.checked && stale) scheduleRerun()
  })
  get('#live-rerun').addEventListener('click', () => {
    if (!handlers.isRunning()) handlers.rerun()
  })
  get('#live-strip').hidden = false
  get('#safe-badge').textContent = 'READ ONLY · WATCH WRITES'
  get('#safe-badge').title = 'Studio operations never write. The attached watch build writes your theme output.'
  setStatus('starting', 'Connecting to the watch session…')
  void connect()
}

async function connect(): Promise<void> {
  const controller = new AbortController()
  window.addEventListener('beforeunload', () => controller.abort(), { once: true })
  try {
    const reader = await stream('/api/events', controller.signal)
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary >= 0) {
        handleFrame(buffer.slice(0, boundary))
        buffer = buffer.slice(boundary + 2)
        boundary = buffer.indexOf('\n\n')
      }
    }
    if (ended) return
    setStatus('failed', 'Watch session disconnected. Reconnecting…')
    schedule()
  } catch (error) {
    if (controller.signal.aborted || ended) return
    setStatus('failed', `Live events unavailable: ${error instanceof Error ? error.message : String(error)}`)
    schedule()
  }
}

function schedule(): void {
  if (retry !== undefined || ended) return
  if (++attempts > RETRY_LIMIT) {
    setStatus('failed', 'Live updates stopped. Reload Studio to reconnect to a watch session.')
    return
  }
  retry = window.setTimeout(() => {
    retry = undefined
    void connect()
  }, RETRY_DELAY)
}

function handleFrame(frame: string): void {
  const lines = frame.split('\n')
  const name = lines.find((line) => line.startsWith('event: '))?.slice(7)
  const payload = lines
    .filter((line) => line.startsWith('data: '))
    .map((line) => line.slice(6))
    .join('\n')
  if (!payload) return
  let parsed: unknown
  try {
    parsed = JSON.parse(payload)
  } catch {
    return
  }
  if (name === 'snapshot') {
    applySnapshot(parsed as StudioLiveSnapshot)
    return
  }
  applyEvent(parsed as StudioLiveEvent)
}

function applySnapshot(snapshot: StudioLiveSnapshot): void {
  attempts = 0
  activity.length = 0
  for (const event of snapshot.events) activity.push(describe(event))
  if (snapshot.historyTruncated) activity.unshift('older events dropped')
  renderActivity()
  setStatus(snapshot.status, statusDetail(snapshot.status))
}

function applyEvent(event: StudioLiveEvent): void {
  if (!event?.type) return
  activity.push(describe(event))
  if (activity.length > ACTIVITY_LIMIT) activity.shift()
  renderActivity()
  if (event.type === 'build:end') {
    setStatus('ready', `Theme rebuilt · ${event.summary.outputFiles} outputs · ${event.summary.durationMs} ms`)
    markStale()
    return
  }
  if (event.type === 'build:failed') {
    setStatus('failed', `Watch build failed: ${event.message}`)
    markStale()
    return
  }
  if (event.type === 'build:start') setStatus('building', 'Watch build running…')
  if (event.type === 'file:change') setStatus(current, `${event.filename} changed`)
  if (event.type === 'watch:ready') setStatus('ready', statusDetail('ready'))
  if (event.type === 'session:end') {
    ended = true
    setStatus('failed', 'The watch session stopped. Studio operations still work.')
  }
}

function markStale(): void {
  if (!handlers.hasResult()) return
  stale = true
  get('#live-stale').hidden = false
  if (get<HTMLInputElement>('#live-auto').checked) scheduleRerun()
}

function scheduleRerun(): void {
  if (pendingRerun !== undefined) window.clearTimeout(pendingRerun)
  pendingRerun = window.setTimeout(() => {
    pendingRerun = undefined
    if (handlers.isRunning()) return scheduleRerun()
    clearStale()
    handlers.rerun()
  }, RERUN_DELAY)
}

export function clearStale(): void {
  stale = false
  get('#live-stale').hidden = true
}

function setStatus(status: StudioLiveStatus, detail: string): void {
  current = status
  get('#live-status').textContent = label(status)
  get('#live-strip').dataset.status = status
  get('#live-detail').textContent = detail
}

function statusDetail(status: StudioLiveStatus): string {
  if (status === 'building') return 'Watch build running…'
  if (status === 'failed') return 'The last watch build failed.'
  if (status === 'ready') return 'Watching your theme for changes.'
  return 'Waiting for the first watch build…'
}

function label(status: StudioLiveStatus): string {
  if (status === 'building') return 'Building'
  if (status === 'failed') return 'Attention'
  if (status === 'ready') return 'Live'
  return 'Connecting'
}

function describe(event: StudioLiveEvent): string {
  const time = new Date(event.at).toLocaleTimeString()
  if (event.type === 'file:change') return `${time} · changed ${event.filename}`
  if (event.type === 'build:start') return `${time} · build started`
  if (event.type === 'build:end')
    return `${time} · built ${event.summary.rebuilt} of ${event.summary.files} sources · ${event.summary.outputFiles} outputs · ${event.summary.durationMs} ms · ${event.summary.errors} errors · ${event.summary.warnings} warnings`
  if (event.type === 'build:failed') return `${time} · build failed: ${event.message}`
  if (event.type === 'watch:ready') return `${time} · watching for changes`
  return `${time} · watch session ended`
}

function renderActivity(): void {
  const list = get('#live-activity')
  list.replaceChildren(
    ...activity
      .slice(-ACTIVITY_LIMIT)
      .reverse()
      .map((text) => element('li', text, 'live-event')),
  )
  get('#live-activity-count').textContent = activity.length ? String(activity.length) : ''
}
