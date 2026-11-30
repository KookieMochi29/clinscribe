import { describe, expect, it } from 'vitest'
import { prescriptionPdfFileName } from '../../../shared/pdf.ts'
import {
  SAMPLE_APPOINTMENT_IDS,
  SAMPLE_CONTENT,
  SAMPLE_DOCTOR,
  SAMPLE_OTHER_PATIENT,
  SAMPLE_PATIENT,
  SAMPLE_UNVERIFIED_PATIENT,
  sampleWorld,
} from '../../../shared/sample/data.ts'
import type { SampleUser } from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const ids = SAMPLE_APPOINTMENT_IDS

const download = (appointmentId: string, caller: SampleUser | null = SAMPLE_PATIENT, world = createTestWorld()) =>
  world.call(caller, 'patient-get-prescription-pdf', { appointmentId })

const decode = (base64: string) => Buffer.from(base64, 'base64')
const storedBytes = (fileId: string) => Buffer.from(sampleWorld().prescriptionPdfs.find((f) => f.id === fileId)!.bytes)

describe('downloading an approved Prescription', () => {
  it('returns the PDF stored at Approval, as base64', async () => {
    const reply = await download(ids.approved)

    expect(reply).toMatchObject({
      ok: true,
      data: { mimeType: 'application/pdf', fileName: 'prescription-sample-approved-v1.pdf' },
    })
    expect(reply.ok && decode(reply.data.base64)).toEqual(storedBytes('sample-pdf-approved'))
  })

  it('says not_found if the stored file has gone', async () => {
    const world = createTestWorld()
    world.fakes.ports.files.readPrescriptionPdf = async () => null

    const reply = await download(ids.approved, SAMPLE_PATIENT, world)

    expect(reply).toMatchObject({ ok: false, status: 404, error: { code: 'not_found' } })
  })
})

describe('asking by identifier for a PDF that was not released to you', () => {
  /** Whether any stored PDF was opened matters as much as what was sent. */
  async function refusal(appointmentId: string, caller: SampleUser | null) {
    const world = createTestWorld()
    const opened: string[] = []
    const { files } = world.fakes.ports
    const read = files.readPrescriptionPdf
    files.readPrescriptionPdf = async (fileId) => {
      opened.push(fileId)
      return read(fileId)
    }
    const reply = await download(appointmentId, caller, world)
    expect(opened).toEqual([])
    expect(reply.raw).not.toContain('base64')
    return reply
  }

  it.each([
    ['a missing Appointment', 'no-such-appointment'],
    ['an unapproved Draft', ids.draftReady],
    ['a correction that is not approved again', ids.editedAfterApproval],
    ["another Patient's Prescription", ids.otherPatientApproved],
  ])('answers %s with not_found', async (_what, appointmentId) => {
    const reply = await refusal(appointmentId, SAMPLE_PATIENT)

    expect(reply).toMatchObject({ ok: false, status: 404, error: { code: 'not_found' } })
  })

  it('gives another email nothing', async () => {
    const reply = await refusal(ids.approved, SAMPLE_OTHER_PATIENT)

    expect(reply).toMatchObject({ ok: false, status: 404, error: { code: 'not_found' } })
  })

  it('gives a logged-out caller nothing', async () => {
    const reply = await refusal(ids.approved, null)

    expect(reply).toMatchObject({ ok: false, status: 401, error: { code: 'unauthenticated' } })
  })

  it("gives a caller with the Patient's email nothing until it is verified", async () => {
    const reply = await refusal(ids.approved, SAMPLE_UNVERIFIED_PATIENT)

    expect(reply).toMatchObject({ ok: false, status: 403, error: { code: 'forbidden' } })
  })

  it('does not accept a file ID in place of an Appointment', async () => {
    const reply = await createTestWorld().call(SAMPLE_PATIENT, 'patient-get-prescription-pdf', {
      appointmentId: ids.approved,
      pdfFileId: 'sample-pdf-other',
    })

    expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
  })
})

describe('the PDF after a correction', () => {
  it('is withheld until Approval, then is the new file and not the old one', async () => {
    const world = createTestWorld()
    await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
      appointmentId: ids.approved,
      baseVersion: 1,
      content: structuredClone(SAMPLE_CONTENT),
    })

    expect(await download(ids.approved, SAMPLE_PATIENT, world)).toMatchObject({
      ok: false,
      error: { code: 'not_found' },
    })

    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'corrected-pdf',
      name: prescriptionPdfFileName(ids.approved, 2),
    })
    await world.call(SAMPLE_DOCTOR, 'approve-prescription', {
      appointmentId: ids.approved,
      contentVersion: 2,
      pdfFileId: 'corrected-pdf',
    })
    const reply = await download(ids.approved, SAMPLE_PATIENT, world)

    expect(reply).toMatchObject({ ok: true, data: { fileName: 'prescription-sample-approved-v2.pdf' } })
    // The harness stores this text for a newly uploaded PDF.
    expect(reply.ok && decode(reply.data.base64).toString()).toBe('%PDF-1.4 fake')
  })
})
