import { describe, expect, it } from 'vitest'
import { appointmentStatus, isReleased } from '../../../shared/domain/appointment.ts'
import type { DraftContent } from '../../../shared/domain/appointment.ts'
import {
  SAMPLE_APPOINTMENT_IDS,
  SAMPLE_CONTENT,
  SAMPLE_DOCTOR,
  SAMPLE_OTHER_DOCTOR,
  SAMPLE_PATIENT,
} from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const CORRECTED: DraftContent = {
  sections: [{ id: 'medicines', title: 'Medicines', body: 'Paracetamol 650 mg when there is fever.' }],
  doctorSummary: 'Corrected the dose.',
  patientSummary: 'Take the new dose only when you have fever.',
}

const read = (world: ReturnType<typeof createTestWorld>, id: string) => world.fakes.ports.tables.getAppointment(id)

describe('editing a Prescription', () => {
  it('replaces the content and raises the version by one', async () => {
    const world = createTestWorld()

    const reply = await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
      appointmentId: SAMPLE_APPOINTMENT_IDS.draftReady,
      baseVersion: 1,
      content: CORRECTED,
    })

    expect(reply).toMatchObject({ ok: true, data: { appointment: { content: CORRECTED, contentVersion: 2 } } })
    expect(await read(world, SAMPLE_APPOINTMENT_IDS.draftReady)).toMatchObject({
      content: CORRECTED,
      contentVersion: 2,
    })
  })

  it.each([SAMPLE_APPOINTMENT_IDS.awaitingRecording, SAMPLE_APPOINTMENT_IDS.transcriptSaved])(
    'refuses an Appointment with no Draft yet: %s',
    async (appointmentId) => {
      const world = createTestWorld()
      const before = await read(world, appointmentId)

      const reply = await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
        appointmentId,
        baseVersion: 1,
        content: CORRECTED,
      })

      expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'invalid_state' } })
      expect(await read(world, appointmentId)).toEqual(before)
    },
  )

  it.each([
    ['another Doctor', SAMPLE_OTHER_DOCTOR],
    ['a Patient of the Appointment', SAMPLE_PATIENT],
  ])('does not let %s edit it', async (_who, caller) => {
    const world = createTestWorld()
    const id = SAMPLE_APPOINTMENT_IDS.draftReady
    const before = await read(world, id)

    const reply = await world.call(caller, 'edit-prescription', {
      appointmentId: id,
      baseVersion: 1,
      content: CORRECTED,
    })

    expect(reply.ok).toBe(false)
    expect(reply.raw).not.toContain(SAMPLE_CONTENT.doctorSummary)
    expect(await read(world, id)).toEqual(before)
  })

  it('answers for another Doctor\'s Appointment exactly as for a missing one', async () => {
    const world = createTestWorld()
    const edit = (appointmentId: string) =>
      world.call(SAMPLE_OTHER_DOCTOR, 'edit-prescription', { appointmentId, baseVersion: 1, content: CORRECTED })

    const theirs = await edit(SAMPLE_APPOINTMENT_IDS.draftReady)
    const missing = await edit('no-such-appointment')

    expect(theirs).toMatchObject({ status: 404, error: { code: 'not_found' } })
    expect(theirs.raw).toBe(missing.raw)
  })

  it('keeps the newer content when the edit started from an old version', async () => {
    const world = createTestWorld()
    const id = SAMPLE_APPOINTMENT_IDS.draftReady
    await world.call(SAMPLE_DOCTOR, 'edit-prescription', { appointmentId: id, baseVersion: 1, content: CORRECTED })

    const reply = await world.call(SAMPLE_DOCTOR, 'edit-prescription', {
      appointmentId: id,
      baseVersion: 1,
      content: SAMPLE_CONTENT,
    })

    expect(reply).toMatchObject({ ok: false, status: 409, error: { code: 'version_conflict' } })
    expect(await read(world, id)).toMatchObject({ content: CORRECTED, contentVersion: 2 })
  })

  it('lets only one of two edits made at once from the same version succeed', async () => {
    const world = createTestWorld()
    const id = SAMPLE_APPOINTMENT_IDS.draftReady
    const edit = (content: DraftContent) =>
      world.call(SAMPLE_DOCTOR, 'edit-prescription', { appointmentId: id, baseVersion: 1, content })

    const replies = await Promise.all([edit(CORRECTED), edit(SAMPLE_CONTENT)])

    expect(replies.map((r) => (r.ok ? 'saved' : r.error.code)).sort()).toEqual(['saved', 'version_conflict'])
    expect(await read(world, id)).toMatchObject({ contentVersion: 2 })
  })

  it.each([
    ['the content did not change', SAMPLE_CONTENT],
    ['the content changed', CORRECTED],
  ])('removes the Approval when %s', async (_case, content) => {
    const world = createTestWorld()
    const id = SAMPLE_APPOINTMENT_IDS.approved

    const reply = await world.call(SAMPLE_DOCTOR, 'edit-prescription', { appointmentId: id, baseVersion: 1, content })

    expect(reply.ok).toBe(true)
    const appointment = (await read(world, id))!
    expect(isReleased(appointment)).toBe(false)
    expect(appointmentStatus(appointment)).toBe('edited_after_approval')
  })

  it.each([
    ['approvedVersion', { approvedVersion: 2 }],
    ['pdfFileId', { pdfFileId: 'sample-pdf-approved' }],
  ])('refuses an edit that tries to set %s', async (_field, extra) => {
    const world = createTestWorld()
    const id = SAMPLE_APPOINTMENT_IDS.approved

    for (const body of [
      { appointmentId: id, baseVersion: 1, content: CORRECTED, ...extra },
      { appointmentId: id, baseVersion: 1, content: { ...CORRECTED, ...extra } },
    ]) {
      const reply = await world.call(SAMPLE_DOCTOR, 'edit-prescription', body)

      expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
    }
    expect(await read(world, id)).toMatchObject({ contentVersion: 1, approvedVersion: 1 })
  })
})
