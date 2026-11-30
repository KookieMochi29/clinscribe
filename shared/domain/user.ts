/** A signed-in user, as Appwrite reports them. */
export interface SignedInUser {
  userId: string
  /** Trimmed and lower-cased. */
  email: string
  emailVerified: boolean
}
