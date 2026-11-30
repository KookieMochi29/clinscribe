import { apiFailure, ERRORS } from '../../shared/contracts/errors.ts'
import type { ApiResult, ErrorCode } from '../../shared/contracts/errors.ts'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { OperationName, ResponseOf } from '../../shared/contracts/operations.ts'

/** Checks a function's response body against the contract. Anything unexpected is "internal". */
export function readReply<N extends OperationName>(operation: N, body: string): ApiResult<ResponseOf<N>> {
  try {
    const reply = JSON.parse(body)
    if (reply?.ok === true) {
      return { ok: true, data: OPERATIONS[operation].response.parse(reply.data) as ResponseOf<N> }
    }
    if (reply?.ok === false && Object.hasOwn(ERRORS, reply.error?.code)) {
      return apiFailure(reply.error.code as ErrorCode, String(reply.error.message))
    }
  } catch {
    // Fall through to the failure below.
  }
  return apiFailure('internal', 'The server sent an unexpected reply. Try again.')
}
