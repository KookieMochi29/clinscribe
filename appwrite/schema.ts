/**
 * Everything the Appwrite project must contain. appwrite/provision.ts applies it.
 *
 * Access rules:
 * - Appointments (which hold the Draft, the Prescription and the Approval fields) and Transcripts:
 *   no client can create, change or delete them. Functions create each row readable by its Doctor only.
 * - Prescriptions can only be changed, and Approval only given, through the doctor-api function.
 * - Patients have no permission on a Doctor's rows or files. They read only through patient-api.
 * - One bucket holds Letterheads and PDFs. The bucket grants CREATE only; every file belongs to
 *   its uploader. PDFs have read-only permissions from upload onward; Approval checks them.
 * - Doctor profiles are not in a table. Each is in the Doctor's account preferences (shared/domain/doctor.ts),
 *   which doctor-api reads with users.read.
 */
import { Permission, ProjectKeyScopes, Role, Runtime } from 'node-appwrite'
import { STORAGE_BUCKET_ID, FUNCTIONS, LIMITS, TABLES } from '../shared/appwrite-ids.ts'

const text = (key: string, size: number, required = true) => ({ key, type: 'varchar', size, required })
const longText = (key: string, required = true) => ({ key, type: 'longtext', required })
const integer = (key: string, required = true) => ({ key, type: 'integer', required })
const index = (column: string) => ({ key: `by_${column}`, type: 'key', attributes: [column] })

/** No bucket-wide read/update/delete: those would bypass the per-file permissions, including locks. */
const signedInUsersCanCreate = [Permission.create(Role.users())]

export const TABLE_SCHEMAS = [
  {
    tableId: TABLES.appointments,
    name: 'Appointments',
    permissions: [],
    rowSecurity: true,
    columns: [
      text('doctorId', 36),
      text('doctorEmail', 320),
      text('patientName', 120),
      text('patientEmail', 320),
      text('spokenLanguage', 20),
      text('createdAt', 32),
      text('consentConfirmedAt', 32),
      text('transcriptSavedAt', 32, false),
      text('draftRequestedAt', 32, false),
      { key: 'draftFailure', type: 'text', required: false },
      longText('content', false),
      integer('contentVersion'),
      integer('approvedVersion', false),
      text('approvedAt', 32, false),
      text('pdfFileId', 36, false),
      { key: 'approvedDoctor', type: 'text', required: false },
    ],
    indexes: [index('doctorId'), index('patientEmail'), index('createdAt')],
  },
  {
    tableId: TABLES.transcripts,
    name: 'Transcripts',
    permissions: [],
    rowSecurity: true,
    columns: [text('appointmentId', 36), text('doctorId', 36), longText('utterances')],
    indexes: [],
  },
]

export const BUCKET_SCHEMAS = [
  {
    bucketId: STORAGE_BUCKET_ID,
    name: 'Letterheads and Prescription PDFs',
    permissions: signedInUsersCanCreate,
    fileSecurity: true,
    maximumFileSize: Math.max(LIMITS.letterheadMaxBytes, LIMITS.prescriptionPdfMaxBytes),
    allowedFileExtensions: ['png', 'jpg', 'jpeg', 'pdf'],
  },
]

export const FUNCTION_SCHEMAS = [
  {
    functionId: FUNCTIONS.doctorApi,
    scopes: [
      ProjectKeyScopes.RowsRead,
      ProjectKeyScopes.RowsWrite,
      ProjectKeyScopes.FilesRead,
      ProjectKeyScopes.UsersRead,
    ],
    /** Secret function variables, copied from the same names in .env. */
    secrets: ['DEEPGRAM_API_KEY', 'SARVAM_API_KEY'],
    /** Long enough for a background drafting run. Waited calls are still cut off at 30 seconds. */
    timeout: LIMITS.draftingTimeoutSeconds,
  },
  {
    functionId: FUNCTIONS.patientApi,
    scopes: [ProjectKeyScopes.RowsRead, ProjectKeyScopes.FilesRead],
    secrets: [],
    timeout: LIMITS.waitedCallTimeoutSeconds,
  },
].map((f) => ({
  ...f,
  name: f.functionId,
  runtime: Runtime.Node22,
  entrypoint: 'main.js',
  /** Only a signed-in user can call it. The function then checks which user. */
  execute: [Role.users()],
}))
