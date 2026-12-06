import type { StudioOutputFile, StudioSourceFile } from '@core/entities/studio-inspection'

export interface StudioConversion {
  target: string
  detail: string
  outputs: string[]
}

const TARGETS: Record<StudioSourceFile['kind'], string> = {
  section: '.liquid',
  snippet: '.liquid',
  island: '.js',
  script: '.js + snippet',
  module: 'bundle',
  stylesheet: 'shared CSS',
  configuration: 'config',
}

function filenames(outputs: StudioOutputFile[]): string[] {
  return [...new Set(outputs.map((output) => output.filename))]
}

function summary(filenames: string[], limit = 3): string {
  if (filenames.length <= limit) return filenames.join(', ')
  return `${filenames.slice(0, limit).join(', ')} and ${filenames.length - limit} more`
}

function extensions(outputs: StudioOutputFile[]): string {
  return [...new Set(outputs.map((output) => output.filename.slice(output.filename.lastIndexOf('.'))))].join(' + ')
}

function directConversion(outputs: StudioOutputFile[]): StudioConversion {
  const files = filenames(outputs)
  return {
    target: extensions(outputs),
    detail: `Converted to ${summary(files)}.`,
    outputs: files,
  }
}

function bundledConversion(outputs: StudioOutputFile[]): StudioConversion {
  const files = filenames(outputs)
  return {
    target: TARGETS.module,
    detail: `No standalone output by design. Bundled into ${summary(files)}.`,
    outputs: files,
  }
}

export function studioConversion(
  node: StudioSourceFile,
  outputs: StudioOutputFile[],
  relatedSources: ReadonlySet<string>,
  available: boolean,
): StudioConversion {
  if (!available)
    return {
      target: 'unavailable',
      detail: 'The build did not complete. Fix the diagnostics in Problems before checking conversion outputs.',
      outputs: [],
    }
  const direct = outputs.filter((output) => output.sources.includes(node.filename))
  if (direct.length) return directConversion(direct)
  const bundled = filenames(outputs.filter((output) => output.sources.some((source) => relatedSources.has(source))))
  if (node.kind === 'configuration')
    return {
      target: TARGETS.configuration,
      detail: 'Configuration is read by the compiler and never emitted as a theme file.',
      outputs: [],
    }
  if (node.kind === 'stylesheet')
    return bundled.length
      ? {
          target: TARGETS.stylesheet,
          detail: `Styles are merged into ${summary(bundled)}. The compiler does not emit one CSS file per source.`,
          outputs: bundled,
        }
      : {
          target: TARGETS.stylesheet,
          detail: 'No importer was found, so these styles were not emitted. Import this file from a component or remove it.',
          outputs: [],
        }
  if (bundled.length) return bundledConversion(outputs.filter((output) => bundled.includes(output.filename)))
  return {
    target: 'not converted',
    detail:
      node.kind === 'module'
        ? 'No importer was found. Import this module from a section, snippet or island, then rebuild.'
        : 'No output was generated. Confirm the `"use …"` directive and that a section, snippet or island imports this file, then rebuild.',
    outputs: [],
  }
}
