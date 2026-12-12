import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { stripVTControlCharacters } from 'node:util'
import { terminalCapabilities } from '#dist/cli/terminal-capabilities.js'
import { bannerLines, statusLine, helpText } from '#dist/cli/terminal-format.js'
import { TerminalUI } from '#dist/cli/terminal-ui.js'
import { cliExecutable, createCliProject, runCli } from '#tests/helpers/cli-project.mjs'

const terminal = { stdoutTTY: true, stderrTTY: true, columns: 80, environment: { TERM: 'xterm-256color', LANG: 'C.UTF-8' } }

test('terminal decoration respects machine output, redirection and accessibility settings', () => {
  assert.equal(terminalCapabilities({}, terminal).animate, true)
  for (const options of [{ json: true }, { quiet: true }]) assert.equal(terminalCapabilities(options, terminal).rich, false)
  for (const patch of [
    { stdoutTTY: false },
    { stderrTTY: false },
    { environment: { CI: '1' } },
    { environment: { NO_COLOR: '' } },
    { environment: { TERM: 'dumb' } },
  ])
    assert.equal(terminalCapabilities({}, { ...terminal, ...patch }).rich, false)
  const still = terminalCapabilities({}, { ...terminal, environment: { ...terminal.environment, NO_ANIMATION: '' } })
  assert.equal(still.rich, true)
  assert.equal(still.animate, false)
  assert.equal(terminalCapabilities({}, { ...terminal, environment: { LC_ALL: 'C' } }).unicode, false)
})

test('terminal formatting stays compact and plain output remains unchanged', () => {
  const rich = terminalCapabilities({}, terminal)
  assert.match(stripVTControlCharacters(statusLine('success', 'Build complete', rich)), /✓ Build complete/)
  assert.match(stripVTControlCharacters(statusLine('error', 'Failed', { ...rich, unicode: false })), /! Failed/)
  const plain = { ...rich, rich: false }
  assert.equal(statusLine('success', 'Build complete', plain), 'Build complete')
  assert.deepEqual(bannerLines('1.0.0', plain), [])
  assert.equal(helpText('  Commands:\n    build', plain), '  Commands:\n    build')
  for (const columns of [20, 32, 80]) {
    for (const line of bannerLines('1.1.0-alpha.5', { ...rich, columns })) {
      assert.ok(stripVTControlCharacters(line).length <= columns, line)
    }
  }
})

test('progress updates reuse a spinner and stop is idempotent without consuming stdin', () => {
  const calls = []
  const progress = {
    text: '',
    start() {
      calls.push('start')
      return this
    },
    stop() {
      calls.push('stop')
      return this
    },
  }
  const ui = new TerminalUI({}, terminal, (options) => {
    assert.equal(options.discardStdin, false)
    assert.equal(options.hideCursor, false)
    calls.push('create')
    return progress
  })
  ui.start('Discovering')
  ui.start('Compiling')
  assert.equal(progress.text, 'Compiling')
  ui.stop()
  ui.stop()
  assert.deepEqual(calls, ['create', 'start', 'stop'])
  const silent = new TerminalUI({ json: true }, terminal, () => assert.fail('JSON must not create a spinner'))
  silent.start('Compiling')
  silent.stop()
})

test('redirected CLI output contains no terminal effects', (context) => {
  const directory = createCliProject(context)
  const result = runCli(directory, ['--no-plugins'])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Build completed/)
  const output = result.stdout + result.stderr
  for (const effect of ['\x1b', '\r', 'Compiling your theme', '✓', '◇']) assert.equal(output.includes(effect), false, effect)
})

const hasPTY = process.platform === 'linux' && spawnSync('script', ['--version']).status === 0
const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`
function tty(context, args, environment = {}, broken = false) {
  const directory = createCliProject(context)
  if (broken) fs.writeFileSync(path.join(directory, 'components/Card.tsx'), 'export default function Broken( {')
  const env = { ...process.env, TERM: 'xterm-256color', LC_ALL: 'C.UTF-8' }
  for (const key of ['CI', 'NO_COLOR', 'NO_ANIMATION', 'FORCE_COLOR']) delete env[key]
  return spawnSync('script', ['-q', '-e', '-c', [process.execPath, cliExecutable, ...args].map(quote).join(' '), '/dev/null'], {
    cwd: directory,
    env: { ...env, ...environment },
    encoding: 'utf8',
    input: '',
    timeout: 15000,
  })
}

test('real TTY builds show a banner, animated progress and a success icon', { skip: !hasPTY }, (context) => {
  const result = tty(context, ['--no-plugins'])
  assert.equal(result.status, 0, result.stdout + result.stderr)
  const text = stripVTControlCharacters(result.stdout)
  assert.match(text, /◇ liquidify/)
  assert.match(text, /Compiling your theme/)
  assert.match(text, /✓ Build completed/)
  assert.equal(result.stdout.includes('\x1b['), true)
})

test('real TTY errors stop progress and return a failing exit code', { skip: !hasPTY }, (context) => {
  const result = tty(context, ['--no-banner', '--no-plugins'], {}, true)
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(stripVTControlCharacters(result.stdout), /✕/)
  assert.match(result.stdout, /LQ_SYNTAX_ERROR/)
})

test('JSON, quiet, CI and disabled animation stay clean even in a real TTY', { skip: !hasPTY }, (context) => {
  const json = tty(context, ['--json', '--no-plugins'])
  assert.equal(json.status, 0, json.stdout + json.stderr)
  assert.equal(JSON.parse(json.stdout.trim()).status, 'success')
  assert.equal(json.stdout.includes('\x1b'), false)
  const quiet = tty(context, ['--quiet', '--no-plugins'])
  assert.equal(quiet.status, 0)
  assert.equal(quiet.stdout, '')
  for (const env of [{ CI: '1' }, { NO_COLOR: '' }]) {
    const result = tty(context, ['--no-plugins'], env)
    assert.equal(result.status, 0, result.stdout + result.stderr)
    for (const effect of ['\x1b', '✓', '◇', 'Compiling your theme']) assert.equal(result.stdout.includes(effect), false, effect)
  }
  const still = tty(context, ['--no-plugins'], { NO_ANIMATION: '1' })
  assert.equal(still.status, 0)
  assert.match(stripVTControlCharacters(still.stdout), /✓ Build completed/)
  assert.doesNotMatch(still.stdout, /Compiling your theme/)
})
