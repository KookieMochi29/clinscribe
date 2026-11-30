/**
 * The server function test harness. A test sends a request as a particular caller and
 * checks what comes back and what visibly changed, through further requests.
 *
 *   const world = createTestWorld()
 *   const reply = await world.call(SAMPLE_PATIENT, 'patient-list-prescriptions', {})
 */
import { FUNCTIONS } from '../../shared/appwrite-ids.ts'
import type { ApiResult } from '../../shared/contracts/errors.ts'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { OperationName, ResponseOf } from '../../shared/contracts/operations.ts'
import type { SampleUser } from '../../shared/sample/data.ts'
import type { ApiHandler, HttpRequest } from '../_lib/handler.ts'
import { createDoctorApi } from '../doctor-api/api.ts'
import { createPatientApi } from '../patient-api/api.ts'
import { createFakes, jwtFor } from './fakes.ts'

export type Reply<N extends OperationName> = ApiResult<ResponseOf<N>> & {
  status: number
  /** The exact text sent back, for checks such as "no secret appears anywhere". */
  raw: string
}

export function createTestWorld(fakes = createFakes()) {
  const logs: string[] = []
  const log = (line: string) => logs.push(line)
  const apis: Record<string, ApiHandler> = {
    [FUNCTIONS.doctorApi]: createDoctorApi(fakes.ports, log),
    [FUNCTIONS.patientApi]: createPatientApi(fakes.ports, log),
  }

  /** Sends a raw HTTP request to one function, as Appwrite would deliver it. */
  async function send(api: string, request: Partial<HttpRequest> & { path: string }) {
    const response = await apis[api]!({ method: 'POST', headers: {}, body: '{}', ...request })
    return { status: response.status, body: response.body, raw: JSON.stringify(response.body) }
  }

  /** Calls an operation as a signed-in user, or logged out when `caller` is null. */
  async function call<N extends OperationName>(
    caller: SampleUser | null,
    operation: N,
    body: unknown,
  ): Promise<Reply<N>> {
    const headers: Record<string, string> = caller ? { 'x-appwrite-user-jwt': jwtFor(caller) } : {}
    const reply = await send(OPERATIONS[operation].api, {
      path: `/${operation}`,
      headers,
      body: JSON.stringify(body),
    })
    return { ...(reply.body as ApiResult<ResponseOf<N>>), status: reply.status, raw: reply.raw }
  }

  return { fakes, logs, send, call }
}
