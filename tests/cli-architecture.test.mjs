import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { glob } from 'glob'
import { moduleSpecifiers, parseSource } from '#tests/helpers/source-files.mjs'
import * as library from '#dist/index.js'
import { LiquidifyBuilder } from '#dist/application/services/liquidify-builder.js'
import { tsxStatsPlugin } from '#dist/infra/adapters/plugins/tsx-stats.js'
import { parseInitArgs, runInit, resolveTemplate, copyTemplate } from '#dist/presentation/init/index.js'

test('the library does not depend on the CLI application', async () => {
  for (const filename of await glob('lib/**/*.ts')) {
    for (const specifier of moduleSpecifiers(parseSource(filename))) {
      assert.ok(!/(?:#cli\/|tools\/cli|presentation\/cli|#dist\/cli\/)/.test(specifier), `${filename}: ${specifier}`)
    }
  }
})

test('relocating the CLI preserves public initialization, builder and plugin exports', () => {
  assert.deepEqual(
    {
      LiquidifyBuilder: library.LiquidifyBuilder,
      tsxStatsPlugin: library.tsxStatsPlugin,
      parseInitArgs: library.parseInitArgs,
      runInit: library.runInit,
      resolveTemplate: library.resolveTemplate,
      copyTemplate: library.copyTemplate,
    },
    { LiquidifyBuilder, tsxStatsPlugin, parseInitArgs, runInit, resolveTemplate, copyTemplate },
  )
  assert.equal(typeof library.BUILD_CONCURRENCY, 'number')
})

test('all four executable aliases use the relocated CLI and report the same version', () => {
  const metadata = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  for (const [name, filename] of Object.entries(metadata.bin)) {
    assert.match(filename, /^dist\/cli\/(?:index|watch)\.js$/)
    assert.match(fs.readFileSync(filename, 'utf8'), /^#!\/usr\/bin\/env node/)
    const result = spawnSync(process.execPath, [path.resolve(filename), '--version', '--json'], {
      cwd: os.tmpdir(),
      encoding: 'utf8',
      timeout: 10000,
    })
    assert.equal(result.status, 0, `${name}: ${result.stdout}${result.stderr}`)
    assert.equal(JSON.parse(result.stdout).version, metadata.version)
  }
})
