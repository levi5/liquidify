import { get } from '@presentation/studio/client/dom'
import { highlightInto } from '@presentation/studio/client/highlight'
import { storedPreference, savePreference } from '@presentation/studio/client/preferences'

const examples: Record<string, string> = {
  badge: `"use snippets"

export default function ProductBadge() {
  return (
    <span className="product-badge">
      {product.title}
    </span>
  )
}`,
  price: `"use snippets"

export default function ProductPrice() {
  return (
    <div className="product-price">
      <span>{money(product.price)}</span>
      {product.available ? <span>In stock</span> : <span>Sold out</span>}
    </div>
  )
}`,
  list: `"use snippets"

export default function CollectionList() {
  return (
    <ul>
      {collection.products.map((product) => (
        <li><a href={product.url}>{product.title}</a></li>
      ))}
    </ul>
  )
}`,
}

export function initializeEditor(project: string, run: () => void): void {
  const source = get<HTMLTextAreaElement>('#source')
  const highlight = get('#source-highlight')
  const key = `draft:${project}`
  source.value = storedPreference(key) ?? examples.badge
  const save = () => {
    get('#draft-state').textContent = savePreference(key, source.value) ? 'Draft saved locally' : 'Draft not saved · storage unavailable'
  }
  const paint = () => {
    highlightInto(highlight, source.value, 'tsx')
    highlight.scrollTop = source.scrollTop
    highlight.scrollLeft = source.scrollLeft
  }
  const position = () => {
    const preceding = source.value.slice(0, source.selectionStart).split('\n')
    get('#cursor-position').textContent = `Ln ${preceding.length}, Col ${preceding[preceding.length - 1].length + 1}`
    get('#line-numbers').textContent = source.value
      .split('\n')
      .map((_, index) => index + 1)
      .join('\n')
    get('#line-numbers').scrollTop = source.scrollTop
  }
  source.addEventListener('input', () => {
    paint()
    position()
  })
  source.addEventListener('click', position)
  source.addEventListener('keyup', position)
  source.addEventListener('scroll', () => {
    get('#line-numbers').scrollTop = source.scrollTop
    highlight.scrollTop = source.scrollTop
    highlight.scrollLeft = source.scrollLeft
  })
  paint()
  position()
  source.addEventListener('input', save)
  save()
  get<HTMLSelectElement>('#example').addEventListener('change', (event) => {
    const select = event.currentTarget as HTMLSelectElement
    if (!examples[select.value]) return
    if (source.value.trim() && source.value !== examples.badge && !confirm('Replace the current draft with this example?')) {
      select.value = ''
      return
    }
    source.value = examples[select.value]
    save()
    paint()
    position()
    select.value = ''
    source.focus()
  })
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !document.querySelector('dialog[open]')) {
      event.preventDefault()
      run()
    }
  })
  source.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    source.setRangeText('  ', source.selectionStart, source.selectionEnd, 'end')
    save()
    paint()
    position()
  })
}
