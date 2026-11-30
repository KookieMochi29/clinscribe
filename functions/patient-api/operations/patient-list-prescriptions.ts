import type { Operation } from '../../_lib/operation.ts'
import { isReleasedTo } from './released-to-caller.ts'

export const patientListPrescriptions: Operation<'patient-list-prescriptions'> = async ({ caller, ports }) => {
  const appointments = await ports.tables.listAppointmentsByPatientEmail(caller.email)
  return {
    prescriptions: appointments
      .filter((a) => isReleasedTo(a, caller))
      .map((a) => ({
        appointmentId: a.id,
        appointmentDate: a.createdAt,
        doctorName: a.approvedDoctor.name,
        clinic: a.approvedDoctor.clinic,
      })),
  }
}
