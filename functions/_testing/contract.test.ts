/**
 * What the shared request path guarantees whatever an operation does. Each test sends a
 * real request, with a throwaway operation standing in for one a ticket will build.
 */
import { describe, expect, it } from 'vitest'
import { SAMPLE_APPOINTMENT_IDS, SAMPLE_DOCTOR, sampleWorld } from '../../shared/sample/data.ts'
import { OperationError } from '../_lib/errors.ts'
import { createApiHandler } from '../_lib/handler.ts'
import { notImplemented, requireOwnAppointment } from '../_lib/operation.ts'
import type { Operation, Operations } from '../_lib/operation.ts'
import { createFakes, jwtFor } from './fakes.ts'

const stub = async () => notImplemented('test')

function requestToken(transcriptionToken: Operation<'transcription-token'>) {
  const logs: string[] = []
  const operations: Operations<'doctor'> = {
    'create-appointment': stub,
    'transcription-token': transcriptionToken,
    'save-transcript': stub,
    'create-draft': stub,
    'edit-prescription': stub,
    'approve-prescription': stub,
  }
  const handle = createApiHandler('doctor', operations, createFakes().ports, (line) => logs.push(line))
  const response = handle({
    method: 'POST',
    path: '/transcription-token',
    headers: { 'x-appwrite-user-jwt': jwtFor(SAMPLE_DOCTOR) },
    body: '{}',
  })
  return response.then((r) => ({ ...r, raw: JSON.stringify(r.body), logs: logs.join('\n') }))
}

describe('what a response may carry', () => {
  it('drops any field the contract does not list', async () => {
    const leaky = async () => ({ accessToken: 'short-lived', expiresInSeconds: 30, apiKey: 'LONG-LIVED-KEY' })

    const reply = await requestToken(leaky)

    expect(reply.body).toEqual({ ok: true, data: { accessToken: 'short-lived', expiresInSeconds: 30 } })
  })

  it('passes a listed provider failure on, marked retryable', async () => {
    const reply = await requestToken(async () => {
      throw new OperationError('provider_rate_limited', 'The AI service is busy. Try again.')
    })

    expect(reply.status).toBe(429)
    expect(reply.body).toMatchObject({ ok: false, error: { code: 'provider_rate_limited', retryable: true } })
  })

  it('turns a failure the contract does not list into "internal"', async () => {
    const reply = await requestToken(async () => {
      throw new OperationError('version_conflict', 'not listed for this operation')
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'internal' } })
  })

  it('keeps the details of an unexpected error out of the response and the log', async () => {
    const reply = await requestToken(async () => {
      throw new Error('SECRET-KEY and what the Patient said')
    })

    expect(reply.status).toBe(500)
    expect(reply.raw + reply.logs).not.toContain('SECRET-KEY')
    expect(reply.logs).toContain('/transcription-token failed')
  })

  it('does not send a response that breaks the contract', async () => {
    const reply = await requestToken(async () => ({ accessToken: '', expiresInSeconds: 30 }))

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'internal' } })
  })
})

describe('changing an Appointment', () => {
  const id = SAMPLE_APPOINTMENT_IDS.draftReady

  it('refuses a write made against content that has since changed', async () => {
    const { ports } = createFakes()
    await ports.tables.updateAppointment(id, 1, { contentVersion: 2 })

    const late = ports.tables.updateAppointment(id, 1, { approvedVersion: 1 })

    await expect(late).rejects.toMatchObject({ code: 'version_conflict' })
  })

  it("hides another Doctor's Appointment as not_found", async () => {
    const { ports } = createFakes()
    const caller = { userId: 'sample-other-doctor', email: 'other.doctor@example.com', emailVerified: false }

    const attempt = requireOwnAppointment({ caller, ports }, id)

    await expect(attempt).rejects.toMatchObject({ code: 'not_found' })
    expect(sampleWorld().appointments.map((a) => a.id)).toContain(id)
  })
})
