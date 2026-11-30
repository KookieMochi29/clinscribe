import type { Access, OperationName, OperationsFor, ParsedRequestOf, ResponseOf, OPERATIONS } from '../../shared/contracts/operations.ts'
import type { DoctorProfile } from '../../shared/domain/doctor.ts'
import type { Appointment } from '../../shared/domain/appointment.ts'
import { OperationError } from './errors.ts'
import type { Caller, Ports } from './ports.ts'

export type OperationContext<N extends OperationName> = {
  /** Verified by Appwrite. */
  caller: Caller
  /** The request body, already validated against the contract. */
  input: ParsedRequestOf<N>
  ports: Ports
} & ((typeof OPERATIONS)[N]['access'] extends 'doctor' ? { doctor: DoctorProfile } : unknown)

/** One server function operation. Each lives in its own file under <function>/operations. */
export type Operation<N extends OperationName> = (context: OperationContext<N>) => Promise<ResponseOf<N>>

export type Operations<A extends Access> = { [N in OperationsFor<A>]: Operation<N> }

export type AnyOperation = (context: unknown) => Promise<unknown>

/**
 * The caller's own Appointment. Another Doctor's Appointment is "not_found", exactly like a
 * missing one, so IDs cannot be probed. Every Doctor operation on an Appointment starts here.
 */
export async function requireOwnAppointment(
  context: { caller: Caller; ports: Ports },
  appointmentId: string,
): Promise<Appointment> {
  const appointment = await context.ports.tables.getAppointment(appointmentId)
  if (!appointment || appointment.doctorId !== context.caller.userId) {
    throw new OperationError('not_found', 'Appointment not found')
  }
  return appointment
}

/** The body of a server function that its ticket has not built yet. */
export function notImplemented(ticket: string): never {
  throw new OperationError('not_implemented', `Not built yet (ticket ${ticket})`)
}
