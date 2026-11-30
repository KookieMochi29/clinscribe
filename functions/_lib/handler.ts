/**
 * The one request path shared by every server function: who is calling, which operation,
 * may they call it, is the request valid, run it, and send only what the contract lists.
 */
import { ERRORS, apiFailure } from '../../shared/contracts/errors.ts'
import type { ApiResult, ErrorCode } from '../../shared/contracts/errors.ts'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { Access, OperationName } from '../../shared/contracts/operations.ts'
import { OperationError } from './errors.ts'
import type { AnyOperation, Operations } from './operation.ts'
import type { Ports } from './ports.ts'

export interface HttpRequest {
  method: string
  path: string
  /** Header names in lower case. */
  headers: Record<string, string | undefined>
  body: string
}

export interface HttpResponse {
  status: number
  body: ApiResult<unknown>
}

export type ApiHandler = (request: HttpRequest) => Promise<HttpResponse>

export type Log = (line: string) => void

/** Failures any operation may return, on top of those its contract lists. */
const COMMON_FAILURES: readonly ErrorCode[] = [
  'unauthenticated',
  'forbidden',
  'invalid_request',
  'internal',
  'not_implemented',
]

export function createApiHandler<A extends Access>(
  access: A,
  operations: Operations<A>,
  ports: Ports,
  log: Log,
): ApiHandler {
  async function run(request: HttpRequest): Promise<unknown> {
    if (request.method !== 'POST') throw new OperationError('invalid_request', 'Use POST')

    // Identity comes only from the token, which Appwrite itself checks. Other headers and
    // the body are never trusted for it. This runs first so a logged-out caller learns nothing.
    const jwt = request.headers['x-appwrite-user-jwt']
    const caller = jwt ? await ports.identity.verifyJwt(jwt) : null
    if (!caller) throw new OperationError('unauthenticated', 'Sign in first')

    const name = request.path.replace(/^\//, '')
    const operation = Object.hasOwn(operations, name)
      ? (operations as unknown as Record<string, AnyOperation>)[name]
      : undefined
    if (!operation) throw new OperationError('not_found', 'No such operation')
    const contract = OPERATIONS[name as OperationName]

    try {
      if (!caller.emailVerified) throw new OperationError('forbidden', 'Verify your email first')
      let doctor = null
      if (access === 'doctor') {
        doctor = await ports.tables.getDoctorProfile(caller.userId)
        if (!doctor) throw new OperationError('forbidden', 'Finish Doctor setup first')
      }

      const input = contract.request.safeParse(parseBody(request.body))
      if (!input.success) {
        const fields = input.error.issues.map((i) => i.path.join('.') || '(body)')
        throw new OperationError('invalid_request', `Invalid request: ${[...new Set(fields)].join(', ')}`)
      }

      const result = await operation({ caller, input: input.data, ports, ...(doctor && { doctor }) })
      // Parsing drops any field the contract does not list.
      return contract.response.parse(result)
    } catch (error) {
      const allowed: readonly ErrorCode[] = [...COMMON_FAILURES, ...contract.failures]
      if (error instanceof OperationError && !allowed.includes(error.code)) {
        throw new Error(`"${name}" failed with "${error.code}", which its contract does not list`)
      }
      throw error
    }
  }

  return async (request) => {
    try {
      return { status: 200, body: { ok: true, data: await run(request) } }
    } catch (error) {
      if (error instanceof OperationError) {
        return { status: ERRORS[error.code].status, body: apiFailure(error.code, error.message) }
      }
      // Log where it broke, but not the message: it can carry Appointment text.
      log(`${request.path} failed: ${describe(error)}`)
      return { status: ERRORS.internal.status, body: apiFailure('internal', 'Something went wrong. Try again.') }
    }
  }
}

function parseBody(body: string): unknown {
  try {
    return JSON.parse(body)
  } catch {
    throw new OperationError('invalid_request', 'The body must be JSON')
  }
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return typeof error
  const frames = error.stack?.split('\n').filter((line) => line.trimStart().startsWith('at '))
  return [error.name, ...(frames?.slice(0, 5) ?? [])].join('\n')
}
