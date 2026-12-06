import fs from 'node:fs'
import path from 'node:path'

export function packageVersion(): string {
  const metadata = JSON.parse(fs.readFileSync(path.join(__dirname, '../../package.json'), 'utf8')) as { version: string }
  return metadata.version
}
