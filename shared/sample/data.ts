/**
 * Made-up data. It seeds both the server function fakes and the browser's sample mode,
 * so a ticket can be built and tried before the tickets around it are finished.
 * Nothing here describes a real person.
 */
import { appointmentSchema } from '../domain/appointment.ts'
import type { Appointment, DraftContent, Transcript } from '../domain/appointment.ts'
import { printedDoctorSchema } from '../domain/doctor.ts'
import type { DoctorProfile } from '../domain/doctor.ts'
import type { SignedInUser } from '../domain/user.ts'
import { prescriptionPdfFileName } from '../pdf.ts'
import { placeholderPdfBytes } from './placeholder-pdf.ts'

export type SampleUser = SignedInUser

/** A Doctor with a saved profile. */
export const SAMPLE_DOCTOR: SampleUser = {
  userId: 'sample-doctor',
  email: 'doctor@example.com',
  emailVerified: true,
}
/** A second Doctor with a saved profile and no Appointments, for "not your record" checks. */
export const SAMPLE_OTHER_DOCTOR: SampleUser = {
  userId: 'sample-other-doctor',
  email: 'other.doctor@example.com',
  emailVerified: true,
}
/** Signed in by code, but has not finished setup, so has no Doctor profile. */
export const SAMPLE_USER_WITHOUT_PROFILE: SampleUser = {
  userId: 'sample-new-user',
  email: 'new.user@example.com',
  emailVerified: true,
}
export const SAMPLE_PATIENT: SampleUser = {
  userId: 'sample-patient',
  email: 'asha.patient@example.com',
  emailVerified: true,
}
export const SAMPLE_OTHER_PATIENT: SampleUser = {
  userId: 'sample-other-patient',
  email: 'ravi.patient@example.com',
  emailVerified: true,
}
/** Uses the Patient's email but has not verified it, so must see nothing. */
export const SAMPLE_UNVERIFIED_PATIENT: SampleUser = {
  userId: 'sample-unverified',
  email: SAMPLE_PATIENT.email,
  emailVerified: false,
}

export const SAMPLE_DEEPGRAM_TOKEN = 'sample-short-lived-token'

export const SAMPLE_PROFILE: DoctorProfile = {
  name: 'Dr. Meera Nair',
  specialization: 'General Physician',
  clinic: 'Sample Family Clinic, Pune',
  registrationNumber: 'SAMPLE-12345',
  letterheadFileId: 'sample-letterhead',
  spokenLanguage: 'hindi-english',
  sections: [
    { id: 'symptoms', title: 'Symptoms', kind: 'standard' },
    { id: 'vitals', title: 'Vitals', kind: 'standard' },
    { id: 'diagnosis', title: 'Diagnosis', kind: 'standard' },
    { id: 'medicines', title: 'Medicines', kind: 'standard' },
    { id: 'advice', title: 'Advice', kind: 'standard' },
    { id: 'follow-up', title: 'Follow-up', kind: 'standard' },
    { id: 'custom-diet', title: 'Diet plan', kind: 'custom' },
  ],
}

const SAMPLE_BODIES: Record<string, string> = {
  symptoms: 'Fever and dry cough for three days.',
  diagnosis: 'Possible viral upper respiratory infection.',
  medicines: 'Paracetamol 500 mg, one tablet only when there is fever, at most three a day.',
  advice: 'Rest and drink warm fluids.',
  'follow-up': 'Return after three days if not better.',
}

/** A filled Draft that follows SAMPLE_PROFILE. Vitals and the diet plan were never said, so they are blank. */
export const SAMPLE_CONTENT: DraftContent = {
  sections: SAMPLE_PROFILE.sections.map(({ id, title }) => ({ id, title, body: SAMPLE_BODIES[id] ?? '' })),
  doctorSummary: 'Three days of fever and dry cough. Likely viral. Symptomatic treatment, review if not better.',
  patientSummary: 'You may have a viral infection. Rest, drink warm fluids and return in three days if not better.',
}

export const SAMPLE_UTTERANCES: Transcript['utterances'] = [
  { speaker: 0, text: 'बताइए, क्या problem है?', startSeconds: 0.4, endSeconds: 2.1 },
  { speaker: 1, text: 'तीन दिन से fever है और सूखी खांसी भी.', startSeconds: 2.6, endSeconds: 5.8 },
  { speaker: 0, text: 'Viral infection हो सकता है. Fever हो तब paracetamol 500 लीजिए, दिन में तीन से ज़्यादा नहीं.', startSeconds: 6.4, endSeconds: 13.2 },
  { speaker: 0, text: 'आराम कीजिए, गुनगुना पानी पीजिए. तीन दिन में ठीक न हो तो वापस आइए.', startSeconds: 13.9, endSeconds: 19.5 },
]

/** One Appointment in each state, plus a released one that belongs to another Patient. */
export const SAMPLE_APPOINTMENT_IDS = {
  awaitingRecording: 'sample-awaiting-recording',
  transcriptSaved: 'sample-transcript-saved',
  draftReady: 'sample-draft-ready',
  approved: 'sample-approved',
  editedAfterApproval: 'sample-edited',
  otherPatientApproved: 'sample-other-approved',
} as const

function appointment(id: string, day: number, patch: Partial<Appointment>): Appointment {
  const createdAt = `2026-11-${String(day).padStart(2, '0')}T09:30:00.000Z`
  return appointmentSchema.parse({
    id,
    doctorId: SAMPLE_DOCTOR.userId,
    doctorEmail: SAMPLE_DOCTOR.email,
    patientName: 'Asha Verma',
    patientEmail: SAMPLE_PATIENT.email,
    spokenLanguage: 'hindi-english',
    createdAt,
    consentConfirmedAt: createdAt,
    transcriptSavedAt: null,
    draftRequestedAt: null,
    draftFailure: null,
    content: null,
    contentVersion: 0,
    approvedVersion: null,
    approvedAt: null,
    pdfFileId: null,
    approvedDoctor: null,
    ...patch,
  })
}

function drafted(id: string, day: number, patch: Partial<Appointment> = {}): Appointment {
  return appointment(id, day, {
    transcriptSavedAt: `2026-11-${day}T09:45:00.000Z`,
    content: structuredClone(SAMPLE_CONTENT),
    contentVersion: 1,
    ...patch,
  })
}

function approved(id: string, day: number, pdfFileId: string, patch: Partial<Appointment> = {}) {
  return drafted(id, day, {
    approvedVersion: 1,
    approvedAt: `2026-11-${day}T10:00:00.000Z`,
    pdfFileId,
    approvedDoctor: printedDoctorSchema.parse(SAMPLE_PROFILE),
    ...patch,
  })
}

/** A fresh, independent copy of everything, so one test or page load cannot affect another. */
export function sampleWorld() {
  const ids = SAMPLE_APPOINTMENT_IDS
  const appointments = [
    appointment(ids.awaitingRecording, 28, {}),
    appointment(ids.transcriptSaved, 27, { transcriptSavedAt: '2026-11-27T09:45:00.000Z' }),
    drafted(ids.draftReady, 26),
    approved(ids.approved, 25, 'sample-pdf-approved'),
    // Approved at version 1, then corrected: version 2 has not been approved.
    approved(ids.editedAfterApproval, 24, 'sample-pdf-edited', { contentVersion: 2 }),
    approved(ids.otherPatientApproved, 23, 'sample-pdf-other', {
      patientName: 'Ravi Kumar',
      patientEmail: SAMPLE_OTHER_PATIENT.email,
    }),
  ]
  return {
    users: [
      SAMPLE_DOCTOR,
      SAMPLE_OTHER_DOCTOR,
      SAMPLE_USER_WITHOUT_PROFILE,
      SAMPLE_PATIENT,
      SAMPLE_OTHER_PATIENT,
      SAMPLE_UNVERIFIED_PATIENT,
    ].map((user) => ({ ...user })),
    profiles: [
      { userId: SAMPLE_DOCTOR.userId, profile: structuredClone(SAMPLE_PROFILE) },
      {
        userId: SAMPLE_OTHER_DOCTOR.userId,
        profile: { ...structuredClone(SAMPLE_PROFILE), name: 'Dr. Arjun Rao', registrationNumber: 'SAMPLE-67890' },
      },
    ],
    appointments,
    transcripts: appointments
      .filter((a) => a.transcriptSavedAt !== null)
      .map((a): Transcript => ({ appointmentId: a.id, utterances: structuredClone(SAMPLE_UTTERANCES) })),
    prescriptionPdfs: appointments.flatMap((a) =>
      a.pdfFileId && a.approvedVersion
        ? [
            {
              id: a.pdfFileId,
              doctorId: a.doctorId,
              name: prescriptionPdfFileName(a.id, a.approvedVersion),
              bytes: placeholderPdfBytes('Sample Prescription (made-up data)'),
            },
          ]
        : [],
    ),
  }
}
