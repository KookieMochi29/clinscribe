import { z } from 'zod'
import { LIMITS } from '../appwrite-ids.ts'
import { ERRORS } from '../contracts/errors.ts'
import type { ErrorCode } from '../contracts/errors.ts'
import { printedDoctorSchema, spokenLanguageSchema } from './doctor.ts'
import { prescriptionSectionListSchema } from './sections.ts'

export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export const emailSchema = z.string().max(320).transform(normalizeEmail).pipe(z.email())

/** The editable part of a Draft: the Prescription's Sections and the two summaries. */
export const draftContentSchema = z.strictObject({
  sections: prescriptionSectionListSchema,
  doctorSummary: z.string().max(5000),
  patientSummary: z.string().max(5000),
})
export type DraftContent = z.infer<typeof draftContentSchema>

export const utteranceSchema = z.strictObject({
  /** Deepgram's speaker number. It does not say who is the Doctor. */
  speaker: z.number().int().min(0),
  text: z.string().min(1).max(5000),
  startSeconds: z.number().min(0),
  endSeconds: z.number().min(0),
})
export const utteranceListSchema = z.array(utteranceSchema).min(1).max(5000)
export type Utterance = z.infer<typeof utteranceSchema>

export interface Transcript {
  appointmentId: string
  utterances: Utterance[]
}

/** Why the last drafting run failed. The message is safe to show: it never holds Appointment text. */
export const draftFailureSchema = z.object({
  code: z.enum(Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]]),
  message: z.string().min(1).max(300),
})
export type DraftFailure = z.infer<typeof draftFailureSchema>

/**
 * One Appointment, as stored. Only server functions write it.
 * There is deliberately no stored status or "approved" flag: both are derived (below),
 * so an edit can never leave a Prescription marked as approved.
 */
export const appointmentSchema = z.object({
  id: z.string().min(1),
  doctorId: z.string().min(1),
  doctorEmail: z.string().min(1),
  patientName: z.string().min(1),
  patientEmail: z.string().min(1),
  spokenLanguage: spokenLanguageSchema,
  /** Also the date printed on the Prescription. */
  createdAt: z.string().min(1),
  /** When the Doctor confirmed that the Patient agreed to recording. */
  consentConfirmedAt: z.string().min(1),
  transcriptSavedAt: z.string().nullable(),
  /**
   * When the latest drafting run started. Drafting runs in the background, so these two fields are
   * the only way the browser learns what happened. See functions/_lib/draft-run.ts.
   */
  draftRequestedAt: z.string().nullable(),
  draftFailure: draftFailureSchema.nullable(),
  /** Null until drafting succeeds. */
  content: draftContentSchema.nullable(),
  /** 0 with no content; 1 for the first Draft; goes up by one on every edit. */
  contentVersion: z.number().int().min(0),
  /** The content version that was last given Approval. Edits leave it unchanged. */
  approvedVersion: z.number().int().min(1).nullable(),
  approvedAt: z.string().nullable(),
  /** The stored PDF recorded with the last Approval. */
  pdfFileId: z.string().nullable(),
  /**
   * The Doctor's details as they were at the last Approval. Patients see these, not the current
   * profile, so a later profile change cannot alter an approved Prescription.
   */
  approvedDoctor: printedDoctorSchema.nullable(),
})
export type Appointment = z.infer<typeof appointmentSchema>

/** The fields that can change after an Appointment is created. */
export type AppointmentChanges = Partial<
  Pick<
    Appointment,
    | 'transcriptSavedAt'
    | 'draftRequestedAt'
    | 'draftFailure'
    | 'content'
    | 'contentVersion'
    | 'approvedVersion'
    | 'approvedAt'
    | 'pdfFileId'
    | 'approvedDoctor'
  >
>

/** True only when what the Patient would see is exactly what the Doctor approved. */
export function isReleased(a: Appointment): boolean {
  return (
    a.content !== null && a.pdfFileId !== null && a.approvedDoctor !== null && a.approvedVersion === a.contentVersion
  )
}

/** A run that has gone this long without a result has stopped, so the Doctor may start another. */
export const DRAFT_STALE_AFTER_MS = (LIMITS.draftingTimeoutSeconds + 30) * 1000

export type AppointmentStatus =
  | 'awaiting_recording'
  | 'transcript_saved'
  | 'drafting'
  | 'draft_failed'
  | 'draft_ready'
  | 'approved'
  | 'edited_after_approval'

export function appointmentStatus(a: Appointment, now: Date = new Date()): AppointmentStatus {
  if (isReleased(a)) return 'approved'
  if (a.approvedVersion !== null) return 'edited_after_approval'
  if (a.content !== null) return 'draft_ready'
  if (a.draftFailure !== null) return 'draft_failed'
  if (a.draftRequestedAt !== null) {
    return now.getTime() - Date.parse(a.draftRequestedAt) > DRAFT_STALE_AFTER_MS ? 'draft_failed' : 'drafting'
  }
  return a.transcriptSavedAt === null ? 'awaiting_recording' : 'transcript_saved'
}

/** Whether "save-transcript" accepts a Transcript now. Otherwise there is no point recording or uploading. */
export const canSaveTranscript = (a: Appointment, now?: Date) =>
  a.content === null && appointmentStatus(a, now) !== 'drafting'
