import { _Maybe, _pipe } from 'funcio'

export function pascalToKebab(str = '') {
  return _pipe(
    str,
    (value) => value.replace(/([a-z0-9])([A-Z])/g, '$1-$2'),
    (value) => value.toLowerCase(),
  )
}

const SAFE_FILE_NAME = /^[a-z0-9][a-z0-9-_]*$/

const lastSegment = (value: string): string =>
  _pipe(
    value,
    (current) => current.replace(/\\/g, '/'),
    (current) => current.split('/'),
    (parts) => _Maybe.of(parts.pop()).getOrElse(''),
  )

const slugify = (value: string): string =>
  _pipe(
    value,
    (current) => current.replace(/[^a-z0-9-_]+/g, '-'),
    (current) => current.replace(/^-+|-+$/g, ''),
  )

const pickValid = (candidate: string, fallback: string): string => (SAFE_FILE_NAME.test(candidate) ? candidate : fallback)

export function toSafeFileName(componentName: string, fallback = 'component'): string {
  const kebab = pascalToKebab(componentName ?? '')
  if (SAFE_FILE_NAME.test(kebab)) return kebab
  return pickValid(slugify(lastSegment(kebab)), fallback)
}

export function assertSafeFileName(fileName: string): void {
  if (!SAFE_FILE_NAME.test(fileName)) {
    throw new Error(`Unsafe component name "${fileName}": expected kebab-case [a-z0-9-_]. Refusing to write outside target directory.`)
  }
}

export const placeholder = (value: string, values: Record<string, unknown>) =>
  value.replace(/\$\{(\w+)\}/g, (match, key: string) => _Maybe.of(values[key]).map(String).getOrElse(match))
