import { parentPort, workerData } from 'node:worker_threads'
import type { LiquidifyConfig } from '@core/entities/config'
import type { StudioRequest } from '@core/entities/studio'
import { makeStudioOperations } from '@main/factories/make-studio-operations'

const input = workerData as { configuration: LiquidifyConfig; request: StudioRequest }
void makeStudioOperations(input.configuration)
  .execute(input.request)
  .then((result) => parentPort?.postMessage(result))
