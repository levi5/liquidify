const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const { buildRuntimeScript } = require('#tests/helpers/runtime-harness.cjs')

async function createBus() {
  const listeners = new Map()
  const window = {
    addEventListener(event, handler) {
      if (!listeners.has(event)) listeners.set(event, new Set())
      listeners.get(event).add(handler)
    },
    removeEventListener(event, handler) {
      listeners.get(event)?.delete(handler)
    },
    dispatchEvent(event) {
      for (const handler of listeners.get(event.type) || []) handler(event)
    },
  }
  class CustomEvent {
    constructor(type, options) {
      this.type = type
      this.detail = options.detail
    }
  }
  vm.runInNewContext(await buildRuntimeScript(), { window, CustomEvent })
  return window
}

test('off preserves other callbacks and does not queue already delivered events', async () => {
  const window = await createBus()
  const values = []
  const first = () => {}
  window.LiquidifyEvents.on('cart', first)
  window.LiquidifyEvents.on('cart', (value) => values.push(value))
  window.LiquidifyEvents.off('cart', first)
  window.LiquidifyEvents.emit('cart', 1)
  assert.deepEqual(values, [1])
  assert.deepEqual(Array.from(window.LiquidifyTakePendingEvents('cart')), [])
})

test('repeated and stale cleanup never decrements another active subscription', async () => {
  const window = await createBus()
  const bus = window.LiquidifyEvents
  const first = () => {}
  const cleanup = bus.on('cart', first)
  const values = []
  bus.on('cart', (value) => values.push(value))
  cleanup()
  cleanup()
  bus.emit('cart', 1)
  const stale = bus.on('cart', first)
  bus.off('cart', first)
  stale()
  bus.emit('cart', 2)
  assert.deepEqual(values, [1, 2])
  assert.deepEqual(Array.from(window.LiquidifyTakePendingEvents('cart')), [])
})
