import { _match } from 'funcio'

export function studioPort(argumentsList: string[]): { port?: number } {
  const index = argumentsList.findIndex((value) => value === '--port' || value.startsWith('--port='))
  if (index < 0) return {}
  if (argumentsList[0] !== 'studio') throw new Error('--port is only supported by studio.')
  const flag = argumentsList[index]
  const port = Number(flag.includes('=') ? flag.slice(flag.indexOf('=') + 1) : argumentsList[index + 1])
  return _match(Number.isInteger(port) && port >= 0 && port <= 65535)
    .with(true, () => ({ port }))
    .with(false, () => {
      throw new Error('--port requires an integer between 0 and 65535.')
    })
    .exec()
}

export function validateStudioFlags(argumentsList: string[]): void {
  if (argumentsList[0] !== 'studio') return
  const allowed = new Set(['studio', '--config', '--port', '--quiet', '-q', '--no-banner', '--json', '--no-plugins', '--help', '-h'])
  for (let index = 0; index < argumentsList.length; index++) {
    const flag = argumentsList[index]
    if (flag === '--port' || flag === '--config') {
      index++
      continue
    }
    if (flag.startsWith('--port=') || flag.startsWith('--config=')) continue
    if (!allowed.has(flag)) throw new Error(`Studio does not support ${flag}. It is a read-only local tool.`)
  }
}
