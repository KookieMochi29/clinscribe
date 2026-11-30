import type { Operation } from '../../_lib/operation.ts'

/** Ticket 06. Contract: shared/contracts/operations.ts, which requires both confirmations. */
export const createAppointment: Operation<'create-appointment'> = async ({ caller, input, ports }) => {
  const now = ports.clock().toISOString()
  const appointment = await ports.tables.createAppointment({
    id: ports.newId(),
    doctorId: caller.userId,
    doctorEmail: caller.email,
    patientName: input.patientName,
    patientEmail: input.patientEmail,
    spokenLanguage: input.spokenLanguage,
    createdAt: now,
    consentConfirmedAt: now,
    transcriptSavedAt: null,
    draftRequestedAt: null,
    draftFailure: null,
    content: null,
    contentVersion: 0,
    approvedVersion: null,
    approvedAt: null,
    pdfFileId: null,
    approvedDoctor: null,
  })
  return { appointment }
}
