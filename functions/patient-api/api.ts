import { createApiHandler } from '../_lib/handler.ts'
import type { ApiHandler, Log } from '../_lib/handler.ts'
import type { Ports } from '../_lib/ports.ts'
import { patientGetPrescriptionPdf } from './operations/patient-get-prescription-pdf.ts'
import { patientGetPrescription } from './operations/patient-get-prescription.ts'
import { patientListPrescriptions } from './operations/patient-list-prescriptions.ts'

export const createPatientApi = (ports: Ports, log: Log): ApiHandler =>
  createApiHandler(
    'patient',
    {
      'patient-list-prescriptions': patientListPrescriptions,
      'patient-get-prescription': patientGetPrescription,
      'patient-get-prescription-pdf': patientGetPrescriptionPdf,
    },
    ports,
    log,
  )
