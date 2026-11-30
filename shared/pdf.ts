/**
 * The PDF builder interface. The review screen calls it; ticket 10 implements it in
 * src/pdf/build-prescription-pdf.ts.
 *
 * How Approval receives the stored PDF:
 *  1. The review screen saves any edits, giving content version V.
 *  2. It calls the builder with the saved content of version V.
 *  3. The browser uploads the file to STORAGE_BUCKET_ID (the existing letterheads bucket), named
 *     prescriptionPdfFileName(id, V), with exactly one read permission for the Doctor
 *     (data.uploadPrescriptionPdf does both).
 *  4. It calls "approve-prescription" with { appointmentId, contentVersion: V, pdfFileId }.
 *  5. The function accepts only a file with those exact read-only permissions and a matching
 *     name, PDF type and size. PDFs cannot be changed, deleted or re-created from upload onward.
 *     The bucket grants only CREATE, with file security on, so it cannot bypass this lock.
 *     The function never changes file permissions. Patients receive bytes only through
 *     patient-api after its verified-email and Approval checks. The function does not look
 *     inside the PDF. Unused uploads remain stored; cleanup requires an administrator.
 */
import type { Appointment } from './domain/appointment.ts'
import type { DoctorProfile } from './domain/doctor.ts'
import type { PrescriptionSection } from './domain/sections.ts'

export interface Letterhead {
  bytes: Uint8Array
  mimeType: 'image/png' | 'image/jpeg'
}

/** Everything printed on the PDF. The summaries and the Transcript are never printed. */
export interface PrescriptionPdfInput {
  appointment: Pick<Appointment, 'createdAt' | 'patientName' | 'patientEmail' | 'doctorEmail'>
  doctor: Pick<DoctorProfile, 'name' | 'specialization' | 'clinic' | 'registrationNumber'>
  letterhead: Letterhead
  sections: PrescriptionSection[]
}

export type BuildPrescriptionPdf = (input: PrescriptionPdfInput) => Promise<Blob>

/**
 * src/pdf/PrescriptionDownload.tsx (ticket 10), shown by the review screen (ticket 09). Pass the
 * screen's current Appointment, so an Approval or an edit changes what the download offers.
 */
export interface PrescriptionDownloadProps {
  appointment: Appointment
}

export const prescriptionPdfFileName = (appointmentId: string, contentVersion: number) =>
  `prescription-${appointmentId}-v${contentVersion}.pdf`
