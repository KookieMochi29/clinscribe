/** Saving and approving, apart from the screen. Both go only through the server functions' contracts. */
import type { ApiError, ErrorCode } from '../../../../shared/contracts/errors.ts'
import { isReleased } from '../../../../shared/domain/appointment.ts'
import type { Appointment, DraftContent } from '../../../../shared/domain/appointment.ts'
import { printedDoctorSchema } from '../../../../shared/domain/doctor.ts'
import type { BuildPrescriptionPdf } from '../../../../shared/pdf.ts'
import type { DataClient } from '../../../data/types.ts'
import { errorMessage } from '../account/session.ts'

export type Outcome =
  | { ok: true; appointment: Appointment }
  | {
      ok: false
      message: string
      /** The request may have taken effect, or may still, so what is stored is not known. */
      unsure: boolean
      /** The Appointment as read after the failure, or null if it could not be read. */
      latest: Appointment | null
    }

export const sameContent = (a: DraftContent, b: DraftContent) =>
  a.doctorSummary === b.doctorSummary &&
  a.patientSummary === b.patientSummary &&
  a.sections.length === b.sections.length &&
  a.sections.every((s, i) => {
    const other = b.sections[i]
    return s.id === other.id && s.title === other.title && s.body === other.body
  })

/** Leaving the screen loses unsaved edits, so a Doctor who is signed out must sign in elsewhere. */
export const failureText = ({ code, message }: ApiError) =>
  code === 'unauthenticated' ? `${message}. Sign in again in a new tab, then try again here.` : message

/**
 * After a failure, the Appointment is read again: the reply may have been lost after the server
 * did the work, which `done` recognises. `sent` is the server's error, or null if the request
 * never left. With no clear answer ("internal"), one read cannot show it will not still happen.
 */
async function afterFailure(
  client: DataClient,
  appointmentId: string,
  message: string,
  sent: ErrorCode | null,
  done: (latest: Appointment) => boolean,
): Promise<Outcome> {
  const latest = await client.getAppointment(appointmentId).catch(() => null)
  if (latest && done(latest)) return { ok: true, appointment: latest }
  const unsure = sent !== null && (sent === 'internal' || latest === null)
  return { ok: false, message, unsure, latest }
}

/** `editing` is the Appointment the Doctor's changes started from. */
export async function saveContent(client: DataClient, editing: Appointment, content: DraftContent): Promise<Outcome> {
  const { id, contentVersion } = editing
  const reply = await client.call('edit-prescription', { appointmentId: id, baseVersion: contentVersion, content })
  if (reply.ok) return { ok: true, appointment: reply.data.appointment }
  return afterFailure(
    client,
    id,
    failureText(reply.error),
    reply.error.code,
    (latest) =>
      latest.contentVersion === contentVersion + 1 && latest.content !== null && sameContent(latest.content, content),
  )
}

/** Steps 2 to 4 in shared/pdf.ts. `saved` must hold the content the Doctor is looking at. */
export async function approveSaved(
  client: DataClient,
  buildPdf: BuildPrescriptionPdf,
  saved: Appointment,
): Promise<Outcome> {
  const { id, contentVersion, content, createdAt, patientName, patientEmail, doctorEmail } = saved
  const released = (latest: Appointment) => latest.contentVersion === contentVersion && isReleased(latest)
  try {
    // Read now: Approval records the profile as it is at that moment, and the PDF must match it.
    const profile = await client.getDoctorProfile()
    if (!profile) throw new Error('Your Doctor profile was not found. Finish setup, then approve.')
    const pdf = await buildPdf({
      appointment: { createdAt, patientName, patientEmail, doctorEmail },
      doctor: printedDoctorSchema.parse(profile),
      letterhead: await client.getLetterhead(profile.letterheadFileId),
      sections: content!.sections,
    })
    const pdfFileId = await client.uploadPrescriptionPdf(id, contentVersion, pdf)
    const reply = await client.call('approve-prescription', { appointmentId: id, contentVersion, pdfFileId })
    if (reply.ok) return { ok: true, appointment: reply.data.appointment }
    return afterFailure(client, id, failureText(reply.error), reply.error.code, released)
  } catch (error) {
    // Thrown before the approval request, so this attempt approved nothing. When signed out, the
    // real client's own error does not say so.
    const user = await client.currentUser().catch(() => undefined)
    const message =
      user === null ? 'You are signed out. Sign in again in a new tab, then try again here.' : errorMessage(error)
    return afterFailure(client, id, message, null, released)
  }
}
