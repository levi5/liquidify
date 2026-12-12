import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeLiquidifyBuilder } from '#dist/compiler.js'
import { SilentLogger } from '#dist/shared/logger.js'
import { runShopifyThemeCheck } from '#dist/infra/adapters/shopify/theme-check.js'

const theme = fileURLToPath(new URL('../resources/templates/theme/', import.meta.url))
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'liquidify-theme-check-'))
const builder = makeLiquidifyBuilder(
  { cwd: theme, componentsDir: 'src/app', output, force: true },
  { logger: new SilentLogger() },
)

try {
  for (const folder of ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'])
    await fs.cp(path.join(theme, folder), path.join(output, folder), { recursive: true })
  await fs.copyFile(path.join(theme, '.theme-check.yml'), path.join(output, '.theme-check.yml'))
  await builder.build()
  const result = await runShopifyThemeCheck(output, AbortSignal.timeout(120000))
  if (!result.stdout.trim()) throw new Error(result.stderr || 'Shopify Theme Check returned no report.')
  const reports = JSON.parse(result.stdout)
  const errors = []
  const warnings = {}
  for (const report of reports) {
    for (const offense of report.offenses) {
      if (offense.severity === 'error')
        errors.push({
          file: path.relative(output, report.path),
          line: offense.start_row + 1,
          check: offense.check,
          message: offense.message,
        })
      if (offense.severity === 'warning') warnings[offense.check] = (warnings[offense.check] ?? 0) + 1
    }
  }
  const warningCount = Object.values(warnings).reduce((sum, count) => sum + count, 0)
  console.log(JSON.stringify({ errors, warningCount, warnings }, null, 2))
  process.exitCode = result.exitCode || (errors.length > 0 || warningCount > 0 ? 1 : 0)
} finally {
  try {
    await builder.dispose()
  } finally {
    await fs.rm(output, { recursive: true, force: true })
  }
}
