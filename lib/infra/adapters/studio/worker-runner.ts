import path from 'node:path'
import fs from 'node:fs'
import { Worker } from 'node:worker_threads'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioExecutor } from '@core/protocols/studio-operations'
import type { StudioRequest, StudioResponse } from '@core/entities/studio'

export class StudioWorkerRunner implements StudioExecutor {
  private worker?: Worker
  private cancel?: () => void
  private closed = false

  constructor(
    private readonly configuration: LiquidifyConfig,
    private readonly timeoutMs = 30000,
  ) {}

  async execute(request: StudioRequest): Promise<StudioResponse> {
    if (this.closed) throw new Error('Studio is closed.')
    if (this.worker) throw new Error('Studio is busy.')
    const compiled = path.join(__dirname, 'worker.js')
    const worker = new Worker(fs.existsSync(compiled) ? compiled : path.join(__dirname, 'worker.ts'), {
      workerData: { configuration: this.configuration, request },
      resourceLimits: { maxOldGenerationSizeMb: 512 },
    })
    this.worker = worker
    let timer: NodeJS.Timeout | undefined
    try {
      return await new Promise<StudioResponse>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Studio operation exceeded its 30-second limit.')), this.timeoutMs)
        this.cancel = () => reject(new Error('Studio operation was cancelled.'))
        worker.once('message', resolve)
        worker.once('error', reject)
        worker.once('exit', (code) => reject(new Error(`Studio worker exited before returning a result (${code}).`)))
      })
    } finally {
      clearTimeout(timer)
      await worker.terminate()
      this.worker = undefined
      this.cancel = undefined
    }
  }

  async close(): Promise<void> {
    this.closed = true
    await this.cancelCurrent()
  }

  async cancelCurrent(): Promise<void> {
    this.cancel?.()
    await this.worker?.terminate()
  }
}
