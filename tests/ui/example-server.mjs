import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { prepareExampleStore } from '#tests/ui/example-store.mjs'

const { directory } = await prepareExampleStore()
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' }
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1')
    if (url.pathname === '/cart.js') {
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify({ item_count: 0, total_price: 0, items: [] }))
      return
    }
    const filename = path.resolve(directory, `.${url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)}`)
    if (!filename.startsWith(`${directory}${path.sep}`)) {
      response.writeHead(403).end()
      return
    }
    const content = await fs.readFile(filename)
    response.setHeader('Content-Type', types[path.extname(filename)] ?? 'application/octet-stream')
    response.end(content)
  } catch {
    response.writeHead(404).end()
  }
})
server.listen(Number(process.env.EXAMPLE_UI_PORT ?? 4179), '127.0.0.1', () => console.log(`Example store UI fixture: ${directory}`))
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () =>
    server.close(async () => {
      await fs.rm(directory, { recursive: true, force: true })
      process.exit(0)
    }),
  )
