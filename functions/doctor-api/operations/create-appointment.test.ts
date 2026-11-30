import { describe, expect, it } from 'vitest'
import { appointmentStatus, normalizeEmail } from '../../../shared/domain/appointment.ts'
import { SAMPLE_DOCTOR, SAMPLE_OTHER_DOCTOR } from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const request = {
  patientName: '  Neha Singh ',
  patientEmail: '  Neha.Patient@Example.com ',
  spokenLanguage: 'english',
  emailConfirmed: true,
  recordingConsentConfirmed: true,
}

describe('create-appointment', () => {
  it('stores a new Appointment for the calling Doctor', async () => {
    const world = createTestWorld()
    world.fakes.setNow('2026-11-29T11:15:00.000Z')

    const reply = await world.call(SAMPLE_OTHER_DOCTOR, 'create-appointment', request)

    if (!reply.ok) throw new Error(reply.error.message)
    const { appointment } = reply.data
    expect(appointment).toMatchObject({
      doctorId: 'sample-other-doctor',
      doctorEmail: 'other.doctor@example.com',
      patientName: 'Neha Singh',
      patientEmail: 'neha.patient@example.com',
      spokenLanguage: 'english',
      createdAt: '2026-11-29T11:15:00.000Z',
      consentConfirmedAt: '2026-11-29T11:15:00.000Z',
      transcriptSavedAt: null,
      draftRequestedAt: null,
      draftFailure: null,
      content: null,
      contentVersion: 0,
      approvedVersion: null,
      approvedAt: null,
      pdfFileId: null,
      approvedDoctor: null,
    })
    expect(appointmentStatus(appointment)).toBe('awaiting_recording')
    expect(await world.fakes.ports.tables.getAppointment(appointment.id)).toEqual(appointment)
  })

  it('gives each Appointment its own ID', async () => {
    const world = createTestWorld()

    const first = await world.call(SAMPLE_DOCTOR, 'create-appointment', request)
    const second = await world.call(SAMPLE_DOCTOR, 'create-appointment', request)

    if (!first.ok || !second.ok) throw new Error('Both should succeed')
    expect(second.data.appointment.id).not.toBe(first.data.appointment.id)
  })

  it.each([
    ['the email is not confirmed', { emailConfirmed: false }],
    ['consent is not confirmed', { recordingConsentConfirmed: false }],
    ['the name is blank', { patientName: '   ' }],
    ['the email is not an address', { patientEmail: 'neha' }],
    ['the body names a Doctor', { doctorId: SAMPLE_DOCTOR.userId }],
    ['the body names a Doctor email', { doctorEmail: SAMPLE_DOCTOR.email }],
  ])('stores nothing when %s', async (_why, change) => {
    const world = createTestWorld()

    const body = { ...request, ...change }

    const reply = await world.call(SAMPLE_OTHER_DOCTOR, 'create-appointment', body)

    expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
    const stored = await world.fakes.ports.tables.listAppointmentsByPatientEmail(normalizeEmail(body.patientEmail))
    expect(stored).toEqual([])
  })
})
