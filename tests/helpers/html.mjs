export function stripHtml(html) {
  let text = html
  let previous
  do {
    previous = text
    text = text.replace(/<[^>]+>/g, '')
  } while (text !== previous)
  return text.replace(/</g, '')
}

export function stripHtmlAndWhitespace(html) {
  return stripHtml(html).replace(/\s/g, '')
}
