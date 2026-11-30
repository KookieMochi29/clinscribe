/**
 * Turns Sarvam's reply into Draft content, or fails the run. Sarvam does not enforce the shape,
 * so everything is checked here. A reply holds Appointment text: no part of it may go into an
 * error message or a log, and a parser's own message can quote it.
 */
import { z } from 'zod'
import type { DraftContent } from '../../../shared/domain/appointment.ts'
import type { SectionDef } from '../../../shared/domain/sections.ts'
import { OperationError } from '../../_lib/errors.ts'

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({ content: z.string().nullish() }).nullish(),
      }),
    )
    .min(1),
})

/** The contract's limit for each text in a Draft. */
const text = z.string().max(5000)

const draftSchemaFor = (sections: SectionDef[]) =>
  z.strictObject({
    prescription: z.strictObject(Object.fromEntries(sections.map((s) => [s.id, text]))),
    doctorSummary: text,
    patientSummary: text,
    // Asked for, but not saved, so nothing about it can spoil a Draft.
    speakerRoles: z.unknown().optional(),
  })

const DEVANAGARI = /[ऀ-ॿ꣠-ꣿ]/

function unusable(message: string): never {
  throw new OperationError('provider_unusable_output', `${message} Try again.`)
}

export function readDraft(reply: unknown, sections: SectionDef[]): DraftContent {
  const completion = completionSchema.safeParse(reply)
  if (!completion.success) unusable('The drafting service sent no Draft.')
  const choice = completion.data.choices[0]!

  // A reply cut off at the output limit can still look complete, so this comes first.
  if (choice.finish_reason === 'length') unusable('The Draft was cut off before it was finished.')
  if (choice.finish_reason !== 'stop') unusable('The drafting service did not finish the Draft.')
  if (!choice.message?.content) unusable('The drafting service sent no Draft.')

  const draft = draftSchemaFor(sections).safeParse(parseJson(choice.message.content))
  if (!draft.success) unusable('The Draft did not match your Sections or the size limit.')
  const { prescription, doctorSummary, patientSummary } = draft.data

  // The order and titles are the Doctor's. Only the text comes from the reply.
  const content: DraftContent = {
    sections: sections.map(({ id, title }) => ({ id, title, body: prescription[id]!.trim() })),
    doctorSummary: doctorSummary.trim(),
    patientSummary: patientSummary.trim(),
  }

  const written = [...content.sections.map((s) => s.body), content.doctorSummary, content.patientSummary]
  if (written.some((value) => DEVANAGARI.test(value))) unusable('The Draft was not fully in English.')
  if (written.every((value) => value === '')) unusable('The Draft was blank.')
  return content
}

function parseJson(content: string): unknown {
  const unfenced = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    return JSON.parse(unfenced)
  } catch {
    unusable('The Draft could not be read.')
  }
}
