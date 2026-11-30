import { afterEach, expect, it, vi } from 'vitest'
import { SAMPLE_DOCTOR, SAMPLE_PATIENT, SAMPLE_USER_WITHOUT_PROFILE } from '../../../shared/sample/data.ts'
import { createDeepgram } from '../../_lib/adapters/deepgram.ts'
import { OperationError } from '../../_lib/errors.ts'
import { createFakes } from '../../_testing/fakes.ts'
import { createTestWorld } from '../../_testing/harness.ts'

afterEach(() => vi.unstubAllGlobals())

/** The real Deepgram adapter holding a long-lived key, with only Deepgram's HTTP reply faked. */
function worldWithDeepgramReplying(body: unknown) {
  vi.stubGlobal('fetch', async () => Response.json(body))
  const fakes = createFakes()
  fakes.ports.deepgram = createDeepgram('LONG-LIVED-KEY')
  return createTestWorld(fakes)
}

it('gives a signed-in Doctor a short-lived token', async () => {
  const world = createTestWorld()
  world.fakes.deepgram.reply = () => ({ accessToken: 'token-for-this-upload', expiresInSeconds: 30 })

  const reply = await world.call(SAMPLE_DOCTOR, 'transcription-token', {})

  expect(reply).toMatchObject({ ok: true, status: 200 })
  expect(reply.ok && reply.data).toEqual({ accessToken: 'token-for-this-upload', expiresInSeconds: 30 })
})

it.each([
  ['a logged-out caller', null, 'unauthenticated'],
  ['a user with no Doctor profile', SAMPLE_USER_WITHOUT_PROFILE, 'forbidden'],
  ['a Patient', SAMPLE_PATIENT, 'forbidden'],
] as const)('asks Deepgram for nothing for %s', async (_who, caller, code) => {
  const world = createTestWorld()

  const reply = await world.call(caller, 'transcription-token', {})

  expect(reply).toMatchObject({ ok: false, error: { code } })
  expect(world.fakes.deepgram.tokenRequests).toBe(0)
})

it('never returns the long-lived key, even in an extra field of the provider reply', async () => {
  const world = worldWithDeepgramReplying({ access_token: 'short-lived', expires_in: 30, key: 'LONG-LIVED-KEY' })

  const reply = await world.call(SAMPLE_DOCTOR, 'transcription-token', {})

  expect(reply.ok && reply.data).toEqual({ accessToken: 'short-lived', expiresInSeconds: 30 })
  expect(reply.raw).not.toContain('LONG-LIVED-KEY')
})

it('fails if the provider sends the long-lived key back as the token', async () => {
  const world = worldWithDeepgramReplying({ access_token: 'LONG-LIVED-KEY', expires_in: 30 })

  const reply = await world.call(SAMPLE_DOCTOR, 'transcription-token', {})

  expect(reply).toMatchObject({ ok: false, error: { code: 'provider_unusable_output' } })
  expect(reply.raw).not.toContain('LONG-LIVED-KEY')
})

it.each(['provider_error', 'provider_rate_limited'] as const)('passes on %s as retryable', async (code) => {
  const world = createTestWorld()
  world.fakes.deepgram.reply = () => {
    throw new OperationError(code, 'The transcription service failed')
  }

  const reply = await world.call(SAMPLE_DOCTOR, 'transcription-token', {})

  expect(reply).toMatchObject({ ok: false, error: { code, retryable: true } })
})
