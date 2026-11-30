import type { Operation } from '../../_lib/operation.ts'
import { requireReleasedAppointment } from './released-to-caller.ts'

export const patientGetPrescription: Operation<'patient-get-prescription'> = async (context) => {
  const a = await requireReleasedAppointment(context, context.input.appointmentId)
  // The Doctor as saved at Approval, never the current profile. Each field is named, so nothing
  // else on the Appointment, such as the Doctor summary, can come along.
  return {
    prescription: {
      appointmentId: a.id,
      appointmentDate: a.createdAt,
      doctorName: a.approvedDoctor.name,
      doctorSpecialization: a.approvedDoctor.specialization,
      doctorEmail: a.doctorEmail,
      clinic: a.approvedDoctor.clinic,
      registrationNumber: a.approvedDoctor.registrationNumber,
      patientName: a.patientName,
      patientEmail: a.patientEmail,
      sections: a.content.sections,
      patientSummary: a.content.patientSummary,
    },
  }
}
