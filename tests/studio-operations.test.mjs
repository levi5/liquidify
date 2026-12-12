import { it } from 'node:test'
import assert from 'node:assert/strict'
import { StudioOperations } from '#dist/application/services/studio-operations.js'
import { relativeStudioResult } from '#dist/infra/adapters/studio/project-result.js'

it('Studio service validates standalone source before compiling with strict CSP', async () => {
  const calls = []
  const service = new StudioOperations(
    { cwd: '/project' },
    {
      validateSource: (source) => calls.push(['validate', source]),
      compile: async (source, options) => {
        calls.push(['compile', source, options])
        return { liquid: '<p />', assets: [], diagnostics: [] }
      },
      preview: async () => assert.fail('Unexpected preview'),
    },
  )
  const result = await service.execute({ operation: 'compile', source: 'tsx' })
  assert.equal(result.version, 1)
  assert.equal(result.status, 'success')
  assert.deepEqual(calls, [
    ['validate', 'tsx'],
    ['compile', 'tsx', { cwd: '/project', filename: 'StudioPreview.tsx', react: { strictCsp: true }, liquidMappings: true }],
  ])
})

it('Studio service enforces safe project options and surfaces diagnostic failures', async () => {
  const options = []
  const diagnostic = { severity: 'error', message: 'Conflict' }
  const service = new StudioOperations(
    { cwd: '/project', plugins: ['unsafe'], react: { strictCsp: false } },
    {
      validateSource: () => {
        throw new Error('Invalid source')
      },
      compile: async () => assert.fail('Invalid source reached compiler'),
      preview: async (configuration) => {
        options.push(configuration)
        return { diagnostics: [diagnostic] }
      },
    },
  )
  for (const operation of ['check', 'preview']) {
    const result = await service.execute({ operation, force: true })
    assert.equal(result.status, 'error')
    assert.deepEqual(result.diagnostics, [diagnostic])
  }
  for (const configuration of options) {
    assert.deepEqual(configuration.plugins, [])
    assert.deepEqual(configuration.react, { strictCsp: true })
    assert.equal(configuration.force, true)
  }
  const rejected = await service.execute({ operation: 'compile', source: 'bad' })
  assert.equal(rejected.status, 'error')
  assert.match(rejected.diagnostics[0].message, /Invalid source/)
})

it('Studio project paths are relative without changing the original build result', () => {
  const result = {
    files: ['/project/src/card.tsx'],
    rebuilt: ['/project/src/card.tsx'],
    skipped: [],
    outputFiles: ['/project/snippets/card.liquid'],
    diagnostics: [],
    changes: [{ operation: 'create', filename: '/project/snippets/card.liquid' }],
    inspection: { phases: [], rebuilds: [{ filePath: '/project/src/card.tsx', trigger: '/project/src/data.ts' }] },
  }
  const relative = relativeStudioResult(result, '/project')
  assert.deepEqual(relative.files, ['src/card.tsx'])
  assert.equal(relative.changes[0].filename, 'snippets/card.liquid')
  assert.equal(relative.inspection.rebuilds[0].trigger, 'src/data.ts')
  assert.equal(result.files[0], '/project/src/card.tsx')
})

it('Studio inspection enforces safe settings and simulates replacements without exposing mutation flags', async () => {
  let received
  const service = new StudioOperations(
    { cwd: '/project', force: false, plugins: ['unsafe'], react: { strictCsp: false } },
    {
      inspect: async (configuration) => {
        received = configuration
        return { nodes: [], graphComplete: true, diagnostics: [] }
      },
    },
  )
  const response = await service.execute({ operation: 'inspect' })
  assert.equal(response.status, 'success')
  assert.deepEqual(received.plugins, [])
  assert.deepEqual(received.react, { strictCsp: true })
  assert.equal(received.force, true)
})
