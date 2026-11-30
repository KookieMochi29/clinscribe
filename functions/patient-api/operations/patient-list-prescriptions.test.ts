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
import { createTestWorld } from '../../_testing/harness.ts'

const ids = SAMPLE_APPOINTMENT_IDS

const ASHA_APPROVED = {
  appointmentId: 'sample-approved',
  appointmentDate: '2026-11-25T09:30:00.000Z',
  doctorName: 'Dr. Meera Nair',
  clinic: expect.any(String),
}

const list = (world = createTestWorld(), caller = SAMPLE_PATIENT) =>
  world.call(caller, 'patient-list-prescriptions', {})

describe("a Patient's list of Prescriptions", () => {
  it("has the Patient's approved Prescriptions and no Draft or unapproved correction", async () => {
    const reply = await list()

    expect(reply).toMatchObject({ ok: true, data: { prescriptions: [ASHA_APPROVED] } })
  })

  it('puts the newest Appointment first', async () => {
    const world = createTestWorld()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'new-pdf',
      name: prescriptionPdfFileName(ids.draftReady, 1),
    })
    await world.call(SAMPLE_DOCTOR, 'approve-prescription', {
      appointmentId: ids.draftReady,
      contentVersion: 1,
      pdfFileId: 'new-pdf',
    })

    const reply = await list(world)

    expect(reply.ok && reply.data.prescriptions.map((p) => p.appointmentId)).toEqual([ids.draftReady, ids.approved])
  })

  it('names the Doctor as saved at Approval, not as the profile reads now', async () => {
    const world = createTestWorld()
    const { approvedDoctor } = (await world.fakes.ports.tables.getAppointment(ids.approved))!
    await world.fakes.ports.tables.updateAppointment(ids.approved, 1, {
      approvedDoctor: { ...approvedDoctor!, name: 'Dr. Meera Nair-As-Approved' },
    })

    const reply = await list(world)

    expect(reply).toMatchObject({ data: { prescriptions: [{ doctorName: 'Dr. Meera Nair-As-Approved' }] } })
  })

  it('carries no Prescription text, summary or Transcript', async () => {
    const { raw } = await list()

    for (const secret of [SAMPLE_CONTENT.doctorSummary, SAMPLE_CONTENT.patientSummary, SAMPLE_UTTERANCES[1]!.text]) {
      expect(raw).not.toContain(secret)
    }
  })
})

describe('who gets a list', () => {
  it("never includes another email's Prescriptions", async () => {
    const reply = await list(createTestWorld(), SAMPLE_OTHER_PATIENT)

    expect(reply.ok && reply.data.prescriptions.map((p) => p.appointmentId)).toEqual([ids.otherPatientApproved])
  })

  it('checks the email itself, in case the database matches it loosely', async () => {
    const world = createTestWorld()
    const { tables } = world.fakes.ports
    const everyRow = [
      ...(await tables.listAppointmentsByPatientEmail(SAMPLE_PATIENT.email)),
      ...(await tables.listAppointmentsByPatientEmail(SAMPLE_OTHER_PATIENT.email)),
    ]
    tables.listAppointmentsByPatientEmail = async () => everyRow

    const reply = await list(world)

    expect(reply.ok && reply.data.prescriptions).toEqual([ASHA_APPROVED])
  })

  it('gives a logged-out caller nothing', async () => {
    const reply = await createTestWorld().call(null, 'patient-list-prescriptions', {})

    expect(reply).toMatchObject({ ok: false, status: 401, error: { code: 'unauthenticated' } })
    expect(reply.raw).not.toContain(ids.approved)
  })

  it("gives a caller with the Patient's email nothing until it is verified", async () => {
    const reply = await list(createTestWorld(), SAMPLE_UNVERIFIED_PATIENT)

    expect(reply).toMatchObject({ ok: false, status: 403, error: { code: 'forbidden' } })
    expect(reply.raw).not.toContain(ids.approved)
  })

  it('does not take the email from the request', async () => {
    const reply = await createTestWorld().call(SAMPLE_OTHER_PATIENT, 'patient-list-prescriptions', {
      email: SAMPLE_PATIENT.email,
    })

    expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
    expect(reply.raw).not.toContain(ids.approved)
  })
})
