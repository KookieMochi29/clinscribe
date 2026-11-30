import { canSaveTranscript } from '../../../shared/domain/appointment.ts'
import { OperationError } from '../../_lib/errors.ts'
import { requireOwnAppointment } from '../../_lib/operation.ts'
import type { Operation } from '../../_lib/operation.ts'

export const saveTranscript: Operation<'save-transcript'> = async ({ caller, input, ports }) => {
  const appointment = await requireOwnAppointment({ caller, ports }, input.appointmentId)
  if (!canSaveTranscript(appointment, ports.clock())) {
    throw new OperationError(
      'invalid_state',
      appointment.content === null
        ? 'A Draft is being written from the saved Transcript'
        : 'This Appointment already has a Draft',
    )
  }

  // Distinguish replacements even when two saves arrive within the same clock millisecond.
  const savedAt = new Date(Math.max(
    ports.clock().getTime(),
    appointment.transcriptSavedAt === null ? 0 : Date.parse(appointment.transcriptSavedAt) + 1,
  )).toISOString()
  return {
    appointment: await ports.tables.updateAppointment(appointment.id, 0, {
      transcriptSavedAt: savedAt,
      draftRequestedAt: null,
      draftFailure: null,
    }, { expectedProcessing: appointment, transcript: input.utterances }),
  }
}
