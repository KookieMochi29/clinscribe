/**
 * Everything the screens do with the outside world. Screens use `data` from ./index.ts and never
 * import an Appwrite SDK, so they work the same on sample data.
 *
 * Methods other than `call` and `startDraft` throw when they fail. Those two never throw: check `ok`.
 */
import type { ApiResult } from '../../shared/contracts/errors.ts'
import type { RequestOf, ResponseOf, WaitedOperationName } from '../../shared/contracts/operations.ts'
import type { Appointment, Transcript } from '../../shared/domain/appointment.ts'
import type { DoctorProfile } from '../../shared/domain/doctor.ts'
import type { SignedInUser } from '../../shared/domain/user.ts'
import type { Letterhead } from '../../shared/pdf.ts'

export type SessionUser = SignedInUser

export interface DataClient {
  /** Null when logged out. */
  currentUser(): Promise<SessionUser | null>
  /** Emails a one-time code, creating the account if needed. Keep the returned userId for the next step. */
  sendEmailCode(email: string): Promise<{ userId: string }>
  signInWithEmailCode(userId: string, code: string): Promise<void>
  signOut(): Promise<void>

  /** The signed-in Doctor's own profile, or null before setup. */
  getDoctorProfile(): Promise<DoctorProfile | null>
  saveDoctorProfile(profile: DoctorProfile): Promise<void>
  /** Returns the file ID to save in the profile. PNG or JPEG. */
  uploadLetterhead(image: File): Promise<string>
  getLetterhead(fileId: string): Promise<Letterhead>

  /** The signed-in Doctor's Appointments, newest first. */
  listAppointments(): Promise<Appointment[]>
  getAppointment(appointmentId: string): Promise<Appointment | null>
  getTranscript(appointmentId: string): Promise<Transcript | null>

  /** Step 3 in shared/pdf.ts. Returns the file ID to send with "approve-prescription". */
  uploadPrescriptionPdf(appointmentId: string, contentVersion: number, pdf: Blob): Promise<string>
  /** The Doctor's own stored PDF. Patients use "patient-get-prescription-pdf". */
  downloadPrescriptionPdf(fileId: string): Promise<Blob>

  call<N extends WaitedOperationName>(operation: N, request: RequestOf<N>): Promise<ApiResult<ResponseOf<N>>>
  /**
   * Starts "create-draft" in the background, which can take more than a minute. `ok` means a run is
   * under way (or already finished), not that it succeeded. Then re-read the Appointment every few
   * seconds while appointmentStatus() is "drafting". It ends as "draft_ready", or "draft_failed"
   * with draftFailure set (null if the run just stopped). Call this again to retry. If a run is
   * already in progress, for example after a reload, it does not start a second one.
   */
  startDraft(appointmentId: string): Promise<ApiResult<null>>
}
