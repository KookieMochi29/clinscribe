/** Every way a server function can fail. `retryable` means the same request may succeed later. */
export const ERRORS = {
  unauthenticated: { status: 401, retryable: false },
  forbidden: { status: 403, retryable: false },
  invalid_request: { status: 400, retryable: false },
  /** Also used for another person's record, so callers cannot learn which IDs exist. */
  not_found: { status: 404, retryable: false },
  /** The Appointment is not at a step where this is allowed. */
  invalid_state: { status: 409, retryable: false },
  /** The content changed since the caller loaded it. Reload, then try again. */
  version_conflict: { status: 409, retryable: false },
  /** No stored PDF, or not a file that this Doctor uploaded for this content version. */
  pdf_invalid: { status: 400, retryable: false },
  provider_error: { status: 502, retryable: true },
  provider_rate_limited: { status: 429, retryable: true },
  /** The AI service answered, but the answer could not be used. */
  provider_unusable_output: { status: 502, retryable: true },
  internal: { status: 500, retryable: true },
  not_implemented: { status: 501, retryable: false },
} as const

export type ErrorCode = keyof typeof ERRORS

export interface ApiError {
  code: ErrorCode
  message: string
  retryable: boolean
}

/** The JSON body of every server function response. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError }

export function apiFailure(code: ErrorCode, message: string): { ok: false; error: ApiError } {
  return { ok: false, error: { code, message, retryable: ERRORS[code].retryable } }
}
