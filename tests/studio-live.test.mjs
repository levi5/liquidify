import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { request } from 'node:http'
import { startStudio } from '#dist/presentation/studio/server.js'
import {
  StudioLiveChannel,
  summarizeBuild,
  STUDIO_LIVE_HISTORY,
  STUDIO_LIVE_SUBSCRIBERS,
  STUDIO_LIVE_OUTPUTS,
} from '#dist/presentation/studio/live.js'
import { parseCliArgs } from '#dist/cli/args.js'

const cwd = path.resolve('resources/templates/theme')

function buildResult(overrides = {}) {
  return {
    durationMs: 120.6,
    files: ['a.tsx', 'b.tsx'],
    rebuilt: ['a.tsx'],
    skipped: ['b.tsx'],
    outputFiles: ['sections/a.liquid'],
    diagnostics: [
      { severity: 'error', message: 'boom' },
      { severity: 'warning', message: 'careful' },
      { severity: 'warning', message: 'again' },
    ],
    ...overrides,
  }
}

describe('Studio live channel', () => {
  it('summarizes a build without leaking diagnostic payloads', () => {
    assert.deepEqual(summarizeBuild(buildResult()), {
      durationMs: 121,
      files: 2,
      rebuilt: 1,
      skipped: 1,
      outputFiles: 1,
      errors: 1,
      warnings: 2,
    })
  })

  it('tracks status transitions across the watch lifecycle', () => {
    const channel = new StudioLiveChannel()
    assert.equal(channel.status, 'starting')
    channel.publish({ type: 'watch:ready' })
    assert.equal(channel.status, 'ready')
    channel.publish({ type: 'build:start' })
    assert.equal(channel.status, 'building')
    channel.publish({ type: 'watch:ready' })
    assert.equal(channel.status, 'building', 'a watcher restart must not mask a running build')
    channel.publish({ type: 'build:end', summary: summarizeBuild(buildResult()), outputs: [], outputsTruncated: false })
    assert.equal(channel.status, 'ready')
    channel.publish({ type: 'build:failed', message: 'nope' })
    assert.equal(channel.status, 'failed')
  })

  it('numbers events and bounds history, messages and output lists', () => {
    const channel = new StudioLiveChannel()
    const first = channel.publish({ type: 'file:change', filename: 'x'.repeat(400) })
    assert.equal(first.id, 1)
    assert.equal(first.filename.length, 300)
    const failure = channel.publish({ type: 'build:failed', message: 'y'.repeat(900) })
    assert.equal(failure.message.length, 500)
    const outputs = Array.from({ length: STUDIO_LIVE_OUTPUTS + 5 }, (_, index) => `sections/s${index}.liquid`)
    const ended = channel.publish({ type: 'build:end', summary: summarizeBuild(buildResult()), outputs, outputsTruncated: false })
    assert.equal(ended.outputs.length, STUDIO_LIVE_OUTPUTS)
    assert.equal(ended.outputsTruncated, true)
    for (let index = 0; index < STUDIO_LIVE_HISTORY + 10; index++) channel.publish({ type: 'file:change', filename: `f${index}.tsx` })
    const snapshot = channel.snapshot()
    assert.equal(snapshot.events.length, STUDIO_LIVE_HISTORY)
    assert.equal(snapshot.historyTruncated, true)
    assert.ok(snapshot.events[0].id > 1)
  })

  it('limits concurrent subscribers and stops publishing after the session ends', () => {
    const channel = new StudioLiveChannel()
    const received = []
    const unsubscribe = channel.subscribe((event) => received.push(event.type))
    const extra = []
    for (let index = 1; index < STUDIO_LIVE_SUBSCRIBERS; index++) extra.push(channel.subscribe(() => {}))
    assert.throws(() => channel.subscribe(() => {}), /Too many live Studio connections/)
    channel.publish({ type: 'build:start' })
    unsubscribe()
    channel.publish({ type: 'build:failed', message: 'after unsubscribe' })
    assert.deepEqual(received, ['build:start'])
    for (const dispose of extra) dispose()
    channel.close()
    assert.equal(channel.publish({ type: 'build:start' }), undefined)
    assert.equal(channel.snapshot().events.at(-1).type, 'session:end')
    assert.throws(() => channel.subscribe(() => {}), /no longer available/)
  })
})

describe('Studio live HTTP stream', () => {
  it('streams snapshot and subsequent events to an authenticated client', async () => {
    const channel = new StudioLiveChannel()
    channel.publish({ type: 'watch:ready' })
    const studio = await startStudio({ cwd, port: 0, live: channel, mode: 'development' })
    try {
      const token = await sessionToken(studio.url)
      const session = await json(studio.url, '/api/session', { token })
      assert.deepEqual(session.live, { attached: true, writes: true, mode: 'development' })

      const stream = await open(studio.url, token)
      const snapshot = JSON.parse(await stream.next('event: snapshot'))
      assert.equal(snapshot.status, 'ready')
      assert.deepEqual(
        snapshot.events.map((event) => event.type),
        ['watch:ready'],
      )

      channel.publish({ type: 'build:start' })
      assert.equal(JSON.parse(await stream.next('event: build:start')).type, 'build:start')
      channel.publish({
        type: 'build:end',
        summary: summarizeBuild(buildResult()),
        outputs: ['sections/a.liquid'],
        outputsTruncated: false,
      })
      const ended = JSON.parse(await stream.next('event: build:end'))
      assert.equal(ended.summary.errors, 1)
      assert.deepEqual(ended.outputs, ['sections/a.liquid'])
      stream.close()
    } finally {
      await studio.close()
    }
  })

  it('rejects unauthenticated, wrong-method and unattached event requests', async () => {
    const channel = new StudioLiveChannel()
    const attached = await startStudio({ cwd, port: 0, live: channel })
    try {
      assert.equal((await raw(attached.url, '/api/events', { method: 'GET' })).status, 403)
      const token = await sessionToken(attached.url)
      assert.equal((await raw(attached.url, '/api/events', { method: 'POST', token })).status, 403, 'mutations still require an Origin')
      assert.equal((await raw(attached.url, '/api/events', { method: 'POST', token, origin: attached.url })).status, 405)
    } finally {
      await attached.close()
    }
    const plain = await startStudio({ cwd, port: 0 })
    try {
      const token = await sessionToken(plain.url)
      const response = await raw(plain.url, '/api/events', { method: 'GET', token })
      assert.equal(response.status, 404)
      assert.match(response.body, /not attached to a watch session/)
      assert.equal((await json(plain.url, '/api/session', { token })).live.attached, false)
    } finally {
      await plain.close()
    }
  })
})

describe('Studio live CLI flags', () => {
  it('attaches Studio only to watch builds', () => {
    const parsed = parseCliArgs(['build', '--watch', '--studio', '--studio-port', '0'])
    assert.equal(parsed.studio, true)
    assert.equal(parsed.studioPort, 0)
    assert.equal(parseCliArgs(['--watch', '--studio']).command, 'build')
    for (const args of [
      ['build', '--watch', '--studio='],
      ['build', '--studio'],
      ['check', '--studio'],
      ['build', '--watch', '--studio', '--dry-run'],
      ['build', '--watch', '--studio-port', '4180'],
      ['build', '--watch', '--studio', '--studio-port', '70000'],
      ['build', '--watch', '--studio', '--studio-port'],
      ['studio', '--studio'],
    ]) {
      assert.throws(() => parseCliArgs(args), `expected ${args.join(' ')} to be rejected`)
    }
  })
})

function sessionToken(url) {
  return raw(url, '/').then((response) => {
    const token = /name="studio-token" content="([^"]+)"/.exec(response.body)?.[1]
    assert.ok(token && token !== '__STUDIO_TOKEN__', 'Studio served a page without a session token.')
    return token
  })
}

function json(url, pathname, options) {
  return raw(url, pathname, options).then((response) => JSON.parse(response.body))
}

function raw(url, pathname, { method = 'GET', token, origin } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(pathname, url)
    const client = request(
      target,
      { method, headers: { host: target.host, ...(token ? { 'x-liquidify-token': token } : {}), ...(origin ? { origin } : {}) } },
      (response) => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', (chunk) => {
          body += chunk
        })
        response.on('end', () => resolve({ status: response.statusCode, body }))
      },
    )
    client.on('error', reject)
    client.end()
  })
}

function open(url, token) {
  const target = new URL('/api/events', url)
  let buffer = ''
  let waiting
  const client = request(target, { method: 'GET', headers: { host: target.host, 'x-liquidify-token': token } })
  const incoming = new Promise((resolve, reject) => {
    client.on('response', (response) => {
      assert.equal(response.statusCode, 200)
      assert.match(response.headers['content-type'], /text\/event-stream/)
      response.setEncoding('utf8')
      response.on('data', (chunk) => {
        buffer += chunk
        waiting?.()
      })
      resolve(response)
    })
    client.on('error', reject)
    client.end()
  })
  return incoming.then(() => ({
    close: () => client.destroy(),
    next: (marker) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${marker}.`)), 5000)
        const check = () => {
          const start = buffer.indexOf(marker)
          if (start < 0) return
          const end = buffer.indexOf('\n\n', start)
          if (end < 0) return
          const frame = buffer.slice(start, end)
          buffer = buffer.slice(end + 2)
          waiting = undefined
          clearTimeout(timer)
          resolve(
            frame
              .split('\n')
              .filter((line) => line.startsWith('data: '))
              .map((line) => line.slice(6))
              .join('\n'),
          )
        }
        waiting = check
        check()
      }),
  }))
}
