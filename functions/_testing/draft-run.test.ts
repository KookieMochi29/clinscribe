/** The record the browser relies on while "create-draft" runs in the background. */
import { describe, expect, it } from 'vitest'
import { DRAFT_STALE_AFTER_MS, appointmentStatus } from '../../shared/domain/appointment.ts'
import { SAMPLE_APPOINTMENT_IDS, SAMPLE_CONTENT } from '../../shared/sample/data.ts'
import { runDraft } from '../_lib/draft-run.ts'
import { OperationError } from '../_lib/errors.ts'
import { createFakes } from './fakes.ts'

const id = SAMPLE_APPOINTMENT_IDS.transcriptSaved
const START = new Date('2026-11-29T10:00:00.000Z')

async function setUp() {
  const fakes = createFakes()
  const read = async () => (await fakes.ports.tables.getAppointment(id))!
  return { fakes, ports: fakes.ports, read, appointment: await read() }
}

/** Starts a run whose content arrives only when the test says so. */
async function startSlowRun() {
  const world = await setUp()
  let finish!: (outcome: 'succeed' | 'fail') => void
  const outcome = new Promise<'succeed' | 'fail'>((resolve) => (finish = resolve))
  const run = runDraft(world.ports, world.appointment, async () => {
    if ((await outcome) === 'fail') throw new OperationError('provider_error', 'The drafting service failed')
    return SAMPLE_CONTENT
  })
  run.catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 0))
  return { ...world, run, finish }
}

describe('a drafting run', () => {
  it('shows as drafting while it runs, then saves the content at version 1', async () => {
    const { read, run, finish } = await startSlowRun()
    expect(appointmentStatus(await read(), START)).toBe('drafting')

    finish('succeed')
    await run

    expect(await read()).toMatchObject({ content: SAMPLE_CONTENT, contentVersion: 1, draftFailure: null })
    expect(appointmentStatus(await read(), START)).toBe('draft_ready')
  })

  it('saves a listed failure for the browser to show, and no content', async () => {
    const { ports, appointment, read } = await setUp()

    const run = runDraft(ports, appointment, async () => {
      throw new OperationError('provider_unusable_output', 'The drafting service sent no Draft')
    })

    await expect(run).rejects.toMatchObject({ code: 'provider_unusable_output' })
    expect(await read()).toMatchObject({
      content: null,
      contentVersion: 0,
      draftFailure: { code: 'provider_unusable_output', message: 'The drafting service sent no Draft' },
    })
    expect(appointmentStatus(await read(), START)).toBe('draft_failed')
  })

  it('keeps the text of an unexpected error out of the saved failure', async () => {
    const { ports, appointment, read } = await setUp()

    const run = runDraft(ports, appointment, async () => {
      throw new Error('what the Patient said')
    })

    await expect(run).rejects.toThrow()
    expect((await read()).draftFailure).toEqual({ code: 'internal', message: 'Something went wrong. Try again.' })
  })

  it('can be tried again after a failure, which clears the old failure', async () => {
    const { ports, appointment, read } = await setUp()
    await runDraft(ports, appointment, async () => {
      throw new OperationError('provider_error', 'The drafting service failed')
    }).catch(() => {})

    await runDraft(ports, await read(), async () => SAMPLE_CONTENT)

    expect(await read()).toMatchObject({ contentVersion: 1, draftFailure: null })
  })

  it('refuses to start while another run is in progress', async () => {
    const { ports, read, finish } = await startSlowRun()

    const second = runDraft(ports, await read(), async () => SAMPLE_CONTENT)

    await expect(second).rejects.toMatchObject({ code: 'invalid_state' })
    finish('succeed')
  })

  it('treats a run with no result for too long as failed, and lets a new one start', async () => {
    const { fakes, ports, read, run, finish } = await startSlowRun()
    const later = new Date(START.getTime() + DRAFT_STALE_AFTER_MS + 1)
    expect(appointmentStatus(await read(), later)).toBe('draft_failed')
    fakes.setNow(later.toISOString())

    await runDraft(ports, await read(), async () => SAMPLE_CONTENT)

    // The old run ending afterwards must not disturb the new result.
    finish('fail')
    await expect(run).rejects.toMatchObject({ code: 'provider_error' })
    expect(await read()).toMatchObject({ contentVersion: 1, draftFailure: null })
  })

  it.each(['succeed', 'fail'] as const)('does not let an old run %s over a newer run', async (outcome) => {
    const { fakes, ports, read, run, finish } = await startSlowRun()
    fakes.setNow(new Date(START.getTime() + DRAFT_STALE_AFTER_MS + 1).toISOString())
    let release!: () => void
    const newer = runDraft(ports, await read(), async () => {
      await new Promise<void>((resolve) => (release = resolve))
      return SAMPLE_CONTENT
    })
    await new Promise((resolve) => setTimeout(resolve, 0))

    finish(outcome)
    await run.catch(() => {})

    expect((await read()).draftFailure).toBeNull()
    release()
    await newer
  })

  it('allows only one run to start from the same Appointment snapshot', async () => {
    const { ports, appointment } = await setUp()
    let writes = 0
    const write = async () => { writes += 1; return SAMPLE_CONTENT }

    const results = await Promise.allSettled([
      runDraft(ports, appointment, write),
      runDraft(ports, appointment, write),
    ])

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(writes).toBe(1)
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({ reason: { code: 'version_conflict' } })
  })

  it('does not save a Draft of a Transcript that was replaced during the run', async () => {
    const { ports, read, run, finish } = await startSlowRun()
    await ports.tables.updateAppointment(id, 0, { transcriptSavedAt: '2026-11-29T10:00:30.000Z' })

    finish('succeed')

    await expect(run).rejects.toMatchObject({ code: 'version_conflict' })
    expect(await read()).toMatchObject({ content: null, draftFailure: { code: 'version_conflict' } })
  })

  it.each([SAMPLE_APPOINTMENT_IDS.awaitingRecording, SAMPLE_APPOINTMENT_IDS.draftReady])(
    'refuses an Appointment that has no Transcript or already has a Draft: %s',
    async (appointmentId) => {
      const { ports } = createFakes()
      const appointment = (await ports.tables.getAppointment(appointmentId))!

      const run = runDraft(ports, appointment, async () => SAMPLE_CONTENT)

      await expect(run).rejects.toMatchObject({ code: 'invalid_state' })
      expect(await ports.tables.getAppointment(appointmentId)).toEqual(appointment)
    },
  )
})
