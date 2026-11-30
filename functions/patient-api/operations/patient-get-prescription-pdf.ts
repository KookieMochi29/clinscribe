import { prescriptionPdfFileName } from '../../../shared/pdf.ts'
import type { Operation } from '../../_lib/operation.ts'
import { prescriptionNotFound, requireReleasedAppointment } from './released-to-caller.ts'

/**
 * The PDF stored at Approval, behind the same check as reading the Prescription. The file is chosen
 * by the Appointment, never by the request.
 */
export const patientGetPrescriptionPdf: Operation<'patient-get-prescription-pdf'> = async (context) => {
  const appointment = await requireReleasedAppointment(context, context.input.appointmentId)
  const bytes = await context.ports.files.readPrescriptionPdf(appointment.pdfFileId)
  if (!bytes) throw prescriptionNotFound()
  return {
    fileName: prescriptionPdfFileName(appointment.id, appointment.approvedVersion),
    mimeType: 'application/pdf' as const,
    base64: Buffer.from(bytes).toString('base64'),
  }
}
