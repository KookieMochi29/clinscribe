/**
 * The app on made-up data, with no Appwrite project or keys. Everything is held in memory and
 * resets on reload. It imitates the contracts closely enough to build screens against; it is not
 * the server, and passing here proves nothing about the real functions.
 *
 * To see a failure, run this in the browser console, then repeat the action:
 *   clinscribeSample.failNext('create-draft', 'provider_rate_limited')
 * Drafting takes a few seconds here, so "drafting" and "draft_failed" can both be seen.
 */
import { apiFailure } from '../../shared/contracts/errors.ts'
import type { ErrorCode } from '../../shared/contracts/errors.ts'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type {
  OperationName,
  ParsedRequestOf,
  PatientPrescription,
  WaitedOperationName,
} from '../../shared/contracts/operations.ts'
import { appointmentStatus, isReleased, normalizeEmail } from '../../shared/domain/appointment.ts'
import type { Appointment } from '../../shared/domain/appointment.ts'
import { doctorProfileSchema, printedDoctorSchema } from '../../shared/domain/doctor.ts'
import { prescriptionPdfFileName } from '../../shared/pdf.ts'
import {
  SAMPLE_CONTENT,
  SAMPLE_DEEPGRAM_TOKEN,
  SAMPLE_DOCTOR,
  SAMPLE_PATIENT,
  sampleWorld,
} from '../../shared/sample/data.ts'
import { SAMPLE_LETTERHEAD_PNG_BASE64 } from '../../shared/sample/letterhead.ts'
import { readReply } from './reply.ts'
import type { DataClient, SessionUser } from './types.ts'

class SampleFailure extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message = `Sample failure: ${code}`) {
    super(message)
    this.code = code
  }
}

const failures = new Map<OperationName, ErrorCode>()
export const sampleControls = {
  failNext(operation: OperationName, code: ErrorCode) {
    failures.set(operation, code)
  },
}

/** `startAs` is who is signed in when the page loads. */
export function createSampleClient(startAs: 'doctor' | 'patient'): DataClient {
  const world = sampleWorld()
  const toSession = ({ userId, email, emailVerified }: SessionUser) => ({ userId, email, emailVerified })
  let session: SessionUser | null = toSession(startAs === 'patient' ? SAMPLE_PATIENT : SAMPLE_DOCTOR)

  const profiles = new Map(world.profiles.map((p) => [p.userId, p.profile]))
  const appointments = new Map(world.appointments.map((a) => [a.id, a]))
  const transcripts = new Map(world.transcripts.map((t) => [t.appointmentId, t]))
  const pdfs = new Map(
    world.prescriptionPdfs.map((f) => [f.id, { name: f.name, blob: new Blob([f.bytes], { type: 'application/pdf' }) }]),
  )
  const letterheads = new Map<string, Blob>([
    [
      'sample-letterhead',
      new Blob([Uint8Array.from(atob(SAMPLE_LETTERHEAD_PNG_BASE64), (c) => c.charCodeAt(0))], { type: 'image/png' }),
    ],
  ])

  const requireSession = () => {
    if (!session) throw new SampleFailure('unauthenticated', 'Sign in first')
    return session
  }
  const requireProfile = () => {
    const profile = profiles.get(requireSession().userId)
    if (!profile) throw new SampleFailure('forbidden', 'Finish Doctor setup first')
    return profile
  }
  const ownAppointment = (appointmentId: string) => {
    const found = appointments.get(appointmentId)
    if (!found || found.doctorId !== requireSession().userId) throw new SampleFailure('not_found')
    return found
  }
  const save = (appointment: Appointment) => {
    appointments.set(appointment.id, appointment)
    return structuredClone({ appointment })
  }
  const releasedToCaller = () => {
    const { email, emailVerified } = requireSession()
    if (!emailVerified) throw new SampleFailure('forbidden')
    return [...appointments.values()]
      .filter((a) => a.patientEmail === email && isReleased(a))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
  const releasedById = (appointmentId: string) => {
    const found = releasedToCaller().find((a) => a.id === appointmentId)
    if (!found) throw new SampleFailure('not_found')
    return found
  }
  const toPrescription = (a: Appointment): PatientPrescription => {
    const doctor = a.approvedDoctor!
    return {
      appointmentId: a.id,
      appointmentDate: a.createdAt,
      doctorName: doctor.name,
      doctorSpecialization: doctor.specialization,
      doctorEmail: a.doctorEmail,
      clinic: doctor.clinic,
      registrationNumber: doctor.registrationNumber,
      patientName: a.patientName,
      patientEmail: a.patientEmail,
      sections: a.content!.sections,
      patientSummary: a.content!.patientSummary,
    }
  }

  const operations: { [N in WaitedOperationName]: (input: ParsedRequestOf<N>) => unknown } = {
    'create-appointment': ({ patientName, patientEmail, spokenLanguage }) => {
      requireProfile()
      const now = new Date().toISOString()
      return save({
        id: crypto.randomUUID(),
        doctorId: requireSession().userId,
        doctorEmail: requireSession().email,
        patientName,
        patientEmail,
        spokenLanguage,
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
    },
    'transcription-token': () => {
      requireProfile()
      return { accessToken: SAMPLE_DEEPGRAM_TOKEN, expiresInSeconds: 30 }
    },
    'save-transcript': ({ appointmentId, utterances }) => {
      const appointment = ownAppointment(appointmentId)
      if (appointment.content) throw new SampleFailure('invalid_state')
      transcripts.set(appointmentId, { appointmentId, utterances })
      return save({ ...appointment, transcriptSavedAt: new Date().toISOString() })
    },
    'edit-prescription': ({ appointmentId, baseVersion, content }) => {
      const appointment = ownAppointment(appointmentId)
      if (!appointment.content) throw new SampleFailure('invalid_state')
      if (appointment.contentVersion !== baseVersion) throw new SampleFailure('version_conflict')
      return save({ ...appointment, content, contentVersion: baseVersion + 1 })
    },
    'approve-prescription': ({ appointmentId, contentVersion, pdfFileId }) => {
      const appointment = ownAppointment(appointmentId)
      if (!appointment.content) throw new SampleFailure('invalid_state')
      if (appointment.contentVersion !== contentVersion) throw new SampleFailure('version_conflict')
      if (pdfs.get(pdfFileId)?.name !== prescriptionPdfFileName(appointmentId, contentVersion)) {
        throw new SampleFailure('pdf_invalid')
      }
      return save({
        ...appointment,
        approvedVersion: contentVersion,
        approvedAt: new Date().toISOString(),
        pdfFileId,
        approvedDoctor: printedDoctorSchema.parse(requireProfile()),
      })
    },
    'patient-list-prescriptions': () => ({ prescriptions: releasedToCaller().map(toPrescription) }),
    'patient-get-prescription': ({ appointmentId }) => ({
      prescription: toPrescription(releasedById(appointmentId)),
    }),
    'patient-get-prescription-pdf': async ({ appointmentId }) => {
      const { pdfFileId } = releasedById(appointmentId)
      const bytes = new Uint8Array(await pdfs.get(pdfFileId!)!.blob.arrayBuffer())
      return {
        fileName: 'prescription.pdf',
        mimeType: 'application/pdf',
        base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')),
      }
    },
  }

  const codeEmails = new Map<string, { email: string; expiresAt: number }>()

  return {
    currentUser: async () => session && { ...session },
    async sendEmailCode(email) {
      const address = normalizeEmail(email)
      let known = world.users.find((user) => user.email === address)
      if (!known) {
        known = { userId: crypto.randomUUID(), email: address, emailVerified: false }
        world.users.push(known)
      }
      const userId = known.userId
      codeEmails.set(userId, { email: address, expiresAt: Date.now() + 15 * 60_000 })
      return { userId }
    },
    /** Sample mode uses 123456; no email is sent. */
    async signInWithEmailCode(userId, code) {
      if (session) throw new Error('You are already signed in')
      const sent = codeEmails.get(userId)
      if (!sent || sent.expiresAt < Date.now() || code.trim() !== '123456') {
        throw new Error('That code is wrong or has expired. Request a new code.')
      }
      session = { userId, email: sent.email, emailVerified: true }
      codeEmails.delete(userId)
    },
    async signOut() {
      session = null
    },

    async getDoctorProfile() {
      return structuredClone(profiles.get(requireSession().userId) ?? null)
    },
    async saveDoctorProfile(profile) {
      profiles.set(requireSession().userId, doctorProfileSchema.parse(profile))
    },
    async uploadLetterhead(image) {
      const id = crypto.randomUUID()
      letterheads.set(id, image)
      return id
    },
    async getLetterhead(fileId) {
      const image = letterheads.get(fileId)
      if (!image) throw new Error('No such Letterhead')
      return {
        bytes: new Uint8Array(await image.arrayBuffer()),
        mimeType: image.type === 'image/png' ? 'image/png' : 'image/jpeg',
      }
    },

    async listAppointments() {
      const { userId } = requireSession()
      return structuredClone(
        [...appointments.values()]
          .filter((a) => a.doctorId === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      )
    },
    async getAppointment(appointmentId) {
      const found = appointments.get(appointmentId)
      return found?.doctorId === requireSession().userId ? structuredClone(found) : null
    },
    async getTranscript(appointmentId) {
      const owned = appointments.get(appointmentId)?.doctorId === requireSession().userId
      return owned ? structuredClone(transcripts.get(appointmentId) ?? null) : null
    },

    async uploadPrescriptionPdf(appointmentId, contentVersion, pdf) {
      const id = crypto.randomUUID()
      pdfs.set(id, { name: prescriptionPdfFileName(appointmentId, contentVersion), blob: pdf })
      return id
    },
    async downloadPrescriptionPdf(fileId) {
      const file = pdfs.get(fileId)
      if (!file) throw new Error('No such file')
      return file.blob
    },

    async startDraft(appointmentId) {
      const found = appointments.get(appointmentId)
      if (!session || !found || found.doctorId !== session.userId) return apiFailure('not_found', 'Appointment not found')
      if (found.content !== null || found.transcriptSavedAt === null) {
        return apiFailure('invalid_state', 'This Appointment cannot be drafted now')
      }
      if (appointmentStatus(found) === 'drafting') return { ok: true, data: null }

      const draftRequestedAt = new Date().toISOString()
      appointments.set(appointmentId, { ...found, draftRequestedAt, draftFailure: null })
      const forced = failures.get('create-draft')
      failures.delete('create-draft')
      setTimeout(() => {
        const latest = appointments.get(appointmentId)!
        if (latest.draftRequestedAt !== draftRequestedAt || latest.content !== null) return
        if (forced) {
          appointments.set(appointmentId, {
            ...latest,
            draftFailure: { code: forced, message: `Sample failure: ${forced}` },
          })
          return
        }
        const filled = new Map(SAMPLE_CONTENT.sections.map((s) => [s.id, s.body]))
        const sections = profiles.get(latest.doctorId)!.sections
        save({
          ...latest,
          content: {
            ...SAMPLE_CONTENT,
            sections: sections.map(({ id, title }) => ({ id, title, body: filled.get(id) ?? '' })),
          },
          contentVersion: 1,
        })
      }, 4000)
      return { ok: true, data: null }
    },

    async call(operation, request) {
      const forced = failures.get(operation)
      if (forced) {
        failures.delete(operation)
        return apiFailure(forced, `Sample failure: ${forced}`)
      }
      const input = OPERATIONS[operation].request.safeParse(request)
      if (!input.success) return apiFailure('invalid_request', 'Invalid request')
      try {
        requireSession()
        const run = operations[operation] as (value: unknown) => unknown
        return readReply(operation, JSON.stringify({ ok: true, data: await run(input.data) }))
      } catch (error) {
        if (error instanceof SampleFailure) return apiFailure(error.code, error.message)
        throw error
      }
    },
  }
}
