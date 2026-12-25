export class ContentMemo<T> {
  private readonly entries = new Map<string, { content: string; value: T }>()

  public get(key: string, content: string, compute: () => T): T {
    const cached = this.entries.get(key)
    if (cached !== undefined && cached.content === content) return cached.value
    const value = compute()
    this.entries.set(key, { content, value })
    return value
  }

  public peek(key: string, content: string): T | undefined {
    const cached = this.entries.get(key)
    return cached !== undefined && cached.content === content ? cached.value : undefined
  }

  public prune(keep: (key: string) => boolean): void {
    for (const key of this.entries.keys()) if (!keep(key)) this.entries.delete(key)
  }

  public get size(): number {
    return this.entries.size
  }

  public clear(): void {
    this.entries.clear()
  }
}
