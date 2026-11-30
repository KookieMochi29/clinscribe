/**
 * Appwrite permission strings for rows and files, shared by the browser upload and the functions.
 * No rule here ever grants a Patient anything.
 */

/** Rows and PDFs (from upload onward): the Doctor can read; clients cannot write or delete. */
export const doctorReadOnly = (doctorId: string) => [`read("user:${doctorId}")`]

/** What an uploader may do with their own Letterhead. PDFs use doctorReadOnly from creation. */
export const ownerOnly = (userId: string) => [
  `read("user:${userId}")`,
  `update("user:${userId}")`,
  `delete("user:${userId}")`,
]
