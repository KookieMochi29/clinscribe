import { expect, it } from 'vitest'
import { SAMPLE_APPOINTMENT_IDS as IDS, SAMPLE_CONTENT, SAMPLE_DOCTOR, SAMPLE_OTHER_DOCTOR } from '../../../shared/sample/data.ts'
import { runDraft } from '../../_lib/draft-run.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const utterances = [
  { speaker: 0, text: 'क्या problem है?', startSeconds: 0, endSeconds: 1 },
  { speaker: 1, text: 'Fever है.', startSeconds: 1.5, endSeconds: 2.5 },
]
type World = ReturnType<typeof createTestWorld>
const stored = (world: World, id: string) => world.fakes.ports.tables.getTranscript(id)

it("saves the Transcript against the Doctor's own Appointment", async () => {
  const world = createTestWorld()
  const appointmentId = IDS.awaitingRecording

  const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

  expect(reply.ok && reply.data.appointment.transcriptSavedAt).toBe('2026-11-29T10:00:00.000Z')
  expect(await stored(world, appointmentId)).toEqual({ appointmentId, utterances })
})

it('replaces the Transcript when saved again before a Draft exists', async () => {
  const world = createTestWorld()
  const appointmentId = IDS.transcriptSaved

  const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

  expect(reply.ok).toBe(true)
  expect((await stored(world, appointmentId))?.utterances).toEqual(utterances)
})

it.each(['started', 'finished'])('keeps the original Transcript when drafting has %s during a save', async (phase) => {
  const world = createTestWorld()
  const appointmentId = IDS.transcriptSaved
  const { tables } = world.fakes.ports
  const before = await stored(world, appointmentId)
  const read = tables.getAppointment
  let finish!: () => void
  let run: Promise<unknown> | undefined
  let raced = false
  tables.getAppointment = async (id) => {
    const appointment = await read(id)
    if (!raced) {
      raced = true
      let started!: () => void
      const writing = new Promise<void>((resolve) => { started = resolve })
      const outcome = new Promise<void>((resolve) => { finish = resolve })
      run = runDraft(world.fakes.ports, appointment!, async () => {
        started()
        if (phase === 'started') await outcome
        return SAMPLE_CONTENT
      })
      await (phase === 'started' ? writing : run)
    }
    return appointment
  }

  const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

  expect(reply).toMatchObject({ ok: false, error: { code: 'version_conflict' } })
  expect(await stored(world, appointmentId)).toEqual(before)
  finish()
  await run
  expect(await read(appointmentId)).toMatchObject({ content: SAMPLE_CONTENT, contentVersion: 1 })
})

it('distinguishes consecutive saves made within the same millisecond', async () => {
  const world = createTestWorld()
  const appointmentId = IDS.transcriptSaved
  const save = () => world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })
  await save()
  const first = await world.fakes.ports.tables.getAppointment(appointmentId)

  expect(await save()).toMatchObject({ ok: true })

  const second = await world.fakes.ports.tables.getAppointment(appointmentId)
  expect(Date.parse(second!.transcriptSavedAt!)).toBeGreaterThan(Date.parse(first!.transcriptSavedAt!))
})

it.each([
  ["another Doctor's Appointment", SAMPLE_OTHER_DOCTOR, IDS.transcriptSaved],
  ["another Doctor's drafted Appointment", SAMPLE_OTHER_DOCTOR, IDS.draftReady],
  ['a missing Appointment', SAMPLE_DOCTOR, 'no-such-appointment'],
])('treats %s as not_found and writes nothing', async (_what, caller, appointmentId) => {
  const world = createTestWorld()
  const before = await stored(world, appointmentId)

  const reply = await world.call(caller, 'save-transcript', { appointmentId, utterances })

  expect(reply).toMatchObject({ ok: false, error: { code: 'not_found' } })
  expect(await stored(world, appointmentId)).toEqual(before)
})

it.each([IDS.draftReady, IDS.approved, IDS.editedAfterApproval])(
  'refuses once a Draft exists: %s',
  async (appointmentId) => {
    const world = createTestWorld()
    const before = await stored(world, appointmentId)

    const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

    expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_state' } })
    expect(await stored(world, appointmentId)).toEqual(before)
  },
)

it('refuses while a drafting run is in progress', async () => {
  const world = createTestWorld()
  const appointmentId = IDS.transcriptSaved
  await world.fakes.ports.tables.updateAppointment(appointmentId, 0, {
    draftRequestedAt: '2026-11-29T09:59:30.000Z',
  })
  const before = await stored(world, appointmentId)

  const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

  expect(reply).toMatchObject({ ok: false, error: { code: 'invalid_state' } })
  expect(await stored(world, appointmentId)).toEqual(before)
})

it.each([
  ['a failed run', { code: 'provider_error', message: 'The AI service failed' } as const],
  ['a run that stopped without a result', null],
])('clears the record of %s', async (_what, draftFailure) => {
  const world = createTestWorld()
  const appointmentId = IDS.transcriptSaved
  await world.fakes.ports.tables.updateAppointment(appointmentId, 0, {
    draftRequestedAt: '2026-11-29T09:00:00.000Z',
    draftFailure,
  })

  const reply = await world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances })

  expect(reply.ok && reply.data.appointment).toMatchObject({ draftRequestedAt: null, draftFailure: null })
})
