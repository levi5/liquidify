import path from 'node:path'
import { startStudio } from '#dist/presentation/studio/server.js'

const studio = await startStudio({ cwd: path.resolve('resources/templates/theme'), port: Number(process.env.STUDIO_UI_PORT ?? 4180) })
console.log(`Example store Studio: ${studio.url}`)
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    void studio.close()
  })
await studio.closed
