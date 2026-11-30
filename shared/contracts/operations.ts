/**
 * The contract of every server function.
 *
 * A call is: POST to the Appwrite Function named by `api`, with path "/<operation name>"
 * and a JSON body matching `request`. The response body is an ApiResult of `response`.
 *
 * Who is calling always comes from Appwrite (the caller's JWT), never from the body.
 * Request schemas are strict, so a body carrying extra fields such as a user ID is rejected.
 * Response schemas drop unknown fields, so a field not listed here is never sent.
 *
 * Every operation can also fail with: unauthenticated, forbidden, invalid_request, internal
 * (and not_implemented while it is still a stub). `failures` lists what else each one can return,
 * and the handler turns any other failure into "internal".
 */
import { z } from 'zod'
import { appointmentSchema, draftContentSchema, emailSchema, utteranceListSchema } from '../domain/appointment.ts'
import { spokenLanguageSchema } from '../domain/doctor.ts'
import { prescriptionSectionListSchema } from '../domain/sections.ts'
import { FUNCTIONS } from '../appwrite-ids.ts'
import type { ErrorCode } from './errors.ts'

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/)
const byAppointment = z.strictObject({ appointmentId: id })
const appointmentResult = z.object({ appointment: appointmentSchema })

export const patientPrescriptionListItemSchema = z.object({
  appointmentId: z.string(),
  appointmentDate: z.string(),
  doctorName: z.string(),
  /** As saved at Approval. Optional, so the site still works with an older patient-api deployment. */
  clinic: z.string().optional(),
})

/**
 * Everything a Patient may see. It has no Transcript, Doctor summary or Draft fields.
 * The Doctor fields come from the Appointment's approvedDoctor, never from the current profile.
 */
export const patientPrescriptionSchema = patientPrescriptionListItemSchema.extend({
  doctorSpecialization: z.string(),
  doctorEmail: z.string(),
  clinic: z.string(),
  registrationNumber: z.string(),
  patientName: z.string(),
  patientEmail: z.string(),
  sections: prescriptionSectionListSchema,
  patientSummary: z.string(),
})
export type PatientPrescription = z.infer<typeof patientPrescriptionSchema>
export type PatientPrescriptionListItem = z.infer<typeof patientPrescriptionListItemSchema>

/**
 * "doctor" operations need a saved Doctor profile.
 * "patient" operations need a verified email.
 */
export type Access = 'doctor' | 'patient'

export const OPERATIONS = {
  /** Ticket 06. Both confirmations must be true. The Doctor and Doctor email come from the caller. */
  'create-appointment': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    request: z.strictObject({
      patientName: z.string().trim().min(1).max(120),
      patientEmail: emailSchema,
      spokenLanguage: spokenLanguageSchema,
      emailConfirmed: z.literal(true),
      recordingConsentConfirmed: z.literal(true),
    }),
    response: appointmentResult,
    failures: [],
  },
  /** Ticket 07. A short-lived Deepgram token; never the long-lived key. Ticket 02 may change this approach. */
  'transcription-token': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    request: z.strictObject({}),
    response: z.object({ accessToken: z.string().min(1), expiresInSeconds: z.number().positive() }),
    failures: ['provider_error', 'provider_rate_limited', 'provider_unusable_output'],
  },
  /**
   * Ticket 07. Allowed until a Draft exists, except while a drafting run is in progress. Saving
   * again replaces the Transcript and clears draftRequestedAt and draftFailure.
   */
  'save-transcript': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    request: z.strictObject({ appointmentId: id, utterances: utteranceListSchema }),
    response: appointmentResult,
    failures: ['not_found', 'invalid_state', 'version_conflict'],
  },
  /**
   * Ticket 05. Needs a saved Transcript, no existing Draft and no run in progress. Uses the Doctor's
   * current Sections. It runs in the background, so the browser starts it with data.startDraft and
   * never sees this response: it reads the Appointment. On success that has content at version 1;
   * on failure it has draftFailure and still no content. functions/_lib/draft-run.ts records both.
   */
  'create-draft': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    background: true,
    request: byAppointment,
    response: appointmentResult,
    failures: [
      'not_found',
      'invalid_state',
      'version_conflict',
      'provider_error',
      'provider_rate_limited',
      'provider_unusable_output',
    ],
  },
  /**
   * Ticket 08. Replaces the content. `baseVersion` is the version the Doctor was editing.
   * Every success raises contentVersion by one, which removes any Approval.
   * The required Sections (date, names, emails) are not editable.
   */
  'edit-prescription': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    request: z.strictObject({ appointmentId: id, baseVersion: z.number().int().min(1), content: draftContentSchema }),
    response: appointmentResult,
    failures: ['not_found', 'invalid_state', 'version_conflict'],
  },
  /**
   * Ticket 08. See shared/pdf.ts for how the stored PDF reaches this call. One write records
   * approvedVersion, approvedAt, pdfFileId and approvedDoctor (from the caller's profile).
   */
  'approve-prescription': {
    api: FUNCTIONS.doctorApi,
    access: 'doctor',
    request: z.strictObject({ appointmentId: id, contentVersion: z.number().int().min(1), pdfFileId: id }),
    response: appointmentResult,
    failures: ['not_found', 'invalid_state', 'version_conflict', 'pdf_invalid'],
  },
  /** Ticket 11. Only released Prescriptions matching the caller's verified email, newest first. */
  'patient-list-prescriptions': {
    api: FUNCTIONS.patientApi,
    access: 'patient',
    request: z.strictObject({}),
    response: z.object({ prescriptions: z.array(patientPrescriptionListItemSchema) }),
    failures: [],
  },
  /** Ticket 11. Anything not released to this caller is not_found. */
  'patient-get-prescription': {
    api: FUNCTIONS.patientApi,
    access: 'patient',
    request: byAppointment,
    response: z.object({ prescription: patientPrescriptionSchema }),
    failures: ['not_found'],
  },
  /** Ticket 11. Same check as above. The file comes back as base64, so Patients never get storage access. */
  'patient-get-prescription-pdf': {
    api: FUNCTIONS.patientApi,
    access: 'patient',
    request: byAppointment,
    response: z.object({
      fileName: z.string(),
      mimeType: z.literal('application/pdf'),
      base64: z.string().min(1),
    }),
    failures: ['not_found'],
  },
} as const satisfies Record<
  string,
  {
    api: string
    access: Access
    /** Started without waiting, because it takes longer than a call the browser waits on may. */
    background?: true
    request: z.ZodType
    response: z.ZodType
    failures: readonly ErrorCode[]
  }
>

export type OperationName = keyof typeof OPERATIONS
export type BackgroundOperationName = {
  [N in OperationName]: (typeof OPERATIONS)[N] extends { background: true } ? N : never
}[OperationName]
/** The operations whose reply the browser can wait for. */
export type WaitedOperationName = Exclude<OperationName, BackgroundOperationName>
export type RequestOf<N extends OperationName> = z.input<(typeof OPERATIONS)[N]['request']>
/** The request after validation, for example with the email trimmed and lower-cased. */
export type ParsedRequestOf<N extends OperationName> = z.output<(typeof OPERATIONS)[N]['request']>
export type ResponseOf<N extends OperationName> = z.infer<(typeof OPERATIONS)[N]['response']>

export type OperationsFor<A extends Access> = {
  [N in OperationName]: (typeof OPERATIONS)[N]['access'] extends A ? N : never
}[OperationName]
