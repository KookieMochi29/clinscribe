import {
  Account,
  AppwriteException,
  Client,
  ExecutionMethod,
  Functions,
  ID,
  Query,
  Storage,
  TablesDB,
} from 'appwrite'
import { STORAGE_BUCKET_ID, DATABASE_ID, TABLES } from '../../shared/appwrite-ids.ts'
import { apiFailure } from '../../shared/contracts/errors.ts'
import { OPERATIONS } from '../../shared/contracts/operations.ts'
import type { OperationName } from '../../shared/contracts/operations.ts'
import { appointmentStatus, normalizeEmail } from '../../shared/domain/appointment.ts'
import { doctorProfileSchema, profileFromPrefs } from '../../shared/domain/doctor.ts'
import { prescriptionPdfFileName } from '../../shared/pdf.ts'
import { doctorReadOnly, ownerOnly } from '../../shared/permissions.ts'
import { appointmentFromRow, transcriptFromRow } from '../../shared/rows.ts'
import { readReply } from './reply.ts'
import type { DataClient } from './types.ts'

export function createAppwriteClient(endpoint: string | undefined, projectId: string | undefined): DataClient {
  // Connect on first use, so a missing setting does not stop the whole app from loading.
  let connected: ReturnType<typeof connect> | undefined
  const services = () => (connected ??= connect(endpoint, projectId))

  async function requireUser() {
    return services().account.get()
  }

  async function uploadFile(file: File, permissionsFor: (userId: string) => string[]) {
    const { $id: userId } = await requireUser()
    const stored = await services().storage.createFile({
      bucketId: STORAGE_BUCKET_ID,
      fileId: ID.unique(),
      file,
      permissions: permissionsFor(userId),
    })
    return stored.$id
  }

  async function downloadFile(fileId: string) {
    const url = services().storage.getFileDownload({ bucketId: STORAGE_BUCKET_ID, fileId })
    // A token works even when the browser blocks the session cookie on a plain fetch.
    const { jwt } = await services().account.createJWT()
    const response = await fetch(url, { headers: { 'X-Appwrite-JWT': jwt } })
    if (!response.ok) throw new Error(`Could not download the file (${response.status})`)
    return response.blob()
  }

  const getRow = (tableId: string, rowId: string) =>
    orNull(services().db.getRow({ databaseId: DATABASE_ID, tableId, rowId }))

  const readAppointment = async (appointmentId: string) => {
    const row = await getRow(TABLES.appointments, appointmentId)
    return row ? appointmentFromRow({ ...row }) : null
  }

  const execute = (operation: OperationName, request: unknown, async: boolean) =>
    services().functions.createExecution({
      functionId: OPERATIONS[operation].api,
      xpath: `/${operation}`,
      method: ExecutionMethod.POST,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      async,
    })

  const callFailure = (error: unknown) =>
    hasStatus(error, 401)
      ? apiFailure('unauthenticated', 'Sign in first')
      : apiFailure('internal', 'Could not reach the server. Check your connection and try again.')

  return {
    async currentUser() {
      try {
        const user = await requireUser()
        return { userId: user.$id, email: normalizeEmail(user.email), emailVerified: user.emailVerification }
      } catch (error) {
        if (hasStatus(error, 401)) return null
        throw error
      }
    },
    async sendEmailCode(email) {
      // For a known email Appwrite ignores the new ID and returns the existing user's.
      const token = await services().account.createEmailToken({ userId: ID.unique(), email: normalizeEmail(email) })
      return { userId: token.userId }
    },
    async signInWithEmailCode(userId, code) {
      await services().account.createSession({ userId, secret: code.trim() })
    },
    async signOut() {
      await services().account.deleteSession({ sessionId: 'current' })
    },

    async getDoctorProfile() {
      const { prefs } = await requireUser()
      return profileFromPrefs(prefs)
    },
    async saveDoctorProfile(profile) {
      // This replaces all of the account's preferences. Nothing else is kept in them.
      await services().account.updatePrefs({ prefs: { doctorProfile: doctorProfileSchema.parse(profile) } })
    },
    uploadLetterhead: (image) => uploadFile(image, ownerOnly),
    async getLetterhead(fileId) {
      const blob = await downloadFile(fileId)
      const bytes = new Uint8Array(await blob.arrayBuffer())
      // Read the type from the file itself: a PNG starts with the byte 0x89.
      return { bytes, mimeType: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }
    },

    async listAppointments() {
      const { $id } = await requireUser()
      const rows = []
      let cursor: string | undefined
      do {
        const page = await services().db.listRows({
          databaseId: DATABASE_ID,
          tableId: TABLES.appointments,
          queries: [
            Query.equal('doctorId', $id),
            Query.orderDesc('createdAt'),
            Query.limit(100),
            ...(cursor ? [Query.cursorAfter(cursor)] : []),
          ],
        })
        rows.push(...page.rows)
        cursor = page.rows.length === 100 ? page.rows.at(-1)!.$id : undefined
      } while (cursor)
      return rows.map((row) => appointmentFromRow({ ...row }))
    },
    getAppointment: readAppointment,
    async getTranscript(appointmentId) {
      const row = await getRow(TABLES.transcripts, appointmentId)
      return row ? transcriptFromRow({ ...row }) : null
    },

    uploadPrescriptionPdf: (appointmentId, contentVersion, pdf) =>
      uploadFile(
        new File([pdf], prescriptionPdfFileName(appointmentId, contentVersion), { type: 'application/pdf' }),
        doctorReadOnly,
      ),
    downloadPrescriptionPdf: (fileId) => downloadFile(fileId),

    async call(operation, request) {
      try {
        const execution = await execute(operation, request, false)
        return readReply(operation, execution.responseBody)
      } catch (error) {
        return callFailure(error)
      }
    },

    async startDraft(appointmentId) {
      try {
        const before = await readAppointment(appointmentId)
        if (!before) return apiFailure('not_found', 'Appointment not found')
        if (before.content !== null || before.transcriptSavedAt === null) {
          return apiFailure('invalid_state', 'This Appointment cannot be drafted now')
        }
        if (appointmentStatus(before) === 'drafting') return { ok: true, data: null }

        await execute('create-draft', { appointmentId }, true)

        // A background run's reply is never stored, so wait until the Appointment shows it began.
        // A run refused before that (see functions/_lib/draft-run.ts) leaves no trace.
        for (let attempt = 0; attempt < 30; attempt++) {
          await new Promise((resolve) => setTimeout(resolve, 2000))
          const latest = await readAppointment(appointmentId)
          if (latest && (latest.content !== null || latest.draftRequestedAt !== before.draftRequestedAt)) {
            return { ok: true, data: null }
          }
        }
        return apiFailure('internal', 'Drafting did not start. Try again.')
      } catch (error) {
        return callFailure(error)
      }
    },
  }
}

function connect(endpoint: string | undefined, projectId: string | undefined) {
  if (!endpoint || !projectId) {
    throw new Error(
      'Set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID in .env, or set VITE_USE_SAMPLE_DATA=true.',
    )
  }
  const client = new Client().setEndpoint(endpoint).setProject(projectId)
  return {
    account: new Account(client),
    db: new TablesDB(client),
    storage: new Storage(client),
    functions: new Functions(client),
  }
}

const hasStatus = (error: unknown, status: number) => error instanceof AppwriteException && error.code === status

async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request
  } catch (error) {
    if (hasStatus(error, 404)) return null
    throw error
  }
}
