/**
 * Everything a server function touches outside itself. The real adapters are in ./adapters,
 * and the tests use the fakes in ../_testing.
 */
import type { Appointment, AppointmentChanges, Transcript } from '../../shared/domain/appointment.ts'
import type { DoctorProfile } from '../../shared/domain/doctor.ts'
import type { SignedInUser } from '../../shared/domain/user.ts'

export type Caller = SignedInUser

export interface IdentityPort {
  /** Asks Appwrite whose token this is. Null when it is not valid. */
  verifyJwt(jwt: string): Promise<Caller | null>
}

export interface AppointmentWriteOptions {
  /** Also compare these fields atomically, before a processing step may write. */
  expectedProcessing?: Pick<Appointment, 'transcriptSavedAt' | 'draftRequestedAt'>
  /** Save these utterances in the same transaction, readable only by the Appointment's Doctor. */
  transcript?: Transcript['utterances']
}

export interface TablesPort {
  /** Null when the user has no usable profile. */
  getDoctorProfile(userId: string): Promise<DoctorProfile | null>
  getAppointment(id: string): Promise<Appointment | null>
  /** Every Appointment for this email, newest first. It does not filter by Approval. */
  listAppointmentsByPatientEmail(email: string): Promise<Appointment[]>
  /** Creates the row so that only its Doctor can read it. */
  createAppointment(appointment: Appointment): Promise<Appointment>
  /**
   * The only way to change an Appointment. It applies the changes only if contentVersion still
   * equals expectedContentVersion, as one atomic step, and otherwise throws "version_conflict".
   * This stops an Approval or a late write from landing on content that has since changed.
   * A write setting a non-null approvedVersion also fails with "version_conflict" if that
   * version is already approved, so overlapping Approvals cannot replace its saved details.
   * Use 0 for an Appointment that has no content yet.
   */
  updateAppointment(
    id: string,
    expectedContentVersion: number,
    changes: AppointmentChanges,
    options?: AppointmentWriteOptions,
  ): Promise<Appointment>
  getTranscript(appointmentId: string): Promise<Transcript | null>
}

export interface StoredFile {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  /** Appwrite permission strings. See ./permissions.ts. */
  permissions: string[]
}

export interface FilesPort {
  /** Metadata from the shared storage bucket; Approval also checks its owner, PDF type, size and name. */
  getPrescriptionPdf(fileId: string): Promise<StoredFile | null>
  readPrescriptionPdf(fileId: string): Promise<Uint8Array | null>
}

export interface DeepgramToken {
  accessToken: string
  expiresInSeconds: number
}

export interface DeepgramPort {
  /** A short-lived token. Throws an OperationError with a provider_* code. */
  grantToken(): Promise<DeepgramToken>
}

export interface DraftingPort {
  /**
   * Sends a body to the drafting service's OpenAI-compatible chat completions API (Sarvam) and
   * returns the parsed reply, which the caller must validate. Throws an OperationError with a
   * provider_* code.
   */
  createChatCompletion(request: Record<string, unknown>): Promise<unknown>
}

export interface Ports {
  identity: IdentityPort
  tables: TablesPort
  files: FilesPort
  deepgram: DeepgramPort
  drafting: DraftingPort
  clock: () => Date
  /** A new ID that is valid as an Appwrite row ID. */
  newId: () => string
}
