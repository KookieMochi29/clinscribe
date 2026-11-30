/** Account helpers shared by the Doctor sign-in, setup and gate files. */
import { clearEntry } from '../../account-entry.ts'
import { data } from '../../../data/index.ts'

export const errorMessage = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'

/** Signing out fails when the session has already ended, which is fine: the user is signed out. */
export async function signOutIfSignedIn() {
  try {
    await data.signOut()
  } catch (error) {
    if (await data.currentUser()) throw error
  }
  clearEntry()
}
