import type { ErrorCode } from '../../shared/contracts/errors.ts'

/**
 * Throw this from an operation or an adapter to fail a request. The message is sent to the
 * caller, so it must never contain a key, a provider's raw reply or Appointment text.
 */
export class OperationError extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.name = 'OperationError'
    this.code = code
  }
}
