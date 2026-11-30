import { z } from 'zod'
import { DEEPGRAM_GRANT_URL } from '../../../shared/deepgram.ts'
import { OperationError } from '../errors.ts'
import type { DeepgramPort } from '../ports.ts'

const grantSchema = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() })

export function createDeepgram(apiKey: string): DeepgramPort {
  return {
    async grantToken() {
      if (!apiKey) throw new OperationError('provider_error', 'Transcription is not set up on the server')
      let response: Response
      try {
        response = await fetch(DEEPGRAM_GRANT_URL, {
          method: 'POST',
          headers: { Authorization: `Token ${apiKey}` },
          signal: AbortSignal.timeout(10_000),
        })
      } catch {
        throw new OperationError('provider_error', 'The transcription service did not answer')
      }
      if (response.status === 429) {
        throw new OperationError('provider_rate_limited', 'The transcription service is busy')
      }
      if (!response.ok) {
        throw new OperationError('provider_error', `The transcription service failed (${response.status})`)
      }
      const reply = grantSchema.safeParse(await response.json().catch(() => null))
      // The long-lived key must never reach the browser, even if the provider echoed it.
      if (!reply.success || reply.data.access_token === apiKey) {
        throw new OperationError('provider_unusable_output', 'The transcription service sent an unusable reply')
      }
      return { accessToken: reply.data.access_token, expiresInSeconds: reply.data.expires_in }
    },
  }
}
