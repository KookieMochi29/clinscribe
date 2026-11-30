import { DoctorShell } from '../../ui/index.ts'
import { useEffect, useState } from 'react'
import { Link, Navigate, Outlet, useMatch, useNavigate, useOutletContext } from 'react-router'
import { data } from '../../data/index.ts'
import type { SessionUser } from '../../data/index.ts'
import type { DoctorProfile } from '../../../shared/domain/doctor.ts'
import { paths, routePatterns } from '../../routes.ts'
import { errorMessage, signOutIfSignedIn } from './account/session.ts'
import { hasEnteredAs } from '../account-entry.ts'
import './account/account.css'

export interface DoctorContext {
  user: SessionUser
  /** Null only on the setup screen, before the first save. */
  profile: DoctorProfile | null
  /** Call after saving, so the gate lets the Doctor on to the other screens. */
  onProfileSaved(profile: DoctorProfile): void
}

export const useDoctorContext = () => useOutletContext<DoctorContext>()

type Account =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: SessionUser; profile: DoctorProfile | null }

/**
 * Wraps every Doctor screen except sign-in. A logged-out visitor goes to sign-in, and a Doctor
 * without a saved profile goes to setup. This only decides what to show; Appwrite permissions
 * and the server functions decide what a user can actually read or change.
 */
export function DoctorGate() {
  // Loaded once, not on every navigation, so a screen such as Recording is never unmounted under the Doctor.
  const [account, setAccount] = useState<Account>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [signOutError, setSignOutError] = useState('')
  const onSetup = useMatch(routePatterns.doctorSetup) !== null
  // No links away from a Recording in progress: leaving that screen could lose the audio.
  const onRecording = useMatch(routePatterns.recording) !== null
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    async function load(): Promise<Account> {
      const user = await data.currentUser()
      if (!user?.emailVerified || !hasEnteredAs('doctor', user)) return { status: 'signed-out' }
      return { status: 'signed-in', user, profile: await data.getDoctorProfile() }
    }
    setAccount({ status: 'loading' })
    load().then(
      (loaded) => !cancelled && setAccount(loaded),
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
      navigate(paths.doctorSignIn)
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
      <main className="account">
        <h1>Could not load your account</h1>
        <p role="alert" className="account-error">
          {account.message}
        </p>
        <p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>{' '}
          <Link to={paths.doctorSignIn}>Go to sign-in</Link>
        </p>
      </main>
    )
  }
  if (account.status === 'signed-out') return <Navigate to={paths.doctorSignIn} replace />
  if (!account.profile && !onSetup) return <Navigate to={paths.doctorSetup} replace />

  const context: DoctorContext = {
    user: account.user,
    profile: account.profile,
    onProfileSaved: (profile) => setAccount({ ...account, profile }),
  }

  if (onRecording) return <Outlet context={context} />
  return (
    <DoctorShell email={account.user.email} doctorName={account.profile?.name} onSignOut={signOut} signOutError={signOutError}>
      <Outlet context={context} />
    </DoctorShell>
  )
}
