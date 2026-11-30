import { createApiHandler } from '../_lib/handler.ts'
import type { ApiHandler, Log } from '../_lib/handler.ts'
import type { Ports } from '../_lib/ports.ts'
import { approvePrescription } from './operations/approve-prescription.ts'
import { createAppointment } from './operations/create-appointment.ts'
import { createDraft } from './operations/create-draft.ts'
import { editPrescription } from './operations/edit-prescription.ts'
import { saveTranscript } from './operations/save-transcript.ts'
import { transcriptionToken } from './operations/transcription-token.ts'

export const createDoctorApi = (ports: Ports, log: Log): ApiHandler =>
  createApiHandler(
    'doctor',
    {
      'create-appointment': createAppointment,
      'transcription-token': transcriptionToken,
      'save-transcript': saveTranscript,
      'create-draft': createDraft,
      'edit-prescription': editPrescription,
      'approve-prescription': approvePrescription,
    },
    ports,
    log,
  )
