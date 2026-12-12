export type CodeLanguage = 'tsx' | 'liquid' | 'css' | 'json' | 'text'

type TokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'constant'
  | 'tag'
  | 'attr'
  | 'property'
  | 'fn'
  | 'filter'
  | 'operator'
  | 'punct'

interface Token {
  text: string
  type: TokenType
}

const TSX_KEYWORDS = new Set(
  'import export from default function const let var return if else for of in while switch case break continue new class extends implements interface type enum async await as satisfies typeof instanceof delete void yield throw try catch finally static public private protected readonly declare namespace module require'.split(
    ' ',
  ),
)

const TSX_CONSTANTS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'this', 'super'])

const LIQUID_TAGS = new Set(
  'assign capture case comment cycle decrement echo endcapture endcase endcomment endfor endif endunless endraw for if include increment layout liquid raw render section schema endschema style endstyle stylesheet endstylesheet javascript endjavascript unless when break continue form endform paginate endpaginate tablerow endtablerow ifchanged endifchanged'.split(
    ' ',
  ),
)

const LIQUID_CONSTANTS = new Set(['true', 'false', 'nil', 'null', 'blank', 'empty'])

const EMBEDDED_LIQUID: Record<string, CodeLanguage> = {
  schema: 'json',
  style: 'css',
  stylesheet: 'css',
  javascript: 'tsx',
}

const WORD_START = /[A-Za-z_$]/

function tsxWordType(word: string, following: string): TokenType {
  if (TSX_CONSTANTS.has(word)) return 'constant'
  if (TSX_KEYWORDS.has(word)) return 'keyword'
  if (following === '(') return 'fn'
  if (following === ':' || following === '=') return 'property'
  return 'plain'
}

function liquidWordType(word: string, filter: boolean, tag: boolean, following: string): TokenType {
  if (filter) return 'filter'
  if (LIQUID_CONSTANTS.has(word)) return 'constant'
  if (tag) return LIQUID_TAGS.has(word) ? 'keyword' : 'plain'
  if (following === ':') return 'property'
  return 'plain'
}

function readString(code: string, start: number): { text: string; end: number } {
  const quote = code[start]
  let index = start + 1
  while (index < code.length) {
    if (code[index] === '\\') {
      index += 2
      continue
    }
    if (code[index] === quote) {
      index += 1
      break
    }
    index += 1
  }
  return { text: code.slice(start, index), end: index }
}

export function tokenizeTsx(code: string): Token[] {
  const tokens: Token[] = []
  const push = (text: string, type: TokenType = 'plain') => {
    if (text) tokens.push({ text, type })
  }
  let index = 0
  let inTag = false
  let braceDepth = 0

  while (index < code.length) {
    const char = code[index]
    const next = code[index + 1]

    if (char === '/' && next === '/') {
      const end = code.indexOf('\n', index)
      const stop = end === -1 ? code.length : end
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '/' && next === '*') {
      const end = code.indexOf('*/', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '"' || char === "'" || char === '`') {
      const { text, end } = readString(code, index)
      push(text, 'string')
      index = end
      continue
    }

    if (!inTag && char === '<' && /[A-Za-z/>]/.test(next ?? '')) {
      const match = /^<\/?([A-Za-z][\w.:-]*)/.exec(code.slice(index))
      if (match) {
        push(match[0].slice(0, match[0].length - match[1].length), 'punct')
        push(match[1], 'tag')
        index += match[0].length
        inTag = true
        braceDepth = 0
        continue
      }
    }

    if (inTag) {
      if (char === '{') {
        braceDepth += 1
        push(char, 'punct')
        index += 1
        continue
      }
      if (char === '}') {
        braceDepth = Math.max(0, braceDepth - 1)
        push(char, 'punct')
        index += 1
        continue
      }
      if (char === '/' && next === '>' && braceDepth === 0) {
        push('/>', 'punct')
        index += 2
        inTag = false
        continue
      }
      if (char === '>' && braceDepth === 0) {
        push(char, 'punct')
        index += 1
        inTag = false
        continue
      }
      if (braceDepth === 0) {
        if (WORD_START.test(char)) {
          const match = /^[A-Za-z_$][\w$:-]*/.exec(code.slice(index))!
          push(match[0], 'attr')
          index += match[0].length
          continue
        }
        if (char === '=') {
          push(char, 'operator')
          index += 1
          continue
        }
        if (/\s/.test(char)) {
          push(char, 'plain')
          index += 1
          continue
        }
      }
    }

    if (/[0-9]/.test(char)) {
      const match = /^\d[\d_.eExXa-fA-F]*/.exec(code.slice(index))!
      push(match[0], 'number')
      index += match[0].length
      continue
    }
    if (WORD_START.test(char)) {
      const match = /^[A-Za-z_$][\w$]*/.exec(code.slice(index))!
      const word = match[0]
      const type = tsxWordType(word, code[index + word.length])
      push(word, type)
      index += word.length
      continue
    }
    if ('{}()[],;.:'.includes(char)) {
      push(char, 'punct')
      index += 1
      continue
    }
    if ('=+-*/%<>!&|?~^'.includes(char)) {
      push(char, 'operator')
      index += 1
      continue
    }
    push(char, 'plain')
    index += 1
  }

  return tokens
}

const CSS_WORD = /^(?:--[A-Za-z_][\w-]*|-?[A-Za-z_][\w-]*)/

export function tokenizeCss(code: string): Token[] {
  const tokens: Token[] = []
  const push = (value: string, type: TokenType = 'plain') => {
    if (value) tokens.push({ text: value, type })
  }
  let index = 0
  let depth = 0
  let inValue = false

  while (index < code.length) {
    const char = code[index]
    const next = code[index + 1]

    if (char === '/' && next === '*') {
      const end = code.indexOf('*/', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '/' && next === '/') {
      const end = code.indexOf('\n', index)
      const stop = end === -1 ? code.length : end
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '"' || char === "'") {
      const { text, end } = readString(code, index)
      push(text, 'string')
      index = end
      continue
    }
    if (char === '{' && next === '{') {
      const end = code.indexOf('}}', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push('{{', 'keyword')
      tokens.push(...tokenizeLiquidExpression(code.slice(index + 2, end === -1 ? code.length : end), true))
      push('}}', 'keyword')
      index = stop
      continue
    }
    if (char === '{' && next === '%') {
      const end = code.indexOf('%}', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push('{%', 'keyword')
      tokens.push(...tokenizeLiquidExpression(code.slice(index + 2, end === -1 ? code.length : end), false))
      push('%}', 'keyword')
      index = stop
      continue
    }
    if (char === '@') {
      const match = /^@[\w-]+/.exec(code.slice(index))!
      push(match[0], 'keyword')
      index += match[0].length
      continue
    }
    if (char === '{') {
      push(char, 'punct')
      depth += 1
      inValue = false
      index += 1
      continue
    }
    if (char === '}') {
      push(char, 'punct')
      depth = Math.max(0, depth - 1)
      inValue = false
      index += 1
      continue
    }
    if (char === ';') {
      push(char, 'punct')
      inValue = false
      index += 1
      continue
    }
    if (char === ':' && depth > 0 && !inValue) {
      push(char, 'punct')
      inValue = true
      index += 1
      continue
    }

    if (inValue) {
      const important = /^!\s*important\b/i.exec(code.slice(index))
      if (important) {
        push(important[0], 'keyword')
        index += important[0].length
        continue
      }
      if (/\d/.test(char) || ((char === '.' || char === '-') && /\d/.test(next ?? ''))) {
        const number = /^-?(?:\d*\.)?\d+(?:[a-z%]+)?/i.exec(code.slice(index))
        if (number) {
          push(number[0], 'number')
          index += number[0].length
          continue
        }
      }
      const hex = /^#[0-9a-fA-F]{3,8}\b/.exec(code.slice(index))
      if (hex) {
        push(hex[0], 'constant')
        index += hex[0].length
        continue
      }
      const word = CSS_WORD.exec(code.slice(index))
      if (word) {
        push(word[0], code[index + word[0].length] === '(' ? 'fn' : 'plain')
        index += word[0].length
        continue
      }
      if ('()'.includes(char)) {
        push(char, 'punct')
        index += 1
        continue
      }
      if (char === ',' || char === '/' || char === '=') {
        push(char, 'operator')
        index += 1
        continue
      }
      push(char, 'plain')
      index += 1
      continue
    }

    if (char === '.' || char === '#') {
      push(char, 'punct')
      index += 1
      const selector = /^[A-Za-z_][\w-]*/.exec(code.slice(index))
      if (selector) {
        push(selector[0], 'tag')
        index += selector[0].length
      }
      continue
    }
    const word = CSS_WORD.exec(code.slice(index))
    if (word) {
      const rest = code.slice(index + word[0].length).replace(/^\s+/, '')
      const type: TokenType = rest.startsWith('(') ? 'fn' : rest.startsWith(':') && depth > 0 ? 'property' : 'tag'
      push(word[0], type)
      index += word[0].length
      continue
    }
    if ('>+~*&[]='.includes(char)) {
      push(char, 'operator')
      index += 1
      continue
    }
    if (char === ':') {
      push(char, 'punct')
      index += 1
      continue
    }
    push(char, 'plain')
    index += 1
  }

  return tokens
}

export function tokenizeJson(code: string): Token[] {
  const tokens: Token[] = []
  const push = (value: string, type: TokenType = 'plain') => {
    if (value) tokens.push({ text: value, type })
  }
  let index = 0

  while (index < code.length) {
    const char = code[index]
    const next = code[index + 1]
    if (char === '/' && next === '/') {
      const end = code.indexOf('\n', index)
      const stop = end === -1 ? code.length : end
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '/' && next === '*') {
      const end = code.indexOf('*/', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '"') {
      const { text, end } = readString(code, index)
      let probe = end
      while (probe < code.length && /\s/.test(code[probe])) probe += 1
      push(text, code[probe] === ':' ? 'property' : 'string')
      index = end
      continue
    }
    if (char === '-' || /[0-9]/.test(char)) {
      const number = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(code.slice(index))
      if (number) {
        push(number[0], 'number')
        index += number[0].length
        continue
      }
    }
    if (WORD_START.test(char)) {
      const match = /^[A-Za-z_$][\w$]*/.exec(code.slice(index))!
      push(match[0], ['true', 'false', 'null'].includes(match[0]) ? 'constant' : 'plain')
      index += match[0].length
      continue
    }
    if ('{}[],:'.includes(char)) {
      push(char, 'punct')
      index += 1
      continue
    }
    push(char, 'plain')
    index += 1
  }

  return tokens
}

function tokenizeLiquidExpression(text: string, isOutput: boolean): Token[] {
  const tokens: Token[] = []
  const push = (value: string, type: TokenType = 'plain') => {
    if (value) tokens.push({ text: value, type })
  }
  let index = 0
  let first = true
  let expectFilter = false

  while (index < text.length) {
    const char = text[index]
    if (/\s/.test(char)) {
      let end = index
      while (end < text.length && /\s/.test(text[end])) end += 1
      push(text.slice(index, end), 'plain')
      index = end
      continue
    }
    if (char === '"' || char === "'") {
      const { text: value, end } = readString(text, index)
      push(value, 'string')
      index = end
      continue
    }
    if (/[0-9]/.test(char)) {
      const match = /^\d+(\.\d+)?/.exec(text.slice(index))!
      push(match[0], 'number')
      index += match[0].length
      continue
    }
    if (WORD_START.test(char)) {
      const match = /^[A-Za-z_$][\w$-]*/.exec(text.slice(index))!
      const word = match[0]
      const type = liquidWordType(word, expectFilter, !isOutput && first, text[index + word.length])
      expectFilter = false
      push(word, type)
      index += word.length
      first = false
      continue
    }
    if (char === '|') {
      push(char, 'operator')
      expectFilter = true
      index += 1
      continue
    }
    if ('=<>!:'.includes(char)) {
      push(char, 'operator')
      index += 1
      continue
    }
    if ('.,()'.includes(char)) {
      push(char, 'punct')
      index += 1
      continue
    }
    push(char, 'plain')
    index += 1
  }

  return tokens
}

export function tokenizeLiquid(code: string): Token[] {
  const tokens: Token[] = []
  const push = (text: string, type: TokenType = 'plain') => {
    if (text) tokens.push({ text, type })
  }
  let index = 0
  let inTag = false

  while (index < code.length) {
    const char = code[index]

    if (char === '{' && code[index + 1] === '{') {
      const end = code.indexOf('}}', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push('{{', 'keyword')
      tokens.push(...tokenizeLiquidExpression(code.slice(index + 2, end === -1 ? code.length : end), true))
      push('}}', 'keyword')
      index = stop
      continue
    }
    if (char === '{' && code[index + 1] === '%') {
      const end = code.indexOf('%}', index + 2)
      const stop = end === -1 ? code.length : end + 2
      const inner = code.slice(index + 2, end === -1 ? code.length : end)
      const tag = /^\s*-?\s*([a-z]+)/i.exec(inner)?.[1]?.toLowerCase()
      const embedded = tag ? EMBEDDED_LIQUID[tag] : undefined
      push('{%', 'keyword')
      tokens.push(...tokenizeLiquidExpression(inner, false))
      push('%}', 'keyword')
      if (embedded) {
        const rest = code.slice(stop)
        const endPattern = new RegExp(`\\{%-?\\s*end${tag}\\s*-?%\\}`, 'i')
        const closing = endPattern.exec(rest)
        tokens.push(...tokenize(closing ? rest.slice(0, closing.index) : rest, embedded))
        if (closing) {
          push('{%', 'keyword')
          tokens.push(...tokenizeLiquidExpression(closing[0].slice(2, -2), false))
          push('%}', 'keyword')
          index = stop + closing.index + closing[0].length
        } else index = code.length
      } else index = stop
      continue
    }
    if (char === '{' && code[index + 1] === '#') {
      const end = code.indexOf('#}', index + 2)
      const stop = end === -1 ? code.length : end + 2
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    if (char === '<' && code.startsWith('<!--', index)) {
      const end = code.indexOf('-->', index + 4)
      const stop = end === -1 ? code.length : end + 3
      push(code.slice(index, stop), 'comment')
      index = stop
      continue
    }
    const embeddedTag = char === '<' ? /^<(style|script)\b/i.exec(code.slice(index)) : null
    if (embeddedTag) {
      const tag = embeddedTag[1].toLowerCase()
      const openEnd = code.indexOf('>', index)
      if (openEnd !== -1) {
        tokens.push(...tokenizeTsx(code.slice(index, openEnd + 1)))
        const rest = code.slice(openEnd + 1)
        const endPattern = new RegExp(`</${tag}\\s*>`, 'i')
        const closing = endPattern.exec(rest)
        tokens.push(...tokenize(closing ? rest.slice(0, closing.index) : rest, tag === 'style' ? 'css' : 'tsx'))
        if (closing) {
          tokens.push(...tokenizeTsx(closing[0]))
          index = openEnd + 1 + closing.index + closing[0].length
        } else index = code.length
        continue
      }
    }
    if (char === '<' && /[A-Za-z/]/.test(code[index + 1] ?? '')) {
      const match = /^<\/?([A-Za-z][\w:-]*)/.exec(code.slice(index))
      if (match) {
        push(match[0].slice(0, match[0].length - match[1].length), 'punct')
        push(match[1], 'tag')
        index += match[0].length
        inTag = true
        continue
      }
    }
    if (inTag) {
      if (char === '>') {
        push(char, 'punct')
        index += 1
        inTag = false
        continue
      }
      if (char === '/' && code[index + 1] === '>') {
        push('/>', 'punct')
        index += 2
        inTag = false
        continue
      }
      if (char === '"' || char === "'") {
        const { text, end } = readString(code, index)
        push(text, 'string')
        index = end
        continue
      }
      if (char === '{' && code[index + 1] === '{') {
        const end = code.indexOf('}}', index + 2)
        const stop = end === -1 ? code.length : end + 2
        push('{{', 'keyword')
        tokens.push(...tokenizeLiquidExpression(code.slice(index + 2, end === -1 ? code.length : end), true))
        push('}}', 'keyword')
        index = stop
        continue
      }
      if (WORD_START.test(char)) {
        const match = /^[A-Za-z_$][\w$:-]*/.exec(code.slice(index))!
        push(match[0], 'attr')
        index += match[0].length
        continue
      }
      if (char === '=') {
        push(char, 'operator')
        index += 1
        continue
      }
      push(char, 'plain')
      index += 1
      continue
    }

    if (char === '{') {
      push(char, 'plain')
      index += 1
      continue
    }

    let end = index
    while (
      end < code.length &&
      !(code[end] === '<' && /[A-Za-z/]/.test(code[end + 1] ?? '')) &&
      !(code[end] === '{' && /[{%#]/.test(code[end + 1] ?? ''))
    )
      end += 1
    if (end === index) end += 1
    push(code.slice(index, end), 'plain')
    index = end
  }

  return tokens
}

export function languageForFile(filename: string, content = ''): CodeLanguage {
  if (/\.liquid$/.test(filename)) return 'liquid'
  if (/\.css$/.test(filename)) return 'css'
  if (/\.json$/.test(filename)) return 'json'
  if (/\.(tsx|jsx|ts|js|mjs|cjs)$/.test(filename)) return 'tsx'
  if (/\.(html|md|svg)$/.test(filename)) return content.includes('{%') || content.includes('{{') ? 'liquid' : 'text'
  if (content.includes('{%') || content.includes('{{')) return 'liquid'
  if (/^\s*[[{]/.test(content)) return 'json'
  return 'text'
}

function appendWithMarks(parent: Node, text: string, query: string): void {
  if (!query) {
    parent.appendChild(document.createTextNode(text))
    return
  }
  const normalized = text.toLowerCase()
  const needle = query.toLowerCase()
  let offset = 0
  let index = normalized.indexOf(needle)
  while (index >= 0) {
    if (index > offset) parent.appendChild(document.createTextNode(text.slice(offset, index)))
    const mark = document.createElement('mark')
    mark.textContent = text.slice(index, index + query.length)
    parent.appendChild(mark)
    offset = index + query.length
    index = normalized.indexOf(needle, offset)
  }
  if (offset < text.length) parent.appendChild(document.createTextNode(text.slice(offset)))
}

function appendToken(parent: Node, token: Token, query: string): void {
  if (token.type === 'plain') {
    appendWithMarks(parent, token.text, query)
    return
  }
  const span = document.createElement('span')
  span.className = `tok-${token.type}`
  appendWithMarks(span, token.text, query)
  parent.appendChild(span)
}

function tokenize(code: string, language: CodeLanguage): Token[] {
  if (language === 'tsx') return tokenizeTsx(code)
  if (language === 'liquid') return tokenizeLiquid(code)
  if (language === 'css') return tokenizeCss(code)
  if (language === 'json') return tokenizeJson(code)
  return code ? [{ text: code, type: 'plain' }] : []
}

export function highlightFragment(code: string, language: CodeLanguage = 'text', query = ''): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const token of tokenize(code, language)) appendToken(fragment, token, query)
  return fragment
}

export function highlightInto(target: Element, code: string, language: CodeLanguage = 'text', query = ''): void {
  target.replaceChildren(highlightFragment(code, language, query))
}

export function highlightRangeInto(target: Element, code: string, language: CodeLanguage, start: number, end: number): HTMLElement {
  const fragment = document.createDocumentFragment()
  const mark = document.createElement('mark')
  mark.className = 'mapping-highlight'
  let offset = 0
  let inserted = false
  for (const token of tokenize(code, language)) {
    const tokenEnd = offset + token.text.length
    const left = Math.max(0, Math.min(token.text.length, start - offset))
    const right = Math.max(0, Math.min(token.text.length, end - offset))
    if (left) appendToken(fragment, { ...token, text: token.text.slice(0, left) }, '')
    if (right > left) {
      if (!inserted) {
        fragment.appendChild(mark)
        inserted = true
      }
      appendToken(mark, { ...token, text: token.text.slice(left, right) }, '')
    }
    if (right < token.text.length) appendToken(fragment, { ...token, text: token.text.slice(right) }, '')
    offset = tokenEnd
  }
  target.replaceChildren(fragment)
  return mark
}

export function highlightLines(
  code: string,
  language: CodeLanguage = 'text',
  lineClass: (line: number) => string = () => 'code-line',
  query = '',
): HTMLElement[] {
  const lines: HTMLElement[] = []
  const createLine = (index: number) => {
    const line = document.createElement('span')
    line.className = lineClass(index + 1)
    line.dataset.line = String(index + 1)
    lines.push(line)
    return line
  }
  let current = createLine(0)
  for (const token of tokenize(code, language)) {
    const parts = token.text.split('\n')
    parts.forEach((part, partIndex) => {
      if (partIndex > 0) current = createLine(lines.length)
      if (part) appendToken(current, { text: part, type: token.type }, query)
    })
  }
  return lines
}
