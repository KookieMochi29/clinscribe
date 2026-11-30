import { describe, expect, it } from 'vitest'
import type { RequestOf } from '../../../shared/contracts/operations.ts'
import { LIMITS } from '../../../shared/appwrite-ids.ts'
import { isReleased } from '../../../shared/domain/appointment.ts'
import { prescriptionPdfFileName } from '../../../shared/pdf.ts'
import { doctorReadOnly, ownerOnly } from '../../../shared/permissions.ts'
import {
  SAMPLE_APPOINTMENT_IDS,
  SAMPLE_DOCTOR,
  SAMPLE_OTHER_DOCTOR,
  SAMPLE_PATIENT,
} from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const draftId = SAMPLE_APPOINTMENT_IDS.draftReady

/** A world in which the browser has stored a PDF for the Draft at version 1. */
function setUp() {
  const world = createTestWorld()
  world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, { id: 'new-pdf', name: prescriptionPdfFileName(draftId, 1) })
  const read = async (id: string = draftId) => (await world.fakes.ports.tables.getAppointment(id))!
  const permissionsOf = async (fileId: string) =>
    (await world.fakes.ports.files.getPrescriptionPdf(fileId))?.permissions
  const approve = (body: Partial<RequestOf<'approve-prescription'>> = {}) =>
    world.call(SAMPLE_DOCTOR, 'approve-prescription', {
      appointmentId: draftId,
      contentVersion: 1,
      pdfFileId: 'new-pdf',
      ...body,
    })
  return { ...world, read, permissionsOf, approve }
}

describe('giving Approval', () => {
  it('records the version, the PDF, the time and the Doctor as printed, and releases it', async () => {
    const { approve, read } = setUp()

    const reply = await approve()

    expect(reply.ok).toBe(true)
    const appointment = await read()
    expect(reply).toMatchObject({ data: { appointment } })
    expect(appointment).toMatchObject({
      approvedVersion: 1,
      approvedAt: '2026-11-29T10:00:00.000Z',
      pdfFileId: 'new-pdf',
    })
    expect(appointment.approvedDoctor).toEqual({
      name: 'Dr. Meera Nair',
      specialization: 'General Physician',
      clinic: 'Sample Family Clinic, Pune',
      registrationNumber: 'SAMPLE-12345',
    })
    expect(isReleased(appointment)).toBe(true)
  })

  it('keeps the uploaded PDF readable by its Doctor only, with no client write or delete rights', async () => {
    const { approve, permissionsOf } = setUp()

    await approve()

    expect(await permissionsOf('new-pdf')).toEqual(doctorReadOnly(SAMPLE_DOCTOR.userId))
  })
})

describe('the stored PDF', () => {
  async function expectRefused(world: ReturnType<typeof setUp>, pdfFileId: string) {
    const before = await world.read()
    const permissionsBefore = await world.permissionsOf(pdfFileId)

    const reply = await world.approve({ pdfFileId })

    expect(reply).toMatchObject({ ok: false, status: 400, error: { code: 'pdf_invalid' } })
    expect(await world.read()).toEqual(before)
    expect(await world.permissionsOf(pdfFileId)).toEqual(permissionsBefore)
  }

  it('must exist', async () => {
    await expectRefused(setUp(), 'no-such-pdf')
  })

  it.each([
    ['a Letterhead renamed as a PDF', { mimeType: 'image/png' }],
    ['an empty file', { sizeBytes: 0 }],
    ['a PDF over the size limit', { sizeBytes: LIMITS.prescriptionPdfMaxBytes + 1 }],
  ])('must not be %s', async (_what, metadata) => {
    const world = setUp()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'wrong-pdf', name: prescriptionPdfFileName(draftId, 1), ...metadata,
    })

    await expectRefused(world, 'wrong-pdf')
  })

  it.each([
    ['another content version', prescriptionPdfFileName(draftId, 2)],
    ['another Appointment', prescriptionPdfFileName(SAMPLE_APPOINTMENT_IDS.approved, 1)],
    ['no Appointment', 'scan.pdf'],
  ])('must not be named for %s', async (_case, name) => {
    const world = setUp()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, { id: 'wrong-pdf', name })

    await expectRefused(world, 'wrong-pdf')
  })

  // The shared bucket cannot lock a mutable file atomically with checking its owner.
  it.each([
    ['belongs to another Doctor', doctorReadOnly(SAMPLE_OTHER_DOCTOR.userId)],
    ['anyone can read', ['read("any")']],
    ['a second user can read', [...doctorReadOnly(SAMPLE_DOCTOR.userId), `read("user:${SAMPLE_PATIENT.userId}")`]],
    ['has no permissions', []],
    ['the Doctor has full file rights', ownerOnly(SAMPLE_DOCTOR.userId)],
    ['the Doctor can still update', [...doctorReadOnly(SAMPLE_DOCTOR.userId), `update("user:${SAMPLE_DOCTOR.userId}")`]],
    ['the Doctor can still delete', [...doctorReadOnly(SAMPLE_DOCTOR.userId), `delete("user:${SAMPLE_DOCTOR.userId}")`]],
  ])('must not be a file that %s', async (_case, permissions) => {
    const world = setUp()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'wrong-pdf',
      name: prescriptionPdfFileName(draftId, 1),
      permissions,
    })

    await expectRefused(world, 'wrong-pdf')
  })
})


describe('when Approval is allowed', () => {
  it.each([2, 7])('refuses version %s while the content is at version 1, leaving PDF permissions unchanged', async (version) => {
    const world = setUp()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'wrong-version-pdf',
      name: prescriptionPdfFileName(draftId, version),
    })
    const before = await world.read()

    const reply = await world.approve({ contentVersion: version, pdfFileId: 'wrong-version-pdf' })

    expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'version_conflict' } })
    expect(await world.read()).toEqual(before)
    expect(await world.permissionsOf('wrong-version-pdf')).toEqual(doctorReadOnly(SAMPLE_DOCTOR.userId))
  })

  it.each([SAMPLE_APPOINTMENT_IDS.awaitingRecording, SAMPLE_APPOINTMENT_IDS.transcriptSaved])(
    'refuses an Appointment with no Draft yet: %s',
    async (appointmentId) => {
      const world = setUp()
      world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
        id: 'early-pdf',
        name: prescriptionPdfFileName(appointmentId, 1),
      })
      const before = await world.read(appointmentId)

      const reply = await world.approve({ appointmentId, pdfFileId: 'early-pdf' })

      expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'invalid_state' } })
      expect(await world.read(appointmentId)).toEqual(before)
    },
  )

  it('keeps the first PDF when the same released version is approved again', async () => {
    const world = setUp()
    await world.approve()
    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, { id: 'second-pdf', name: prescriptionPdfFileName(draftId, 1) })
    const released = await world.read()

    const reply = await world.approve({ pdfFileId: 'second-pdf' })

    expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'invalid_state' } })
    expect(await world.read()).toEqual(released)
  })
})

describe('only the Appointment\'s own Doctor', () => {
  it.each([
    ['another Doctor', SAMPLE_OTHER_DOCTOR],
    ['a Patient of the Appointment', SAMPLE_PATIENT],
  ])('can approve, so %s cannot, even with a PDF of their own', async (_who, caller) => {
    const world = setUp()
    world.fakes.uploadPrescriptionPdf(caller.userId, { id: 'their-pdf', name: prescriptionPdfFileName(draftId, 1) })
    const before = await world.read()

    const reply = await world.call(caller, 'approve-prescription', {
      appointmentId: draftId,
      contentVersion: 1,
      pdfFileId: 'their-pdf',
    })

    expect(reply.ok).toBe(false)
    expect(await world.read()).toEqual(before)
    expect(await world.permissionsOf('their-pdf')).toEqual(doctorReadOnly(caller.userId))
  })

  it('learns nothing about another Doctor\'s Appointment that a missing one would not show', async () => {
    const { call } = setUp()
    const approve = (appointmentId: string) =>
      call(SAMPLE_OTHER_DOCTOR, 'approve-prescription', { appointmentId, contentVersion: 1, pdfFileId: 'new-pdf' })

    const theirs = await approve(draftId)
    const missing = await approve('no-such-appointment')

    expect(theirs).toMatchObject({ status: 404, error: { code: 'not_found' } })
    expect(theirs.raw).toBe(missing.raw)
  })
})

describe('correcting an approved Prescription', () => {
  const id = SAMPLE_APPOINTMENT_IDS.editedAfterApproval

  it('cannot be released with the earlier Approval\'s version and PDF', async () => {
    const { approve, read } = setUp()

    const reply = await approve({ appointmentId: id, contentVersion: 1, pdfFileId: 'sample-pdf-edited' })

    expect(reply).toMatchObject({ ok: false, error: { code: 'version_conflict' } })
    expect(isReleased(await read(id))).toBe(false)
  })

  it('cannot be released by naming the new version with the old PDF', async () => {
    const { approve, read } = setUp()

    const reply = await approve({ appointmentId: id, contentVersion: 2, pdfFileId: 'sample-pdf-edited' })

    expect(reply).toMatchObject({ ok: false, error: { code: 'pdf_invalid' } })
    expect(isReleased(await read(id))).toBe(false)
  })

  it('stays unreleased after the edit until the new version is approved with its own PDF', async () => {
    const world = setUp()
    const approved = SAMPLE_APPOINTMENT_IDS.approved
    const { content } = await world.read(approved)

    await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
      appointmentId: approved,
      baseVersion: 1,
      content: { ...content!, patientSummary: 'Corrected summary.' },
    })
    expect(isReleased(await world.read(approved))).toBe(false)

    world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
      id: 'corrected-pdf',
      name: prescriptionPdfFileName(approved, 2),
    })
    const reply = await world.approve({ appointmentId: approved, contentVersion: 2, pdfFileId: 'corrected-pdf' })

    expect(reply.ok).toBe(true)
    const appointment = await world.read(approved)
    expect(isReleased(appointment)).toBe(true)
    expect(appointment).toMatchObject({
      approvedVersion: 2,
      pdfFileId: 'corrected-pdf',
      content: { patientSummary: 'Corrected summary.' },
    })
  })
})

describe('when something goes wrong during Approval', () => {
  /** Runs `meanwhile` once, while Approval is reading the stored PDF metadata. */
  function beforeNextPdfRead(world: ReturnType<typeof setUp>, meanwhile: () => unknown) {
    const { files } = world.fakes.ports
    const read = files.getPrescriptionPdf
    files.getPrescriptionPdf = async (fileId) => {
      files.getPrescriptionPdf = read
      await meanwhile()
      return read(fileId)
    }
  }

  it.each([
    [draftId, 1],
    [SAMPLE_APPOINTMENT_IDS.editedAfterApproval, 2],
  ])('keeps the first saved Approval when requests overlap for %s', async (appointmentId, contentVersion) => {
    const world = setUp()
    for (const id of ['new-pdf', 'second-pdf']) {
      world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, {
        id,
        name: prescriptionPdfFileName(appointmentId, contentVersion),
      })
    }
    const profile = await world.fakes.ports.tables.getDoctorProfile(SAMPLE_DOCTOR.userId)
    let released: Awaited<ReturnType<typeof world.read>> | undefined
    beforeNextPdfRead(world, async () => {
      world.fakes.ports.tables.getDoctorProfile = async () => ({ ...profile!, clinic: 'Updated sample clinic' })
      expect(await world.approve({ appointmentId, contentVersion, pdfFileId: 'second-pdf' })).toMatchObject({ ok: true })
      released = await world.read(appointmentId)
      expect(released).toMatchObject({
        approvedVersion: contentVersion,
        pdfFileId: 'second-pdf',
        approvedDoctor: { clinic: 'Updated sample clinic' },
      })
      world.fakes.setNow('2026-11-29T10:01:00.000Z')
    })

    const reply = await world.approve({ appointmentId, contentVersion })

    expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'version_conflict' } })
    expect(await world.read(appointmentId)).toEqual(released)
  })

  it('gives no Approval when the PDF metadata cannot be read', async () => {
    const world = setUp()
    const before = await world.read()
    beforeNextPdfRead(world, () => {
      throw new Error('Storage is down')
    })

    const reply = await world.approve()

    expect(reply).toMatchObject({ ok: false, error: { code: 'internal', retryable: true } })
    expect(await world.read()).toEqual(before)
  })

  it('does not release content that was edited while it was being approved', async () => {
    const world = setUp()
    beforeNextPdfRead(world, async () => {
      const edit = await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
        appointmentId: draftId,
        baseVersion: 1,
        content: { sections: [], doctorSummary: '', patientSummary: 'Changed during Approval.' },
      })
      expect(edit.ok).toBe(true)
    })

    const reply = await world.approve()

    expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'version_conflict' } })
    const appointment = await world.read()
    expect(isReleased(appointment)).toBe(false)
    expect(appointment).toMatchObject({ contentVersion: 2, approvedVersion: null, pdfFileId: null })
  })

  it('gives no Approval if storage returns a different file name', async () => {
    const world = setUp()
    const before = await world.read()
    beforeNextPdfRead(world, () => {
      world.fakes.uploadPrescriptionPdf(SAMPLE_DOCTOR.userId, { id: 'new-pdf', name: 'something-else.pdf' })
    })

    const reply = await world.approve()

    expect(reply).toMatchObject({ ok: false, error: { code: 'pdf_invalid' } })
    expect(await world.read()).toEqual(before)
  })

  it('can be retried with the same immutable PDF after the Approval was not saved', async () => {
    const world = setUp()
    const { tables } = world.fakes.ports
    const save = tables.updateAppointment
    tables.updateAppointment = async () => {
      tables.updateAppointment = save
      throw new Error('Database is down')
    }
    expect(await world.approve()).toMatchObject({ ok: false, error: { code: 'internal' } })
    expect(await world.permissionsOf('new-pdf')).toEqual(doctorReadOnly(SAMPLE_DOCTOR.userId))

    const reply = await world.approve()

    expect(reply.ok).toBe(true)
    expect(isReleased(await world.read())).toBe(true)
  })
})
