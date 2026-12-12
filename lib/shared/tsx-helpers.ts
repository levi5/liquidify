export type ImageSizeOptions = {
  width?: number | string
  height?: number | string
  crop?: string
  scale?: number | string
}

export const raw = <T>(value: T): T => value

const escapeMap: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

const escapeHtmlValue = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (character) => escapeMap[character] ?? character)

export { escapeHtmlValue as escape }

export const escapeOnce = (value: unknown): string =>
  String(value ?? '')
    .replace(/&(?!amp;|lt;|gt;|quot;|#39;)/g, '&amp;')
    .replace(/[<>"']/g, (c) => escapeMap[c] ?? c)

export const json = (value: unknown): string => JSON.stringify(value) ?? 'null'

export const defaultValue = <T, F>(value: T | null | undefined, fallback: F): T | F => (value ?? fallback) as T | F

export const t = (key: string, params?: Record<string, string | number>): string => (params ? `${key} ${JSON.stringify(params)}` : key)

export const translate = t

export const assetUrl = (file: string): string => file

export const imageUrl = (src: unknown, _size?: number | string | ImageSizeOptions): string => String(src ?? '')

export const urlEncode = (value: unknown): string => encodeURIComponent(String(value ?? ''))

export const money = (cents: unknown): string => String(cents ?? '')

export const moneyWithCurrency = (cents: unknown): string => String(cents ?? '')

export const moneyWithoutCurrency = (cents: unknown): string => String(cents ?? '')

export const moneyWithoutTrailingZeros = (cents: unknown): string => String(cents ?? '')

export const weightWithUnit = (value: unknown): string => String(value ?? '')

export const date = (value: unknown, format: string): string => `${String(value ?? '')} ${format}`

export function structuredData(_value: unknown): string {
  throw new Error('structuredData() requires Shopify Liquid rendering. Use it in a Liquid section or snippet.')
}

export function defaultErrors(_value: unknown): string {
  throw new Error('defaultErrors() requires Shopify Liquid rendering. Use it in a Liquid section or snippet.')
}

export const linkTo = (url: string, text?: string): string => `${String(url ?? '')} ${text ? String(text) : ''}`.trim()
