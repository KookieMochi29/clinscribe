/** In-memory stand-ins for Deepgram, Sarvam and Appwrite, used by the server function tests. */
import type { Appointment, AppointmentChanges, Transcript } from '../../shared/domain/appointment.ts'
import type { DoctorProfile } from '../../shared/domain/doctor.ts'
import { doctorReadOnly } from '../../shared/permissions.ts'
import { SAMPLE_DEEPGRAM_TOKEN, sampleWorld } from '../../shared/sample/data.ts'
import type { SampleUser } from '../../shared/sample/data.ts'
import { OperationError } from '../_lib/errors.ts'
import type { DeepgramToken, Ports, StoredFile } from '../_lib/ports.ts'

/** The JWT the fake identity service accepts for a user. */
export const jwtFor = (user: SampleUser) => `fake-jwt:${user.userId}`

interface FakeFile extends StoredFile {
  bytes: Uint8Array
}

/**
 * A provider whose answer a test can set. `reply` may throw an OperationError,
 * for example new OperationError('provider_rate_limited', ...).
 * `calls` records every request it received.
 */
export interface FakeProvider<Request, Reply> {
  reply: (request: Request) => Reply
  calls: Request[]
}

export function createFakes(seed = sampleWorld()) {
  const users = new Map(seed.users.map((u) => [jwtFor(u), u]))
  const profiles = new Map<string, DoctorProfile>(seed.profiles.map((p) => [p.userId, p.profile]))
  const appointments = new Map<string, Appointment>(seed.appointments.map((a) => [a.id, a]))
  const transcripts = new Map<string, Transcript>(seed.transcripts.map((t) => [t.appointmentId, t]))
  const pdfs = new Map<string, FakeFile>(
    seed.prescriptionPdfs.map((f) => [
      f.id,
      {
        id: f.id,
        name: f.name,
        mimeType: 'application/pdf',
        sizeBytes: f.bytes.length,
        permissions: doctorReadOnly(f.doctorId),
        bytes: f.bytes,
      },
    ]),
  )

  const deepgram = {
    reply: (): DeepgramToken => ({ accessToken: SAMPLE_DEEPGRAM_TOKEN, expiresInSeconds: 30 }),
    /** How many tokens were asked for. */
    tokenRequests: 0,
  }
  const drafting: FakeProvider<Record<string, unknown>, unknown> = {
    reply: () => {
      throw new Error('Set fakes.drafting.reply in your test')
    },
    calls: [],
  }

  let nextId = 0
  let now = new Date('2026-11-29T10:00:00.000Z')

  const ports: Ports = {
    identity: {
      async verifyJwt(jwt) {
        const user = users.get(jwt)
        return user ? { userId: user.userId, email: user.email, emailVerified: user.emailVerified } : null
      },
    },
    tables: {
      async getDoctorProfile(userId) {
        return clone(profiles.get(userId) ?? null)
      },
      async getAppointment(id) {
        return clone(appointments.get(id) ?? null)
      },
      async listAppointmentsByPatientEmail(email) {
        return [...appointments.values()]
          .filter((a) => a.patientEmail === email)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(clone)
      },
      async createAppointment(appointment) {
        if (appointments.has(appointment.id)) throw new Error('Duplicate Appointment ID')
        appointments.set(appointment.id, clone(appointment))
        return clone(appointment)
      },
      async updateAppointment(id, expectedContentVersion, changes: AppointmentChanges, options = {}) {
        // No await between the check and the write, so this is atomic like the real adapter.
        const current = appointments.get(id)
        if (!current) throw new OperationError('not_found', 'Appointment not found')
        if (
          current.contentVersion !== expectedContentVersion ||
          (changes.approvedVersion != null && current.approvedVersion === changes.approvedVersion) ||
          (options.expectedProcessing && (
            current.transcriptSavedAt !== options.expectedProcessing.transcriptSavedAt ||
            current.draftRequestedAt !== options.expectedProcessing.draftRequestedAt
          ))
        ) {
          throw new OperationError('version_conflict', 'The Appointment changed. Reload and try again.')
        }
        const updated = { ...current, ...clone(changes) }
        if (options.transcript) transcripts.set(id, clone({ appointmentId: id, utterances: options.transcript }))
        appointments.set(id, updated)
        return clone(updated)
      },
      async getTranscript(appointmentId) {
        return clone(transcripts.get(appointmentId) ?? null)
      },
    },
    files: {
      async getPrescriptionPdf(fileId) {
        const file = pdfs.get(fileId)
        if (!file) return null
        const { bytes: _bytes, ...info } = file
        return clone(info)
      },
      async readPrescriptionPdf(fileId) {
        return pdfs.get(fileId)?.bytes.slice() ?? null
      },
    },
    deepgram: {
      async grantToken() {
        deepgram.tokenRequests += 1
        return deepgram.reply()
      },
    },
    drafting: {
      async createChatCompletion(request) {
        drafting.calls.push(clone(request))
        return drafting.reply(request)
      },
    },
    clock: () => now,
    newId: () => `test-id-${++nextId}`,
  }

  return {
    ports,
    deepgram,
    drafting,
    /** Moves the clock the functions see. */
    setNow(value: string) {
      now = new Date(value)
    },
    /** What the browser does before Approval: store an immutable PDF readable only by its Doctor. */
    uploadPrescriptionPdf(doctorId: string, file: { id: string; name: string; permissions?: string[]; mimeType?: string; sizeBytes?: number }) {
      const bytes = new TextEncoder().encode('%PDF-1.4 fake')
      pdfs.set(file.id, {
        id: file.id,
        name: file.name,
        mimeType: file.mimeType ?? 'application/pdf',
        sizeBytes: file.sizeBytes ?? bytes.length,
        permissions: file.permissions ?? doctorReadOnly(doctorId),
        bytes,
      })
    },
    addUser(user: SampleUser) {
      users.set(jwtFor(user), user)
    },
  }
}

export type Fakes = ReturnType<typeof createFakes>

function clone<T>(value: T): T {
  return structuredClone(value)
}
