import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { data, usingSampleData } from '../data/index.ts'
import type { SessionUser } from '../data/index.ts'
import { normalizeEmail } from '../../shared/domain/appointment.ts'
import { paths } from '../routes.ts'
import { errorMessage, signOutIfSignedIn } from './doctor/account/session.ts'
import { enterAs } from './account-entry.ts'
import { Icon, Logo } from '../ui/index.ts'
import './public.css'

const CODE_LENGTH = 6

/** The code that was emailed, and the account Appwrite says it belongs to. */
interface SentCode {
  email: string
  userId: string
}

function SignInLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-auth">
      <header className="public-auth-brand"><Link className="public-brand" to={paths.home}><Logo /></Link></header>
      <main className="public-auth-main">{children}</main>
    </div>
  )
}

export function EmailSignInScreen({ audience }: { audience: 'doctor' | 'patient' }) {
  const isDoctor = audience === 'doctor'
  const title = isDoctor ? 'Doctor' : 'Patient'
  const navigate = useNavigate()
  /** Undefined until we know whether someone is already signed in. */
  const [current, setCurrent] = useState<SessionUser | null>()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<SentCode | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    data.currentUser().then(
      (user) => !cancelled && setCurrent(user),
      (failure) => {
        if (cancelled) return
        setCurrent(null)
        setError(errorMessage(failure))
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  function goOn(user: SessionUser) {
    enterAs(audience, user)
    navigate(isDoctor ? paths.appointmentList : paths.prescriptionList, { replace: true })
  }

  /** Runs one step with the buttons off, and shows why if it fails. */
  async function attempt(failurePrefix: string, step: () => Promise<void>) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await step()
    } catch (failure) {
      setError(`${failurePrefix} ${errorMessage(failure)}`)
    }
    setBusy(false)
  }

  const sendCode = (to: string, sentNotice = '') =>
    attempt('Could not send the code.', async () => {
      const { userId } = await data.sendEmailCode(to)
      setSent({ email: to, userId })
      setCode('')
      setNotice(sentNotice)
    })

  function submitEmail(event: FormEvent) {
    event.preventDefault()
    sendCode(email.trim())
  }

  function submitCode(event: FormEvent) {
    event.preventDefault()
    attempt('Could not sign in. If the code is wrong or expired, request a new code.', async () => {
      try {
        await data.signInWithEmailCode(sent!.userId, code)
      } catch (failure) {
        // Another tab may have signed in meanwhile, and Appwrite will not start a second session.
        const user = await data.currentUser()
        if (!user) throw failure
        setCurrent(user)
        return
      }
      const user = await data.currentUser()
      if (!user?.emailVerified) {
        setCurrent(user)
        throw new Error('Your email has not been verified. Sign out and request a new code.')
      }
      if (user.email !== normalizeEmail(sent!.email)) {
        setCurrent(user)
        return
      }
      goOn(user)
    })
  }

  const continueSignedIn = () =>
    attempt('Could not continue.', async () => {
      const user = await data.currentUser()
      setCurrent(user)
      if (user?.emailVerified && user.userId === current?.userId) goOn(user)
    })

  const signOut = () =>
    attempt('You are still signed in.', async () => {
      await signOutIfSignedIn()
      setCurrent(null)
      setSent(null)
      setCode('')
    })

  const alert = error && (
    <p role="alert" className="ui-alert ui-error">
      {error}
    </p>
  )

  if (current === undefined) {
    return (
      <SignInLayout>
        <h1>A moment before we begin.</h1>
        <p role="status" className="public-loading"><Icon name="clock" />Loading…</p>
      </SignInLayout>
    )
  }

  // Appwrite will not start a second session, so the first one has to be dealt with first.
  if (current) {
    return (
      <SignInLayout>
        <h1>You are signed in</h1>
        <p>Signed in as <span className="public-signed-email">{current.email}</span>.</p>
        <p className="public-auth-intro">Continue as a {title}, or sign out to use a different email.</p>
        {!current.emailVerified && (
          <p className="ui-alert ui-warning">
            This sign-in has not verified your email. Sign out, then sign in with a code sent
            to your email.
          </p>
        )}
        {alert}
        <p className="account-buttons">
          {current.emailVerified && (
            <button type="button" onClick={continueSignedIn} disabled={busy}>
              Continue as {title}
            </button>
          )}
          <button className="ui-button-secondary" type="button" onClick={signOut} disabled={busy}>
            Sign out
          </button>
        </p>
        {busy && <p role="status">Please wait…</p>}
        <p className="public-auth-back"><Link to={paths.home}><Icon name="back" />Back to the start</Link></p>
      </SignInLayout>
    )
  }

  return (
    <SignInLayout>
      <h1>{title} sign-in</h1>
      <p className="public-auth-intro">{isDoctor ? 'More time for the conversation.' : 'Your approved visits, in one place.'}</p>
      {usingSampleData && <p className="ui-alert ui-info">Sample mode: use code 123456. No email is sent.</p>}
      {!sent ? (
        // The keys keep React from reusing one step's input for the other.
        <form key="email" onSubmit={submitEmail}>
          <p id="email-help">{isDoctor ? 'New or returning Doctor? Enter your email.' : 'Enter the email you gave at your Appointment.'} We will email you a one-time code.</p>
          <label htmlFor="sign-in-email">
            Email
            <input
              id="sign-in-email"
              aria-describedby="email-help"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          {alert}
          <button type="submit" disabled={busy}>
            {busy ? 'Please wait…' : 'Email me a code'}
          </button>
        </form>
      ) : (
        <form key="code" onSubmit={submitCode}>
          <p id="code-help">Enter the {CODE_LENGTH}-digit code emailed to <strong>{sent.email}</strong>.</p>
          <label htmlFor="sign-in-code">
            Code
            <input
              id="sign-in-code"
              className="public-code-input"
              aria-describedby="code-help"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              pattern={`[0-9]{${CODE_LENGTH}}`}
              value={code}
              // A pasted code may carry spaces.
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
            />
          </label>
          {notice && <p role="status" className="ui-alert ui-success">{notice}</p>}
          {alert}
          <p className="account-buttons">
            <button type="submit" disabled={busy}>
              {busy ? 'Please wait…' : 'Sign in'}
            </button>
            <button className="ui-button-secondary" type="button" onClick={() => sendCode(sent.email, 'A new code was sent.')} disabled={busy}>
              Send a new code
            </button>
            <button
              className="ui-button-quiet"
              type="button"
              onClick={() => {
                setSent(null)
                setNotice('')
                setError('')
              }}
              disabled={busy}
            >
              Use a different email
            </button>
          </p>
        </form>
      )}
      {busy && <p role="status">Please wait…</p>}
      <p className="public-auth-footnote"><Icon name="lock" />{isDoctor ? 'Every draft stays with you until you review and approve it.' : 'Visits appear here only after your doctor approves them.'}</p>
      <p className="public-auth-back">
        <Link to={paths.home}><Icon name="back" />Back to the start</Link>
      </p>
    </SignInLayout>
  )
}
