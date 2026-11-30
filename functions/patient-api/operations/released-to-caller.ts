/** What a Patient may see. All three Patient operations decide it here. */
import { isReleased } from '../../../shared/domain/appointment.ts'
import type { Appointment, DraftContent } from '../../../shared/domain/appointment.ts'
import type { PrintedDoctor } from '../../../shared/domain/doctor.ts'
import { OperationError } from '../../_lib/errors.ts'
import type { Caller, Ports } from '../../_lib/ports.ts'

export type ReleasedAppointment = Appointment & {
  content: DraftContent
  approvedVersion: number
  pdfFileId: string
  approvedDoctor: PrintedDoctor
}

/**
 * True only for the caller's own email and exactly what the Doctor approved. The email is compared
 * here because the database's string matching may be looser. The request path has already refused
 * an unverified email.
 */
export const isReleasedTo = (appointment: Appointment, caller: Caller): appointment is ReleasedAppointment =>
  appointment.patientEmail === caller.email && isReleased(appointment)

/**
 * The Appointment, if it is released to this caller. Anything else is "not_found", exactly like a
 * missing one, so IDs cannot be probed.
 */
export async function requireReleasedAppointment(
  { caller, ports }: { caller: Caller; ports: Ports },
  appointmentId: string,
): Promise<ReleasedAppointment> {
  const appointment = await ports.tables.getAppointment(appointmentId)
  if (!appointment || !isReleasedTo(appointment, caller)) throw prescriptionNotFound()
  return appointment
}

export const prescriptionNotFound = () => new OperationError('not_found', 'Prescription not found')
