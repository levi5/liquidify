import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseExpression } from '@babel/parser'
import { traverseFast } from '@babel/types'
import { glob } from 'glob'

const theme = path.resolve('resources/templates/theme')

test('starter locale JSON contains no duplicate keys before JSON.parse can discard them', async () => {
  for (const file of await glob('locales/*.json', { cwd: theme })) {
    const source = await fs.readFile(path.join(theme, file), 'utf8')
    JSON.parse(source)
    traverseFast(parseExpression(source), (node) => {
      if (node.type !== 'ObjectExpression') return
      const keys = new Set()
      for (const property of node.properties) {
        assert.equal(property.type, 'ObjectProperty', file)
        const key = property.key.value
        assert.ok(!keys.has(key), `${file}:${property.loc.start.line}: duplicate key "${key}"`)
        keys.add(key)
      }
    })
  }
})

test('gift card translations exist in both shipped storefront languages', async () => {
  const template = await fs.readFile(path.join(theme, 'templates/gift_card.liquid'), 'utf8')
  const keys = [...template.matchAll(/'([^']+)'\s*\|\s*t\b/g)].map((match) => match[1])
  assert.ok(keys.length >= 5)
  for (const file of ['en.default.json', 'pt-BR.json']) {
    const locale = JSON.parse(await fs.readFile(path.join(theme, 'locales', file), 'utf8'))
    for (const key of keys) {
      const value = key.split('.').reduce((current, part) => current?.[part], locale)
      assert.equal(typeof value, 'string', `${file}: missing "${key}"`)
      assert.ok(value.length > 0, `${file}: empty "${key}"`)
    }
    assert.match(locale.gift_card.issued.expires_on, /{{ expires_on }}/)
  }
})
