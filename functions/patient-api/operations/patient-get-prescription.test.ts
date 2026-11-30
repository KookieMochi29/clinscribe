import { describe, expect, it } from 'vitest'
import { prescriptionPdfFileName } from '../../../shared/pdf.ts'
import {
  SAMPLE_APPOINTMENT_IDS,
  SAMPLE_CONTENT,
  SAMPLE_DOCTOR,
  SAMPLE_OTHER_PATIENT,
  SAMPLE_PATIENT,
  SAMPLE_UNVERIFIED_PATIENT,
  SAMPLE_UTTERANCES,
} from '../../../shared/sample/data.ts'
import type { SampleUser } from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const ids = SAMPLE_APPOINTMENT_IDS

const get = (appointmentId: string, caller: SampleUser | null = SAMPLE_PATIENT, world = createTestWorld()) =>
  world.call(caller, 'patient-get-prescription', { appointmentId })

describe('an approved Prescription', () => {
  it('comes with the Doctor, every Section and the Patient summary', async () => {
    const reply = await get(ids.approved)

    expect(reply.ok && reply.data.prescription).toEqual({
      appointmentId: 'sample-approved',
      appointmentDate: '2026-11-25T09:30:00.000Z',
      doctorName: 'Dr. Meera Nair',
      doctorSpecialization: 'General Physician',
      doctorEmail: 'doctor@example.com',
      clinic: 'Sample Family Clinic, Pune',
      registrationNumber: 'SAMPLE-12345',
      patientName: 'Asha Verma',
      patientEmail: 'asha.patient@example.com',
      sections: SAMPLE_CONTENT.sections,
      patientSummary: SAMPLE_CONTENT.patientSummary,
    })
  })

  it('shows the Doctor as saved at Approval, not as the profile reads now', async () => {
    const world = createTestWorld()
    await world.fakes.ports.tables.updateAppointment(ids.approved, 1, {
      approvedDoctor: {
        name: 'Name at Approval',
        specialization: 'Specialization at Approval',
        clinic: 'Clinic at Approval',
        registrationNumber: 'REG-AT-APPROVAL',
      },
    })

    const reply = await get(ids.approved, SAMPLE_PATIENT, world)

    expect(reply).toMatchObject({
      data: {
        prescription: {
          doctorName: 'Name at Approval',
          doctorSpecialization: 'Specialization at Approval',
          clinic: 'Clinic at Approval',
          registrationNumber: 'REG-AT-APPROVAL',
        },
      },
    })
  })

  it('never carries the Doctor summary or the Transcript', async () => {
    const { raw, ok } = await get(ids.approved)

    expect(ok).toBe(true)
    expect(raw).not.toContain(SAMPLE_CONTENT.doctorSummary)
    expect(raw).not.toContain('doctorSummary')
    for (const { text } of SAMPLE_UTTERANCES) expect(raw).not.toContain(text)
  })
})

describe('asking by identifier for what was not released to you', () => {
  const missing = () => get('no-such-appointment')

  it.each([
    ['an Appointment with no Recording', ids.awaitingRecording],
    ['a Transcript with no Draft', ids.transcriptSaved],
    ['an unapproved Draft', ids.draftReady],
    ['a correction that is not approved again', ids.editedAfterApproval],
    ["another Patient's Prescription", ids.otherPatientApproved],
  ])('answers %s exactly like a missing one', async (_what, appointmentId) => {
    const reply = await get(appointmentId)

    expect(reply).toMatchObject({ ok: false, status: 404, error: { code: 'not_found' } })
    expect(reply.raw).toBe((await missing()).raw)
  })

  it('gives another email nothing', async () => {
    const reply = await get(ids.approved, SAMPLE_OTHER_PATIENT)

    expect(reply.raw).toBe((await missing()).raw)
  })

  it('gives the Doctor who wrote it nothing through the Patient function', async () => {
    const world = createTestWorld()
    const verifiedDoctor = { ...SAMPLE_DOCTOR, emailVerified: true }
    world.fakes.addUser(verifiedDoctor)

    const reply = await get(ids.approved, verifiedDoctor, world)

    expect(reply.raw).toBe((await missing()).raw)
  })

  it('gives a logged-out caller nothing', async () => {
    const reply = await get(ids.approved, null)

    expect(reply).toMatchObject({ ok: false, status: 401, error: { code: 'unauthenticated' } })
    expect(reply.raw).not.toContain('Asha')
  })

  it("gives a caller with the Patient's email nothing until it is verified", async () => {
    const reply = await get(ids.approved, SAMPLE_UNVERIFIED_PATIENT)

    expect(reply).toMatchObject({ ok: false, status: 403, error: { code: 'forbidden' } })
    expect(reply.raw).not.toContain('Asha')
  })
})

describe('a correction', () => {
  it('hides the Prescription until it is approved again, then shows the corrected text', async () => {
    const world = createTestWorld()
    const read = () => get(ids.approved, SAMPLE_PATIENT, world)
    const content = {
      ...structuredClone(SAMPLE_CONTENT),
      patientSummary: 'Corrected summary: return tomorrow.',
    }

    const edited = await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
      appointmentId: ids.approved,
      baseVersion: 1,
      content,
    })
    expect(edited.ok).toBe(true)

    const hidden = await read()
    expect(hidden).toMatchObject({ ok: false, error: { code: 'not_found' } })
    expect(hidden.raw).not.toContain('Corrected summary')
    const hiddenList = await world.call(SAMPLE_PATIENT, 'patient-list-prescriptions', {})
    expect(hiddenList).toMatchObject({ ok: true, data: { prescriptions: [] } })

    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'corrected-pdf',
      name: prescriptionPdfFileName(ids.approved, 2),
    })
    const approved = await world.call(SAMPLE_DOCTOR, 'approve-prescription', {
      appointmentId: ids.approved,
      contentVersion: 2,
      pdfFileId: 'corrected-pdf',
    })
    expect(approved.ok).toBe(true)

    expect(await read()).toMatchObject({
      ok: true,
      data: { prescription: { patientSummary: 'Corrected summary: return tomorrow.' } },
    })
  })
})
