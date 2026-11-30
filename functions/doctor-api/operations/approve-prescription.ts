import { isReleased } from '../../../shared/domain/appointment.ts'
import { LIMITS } from '../../../shared/appwrite-ids.ts'
import { printedDoctorSchema } from '../../../shared/domain/doctor.ts'
import { prescriptionPdfFileName } from '../../../shared/pdf.ts'
import { doctorReadOnly } from '../../../shared/permissions.ts'
import { OperationError } from '../../_lib/errors.ts'
import { requireOwnAppointment } from '../../_lib/operation.ts'
import type { Operation } from '../../_lib/operation.ts'
import type { FilesPort } from '../../_lib/ports.ts'

/**
 * Releases one content version with the PDF stored for it. See shared/pdf.ts. The PDF's contents
 * are not inspected.
 */
export const approvePrescription: Operation<'approve-prescription'> = async (context) => {
  const { appointmentId, contentVersion, pdfFileId } = context.input
  const { caller, ports } = context
  const current = await requireOwnAppointment(context, appointmentId)
  if (current.content === null) throw new OperationError('invalid_state', 'There is no Draft to approve yet')
  // Checked before the PDF, so a PDF for a stale version is never locked.
  if (current.contentVersion !== contentVersion) {
    throw new OperationError('version_conflict', 'The Prescription changed. Reload and try again.')
  }
  // The atomic write below also rejects overlapping Approvals.
  if (isReleased(current)) throw new OperationError('invalid_state', 'This version is already approved')

  const fileName = prescriptionPdfFileName(appointmentId, contentVersion)
  // Read-only since upload: no client can swap the file between this check and Approval.
  await requireStoredPdf(ports.files, pdfFileId, fileName, caller.userId)

  // One write, refused if the content changed or this version was approved since the check above.
  const appointment = await ports.tables.updateAppointment(appointmentId, contentVersion, {
    approvedVersion: contentVersion,
    approvedAt: ports.clock().toISOString(),
    pdfFileId,
    approvedDoctor: printedDoctorSchema.parse(context.doctor),
  })
  return { appointment }
}

/** Exactly one read permission for this Doctor; nobody may update or delete the file. */
async function requireStoredPdf(files: FilesPort, fileId: string, fileName: string, doctorId: string) {
  const file = await files.getPrescriptionPdf(fileId)
  if (
    !file || file.name !== fileName || file.permissions.length !== 1 ||
    file.permissions[0] !== doctorReadOnly(doctorId)[0] ||
    file.mimeType !== 'application/pdf' || file.sizeBytes <= 0 || file.sizeBytes > LIMITS.prescriptionPdfMaxBytes
  ) {
    throw new OperationError('pdf_invalid', 'Create the PDF again, then approve')
  }
}
