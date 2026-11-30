import { describe, expect, it } from 'vitest'
import { appointmentStatus } from '../../../shared/domain/appointment.ts'
import { STANDARD_SECTIONS } from '../../../shared/domain/sections.ts'
import type { SectionDef } from '../../../shared/domain/sections.ts'
import {
  SAMPLE_APPOINTMENT_IDS,
  SAMPLE_DOCTOR,
  SAMPLE_OTHER_DOCTOR,
  SAMPLE_PATIENT,
  SAMPLE_PROFILE,
  SAMPLE_USER_WITHOUT_PROFILE,
  SAMPLE_UTTERANCES,
  sampleWorld,
} from '../../../shared/sample/data.ts'
import { OperationError } from '../../_lib/errors.ts'
import { createFakes } from '../../_testing/fakes.ts'
import { createTestWorld } from '../../_testing/harness.ts'

const ID = SAMPLE_APPOINTMENT_IDS.transcriptSaved
const NOW = new Date('2026-11-29T10:00:00.000Z')
/** Stands for Appointment text: it must never come back from a failed run. */
const PRIVATE = 'WHAT-THE-PATIENT-SAID'

const standard = (...ids: string[]): SectionDef[] =>
  STANDARD_SECTIONS.filter((s) => ids.includes(s.id)).map((s) => ({ ...s, kind: 'standard' }))

type Draft = {
  prescription: Record<string, unknown>
  doctorSummary: unknown
  patientSummary: unknown
  [extra: string]: unknown
}

/** What Sarvam would be asked for: every Section of the sample Doctor, most of them blank. */
function goodDraft(sections: SectionDef[] = SAMPLE_PROFILE.sections): Draft {
  return {
    prescription: Object.fromEntries(sections.map((s) => [s.id, s.id === 'symptoms' ? 'Fever for three days.' : ''])),
    doctorSummary: 'Three days of fever.',
    patientSummary: 'You have had a fever for three days.',
    speakerRoles: { doctor: '0', patient: '1' },
  }
}

const completion = (content: unknown, finishReason = 'stop') => ({
  choices: [{ finish_reason: finishReason, message: { content, reasoning_content: `${PRIVATE} reasoning` } }],
})

function setUp(reply: () => unknown = () => completion(JSON.stringify(goodDraft())), sections?: SectionDef[]) {
  const seed = sampleWorld()
  if (sections) seed.profiles[0]!.profile.sections = sections
  const world = createTestWorld(createFakes(seed))
  world.fakes.drafting.reply = reply
  const stored = async (id: string = ID) => (await world.fakes.ports.tables.getAppointment(id))!
  const request = (caller = SAMPLE_DOCTOR, appointmentId: string = ID) =>
    world.call(caller, 'create-draft', { appointmentId })
  const sent = () => {
    const body = world.fakes.drafting.calls[0] as { messages: { role: string; content: string }[] }
    const [system, user] = body.messages
    return { body, instructions: system!.content, input: JSON.parse(user!.content) }
  }
  return { ...world, stored, request, sent }
}

describe('create-draft', () => {
  it("saves a Draft in the Doctor's own Sections, in their order, at version 1", async () => {
    const draft = goodDraft()
    // The reply's key order must not matter.
    draft.prescription = Object.fromEntries(Object.entries(draft.prescription).reverse())
    const { request, stored } = setUp(() => completion(JSON.stringify(draft)))

    const reply = await request()

    const saved = await stored()
    expect(reply).toMatchObject({ ok: true, data: { appointment: saved } })
    expect(saved).toMatchObject({ contentVersion: 1, draftFailure: null, approvedVersion: null })
    expect(appointmentStatus(saved, NOW)).toBe('draft_ready')
    expect(saved.content).toEqual({
      sections: SAMPLE_PROFILE.sections.map(({ id, title }) => ({
        id,
        title,
        body: id === 'symptoms' ? 'Fever for three days.' : '',
      })),
      doctorSummary: 'Three days of fever.',
      patientSummary: 'You have had a fever for three days.',
    })
  })

  it('leaves missing information blank, including a field holding only spaces', async () => {
    const draft = goodDraft()
    draft.prescription.vitals = '  \n '
    const { request, stored } = setUp(() => completion(JSON.stringify(draft)))

    await request()

    expect((await stored()).content!.sections.find((s) => s.id === 'vitals')!.body).toBe('')
  })

  it.each([
    ['```json\n', '\n```'],
    ['```\n', '\n```'],
    ['\n  ```JSON ', ' ```  \n'],
  ])('reads a reply wrapped in a code fence %j', async (before, after) => {
    const { request } = setUp(() => completion(before + JSON.stringify(goodDraft()) + after))

    expect(await request()).toMatchObject({ ok: true })
  })

  it('does not need the speaker roles, which are not saved', async () => {
    const { speakerRoles: _unused, ...draft } = goodDraft()
    const { request } = setUp(() => completion(JSON.stringify(draft)))

    expect(await request()).toMatchObject({ ok: true })
  })

  it('accepts a Draft for a Doctor with no optional Sections', async () => {
    const { request, stored } = setUp(() => completion(JSON.stringify(goodDraft([]))), [])

    await request()

    expect((await stored()).content).toMatchObject({ sections: [], doctorSummary: 'Three days of fever.' })
  })
})

describe('what create-draft sends to Sarvam', () => {
  it('uses the tested settings and no strict output', async () => {
    const { request, sent, fakes } = setUp()

    await request()

    expect(fakes.drafting.calls).toHaveLength(1)
    const { body } = sent()
    expect(body).toMatchObject({
      model: 'sarvam-105b',
      reasoning_effort: 'low',
      temperature: 0.2,
      max_tokens: 16384,
    })
    expect(body).not.toHaveProperty('response_format')
  })

  it('sends the saved Transcript as numbered speakers, leaving the model to work out who is the Doctor', async () => {
    const { request, sent } = setUp()

    await request()

    expect(sent().input.transcript).toBe(SAMPLE_UTTERANCES.map((u) => `Speaker ${u.speaker}: ${u.text}`).join('\n\n'))
    expect(sent().instructions).toContain('numbered speaker turns')
    expect(sent().instructions).toContain('speakerRoles')
  })

  it("sends each of the Doctor's Sections with its title and describes the reply shape from them", async () => {
    const { request, sent } = setUp()

    await request()

    expect(sent().input.sections).toEqual(SAMPLE_PROFILE.sections.map(({ id, title }) => ({ id, title })))
    const schema = JSON.parse(sent().instructions.split('with no other text: ')[1]!)
    expect(schema.properties.prescription.required).toEqual(SAMPLE_PROFILE.sections.map((s) => s.id))
    expect(Object.keys(schema.properties)).toEqual(['prescription', 'doctorSummary', 'patientSummary', 'speakerRoles'])
  })

  it('asks for English only, with missing information left empty', async () => {
    const { request, sent } = setUp()

    await request()

    expect(sent().instructions).toContain('Write in English only')
    expect(sent().instructions).toContain('use an empty string when nothing was said')
  })

  it('names the medicines and history Sections only when the Doctor has them', async () => {
    const both = setUp(
      () => completion(JSON.stringify(goodDraft(standard('medicines', 'history')))),
      standard('medicines', 'history'),
    )
    await both.request()
    expect(both.sent().instructions).toContain(
      '(3) The medicines Section lists only medicines the Doctor prescribed or changed in this consultation. A medicine the Patient was already taking goes in history. Never say',
    )

    const neither = setUp(() => completion(JSON.stringify(goodDraft(standard('advice')))), standard('advice'))
    await neither.request()
    expect(neither.sent().instructions).not.toMatch(/medicines Section lists|goes in history/)
    expect(neither.sent().instructions).toContain('This Prescription has no medicines Section')
    expect(neither.sent().instructions).toContain('or if there is none, only in doctorSummary')
  })
})

describe('a drafting run that fails', () => {
  const draftWith = (change: (draft: Draft) => void) => () => {
    const draft = goodDraft()
    draft.doctorSummary = PRIVATE
    change(draft)
    return completion(JSON.stringify(draft))
  }
  const good = JSON.stringify({ ...goodDraft(), doctorSummary: PRIVATE })

  it.each<[string, () => unknown, RegExp]>([
    ['is cut off at the output limit', () => completion(good, 'length'), /cut off/],
    ['is cut off with no content', () => completion(null, 'length'), /cut off/],
    ['ends for another reason', () => completion(good, 'content_filter'), /did not finish/],
    ['has no choices', () => ({ choices: [] }), /no Draft/],
    ['is not a completion', () => PRIVATE, /no Draft/],
    ['has no content', () => completion(null), /no Draft/],
    ['is not JSON', () => completion(`${PRIVATE} is not JSON`), /could not be read/],
    ['has text around the JSON', () => completion(`${PRIVATE}: ${good}`), /could not be read/],
    ['is JSON but not an object', () => completion(JSON.stringify([PRIVATE])), /did not match/],
    ['lacks a Section', draftWith((d) => delete d.prescription.vitals), /did not match/],
    ['adds a Section', draftWith((d) => (d.prescription.history = PRIVATE)), /did not match/],
    ['adds another field', draftWith((d) => (d.notes = PRIVATE)), /did not match/],
    ['lacks a summary', draftWith((d) => delete (d as Partial<Draft>).patientSummary), /did not match/],
    ['has a Section that is not text', draftWith((d) => (d.prescription.vitals = null)), /did not match/],
    ['has a summary that is not text', draftWith((d) => (d.patientSummary = [PRIVATE])), /did not match/],
    ['has a Section over the size limit', draftWith((d) => (d.prescription.advice = 'a'.repeat(5001))), /size limit/],
    ['has a summary over the size limit', draftWith((d) => (d.patientSummary = 'a'.repeat(5001))), /size limit/],
    ['has Hindi script in a Section', draftWith((d) => (d.prescription.advice = 'Rest. आराम')), /not fully in English/],
    ['has Hindi script in the Doctor summary', draftWith((d) => (d.doctorSummary = 'बुखार')), /not fully in English/],
    [
      'has Hindi punctuation in the Patient summary',
      draftWith((d) => (d.patientSummary = `Rest। ${PRIVATE}`)),
      /not fully in English/,
    ],
    [
      'is completely blank',
      () =>
        completion(
          JSON.stringify({
            prescription: Object.fromEntries(SAMPLE_PROFILE.sections.map((s) => [s.id, ''])),
            doctorSummary: ' ',
            patientSummary: '',
          }),
        ),
      /blank/,
    ],
  ])('saves a clear retryable failure when the reply %s', async (_case, answer, message) => {
    const { request, stored, logs } = setUp(answer)

    const reply = await request()

    expect(reply).toMatchObject({
      ok: false,
      error: { code: 'provider_unusable_output', retryable: true, message: expect.stringMatching(message) },
    })
    const saved = await stored()
    expect(saved).toMatchObject({ content: null, contentVersion: 0 })
    expect(saved.draftFailure).toMatchObject({ code: 'provider_unusable_output', message: expect.stringMatching(message) })
    expect(appointmentStatus(saved, NOW)).toBe('draft_failed')
    expect(reply.raw + logs.join('\n') + JSON.stringify(saved)).not.toContain(PRIVATE)
  })

  it.each([
    ['provider_error', 'The drafting service failed (500)'],
    ['provider_rate_limited', 'The drafting service is busy. Wait a minute.'],
    ['provider_unusable_output', 'The drafting service sent an unusable reply'],
  ] as const)("saves Sarvam's %s failure as a retryable one", async (code, message) => {
    const { request, stored } = setUp(() => {
      throw new OperationError(code, message)
    })

    const reply = await request()

    expect(reply).toMatchObject({ ok: false, error: { code, retryable: true } })
    expect(await stored()).toMatchObject({ content: null, draftFailure: { code, message } })
  })

  it('can be retried, which clears the failure', async () => {
    const { request, stored, fakes } = setUp(() => completion(good, 'length'))
    await request()
    fakes.drafting.reply = () => completion(JSON.stringify(goodDraft()))

    expect(await request()).toMatchObject({ ok: true })
    expect(await stored()).toMatchObject({ contentVersion: 1, draftFailure: null })
  })

  it('records a missing Transcript without calling Sarvam', async () => {
    const { request, stored, fakes } = setUp()
    fakes.ports.tables.getTranscript = async () => null

    expect(await request()).toMatchObject({ ok: false, error: { code: 'invalid_state' } })
    expect(await stored()).toMatchObject({ content: null, draftFailure: { code: 'invalid_state' } })
    expect(fakes.drafting.calls).toHaveLength(0)
  })
})

describe('who may request a Draft, and when', () => {
  it.each([
    ['another Doctor', SAMPLE_OTHER_DOCTOR, 'not_found'],
    ['a Patient', SAMPLE_PATIENT, 'forbidden'],
    ['a user who has not finished setup', SAMPLE_USER_WITHOUT_PROFILE, 'forbidden'],
    ['a logged-out caller', null, 'unauthenticated'],
  ] as const)('refuses %s without touching the Appointment or calling Sarvam', async (_who, caller, code) => {
    const { call, stored, fakes } = setUp()
    const before = await stored()

    const reply = await call(caller, 'create-draft', { appointmentId: ID })

    expect(reply).toMatchObject({ ok: false, error: { code } })
    expect(await stored()).toEqual(before)
    expect(fakes.drafting.calls).toHaveLength(0)
  })

  it('answers the same for a missing Appointment as for another Doctor', async () => {
    const { request } = setUp()

    expect((await request(SAMPLE_DOCTOR, 'no-such-appointment')).raw).toBe((await request(SAMPLE_OTHER_DOCTOR)).raw)
  })

  it.each([
    SAMPLE_APPOINTMENT_IDS.awaitingRecording,
    SAMPLE_APPOINTMENT_IDS.draftReady,
    SAMPLE_APPOINTMENT_IDS.approved,
  ])('leaves an Appointment with no Transcript or with a Draft alone: %s', async (appointmentId) => {
    const { request, stored, fakes } = setUp()
    const before = await stored(appointmentId)

    expect(await request(SAMPLE_DOCTOR, appointmentId)).toMatchObject({ ok: false, error: { code: 'invalid_state' } })
    expect(await stored(appointmentId)).toEqual(before)
    expect(fakes.drafting.calls).toHaveLength(0)
  })

  it('rejects a request that tries to supply its own Sections or Transcript', async () => {
    const { send, fakes } = setUp()

    const reply = await send('doctor-api', {
      path: '/create-draft',
      headers: { 'x-appwrite-user-jwt': `fake-jwt:${SAMPLE_DOCTOR.userId}` },
      body: JSON.stringify({ appointmentId: ID, transcript: 'anything' }),
    })

    expect(reply.body).toMatchObject({ ok: false, error: { code: 'invalid_request' } })
    expect(fakes.drafting.calls).toHaveLength(0)
  })
})
