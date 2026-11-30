/** Connects a function's API to the Appwrite runtime, using the real services. */
import { randomUUID } from 'node:crypto'
import { ERRORS, apiFailure } from '../../shared/contracts/errors.ts'
import { createData, createIdentity } from './adapters/appwrite.ts'
import { createDeepgram } from './adapters/deepgram.ts'
import { createSarvam } from './adapters/sarvam.ts'
import type { ApiHandler, Log } from './handler.ts'
import type { Ports } from './ports.ts'

/** The parts of the Appwrite function context that are used. */
export interface AppwriteContext {
  req: { method: string; path: string; headers: Record<string, string | undefined>; bodyText: string }
  res: { json(body: unknown, status?: number): unknown }
  error(message: string): void
}

export const appwriteFunction =
  (createApi: (ports: Ports, log: Log) => ApiHandler) =>
  async ({ req, res, error }: AppwriteContext) => {
    try {
      const handle = createApi(createPorts(req.headers['x-appwrite-key'] ?? ''), error)
      const response = await handle({
        method: req.method,
        path: req.path,
        headers: req.headers,
        body: req.bodyText,
      })
      return res.json(response.body, response.status)
    } catch (cause) {
      error(`Could not start the function: ${cause instanceof Error ? cause.name : typeof cause}`)
      return res.json(apiFailure('internal', 'Something went wrong. Try again.'), ERRORS.internal.status)
    }
  }

function createPorts(executionKey: string): Ports {
  const connection = {
    endpoint: process.env.APPWRITE_FUNCTION_API_ENDPOINT ?? '',
    projectId: process.env.APPWRITE_FUNCTION_PROJECT_ID ?? '',
  }
  return {
    identity: createIdentity(connection),
    ...createData(connection, executionKey),
    // Only doctor-api is given these two variables (appwrite/schema.ts).
    deepgram: createDeepgram(process.env.DEEPGRAM_API_KEY ?? ''),
    drafting: createSarvam(process.env.SARVAM_API_KEY ?? ''),
    clock: () => new Date(),
    newId: () => randomUUID(),
  }
}
