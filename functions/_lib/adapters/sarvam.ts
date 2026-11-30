import { LIMITS } from '../../../shared/appwrite-ids.ts'
import { OperationError } from '../errors.ts'
import type { DraftingPort } from '../ports.ts'

const SARVAM_CHAT_URL = 'https://api.sarvam.ai/v1/chat/completions'
/** Leaves room inside the function's time limit to record a clear failure. */
const TIMEOUT_MS = (LIMITS.draftingTimeoutSeconds - 30) * 1000

export function createSarvam(apiKey: string): DraftingPort {
  return {
    async createChatCompletion(request) {
      if (!apiKey) throw new OperationError('provider_error', 'Drafting is not set up on the server')
      let response: Response
      try {
        response = await fetch(SARVAM_CHAT_URL, {
          method: 'POST',
          headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch {
        throw new OperationError('provider_error', 'The drafting service did not answer in time')
      }
      // Never pass the provider's reply body on: it can echo the Transcript.
      if (response.status === 429 || response.status === 503) {
        throw new OperationError('provider_rate_limited', 'The drafting service is busy. Wait a minute.')
      }
      if (response.status === 402) {
        throw new OperationError('provider_error', 'The drafting service account has run out of credit')
      }
      if (response.status === 401 || response.status === 403) {
        throw new OperationError('provider_error', 'The drafting service refused the server key')
      }
      if (!response.ok) {
        throw new OperationError('provider_error', `The drafting service failed (${response.status})`)
      }
      try {
        return await response.json()
      } catch {
        throw new OperationError('provider_unusable_output', 'The drafting service sent an unusable reply')
      }
    },
  }
}
