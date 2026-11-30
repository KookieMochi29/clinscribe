/**
 * The Appwrite side of the ports. The automated tests use fakes instead, so this file is only
 * proven against a real project.
 */
import { Account, AppwriteException, Client, Query, Storage, TablesDB, Users } from 'node-appwrite'
import { STORAGE_BUCKET_ID, DATABASE_ID, TABLES } from '../../../shared/appwrite-ids.ts'
import { profileFromPrefs } from '../../../shared/domain/doctor.ts'
import { normalizeEmail } from '../../../shared/domain/appointment.ts'
import { doctorReadOnly } from '../../../shared/permissions.ts'
import {
  appointmentChangesToRow,
  appointmentFromRow,
  appointmentToRow,
  transcriptFromRow,
  transcriptToRow,
} from '../../../shared/rows.ts'
import { OperationError } from '../errors.ts'
import type { FilesPort, IdentityPort, TablesPort } from '../ports.ts'

export interface AppwriteConnection {
  endpoint: string
  projectId: string
}

const baseClient = ({ endpoint, projectId }: AppwriteConnection) =>
  new Client().setEndpoint(endpoint).setProject(projectId)

export function createIdentity(connection: AppwriteConnection): IdentityPort {
  return {
    async verifyJwt(jwt) {
      try {
        const user = await new Account(baseClient(connection).setJWT(jwt)).get()
        return { userId: user.$id, email: normalizeEmail(user.email), emailVerified: user.emailVerification }
      } catch (error) {
        if (hasStatus(error, 401)) return null
        throw error
      }
    },
  }
}

/** `apiKey` is the short-lived key Appwrite gives each execution. */
export function createData(connection: AppwriteConnection, apiKey: string): { tables: TablesPort; files: FilesPort } {
  const client = baseClient(connection).setKey(apiKey)
  const db = new TablesDB(client)
  const storage = new Storage(client)
  const users = new Users(client)

  const getRow = (tableId: string, rowId: string) =>
    orNull(db.getRow({ databaseId: DATABASE_ID, tableId, rowId }))

  const tables: TablesPort = {
    async getDoctorProfile(userId) {
      const prefs = await orNull(users.getPrefs({ userId }))
      return prefs ? profileFromPrefs(prefs) : null
    },

    async getAppointment(id) {
      const row = await getRow(TABLES.appointments, id)
      return row ? appointmentFromRow(row) : null
    },

    async listAppointmentsByPatientEmail(email) {
      const rows = []
      let cursor: string | undefined
      do {
        const page = await db.listRows({
          databaseId: DATABASE_ID,
          tableId: TABLES.appointments,
          queries: [
            Query.equal('patientEmail', email),
            Query.orderDesc('createdAt'),
            Query.limit(100),
            ...(cursor ? [Query.cursorAfter(cursor)] : []),
          ],
        })
        rows.push(...page.rows)
        cursor = page.rows.length === 100 ? page.rows.at(-1)!.$id : undefined
      } while (cursor)
      return rows.map(appointmentFromRow)
    },

    async createAppointment(appointment) {
      await db.createRow({
        databaseId: DATABASE_ID,
        tableId: TABLES.appointments,
        rowId: appointment.id,
        data: appointmentToRow(appointment),
        permissions: doctorReadOnly(appointment.doctorId),
      })
      return appointment
    },

    async updateAppointment(id, expectedContentVersion, changes, options = {}) {
      const conflict = () =>
        new OperationError('version_conflict', 'The Appointment changed. Reload and try again.')
      const { $id: transactionId } = await db.createTransaction()
      let committed = false
      try {
        // Stage the write first, then check the versions. Appwrite refuses the commit if the row
        // changes after it was staged, and the check catches any change made before that.
        await db.updateRow({
          databaseId: DATABASE_ID,
          tableId: TABLES.appointments,
          rowId: id,
          data: appointmentChangesToRow(changes),
          transactionId,
        })
        const row = await getRow(TABLES.appointments, id)
        if (!row) throw new OperationError('not_found', 'Appointment not found')
        const current = appointmentFromRow(row)
        if (
          current.contentVersion !== expectedContentVersion ||
          (changes.approvedVersion != null && current.approvedVersion === changes.approvedVersion) ||
          (options.expectedProcessing && (
            current.transcriptSavedAt !== options.expectedProcessing.transcriptSavedAt ||
            current.draftRequestedAt !== options.expectedProcessing.draftRequestedAt
          ))
        ) throw conflict()
        if (options.transcript) {
          await db.upsertRow({
            databaseId: DATABASE_ID,
            tableId: TABLES.transcripts,
            rowId: id,
            data: transcriptToRow({ appointmentId: id, utterances: options.transcript }, current.doctorId),
            permissions: doctorReadOnly(current.doctorId),
            transactionId,
          })
        }
        await db.updateTransaction({ transactionId, commit: true })
        committed = true
        return { ...current, ...changes }
      } catch (error) {
        if (hasStatus(error, 409)) throw conflict()
        if (hasStatus(error, 404)) throw new OperationError('not_found', 'Appointment not found')
        throw error
      } finally {
        if (!committed) await db.updateTransaction({ transactionId, rollback: true }).catch(() => {})
      }
    },

    async getTranscript(appointmentId) {
      const row = await getRow(TABLES.transcripts, appointmentId)
      return row ? transcriptFromRow(row) : null
    },
  }

  const bucketId = STORAGE_BUCKET_ID
  const files: FilesPort = {
    async getPrescriptionPdf(fileId) {
      const file = await orNull(storage.getFile({ bucketId, fileId }))
      if (!file) return null
      return {
        id: file.$id,
        name: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeOriginal,
        permissions: file.$permissions,
      }
    },

    async readPrescriptionPdf(fileId) {
      const bytes = await orNull(storage.getFileDownload({ bucketId, fileId }))
      return bytes ? new Uint8Array(bytes) : null
    },
  }

  return { tables, files }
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
