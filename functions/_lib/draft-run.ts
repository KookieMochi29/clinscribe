/**
 * The record of one drafting run. "create-draft" runs in the background, so Appwrite never returns
 * its reply: the browser learns what happened only from the Appointment. This keeps that record,
 * so the operation (ticket 05) only has to write the content.
 */
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { ErrorCode } from '../../shared/contracts/errors.ts'
import { appointmentStatus } from '../../shared/domain/appointment.ts'
import type { Appointment, DraftContent, DraftFailure } from '../../shared/domain/appointment.ts'
import { OperationError } from './errors.ts'
import type { Ports } from './ports.ts'

/**
 * Marks the run as started, calls `write`, then saves either the content at version 1 or the
 * failure. Pass the Appointment from requireOwnAppointment(). `write` throws an OperationError
 * to fail. Do any reading it needs inside it, so that every failure is recorded.
 */
export async function runDraft(
  ports: Ports,
  appointment: Appointment,
  write: () => Promise<DraftContent>,
): Promise<Appointment> {
  const status = appointmentStatus(appointment, ports.clock())
  if (appointment.content !== null || appointment.transcriptSavedAt === null || status === 'drafting') {
    throw new OperationError(
      'invalid_state',
      status === 'drafting' ? 'A Draft is already being written' : 'This Appointment cannot be drafted now',
    )
  }

  const startedAt = new Date(Math.max(
    ports.clock().getTime(),
    appointment.draftRequestedAt === null ? 0 : Date.parse(appointment.draftRequestedAt) + 1,
  )).toISOString()
  const started = await ports.tables.updateAppointment(appointment.id, 0,
    { draftRequestedAt: startedAt, draftFailure: null }, { expectedProcessing: appointment })

  try {
    const content = await write()
    return await ports.tables.updateAppointment(appointment.id, 0, {
      content,
      contentVersion: 1,
      draftFailure: null,
    }, { expectedProcessing: started })
  } catch (error) {
    await recordFailure(ports, appointment.id, startedAt, error)
    throw error
  }
}

async function recordFailure(ports: Ports, id: string, startedAt: string, error: unknown): Promise<void> {
  try {
    const latest = await ports.tables.getAppointment(id)
    // A later run owns the record now, or another run has already succeeded.
    if (!latest || latest.content !== null || latest.draftRequestedAt !== startedAt) return
    await ports.tables.updateAppointment(id, 0, { draftFailure: describe(error) }, { expectedProcessing: latest })
  } catch {
    // The run then shows as failed once it is stale. The first error matters more than this one.
  }
}

/** Only a failure the contract lists keeps its own message: other errors can carry Appointment text. */
function describe(error: unknown): DraftFailure {
  const listed: readonly ErrorCode[] = OPERATIONS['create-draft'].failures
  if (error instanceof OperationError && listed.includes(error.code)) {
    return { code: error.code, message: error.message.slice(0, 300) }
  }
  return { code: 'internal', message: 'Something went wrong. Try again.' }
}
