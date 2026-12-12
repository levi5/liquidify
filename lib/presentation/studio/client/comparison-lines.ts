export function comparisonLines(before: string, after: string) {
  const oldLines = before ? before.split('\n') : []
  const newLines = after ? after.split('\n') : []
  let prefix = 0
  while (prefix < Math.min(oldLines.length, newLines.length) && oldLines[prefix] === newLines[prefix]) prefix++
  let suffix = 0
  while (
    suffix < Math.min(oldLines.length, newLines.length) - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  )
    suffix++
  const mark = (lines: string[]) => lines.map((text, index) => ({ text, changed: index >= prefix && index < lines.length - suffix }))
  return { before: mark(oldLines), after: mark(newLines) }
}
