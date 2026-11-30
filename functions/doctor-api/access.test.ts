import { describe, expect, it } from 'vitest'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { OperationName } from '../../shared/contracts/operations.ts'
import {
  SAMPLE_DOCTOR,
  SAMPLE_PATIENT,
  SAMPLE_UNVERIFIED_PATIENT,
  SAMPLE_USER_WITHOUT_PROFILE,
  sampleWorld,
} from '../../shared/sample/data.ts'
import { createFakes, jwtFor } from '../_testing/fakes.ts'
import { createTestWorld } from '../_testing/harness.ts'

const everyOperation = Object.keys(OPERATIONS) as OperationName[]
const doctorOperations = everyOperation.filter((name) => OPERATIONS[name].access === 'doctor')
const patientOperations = everyOperation.filter((name) => OPERATIONS[name].access === 'patient')

describe('who may call a server function', () => {
  it.each(everyOperation)('refuses a logged-out caller: %s', async (operation) => {
    const reply = await createTestWorld().call(null, operation, {})

    expect(reply.status).toBe(401)
    expect(reply).toMatchObject({ ok: false, error: { code: 'unauthenticated', retryable: false } })
  })

  it('refuses a token Appwrite does not recognise', async () => {
    const reply = await createTestWorld().send('doctor-api', {
      path: '/transcription-token',
      headers: { 'x-appwrite-user-jwt': 'forged' },
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'unauthenticated' } })
  })

  it('does not take identity from a user ID header', async () => {
    const reply = await createTestWorld().send('doctor-api', {
      path: '/transcription-token',
      headers: { 'x-appwrite-user-id': SAMPLE_DOCTOR.userId },
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'unauthenticated' } })
  })

  it('takes identity from the token even when headers name someone else', async () => {
    const reply = await createTestWorld().send('doctor-api', {
      path: '/transcription-token',
      headers: {
        'x-appwrite-user-jwt': jwtFor(SAMPLE_USER_WITHOUT_PROFILE),
        'x-appwrite-user-id': SAMPLE_DOCTOR.userId,
      },
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })

  it.each(doctorOperations)('refuses a signed-in user with no Doctor profile: %s', async (operation) => {
    const reply = await createTestWorld().call(SAMPLE_USER_WITHOUT_PROFILE, operation, {})

    expect(reply).toMatchObject({ ok: false, status: 403, error: { code: 'forbidden' } })
  })

  it.each(doctorOperations)('refuses a Doctor with a profile but an unverified email: %s', async (operation) => {
    const seed = sampleWorld()
    const doctor = seed.users.find((user) => user.userId === SAMPLE_DOCTOR.userId)!
    doctor.emailVerified = false
    const reply = await createTestWorld(createFakes(seed)).call(doctor, operation, {})

    expect(reply).toMatchObject({
      ok: false, status: 403, error: { code: 'forbidden', message: 'Verify your email first' },
    })
  })

  it.each(patientOperations)('refuses a Patient whose email is not verified: %s', async (operation) => {
    const reply = await createTestWorld().call(SAMPLE_UNVERIFIED_PATIENT, operation, {})

    expect(reply).toMatchObject({ ok: false, status: 403, error: { code: 'forbidden' } })
  })
})

describe('what a request may carry', () => {
  it.each(everyOperation)('refuses a body that tries to say who the caller is: %s', async (operation) => {
    const caller = OPERATIONS[operation].access === 'doctor' ? SAMPLE_DOCTOR : SAMPLE_PATIENT

    const reply = await createTestWorld().call(caller, operation, { userId: SAMPLE_DOCTOR.userId })

    expect(reply).toMatchObject({ ok: false, status: 400, error: { code: 'invalid_request' } })
  })

  it('refuses a new Appointment unless both confirmations were given', async () => {
    const reply = await createTestWorld().call(SAMPLE_DOCTOR, 'create-appointment', {
      patientName: 'Asha Verma',
      patientEmail: 'asha.patient@example.com',
      spokenLanguage: 'english',
      emailConfirmed: true,
      recordingConsentConfirmed: false,
    })

    expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
  })

  it.each(['date', 'patient-name', 'patient-email', 'doctor-email', 'made-up-id'])(
    'refuses an edit with a Section ID that is neither standard nor custom: %s',
    async (id) => {
      const reply = await createTestWorld().call(SAMPLE_DOCTOR, 'edit-prescription', {
        appointmentId: 'sample-draft-ready',
        baseVersion: 1,
        content: {
          sections: [{ id, title: 'Patient email', body: 'someone.else@example.com' }],
          doctorSummary: '',
          patientSummary: '',
        },
      })

      expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
    },
  )

  it('refuses a body that is not JSON', async () => {
    const reply = await createTestWorld().send('doctor-api', {
      path: '/transcription-token',
      headers: { 'x-appwrite-user-jwt': jwtFor(SAMPLE_DOCTOR) },
      body: 'not json',
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
  })

  it('does not find a Patient operation on the Doctor function', async () => {
    const reply = await createTestWorld().send('doctor-api', {
      path: '/patient-list-prescriptions',
      headers: { 'x-appwrite-user-jwt': jwtFor(SAMPLE_DOCTOR) },
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'not_found' } })
  })
})
