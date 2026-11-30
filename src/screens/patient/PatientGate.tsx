import { PatientShell } from '../../ui/index.ts'
import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useNavigate, useOutletContext } from 'react-router'
import { data } from '../../data/index.ts'
import type { SessionUser } from '../../data/index.ts'
import { paths } from '../../routes.ts'
import { errorMessage, signOutIfSignedIn } from '../doctor/account/session.ts'
import { hasEnteredAs } from '../account-entry.ts'
import './access/patient.css'

export const usePatient = () => useOutletContext<SessionUser>()

type Account =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'loaded'; user: SessionUser | null }

/**
 * Wraps every Patient screen except sign-in. A visitor who is logged out, or whose email is not
 * verified, goes to sign-in. This only decides what to show; patient-api decides what is sent.
 */
export function PatientGate() {
  const [account, setAccount] = useState<Account>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [signOutError, setSignOutError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    setAccount({ status: 'loading' })
    data.currentUser().then(
      (user) => !cancelled && setAccount({ status: 'loaded', user }),
      (error) => !cancelled && setAccount({ status: 'failed', message: errorMessage(error) }),
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  async function signOut() {
    setSignOutError('')
    try {
      await signOutIfSignedIn()
      navigate(paths.patientSignIn)
    } catch (error) {
      setSignOutError(`You are still signed in. ${errorMessage(error)}`)
    }
  }

  if (account.status === 'loading') {
    return (
      <main>
        <p role="status">Loading…</p>
      </main>
    )
  }
  if (account.status === 'failed') {
    return (
      <main className="patient">
        <h1>Could not check your sign-in</h1>
        <p role="alert" className="patient-error">
          {account.message}
        </p>
        <p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>{' '}
          <Link to={paths.patientSignIn}>Go to sign-in</Link>
        </p>
      </main>
    )
  }
  if (!account.user?.emailVerified || !hasEnteredAs('patient', account.user)) return <Navigate to={paths.patientSignIn} replace />

  return (
    <PatientShell email={account.user.email} onSignOut={signOut} signOutError={signOutError}>
      <Outlet context={account.user} />
    </PatientShell>
  )
}
