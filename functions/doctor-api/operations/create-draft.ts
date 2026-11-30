import { runDraft } from '../../_lib/draft-run.ts'
import { OperationError } from '../../_lib/errors.ts'
import { requireOwnAppointment } from '../../_lib/operation.ts'
import type { Operation } from '../../_lib/operation.ts'
import { draftingRequest } from './create-draft-prompt.ts'
import { readDraft } from './create-draft-reply.ts'

/** Writes the Draft from the saved Transcript, following the Doctor's current Sections. */
export const createDraft: Operation<'create-draft'> = async (context) => {
  const appointment = await requireOwnAppointment(context, context.input.appointmentId)
  const { ports, doctor } = context

  const drafted = await runDraft(ports, appointment, async () => {
    const transcript = await ports.tables.getTranscript(appointment.id)
    if (!transcript) throw new OperationError('invalid_state', 'There is no saved Transcript to draft from')
    const reply = await ports.drafting.createChatCompletion(draftingRequest(transcript, doctor.sections))
    return readDraft(reply, doctor.sections)
  })

  return { appointment: drafted }
}
