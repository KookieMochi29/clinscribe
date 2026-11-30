import type { SessionUser } from '../data/types.ts'

const ENTRY_KEY = 'clinscribe-entry'

// This is a navigation choice for this tab, not account authorization or a stored role.
export function enterAs(audience: 'doctor' | 'patient', user: SessionUser) {
  sessionStorage.setItem(ENTRY_KEY, `${audience}:${user.userId}`)
}

export function hasEnteredAs(audience: 'doctor' | 'patient', user: SessionUser) {
  return sessionStorage.getItem(ENTRY_KEY) === `${audience}:${user.userId}`
}

export function clearEntry() {
  sessionStorage.removeItem(ENTRY_KEY)
}
