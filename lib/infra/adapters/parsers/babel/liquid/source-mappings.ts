import type { Node } from '@babel/types'
import type { LiquidSourceMapping } from '@core/entities/compile-result'

export class LiquidMappingCollector {
  private readonly emissions: { start: number; end: number; output: string }[] = []

  record(node: Node, output: string): void {
    if (this.emissions.length >= 2000 || node.start == null || node.end == null || !output.trim()) return
    this.emissions.push({ start: node.start, end: node.end, output })
  }

  resolve(source: string, liquid: string): LiquidSourceMapping[] {
    const result: LiquidSourceMapping[] = []
    for (const emission of this.emissions) {
      if (emission.start < 0 || emission.end > source.length || emission.start >= emission.end) continue
      let output = emission.output
      let start = liquid.indexOf(output)
      if (start < 0) {
        output = /^(?:\s*)({%-?\s*(?:if|unless|for)\b[^%]*-?%})/.exec(output)?.[1] ?? ''
        if (!output) continue
        start = liquid.indexOf(output)
      }
      if (start < 0 || liquid.indexOf(output, start + 1) !== -1) continue
      if (this.emissions.some((other) =>
        (other.start !== emission.start || other.end !== emission.end) &&
        (other.output === output || other.output.startsWith(output)),
      )) continue
      result.push({ source: { start: emission.start, end: emission.end }, liquid: { start, end: start + output.length } })
    }
    return result
  }
}
