import path from 'node:path'
import { normalizeTemplateName } from '@presentation/init/arguments'
import { resolveTemplate } from '@adapters/templates/template-source'
import { copyTemplate } from '@adapters/templates/template-copy'

export function reportInitSuccess(targetDirectory: string, templateName = 'theme'): void {
  console.log(`Shopify theme & Liquidify template (${templateName}) ready!`)
  if (targetDirectory && targetDirectory !== '.') console.log(`  cd ${targetDirectory}`)
  console.log('  npm install\n  npm run dev\n\nPreview in another terminal:\n  shopify theme dev')
}

export async function runInit(
  targetDirectory = '.',
  templateName = 'theme',
  force = false,
  options: { quiet?: boolean; json?: boolean } = {},
): Promise<void> {
  const template = normalizeTemplateName(templateName)
  const directory = path.resolve(targetDirectory)
  const projectName = path.basename(directory) || 'liquidify-theme'
  const result = copyTemplate(resolveTemplate(template), directory, projectName, force)
  result.match({
    right: () => {
      if (options.json) {
        console.log(JSON.stringify({ status: 'success', directory, template }))
        return
      }
      if (!options.quiet) reportInitSuccess(targetDirectory, template)
    },
    left: (error) => {
      throw error
    },
  })
}
