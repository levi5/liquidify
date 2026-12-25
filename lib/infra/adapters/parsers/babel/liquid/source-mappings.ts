import type { Node } from '@babel/types'
import type { LiquidSourceMapping } from '@core/entities/compile-result'

export class LiquidMappingCollector {
  private readonly emissions: { start: number; end: number; output: string; file?: string }[] = []
  private readonly sources = new Map<string, string>()

  recordSource(file: string | undefined, source: string): void {
    if (file) this.sources.set(file, source)
  }

  source(file: string): string | undefined {
    return this.sources.get(file)
  }

  record(node: Node, output: string, file?: string): void {
    if (this.emissions.length >= 100000 || node.start == null || node.end == null || !output.trim()) return
    this.emissions.push({ start: node.start, end: node.end, output, file })
  }

  resolve(source: string, liquid: string, file?: string): LiquidSourceMapping[] {
    return this.collect(source, liquid, (entry) => entry.file === file)
  }

  resolveEntry(source: string, liquid: string, file?: string): LiquidSourceMapping[] {
    return this.collect(source, liquid, (entry) => entry.file === file || entry.file === undefined)
  }

  private collect(source: string, liquid: string, accepts: (entry: { file?: string }) => boolean): LiquidSourceMapping[] {
    const result: LiquidSourceMapping[] = []
    const emissions = this.emissions.filter(accepts)
    for (const emission of emissions.slice(0, 2000)) {
      if (emission.start < 0 || emission.end > source.length || emission.start >= emission.end) continue
      let output = emission.output
      let start = liquid.indexOf(output)
      if (start < 0) {
        output = /^(?:\s*)({%-?\s*(?:if|unless|for)\b[^%]*-?%})/.exec(output)?.[1] ?? ''
        if (!output) continue
        start = liquid.indexOf(output)
      }
      if (start < 0 || liquid.indexOf(output, start + 1) !== -1) continue
      if (
        emissions.some(
          (other) =>
            (other.start !== emission.start || other.end !== emission.end) && (other.output === output || other.output.startsWith(output)),
        )
      )
        continue
      result.push({ source: { start: emission.start, end: emission.end }, liquid: { start, end: start + output.length } })
    }
    return result
  }
}
