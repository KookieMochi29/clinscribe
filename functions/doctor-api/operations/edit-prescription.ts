import { OperationError } from '../../_lib/errors.ts'
import { requireOwnAppointment } from '../../_lib/operation.ts'
import type { Operation } from '../../_lib/operation.ts'

/**
 * Raising contentVersion is what removes any Approval: isReleased() needs approvedVersion to
 * equal it, and it never goes back down. The Approval fields stay, so the Appointment shows as
 * edited after Approval.
 */
export const editPrescription: Operation<'edit-prescription'> = async (context) => {
  const { appointmentId, baseVersion, content } = context.input
  const { content: currentContent } = await requireOwnAppointment(context, appointmentId)
  if (currentContent === null) throw new OperationError('invalid_state', 'There is no Draft to edit yet')

  // This refuses a baseVersion that is no longer current, in the same step as the write.
  const appointment = await context.ports.tables.updateAppointment(appointmentId, baseVersion, {
    content,
    contentVersion: baseVersion + 1,
  })
  return { appointment }
}
