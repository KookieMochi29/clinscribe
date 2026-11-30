export const DATABASE_ID = 'clinscribe'

export const TABLES = {
  appointments: 'appointments', // holds the Draft and the Approval fields
  transcripts: 'transcripts', // row ID = the Appointment ID
} as const

/** Reuse the existing bucket: the target Free project allows only one. File permissions isolate uploads. */
export const STORAGE_BUCKET_ID = 'letterheads'

/** The deployed Appwrite Functions. The Free plan caps how many a project can have, so operations share these two. */
export const FUNCTIONS = {
  doctorApi: 'doctor-api',
  patientApi: 'patient-api',
} as const

export const LIMITS = {
  letterheadMaxBytes: 2_000_000,
  prescriptionPdfMaxBytes: 5_000_000,
  /** Appwrite cuts off a function call that the browser waits on after this long. */
  waitedCallTimeoutSeconds: 30,
  /**
   * doctor-api's function timeout, which is what limits a background run such as "create-draft".
   * Drafting took up to 72 seconds in ticket 02.
   */
  draftingTimeoutSeconds: 180,
} as const
